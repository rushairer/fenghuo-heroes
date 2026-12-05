import { BATTLE_SPEEDS, MAX_SQUADS_PER_UNIT, battlePreparation, cycleBattleSpeed } from '../game/battle-prep.js'
import { COLORS, SERIF } from '../game/constants.js'
import { drawBattleMapMarker, drawBattleMapDay } from '../game/battle-map-presentation.js'
import { FACTION_BY_ID } from '../game/data.js'
import {
  FIELD_BATTLE_COMMANDS,
  FIELD_BATTLE_TACTICS,
  fieldBattleAmbushState,
  fieldBattleCommandAvailable,
  fieldBattleCommandContext,
  fieldBattleInputAction,
  fieldBattleOrder,
  fieldBattleStatusProjection,
  fieldBattleTacticAvailable,
  fieldBattleTacticOrder,
} from '../game/field-battle-parity.js'
import {
  advanceFieldBattleDayForStore,
  cycleFieldCommanderDraft,
  fieldDuelRolePreview,
  ensureFieldBattleRuntime,
  setFieldBattleAmbush,
  setFieldBattleOrder,
  setFieldBattlePhase,
  setFieldBattleSpeed,
} from '../game/field-battle-runtime.js'
import { mdButton } from '../game/input.js'
import { battleOfficerInspectionRows, fieldDuelPreparation } from '../game/battle-officer-inspection.js'
import { OFFICER_STATUS_FIELDS } from '../game/officer-roster.js'
import {
  BATTLE_SQUAD_TYPES,
  formationRowSquads,
  initialFormationDraft,
  transitionFormationDraft,
} from '../game/battle-formation.js'
import {
  FIELD_MOVE_GRID,
  fieldMoveOfficers,
  initialFieldMoveDraft,
  transitionFieldMoveDraft,
} from '../game/field-battle-move.js'

import { tacticalPreviewContacts, tacticalPreviewContactPairs, normalizeTacticalPreview } from '../game/field-tactical-preview.js'
import { CLOSE_SQUAD_ORDERS, initialCloseSquadPreview, orderCloseSquadPreview, advanceCloseSquadPreview, setCloseEnemyOrder, closeSquadTargets, closeRetreatAvailable, resumeCloseSquadAfterDuelWithdrawal, acknowledgeCloseDuelQaTerminal } from '../game/close-squad-preview.js'
import { DUEL_MODES } from '../game/duel-parity.js'
import { DuelScene } from './duel.js'
import { FIELD_DUEL_OUTCOME_REASONS, fieldDuelOutcomePreview } from '../game/field-duel-outcome-preview.js'
import { initialDuelPreparationPreview, transitionDuelPreparationPreview, duelPreparationBlockers } from '../game/duel-preparation-preview.js'
import { CLOSE_FORMATION_COUNT, initialCloseFormationPreview, transitionCloseFormationPreview } from '../game/close-battle-formation.js'

const clamp=(value,min,max)=>Math.max(min,Math.min(max,value))

export class FieldBattleScene{
  constructor(app){
    this.app=app
    this.conflict=app.store.pendingConflict
    if(!this.conflict||this.conflict.kind!=='field'){app.go('strategy');return}
    this.runtime=ensureFieldBattleRuntime(this.conflict)
    this.phase=this.runtime.phase
    if(this.phase==='formation'&&!this.runtime.formationDraft){
      this.runtime.formationDraft=initialFormationDraft(this.conflict,this.runtime.formationPlan)
    }
    this.speedIndex=Math.max(0,BATTLE_SPEEDS.findIndex((item)=>item.id===this.runtime.speed))
    this.window=this.runtime.moveDraft
      ?(this.runtime.moveDraft.phase==='officer'?'move-officer':'move-destination')
      :null
    this.commandIndex=0
    this.inspectionIndex=0
    this.tacticIndex=0
    this.contactIndex=0
    this.contactPair=null
    this.contactFormation=null
    this.closeSquads=null
    this.closeDefenseDraft=null
    this.closeTargetDraft=null
    this.duelChallenge=null
    this.duelPrep=null
    this.localDuel=null
    // Transient QA result ledger, never part of the strategic runtime/save.
    this.qaContactResults=[]
    this.qaResultIndex=0
    this.qaMovement=null
    this.closeActorIndex=0
    this.closeOrderIndex=0
    this.scrollX=0
    this.scrollY=0
    this.message=''
    this.pauseConfirm=false
  }

  commandContext(){
    return fieldBattleCommandContext(this.conflict,this.runtime)
  }

  tacticContext(){
    return this.commandContext()
  }

  saveRuntime(){
    this.runtime=ensureFieldBattleRuntime(this.conflict)
    this.app.store.save()
  }

  persistBattleMutation(operation){
    const previous=structuredClone(this.conflict.runtime)
    const previousWindow=this.window
    const previousPhase=this.phase
    try{
      const value=operation()
      this.saveRuntime()
      return {ok:true,value}
    }catch(error){
      this.conflict.runtime=previous
      this.runtime=ensureFieldBattleRuntime(this.conflict)
      this.window=previousWindow
      this.phase=previousPhase
      this.message='戰鬥命令未保存：'+(error instanceof Error?error.message:'存儲不可用')
      this.app.audio.alert()
      return {ok:false,value:null}
    }
  }

  update(_dt,input){
    if(this.localDuel){
      const session=this.localDuel
      if(!this.validLocalDuel(session)){this.discardLocalDuel();return}
      session.scene.update(_dt,input)
      return
    }
    const key=input.consume()
    if(!key)return
    const b=mdButton(key)
    if(b==='HD'){this.app.toggleHd();return}
    // After a QA result, only further eligible contacts and map scrolling
    // are supported; do not issue strategic orders against the raw roster.
    if(this.localDuelEnabled()&&this.qaContactResults.length){
      if(key==='p'||key==='P')return
      if(this.window==='qa-results'){
        this.updateQaResults(b);return
      }
      if(!this.window&&b==='A'){
        this.qaResultIndex=0
        this.window='qa-results'
        this.app.audio.confirm();return
      }
      if(!this.window&&b==='START'){
        if(!this.openContactPreview())this.advanceQaContact()
        return
      }
      if(!this.window&&!['UP','DOWN','LEFT','RIGHT'].includes(b))return
    }
    // Never interpret Esc/B as a strategic battle cancellation. P is an
    // explicit save-and-return control because outcome rules remain blocked.
    if(key==='p'||key==='P'){
      this.pauseConfirm=!this.pauseConfirm
      this.app.audio.move()
      return
    }
    if(this.pauseConfirm){
      if(b==='B'){this.pauseConfirm=false;this.app.audio.cancel();return}
      if(b==='C'||b==='START'){
        try{
          this.saveRuntime()
        }catch(error){
          this.pauseConfirm=false
          this.message='保存戰鬥失敗：'+(error instanceof Error?error.message:'存儲無法寫入')
          this.app.audio.alert()
          return
        }
        this.app.go('title',{force:true})
        this.app.audio.confirm()
      }
      return
    }

    if(this.message){
      if(['A','B','C'].includes(b)){
        this.message=''
        this.app.audio.cancel()
      }
      return
    }

    if(this.phase==='speed'){
      if(b==='UP'||b==='LEFT'){
        this.speedIndex=cycleBattleSpeed(this.speedIndex,-1)
        this.app.audio.move()
        return
      }
      if(b==='DOWN'||b==='RIGHT'){
        this.speedIndex=cycleBattleSpeed(this.speedIndex,1)
        this.app.audio.move()
        return
      }
      if(b==='C'){
        const prior=structuredClone(this.conflict.runtime)
        try{
          const speed=BATTLE_SPEEDS[this.speedIndex]?.id??'normal'
          setFieldBattleSpeed(this.conflict,speed)
          setFieldBattlePhase(this.conflict,'formation')
          this.runtime=ensureFieldBattleRuntime(this.conflict)
          if(!this.runtime.formationDraft){
            this.runtime.formationDraft=initialFormationDraft(this.conflict,this.runtime.formationPlan)
          }
          this.saveRuntime()
          this.phase='formation'
          this.app.audio.confirm()
        }catch(error){
          this.conflict.runtime=prior
          this.runtime=ensureFieldBattleRuntime(this.conflict)
          this.message='編成準備未保存：'+(error instanceof Error?error.message:'存儲不可用')
          this.app.audio.alert()
        }
      }
      return
    }

    if(this.phase==='formation'){
      this.updateFormation(b)
      return
    }

    if(this.window==='contact'){
      this.updateContactPreview(b)
      return
    }

    if(this.window==='move-officer'||this.window==='move-destination'){
      this.updateMoveDraft(b)
      return
    }

    if(this.window==='status'||this.window==='officer-roster'||this.window==='officer-status'){
      this.updateInspection(b)
      return
    }

    if(this.window==='strategy'){
      if(b==='UP'){
        this.tacticIndex=(this.tacticIndex-1+FIELD_BATTLE_TACTICS.length)%FIELD_BATTLE_TACTICS.length
        this.app.audio.move()
        return
      }
      if(b==='DOWN'){
        this.tacticIndex=(this.tacticIndex+1)%FIELD_BATTLE_TACTICS.length
        this.app.audio.move()
        return
      }
      if(b==='B'){
        this.window='command'
        this.app.audio.cancel()
        return
      }
      if(b==='C')this.executeTactic()
      return
    }

    if(this.window==='command'){
      if(b==='UP'){
        this.commandIndex=(this.commandIndex-1+FIELD_BATTLE_COMMANDS.length)%FIELD_BATTLE_COMMANDS.length
        this.app.audio.move()
        return
      }
      if(b==='DOWN'){
        this.commandIndex=(this.commandIndex+1)%FIELD_BATTLE_COMMANDS.length
        this.app.audio.move()
        return
      }
      if(b==='B'){
        this.window=null
        this.app.audio.cancel()
        return
      }
      if(b==='C')this.executeCommand()
      return
    }

    // Explicit engineering control: we have no verified automatic frame-to-day
    // timing yet. START after 結束 advances the day without combat effects.
    if(b==='START'&&this.runtime.ordersClosed){
      if(this.runtime.carryoverPending){
        try{
          this.app.store.suspendBattleSegment()
          this.app.audio.confirm()
          this.app.go('strategy')
        }catch(error){
          this.message='30日段落未能續戰：'+(error instanceof Error?error.message:'暫定跨月續戰不可用。')
          this.app.audio.alert()
        }
        return
      }
      try{
        const next=advanceFieldBattleDayForStore(this.app.store,this.conflict)
        this.runtime=ensureFieldBattleRuntime(this.conflict)
        const ration=next.rations
          ?`我軍米-${next.rations[0].consumed}，敵軍米-${next.rations[1].consumed}${next.rations.some(row=>row.starving)?'；有缺糧部隊':''}。`
          :'兵糧資料不完整，未扣除。'
        this.message=next.segmentComplete
          ?'已記錄30日戰鬥段落。'+ration+'START 暫定跨月續戰，勝負未校準。'
          :`已手動進入第${this.runtime.day}日。`+ration+'交戰效果尚未校準。'
        this.app.audio.confirm()
      }catch(error){
        this.runtime=ensureFieldBattleRuntime(this.conflict)
        this.message='戰鬥命令未保存：'+(error instanceof Error?error.message:'存儲不可用')
        this.app.audio.alert()
      }
      return
    }

    if(b==='START'&&this.openContactPreview())return

    const action=fieldBattleInputAction(b,{windowOpen:false})
    if(action==='status-window'){
      this.window='status'
      this.app.audio.confirm()
      return
    }
    if(action==='command-window'){
      if(this.runtime.ordersClosed){
        this.message='本戰鬥日的命令已結束；原版在日數改變後才可再次下令，精確日長仍待量測。'
        this.app.audio.alert()
        return
      }
      this.window='command'
      this.commandIndex=0
      this.app.audio.confirm()
      return
    }
    if(action==='scroll-battlefield'){
      if(b==='LEFT')this.scrollX=clamp(this.scrollX-1,-8,8)
      if(b==='RIGHT')this.scrollX=clamp(this.scrollX+1,-8,8)
      if(b==='UP')this.scrollY=clamp(this.scrollY-1,-8,8)
      if(b==='DOWN')this.scrollY=clamp(this.scrollY+1,-8,8)
      this.app.audio.move()
    }
  }

  // Engineering preview only; derive pairs from the current validated roster/positions.
  qaUnitAvailable(side,name){
    return !this.localDuelEnabled()||!this.qaContactResults.some(result=>
      result.side===side&&(result.armyOutcome!==null||result.officerName===name))
  }

  // The QA movement overlay is never written into conflict.runtime. Reject
  // it if the underlying roster, positions or encounter identity changes.
  contactConflict(){
    if(!this.qaMovement)return this.conflict
    if(!this.localDuelEnabled()||this.app.store.pendingConflict!==this.conflict||
      this.runtime!==this.conflict.runtime)return null
    const raw=normalizeTacticalPreview(this.conflict,this.runtime.tacticalPreview)
    if(!raw||JSON.stringify(raw)!==this.qaMovement.base)return null
    return {...this.conflict,runtime:{...this.runtime,tacticalPreview:this.qaMovement.preview}}
  }

  // Explicit, deterministic QA step only: move the nearest surviving
  // attacker one grid cell toward a surviving defender, with roster-order
  // tie breaking. No original movement rate, AI or campaign clock implied.
  advanceQaContact(){
    if(this.window||this.phase!=='battle'||this.runtime.ordersClosed||this.runtime.carryoverPending||
      !['normal','fast'].includes(this.runtime.speed)||this.qaBattleSummary()?.status!=='no-contact')return false
    const context=this.contactConflict()
    const raw=normalizeTacticalPreview(this.conflict,this.runtime.tacticalPreview)
    const next=normalizeTacticalPreview(context,context?.runtime.tacticalPreview)
    if(!raw||!next)return false
    const active=next.units.filter(u=>this.qaUnitAvailable(u.side,u.officerName))
    let best=null
    for(const a of active.filter(u=>u.side==='attacker')){
      for(const b of active.filter(u=>u.side==='defender')){
        const distance=Math.abs(a.position.x-b.position.x)+Math.abs(a.position.y-b.position.y)
        if(!best||distance<best.distance)best={a,b,distance}
      }
    }
    if(!best)return false
    const a=best.a.position,b=best.b.position
    if(a.x!==b.x)a.x+=Math.sign(b.x-a.x)*FIELD_MOVE_GRID.step
    else if(a.y!==b.y)a.y+=Math.sign(b.y-a.y)*FIELD_MOVE_GRID.step
    else return false
    best.a.target=null
    this.qaMovement={base:JSON.stringify(raw),preview:next}
    this.app.audio.move()
    return true
  }

  contactPairs(){
    const context=this.contactConflict()
    const pairs=tacticalPreviewContactPairs(normalizeTacticalPreview(context,context?.runtime.tacticalPreview))
    return pairs.filter(pair=>this.qaUnitAvailable('attacker',pair.attackerName)&&
      this.qaUnitAvailable('defender',pair.defenderName))
  }

  // A lack of contact is not proof of victory. Only complete, validated
  // named rosters can establish QA unit exhaustion; no additional fates
  // or original strategic consequences are inferred from it.
  qaBattleSummary(){
    if(!this.localDuelEnabled()||!this.qaContactResults.length||
      this.app.store.pendingConflict!==this.conflict||this.runtime!==this.conflict.runtime)return null
    const context=this.contactConflict()
    const preview=normalizeTacticalPreview(context,context?.runtime.tacticalPreview)
    if(!preview)return null
    const sides={}
    for(const side of ['attacker','defender']){
      const units=preview.units.filter(unit=>unit.side===side)
      const armyResult=this.qaContactResults.find(result=>result.side===side&&result.armyOutcome!==null)
      const remaining=units.filter(unit=>this.qaUnitAvailable(side,unit.officerName)).length
      sides[side]={total:units.length,remaining,armyOutcome:armyResult?.armyOutcome??null}
    }
    const ended=['attacker','defender'].filter(side=>sides[side].remaining===0)
    const contacts=this.contactPairs().length
    return {sides,ended,contacts,status:ended.length?'ended':contacts?'contacts-available':'no-contact'}
  }

  updateQaResults(button){
    if(button==='B'||!this.qaBattleSummary()){
      this.window=null;this.app.audio.cancel();return
    }
    if(['UP','DOWN'].includes(button)){
      this.qaResultIndex=clamp(this.qaResultIndex+(button==='UP'?-1:1),0,this.qaContactResults.length-1)
      this.app.audio.move()
    }
  }

  drawQaResults(){
    const r=this.app.r,summary=this.qaBattleSummary()
    r.panel(20,20,280,181,'#050505','#9b6514')
    r.text('QA 野戰戰果・本次會話',160,30,10,'#efd27d','center')
    if(!summary){
      r.text('參戰資料已失效',160,90,9,'#ddd0ad','center')
    }else{
      const {attacker,defender}=summary.sides
      r.text('可用部隊　我 '+attacker.remaining+'/'+attacker.total+'　敵 '+defender.remaining+'/'+defender.total,160,49,8,COLORS.cyan,'center')
      const label=side=>side==='attacker'?'我軍':'敵軍'
      const terminal=summary.ended.map(side=>label(side)+(summary.sides[side].armyOutcome?'・總大將結果':'・無可用部隊')).join(' ／ ')
      r.text(summary.status==='ended'?terminal:summary.status==='contacts-available'?'仍可接戰：'+summary.contacts:'尚有部隊・目前無接觸',160,66,8,'#efd27d','center')
      const start=Math.max(0,Math.min(this.qaContactResults.length-5,this.qaResultIndex-2))
      this.qaContactResults.slice(start,start+5).forEach((result,i)=>{
        const active=start+i===this.qaResultIndex
        const fate=result.officerFate==='death'?'死亡':result.officerFate==='captured'?'被俘':result.officerFate==='edition-dependent'?'說得・歸屬未知':'退卻'
        r.text((active?'▶ ':'　')+label(result.side)+' '+result.officerName+'　'+fate,34,84+i*14,8,active?COLORS.cyan:'#ddd0ad')
      })
    }
    r.text('↑↓ 查看記錄　B 返回',160,165,7,COLORS.cyan,'center')
    r.text('僅 QA・不推定其他武將命運・不保存',160,184,6.5,'#a99d82','center')
  }

  // Consume only a completed actual QA duel result, not a hypothetical review.
  // The current pair must still be eligible and the campaign stays untouched.
  completeQaContact(state){
    if(!this.localDuelEnabled()||this.app.store.pendingConflict!==this.conflict||
      this.runtime!==this.conflict.runtime||this.closeSquads!==state||!this.contactPair)return false
    const reason=state.qaDuelTerminal?.reason??
      (state.retreatComplete&&state.duelWithdrawal?state.qaDuelReason:null)
    if(!reason)return false
    const pair=this.contactPair
    if(!this.contactPairs().some(p=>p.attackerName===pair.attackerName&&p.defenderName===pair.defenderName))return false
    const outcome=fieldDuelOutcomePreview(this.contactConflict(),pair,reason)
    if(!outcome)return false
    if(state.qaDuelTerminal){
      if(!['death','captured','edition-dependent'].includes(outcome.officerFate)||
        outcome.officerName!==state.qaDuelTerminal.officerName||
        outcome.role!==state.qaDuelTerminal.role)return false
    }else if(!outcome.returnToUnitCombat||state.duelWithdrawal.side!==outcome.side)return false
    return this.recordQaOutcome(pair,outcome)
  }

  recordQaOutcome(pair,outcome){
    if(!this.localDuelEnabled()||this.app.store.pendingConflict!==this.conflict||
      this.runtime!==this.conflict.runtime||this.phase!=='battle'||
      !this.contactPairs().some(p=>p.attackerName===pair.attackerName&&p.defenderName===pair.defenderName))return false
    const current=fieldDuelOutcomePreview(this.contactConflict(),pair,outcome.reason)
    if(!current||JSON.stringify(current)!==JSON.stringify(outcome))return false
    this.qaContactResults=[...this.qaContactResults,Object.freeze({
      ...current,pair:Object.freeze({...pair}),
    })]
    this.discardLocalDuel()
    this.contactIndex=0
    return true
  }

  openContactPreview(){
    if(this.phase!=='battle'||this.window||this.runtime.ordersClosed||this.runtime.carryoverPending||
      !['normal','fast'].includes(this.runtime.speed)||!this.contactPairs().length)return false
    this.contactIndex=0
    this.contactPair=null
    this.contactFormation=null
    this.closeSquads=null
    this.closeDefenseDraft=null
    this.duelChallenge=null
    this.duelPrep=null
    this.window='contact'
    this.app.audio.confirm()
    return true
  }

  updateContactPreview(button){
    const pairs=this.contactPairs()
    if(!pairs.length||this.runtime.ordersClosed||this.runtime.carryoverPending){
      this.window=null;this.contactPair=null;this.contactFormation=null;this.closeSquads=null;this.closeDefenseDraft=null;this.closeTargetDraft=null;this.duelChallenge=null;this.duelPrep=null
      return
    }
    if(this.duelChallenge){
      const active=pairs.some(pair=>pair.attackerName===this.duelChallenge.pair.attackerName&&
        pair.defenderName===this.duelChallenge.pair.defenderName)
      if(!active||this.duelChallenge.speed!==this.runtime.speed){
        this.duelChallenge=null;this.duelPrep=null;return
      }
      if(this.duelPrep)this.updateDuelPreparation(button,this.duelChallenge.pair)
      else this.updateDuelChallenge(button)
      return
    }
    if(this.contactFormation){
      const active=pairs.some(pair=>pair.attackerName===this.contactPair?.attackerName&&
        pair.defenderName===this.contactPair?.defenderName)
      if(!active||this.contactFormation.speed!==this.runtime.speed){
        this.contactFormation=null;this.contactPair=null;this.closeSquads=null;this.closeDefenseDraft=null;this.closeTargetDraft=null;this.duelPrep=null;return
      }
      if(this.closeSquads){
        this.updateCloseSquads(button)
        return
      }
      if(this.closeDefenseDraft){
        this.updateCloseDefenseDraft(button)
        return
      }
      if(this.contactFormation.phase==='confirmed'){
        if(button==='A'){
          this.closeDefenseDraft={index:0,row:{officerName:this.contactPair.defenderName,
            infantry:0,cavalry:0,archers:0}}
          this.app.audio.confirm()
          return
        }
        if(button==='C'){this.beginCloseSquadRehearsal();return}
      }
      if(button==='B'){
        if(this.contactFormation.phase==='confirmed'){
          this.contactFormation=transitionCloseFormationPreview(this.contactFormation,'B')
        }else{
          this.contactFormation=null;this.contactPair=null
        }
        this.app.audio.cancel();return
      }
      const next=transitionCloseFormationPreview(this.contactFormation,button)
      if(next!==this.contactFormation){
        this.contactFormation=next
        if(button==='C')this.app.audio.confirm()
        else this.app.audio.move()
      }
      return
    }
    this.contactIndex=clamp(this.contactIndex,0,pairs.length-1)
    if(button==='B'){this.window=null;this.app.audio.cancel();return}
    if(button==='UP'||button==='DOWN'){
      this.contactIndex=(this.contactIndex+pairs.length+(button==='UP'?-1:1))%pairs.length
      this.app.audio.move();return
    }
    if(button==='A'&&['normal','fast'].includes(this.runtime.speed)){
      this.duelChallenge={pair:{...pairs[this.contactIndex]},speed:this.runtime.speed,phase:'challenger',challenger:'attacker',accept:false}
      this.app.audio.confirm();return
    }
    if(button==='C'&&['normal','fast'].includes(this.runtime.speed)){
      this.contactPair=pairs[this.contactIndex]
      this.contactFormation=transitionCloseFormationPreview({
        ...initialCloseFormationPreview(),speed:this.runtime.speed,
      },'C')
      this.app.audio.confirm()
    }
  }

  // Manual pp. 26–27, 35: a challenge can be accepted or refused before
  // unit combat. Both roles are explicitly rehearsed; no AI decision is inferred.
  updateDuelChallenge(button){
    const draft=this.duelChallenge
    if(draft.qaOutcome){
      this.updateChallengeQaOutcome(button,draft)
      return
    }
    if(button==='B'){
      if(draft.phase==='response')this.duelChallenge={...draft,phase:'challenger',accept:false}
      else this.duelChallenge=null
      this.app.audio.cancel();return
    }
    if(['LEFT','RIGHT','UP','DOWN'].includes(button)){
      this.duelChallenge=draft.phase==='challenger'
        ?{...draft,challenger:draft.challenger==='attacker'?'defender':'attacker'}
        :{...draft,accept:!draft.accept}
      this.app.audio.move();return
    }
    if(button!=='C')return
    if(draft.phase==='challenger'){
      this.duelChallenge={...draft,phase:'response',accept:false}
      this.app.audio.confirm();return
    }
    if(!draft.accept){
      this.contactPair=draft.pair
      this.contactFormation=transitionCloseFormationPreview({
        ...initialCloseFormationPreview(),speed:draft.speed,
      },'C')
      this.duelChallenge=null
      this.app.audio.confirm();return
    }
    if(this.localDuelEnabled()){
      if(!this.beginChallengeDuel(draft))this.app.audio.alert()
      return
    }
    const review=fieldDuelPreparation(this.conflict,this.app.store,draft.pair)
    if(!review){this.app.audio.alert();return}
    this.duelPrep=initialDuelPreparationPreview(review)
    this.app.audio.confirm()
  }

  drawDuelChallenge(){
    const r=this.app.r,draft=this.duelChallenge
    r.panel(20,26,280,166,'#050505','#9b6514')
    r.text('一騎討挑戰・工程演練',160,36,10,'#efd27d','center')
    const a=draft.pair.attackerName,b=draft.pair.defenderName
    r.text(a+' ／ '+b,160,57,9,COLORS.cyan,'center')
    if(draft.qaOutcome){
      const outcome=draft.qaOutcome,exit=draft.qaExit
      r.text('QA '+outcome.officerName+'・'+outcome.label,160,82,8,COLORS.cyan,'center')
      r.text(outcome.armyOutcome?'假設總大將・全軍結果':'僅記錄該將・不推定其他命運',160,102,7,'#ddd0ad','center')
      if(exit){
        r.text(exit.retreatComplete?'退卻完成':'退卻步數 '+exit.ticks,160,124,8,'#efd27d','center')
        r.text(exit.retreatComplete?'B 確認戰果':'START 退卻一步　B 放棄演練',160,155,7,'#a99d82','center')
      }else r.text('B 確認戰果',160,155,7,'#a99d82','center')
      r.text('僅 QA・不變更戰略狀態',160,177,6,'#a99d82','center')
      return
    }
    if(draft.phase==='challenger'){
      r.text('選擇提出挑戰的一方',160,79,8,'#ddd0ad','center')
      r.text((draft.challenger==='attacker'?'▶ ':'　')+'我方 '+a,85,98,8,draft.challenger==='attacker'?COLORS.cyan:'#ddd0ad')
      r.text((draft.challenger==='defender'?'▶ ':'　')+'敵方 '+b,85,115,8,draft.challenger==='defender'?COLORS.cyan:'#ddd0ad')
    }else{
      r.text((draft.challenger==='attacker'?a:b)+' 提出挑戰',160,79,8,'#ddd0ad','center')
      r.text((draft.accept?'　':'▶ ')+'拒絕・部隊戰',75,103,8,draft.accept?'#ddd0ad':COLORS.cyan)
      r.text((draft.accept?'▶ ':'　')+'接受・一騎討',75,121,8,draft.accept?COLORS.cyan:'#ddd0ad')
    }
    r.text('方向鍵選擇　C 確認　B 返回',160,155,7,'#a99d82','center')
    r.text(this.localDuelEnabled()?'接受後啟動 QA 單挑・不保存':'雙方回應由玩家演練・不啟動真實戰鬥',160,177,6,'#a99d82','center')
  }

  beginCloseSquadRehearsal(defenderPlan=null){
    const preview=initialCloseSquadPreview(this.conflict,this.runtime.formationPlan,this.contactPair,defenderPlan)
    if(!preview){
      this.message='缺少已確認的小隊編成資料，不能建立小隊命令預覽。'
      this.app.audio.alert()
      return
    }
    this.closeSquads=preview
    this.closeTargetDraft=null
    this.closeDefenseDraft=null
    this.duelPrep=null
    this.closeActorIndex=0;this.closeOrderIndex=0
    this.app.audio.confirm()
  }

  updateCloseDefenseDraft(button){
    const draft=this.closeDefenseDraft
    if(button==='B'){this.closeDefenseDraft=null;this.app.audio.cancel();return}
    if(button==='C'){this.beginCloseSquadRehearsal(draft.row);return}
    if(button==='UP'||button==='DOWN'){
      draft.index=(draft.index+BATTLE_SQUAD_TYPES.length+(button==='UP'?-1:1))%BATTLE_SQUAD_TYPES.length
      this.app.audio.move();return
    }
    if(button==='LEFT'||button==='RIGHT'){
      const id=BATTLE_SQUAD_TYPES[draft.index].id
      const count=draft.row[id]+(button==='LEFT'?-1:1)
      const total=formationRowSquads(draft.row)+(button==='LEFT'?-1:1)
      if(count<0||total>MAX_SQUADS_PER_UNIT){this.app.audio.alert();return}
      draft.row[id]=count
      this.app.audio.move()
    }
  }

  drawCloseDefenseDraft(){
    const r=this.app.r,draft=this.closeDefenseDraft
    r.panel(20,26,280,166,'#050505','#9b6514')
    r.text('敵方小隊・自訂演練',160,36,10,'#efd27d','center')
    r.text(draft.row.officerName+'　原版編成未知',160,54,8,COLORS.cyan,'center')
    BATTLE_SQUAD_TYPES.forEach((type,i)=>{
      r.text((i===draft.index?'▶ ':'　')+type.label+'　'+draft.row[type.id],90,75+i*18,8,
        i===draft.index?COLORS.cyan:'#ddd0ad')
    })
    r.text('合計 '+formationRowSquads(draft.row)+'/'+MAX_SQUADS_PER_UNIT,160,133,8,'#ddd0ad','center')
    r.text('↑↓ 選兵種　←→ 數量　C 確認演練',160,155,7,'#a99d82','center')
    r.text('B 取消・不改寫存檔或實際兵力',160,177,6.5,'#a99d82','center')
  }

  // Only the dedicated throwaway QA route may run the uncalibrated duel.
  // The nested scene receives a detached conflict and no save interface.
  localDuelEnabled(){
    return this.app.qa==='field-battle-duel'&&this.conflict?.qaFixture===true
  }

  validLocalDuel(session){
    return this.localDuelEnabled()&&this.app.store.pendingConflict===this.conflict&&
      this.runtime===this.conflict.runtime&&this.window==='contact'&&
      this.phase==='battle'&&this.runtime.phase==='battle'&&!this.runtime.ordersClosed&&!this.runtime.carryoverPending&&
      (session.challenge
        ?this.duelChallenge===session.challenge&&session.challenge.speed===this.runtime.speed
        :this.closeSquads===session.frozen&&this.contactFormation?.speed===this.runtime.speed)&&
      this.contactPairs().some(pair=>pair.attackerName===session.pair.attackerName&&pair.defenderName===session.pair.defenderName)&&
      !!fieldDuelOutcomePreview(this.contactConflict(),session.pair,'retreat')
  }

  discardLocalDuel(){
    this.localDuel=null
    this.closeSquads=null;this.contactPair=null;this.contactFormation=null
    this.closeTargetDraft=null;this.closeDefenseDraft=null;this.duelPrep=null;this.duelChallenge=null
    this.window=null
  }

  beginLocalDuel(){
    const frozen=this.closeSquads,pair=frozen?.duelContact
    if(!this.localDuelEnabled()||this.localDuel||!pair||
      pair.attackerName!==this.contactPair?.attackerName||pair.defenderName!==this.contactPair?.defenderName||
      frozen.withdrawalDraft||Number.isInteger(frozen.outcomeReviewIndex))return false
    return this.launchLocalDuel({frozen,pair:{...pair},scene:null})
  }

  beginChallengeDuel(draft){
    if(!this.localDuelEnabled()||this.localDuel||this.duelChallenge!==draft||
      draft.phase!=='response'||!draft.accept||draft.qaOutcome)return false
    // A challenge happens before formation choice. Use the already confirmed
    // squad counts solely for an isolated withdrawal rehearsal, not MD geometry.
    const frozen=initialCloseSquadPreview(this.conflict,this.runtime.formationPlan,draft.pair)
    if(!frozen)return false
    return this.launchLocalDuel({frozen,pair:{...draft.pair},challenge:draft,scene:null})
  }

  launchLocalDuel(session){
    if(!this.validLocalDuel(session))return false
    const pair=session.pair
    const proxy={r:this.app.r,assets:this.app.assets,audio:this.app.audio,
      toggleHd:()=>this.app.toggleHd(),
      store:{pendingConflict:{qaFixture:true,qaFieldPair:{...pair},attacker:this.conflict.attacker,defender:this.conflict.defender}},
      go:()=>this.finishLocalDuel(session)}
    session.scene=new DuelScene(proxy)
    this.localDuel=session
    this.app.audio.confirm()
    return true
  }

  finishLocalDuel(session){
    if(this.localDuel!==session)return
    if(!this.validLocalDuel(session)){this.discardLocalDuel();return}
    this.localDuel=null
    const reason=session.scene.resultReason
    if(!reason)return // B during weapon selection: restore the frozen contact.
    const outcome=fieldDuelOutcomePreview(this.contactConflict(),session.pair,reason)
    if(!outcome)return
    if(session.challenge){
      const exit=outcome.returnToUnitCombat
        ?resumeCloseSquadAfterDuelWithdrawal(session.frozen,session.pair,outcome.side,true):null
      if(exit===session.frozen)return
      this.duelChallenge={...session.challenge,qaOutcome:outcome,qaExit:exit}
      return
    }
    if(outcome.returnToUnitCombat){
      const next=resumeCloseSquadAfterDuelWithdrawal(session.frozen,session.pair,outcome.side)
      if(next!==session.frozen){
        this.closeSquads={...next,qaDuelReason:reason}
        this.closeTargetDraft=null
        this.closeOrderIndex=CLOSE_SQUAD_ORDERS.findIndex(o=>o.id==='retreat')
        return
      }
    }
    // Show actual results before a separate local QA acknowledgement.
    // Persuasion never resolves ownership or widens to an army outcome.
    this.closeSquads={...session.frozen,qaDuelReason:reason,
      outcomeReviewIndex:FIELD_DUEL_OUTCOME_REASONS.indexOf(reason)}
  }

  updateChallengeQaOutcome(button,draft){
    if(!this.localDuelEnabled()||this.app.store.pendingConflict!==this.conflict||
      this.runtime!==this.conflict.runtime||this.phase!=='battle'){
      this.discardLocalDuel();return
    }
    const current=fieldDuelOutcomePreview(this.contactConflict(),draft.pair,draft.qaOutcome.reason)
    if(!current||JSON.stringify(current)!==JSON.stringify(draft.qaOutcome)){
      this.discardLocalDuel();return
    }
    if(button==='START'&&draft.qaExit&&!draft.qaExit.retreatComplete){
      this.duelChallenge={...draft,qaExit:advanceCloseSquadPreview(draft.qaExit)}
      this.app.audio.confirm();return
    }
    if(button==='B'){
      if(!draft.qaExit||draft.qaExit.retreatComplete){
        if(!this.recordQaOutcome(draft.pair,current))this.discardLocalDuel()
      }else{
        this.duelChallenge=null
      }
      this.app.audio.cancel()
    }
  }

  updateCloseSquads(button){
    const state=this.closeSquads
    if(state.qaDuelTerminal){
      if(button==='B'){
        if(!this.completeQaContact(state)){this.closeSquads=null;this.closeTargetDraft=null;this.duelPrep=null}
        this.app.audio.cancel()
      }
      return
    }
    if(state.duelContact&&this.duelPrep){
      this.updateDuelPreparation(button)
      return
    }
    if(state.duelContact&&Number.isInteger(state.outcomeReviewIndex)){
      if(button==='B'){
        const outcome=state.qaDuelReason&&this.localDuelEnabled()
          ?fieldDuelOutcomePreview(this.contactConflict(),state.duelContact,state.qaDuelReason):null
        const terminal=outcome?acknowledgeCloseDuelQaTerminal(state,state.duelContact,outcome.reason,outcome.role):state
        const {outcomeReviewIndex,qaDuelReason,...rest}=state
        this.closeSquads=terminal===state?rest:terminal
        this.app.audio.cancel()
      }else if(!state.qaDuelReason&&['LEFT','RIGHT','UP','DOWN'].includes(button)){
        const count=FIELD_DUEL_OUTCOME_REASONS.length
        const index=(state.outcomeReviewIndex+count+(['LEFT','UP'].includes(button)?-1:1))%count
        this.closeSquads={...state,outcomeReviewIndex:index}
        this.app.audio.move()
      }
      return
    }
    if(state.duelContact&&state.withdrawalDraft){
      if(button==='B'){
        this.closeSquads={...state,withdrawalDraft:false,withdrawalSide:null}
        this.app.audio.cancel()
      }else if(button==='LEFT'||button==='RIGHT'){
        this.closeSquads={...state,withdrawalSide:state.withdrawalSide==='defender'?'attacker':'defender'}
        this.app.audio.move()
      }else if(button==='C'){
        const next=resumeCloseSquadAfterDuelWithdrawal(state,this.contactPair,state.withdrawalSide??'attacker')
        if(next===state){this.app.audio.alert();return}
        this.closeSquads=next
        this.closeTargetDraft=null
        this.closeOrderIndex=CLOSE_SQUAD_ORDERS.findIndex(o=>o.id==='retreat')
        this.app.audio.confirm()
      }
      return
    }
    if(this.closeTargetDraft&&!state.duelContact){this.updateCloseTargetDraft(button);return}
    if(button==='B'){
      if(!this.completeQaContact(state)){this.closeSquads=null;this.closeTargetDraft=null;this.closeDefenseDraft=null;this.duelPrep=null}
      this.app.audio.cancel();return
    }
    if(state.retreatComplete)return
    if(state.duelContact){
      if(button==='START'&&this.localDuelEnabled()){this.beginLocalDuel();return}
      if(button==='UP'||button==='DOWN'){
        this.closeSquads={...state,outcomeReviewIndex:button==='UP'?FIELD_DUEL_OUTCOME_REASONS.length-1:0}
        this.app.audio.confirm()
        return
      }
      if(button==='A'){
        this.closeSquads={...state,withdrawalDraft:true,withdrawalSide:'attacker'}
        this.app.audio.confirm()
        return
      }
      if(button==='C'){
        const review=fieldDuelPreparation(this.conflict,this.app.store,state.duelContact)
        if(!review){this.app.audio.alert();return}
        this.duelPrep=initialDuelPreparationPreview(review)
        this.app.audio.confirm()
      }
      return
    }
    if(state.duelWithdrawal){
      if(button==='START'){
        this.closeSquads=advanceCloseSquadPreview(state)
        this.app.audio.confirm()
      }
      return
    }
    if(button==='A'){
      this.closeSquads=setCloseEnemyOrder(state,state.enemyOrder==='approach'?'hold':'approach')
      this.app.audio.move();return
    }
    if(button==='UP'||button==='DOWN'){
      this.closeActorIndex=(this.closeActorIndex+state.actors.length+(button==='UP'?-1:1))%state.actors.length
      this.closeOrderIndex=CLOSE_SQUAD_ORDERS.findIndex(o=>o.id===state.actors[this.closeActorIndex].order)
      this.app.audio.move();return
    }
    if(button==='LEFT'||button==='RIGHT'){
      this.closeOrderIndex=(this.closeOrderIndex+CLOSE_SQUAD_ORDERS.length+(button==='LEFT'?-1:1))%CLOSE_SQUAD_ORDERS.length
      this.app.audio.move();return
    }
    if(button==='C'){
      const actor=state.actors[this.closeActorIndex],order=CLOSE_SQUAD_ORDERS[this.closeOrderIndex].id
      if(actor.exited||(order==='retreat'&&!closeRetreatAvailable(state))){this.app.audio.alert();return}
      if(order==='target'){
        const targets=closeSquadTargets(state)
        this.closeTargetDraft={actorId:actor.id,index:Math.max(0,targets.findIndex(row=>row.id===actor.targetId))}
        this.app.audio.confirm();return
      }
      this.closeSquads=orderCloseSquadPreview(state,actor.id,order)
      this.app.audio.confirm()
    }else if(button==='START'){
      this.closeSquads=advanceCloseSquadPreview(state)
      this.app.audio.confirm()
    }
  }

  updateCloseTargetDraft(button){
    const draft=this.closeTargetDraft,state=this.closeSquads,targets=closeSquadTargets(state)
    if(button==='B'){this.closeTargetDraft=null;this.app.audio.cancel();return}
    if(!targets.length||!state.actors.some(row=>row.id===draft.actorId)){
      this.closeTargetDraft=null;this.app.audio.alert();return
    }
    if(button==='UP'||button==='DOWN'){
      draft.index=(draft.index+targets.length+(button==='UP'?-1:1))%targets.length
      this.app.audio.move();return
    }
    if(button==='C'){
      const next=orderCloseSquadPreview(state,draft.actorId,'target',targets[draft.index]?.id)
      if(next===state){this.closeTargetDraft=null;this.app.audio.alert();return}
      this.closeSquads=next;this.closeTargetDraft=null;this.app.audio.confirm()
    }
  }

  drawCloseTargetDraft(){
    const r=this.app.r,draft=this.closeTargetDraft,state=this.closeSquads,targets=closeSquadTargets(state)
    r.panel(20,20,280,181,'#050505','#9b6514')
    r.text('指定敵隊・工程演練',160,29,10,'#efd27d','center')
    r.text((state.actors.find(row=>row.id===draft.actorId)?.label??'—')+' → 選擇目標',160,45,8,COLORS.cyan,'center')
    const start=Math.max(0,Math.min(targets.length-7,draft.index-3))
    targets.slice(start,start+7).forEach((row,i)=>{
      const active=start+i===draft.index
      r.text((active?'▶ ':'　')+row.label+(row.type==='officer'?'（敵將）':'')+'　'+row.x+','+row.y,40,61+i*15,8,active?COLORS.cyan:'#ddd0ad')
    })
    r.text('↑↓ 選擇　C 確認　B 取消',160,177,7,'#a99d82','center')
    r.text('僅接近所選目標・不計傷亡',160,190,6,'#a99d82','center')
  }

  updateDuelPreparation(button,pair=this.closeSquads?.duelContact){
    const current=fieldDuelPreparation(this.conflict,this.app.store,pair)
    const result=transitionDuelPreparationPreview(this.duelPrep,current,button)
    this.duelPrep=result.state
    if(result.status==='stale'){
      this.message='一騎討武器資料已變更，請重新查看。'
      this.app.audio.alert()
    }else if(result.status==='cancelled'||(result.status==='updated'&&button==='B')){
      this.app.audio.cancel()
    }else if(result.status==='blocked'){
      this.app.audio.alert()
    }else if(result.status==='updated'){
      if(button==='C')this.app.audio.confirm()
      else this.app.audio.move()
    }
  }

  drawDuelPreparation(){
    const r=this.app.r,{review,index,selected,phase,modeIndex,mode,enemyIndex,enemySelected}=this.duelPrep
    const options=review.attacker.weapons
    r.panel(20,20,280,181,'#050505','#9b6514')
    r.text(phase==='weapon'?'一騎討・武器選擇預覽':phase==='enemy-weapon'?'一騎討・敵將武器演練':'一騎討・操作方式預覽',160,29,10,'#efd27d','center')
    r.text(review.attacker.name+' ／ '+review.defender.name,160,44,8,COLORS.cyan,'center')
    const enemy=review.defender.weapons
    r.text('敵將武器：'+(enemy===null?'未知':enemy.length+' 項已記錄'),160,59,7,'#ddd0ad','center')
    if(phase==='weapon'){
      if(!options?.length){
        r.text(options===null?'我方武器資料未知':'我方已記錄武器為空',160,99,9,'#ddd0ad','center')
      }else{
        const start=Math.max(0,Math.min(options.length-5,index-2))
        options.slice(start,start+5).forEach((label,i)=>{
          const active=start+i===index
          r.text((active?'▶ ':'　')+label,40,75+i*13,8,active?COLORS.cyan:'#ddd0ad')
        })
        r.text('↑↓ 選擇　C 決定武器',160,146,7,COLORS.cyan,'center')
      }
      r.text('武器效果及雙方體力尚未校準',160,165,7,'#a99d82','center')
      r.text('B 返回接觸・不改寫存檔',160,184,6.5,'#a99d82','center')
    }else if(phase==='enemy-weapon'){
      const start=Math.max(0,Math.min(enemy.length-5,enemyIndex-2))
      enemy.slice(start,start+5).forEach((label,i)=>{
        const active=start+i===enemyIndex
        r.text((active?'▶ ':'　')+label,40,75+i*13,8,active?COLORS.cyan:'#ddd0ad')
      })
      r.text('↑↓ 選擇　C 確認假設武器',160,146,7,COLORS.cyan,'center')
      r.text('非敵將 AI 決策・不改寫存檔',160,165,7,'#a99d82','center')
      r.text('B 取消選擇',160,184,6.5,'#a99d82','center')
    }else if(phase==='mode'){
      r.text('武器：'+selected,160,77,8,'#ddd0ad','center')
      DUEL_MODES.forEach((item,i)=>r.text((i===modeIndex?'▶ ':'　')+item.label,160,101+i*19,9,
        i===modeIndex?COLORS.cyan:'#ddd0ad','center'))
      r.text('方向鍵選擇　C 確認預覽',160,157,7,COLORS.cyan,'center')
      r.text('B 返回武器・不開始戰鬥',160,184,6.5,'#a99d82','center')
    }else{
      const label=DUEL_MODES.find(item=>item.id===mode)?.label??'—'
      r.text('武器：'+selected+'　操作：'+label,160,77,8,COLORS.cyan,'center')
      const blockers=duelPreparationBlockers(review)
      const labels={
        'enemy-inventory-unknown':'敵將武器資料未知',
        'enemy-inventory-empty':'敵將已記錄武器為空',
        'enemy-weapon-selection-unverified':'敵將武器選擇規則未校準',
        'weapon-strength-weight-unverified':'武器強度／重量未校準',
        'officer-stamina-unverified':'武將體力未校準',
        'duel-effects-unverified':'一騎討效果及戰果未校準',
      }
      r.text('敵將假設武器：'+(enemySelected??'未選擇'),160,90,7,'#ddd0ad','center')
      blockers.forEach((id,i)=>r.text(labels[id],160,104+i*12,7,'#ddd0ad','center'))
      if(enemy?.length)r.text('A 選擇敵將假設武器',160,165,7,COLORS.cyan,'center')
      r.text('尚不能開始戰鬥　B 返回操作方式',160,184,6.5,'#a99d82','center')
    }
  }

  drawDuelOutcomeReview(){
    const r=this.app.r,state=this.closeSquads
    const outcome=fieldDuelOutcomePreview(this.contactConflict(),state.duelContact,
      FIELD_DUEL_OUTCOME_REASONS[state.outcomeReviewIndex])
    r.panel(20,20,280,181,'#050505','#9b6514')
    r.text(state.qaDuelReason?'一騎討戰果・QA 模擬':'一騎討戰果・假設演練',160,30,10,'#efd27d','center')
    r.text(state.duelContact.attackerName+' ／ '+state.duelContact.defenderName,160,48,8,COLORS.cyan,'center')
    if(outcome){
      const role=outcome.role==='army-commander'?'總大將':outcome.role==='unit-commander'?'部隊大將':'身份未知'
      const side=outcome.side==='attacker'?'我方':'敵方'
      r.text(side+' '+outcome.officerName+'・'+role,160,67,8,COLORS.cyan,'center')
      r.text(outcome.label,160,85,8,'#efd27d','center')
      r.text('部隊：'+(outcome.unitOutcome==='defeated'?'戰敗':outcome.unitOutcome==='retreating'?'退卻':'未判定'),160,103,8,'#ddd0ad','center')
      r.text('全軍：'+(outcome.armyOutcome==='defeated'?'戰敗':outcome.armyOutcome==='officers-captured'?'武將被俘':outcome.role===null?'身份未明・不推定':'不推定'),160,120,8,'#ddd0ad','center')
      r.text('士氣：'+(outcome.moraleEffect==='decrease'?'下降・數值未知':'未判定'),160,137,8,'#ddd0ad','center')
    }else r.text('接戰資料已失效',160,100,9,'#ddd0ad','center')
    r.text(state.qaDuelReason?'QA 實際模擬結果　B 確認':'方向鍵切換假設結果　B 返回',160,163,7,COLORS.cyan,'center')
    r.text('唯讀・不執行傷亡、俘虜或戰役結算',160,184,6.5,'#a99d82','center')
  }

  drawCloseSquads(){
    if(this.duelPrep){this.drawDuelPreparation();return}
    if(this.closeSquads.duelContact&&Number.isInteger(this.closeSquads.outcomeReviewIndex)){
      this.drawDuelOutcomeReview();return
    }
    if(this.closeTargetDraft&&!this.closeSquads.duelContact){this.drawCloseTargetDraft();return}
    const r=this.app.r,state=this.closeSquads
    r.panel(20,20,280,181,'#050505','#9b6514')
    r.text('小隊命令・工程演練',160,29,10,'#efd27d','center')
    r.text(this.contactPair.attackerName+' ／ '+this.contactPair.defenderName+'　步 '+state.ticks,160,44,7,COLORS.cyan,'center')
    r.strokeRect(31,58,119,78,'#514829',1)
    for(const actor of state.actors){
      if(actor.exited||actor.unavailable)continue
      const x=35+actor.x*5.4,y=62+actor.y*5.5
      const selected=actor===state.actors[this.closeActorIndex]
      r.fillRect(x-2,y-2,5,5,selected?COLORS.cyan:'#ddd0ad')
    }
    for(const squad of state.enemySquads??[]){
      if(squad.exited)continue
      const x=35+squad.x*5.4,y=62+squad.y*5.5
      r.strokeRect(x-2,y-2,5,5,'#b75f52',1)
    }
    if(!state.enemy.exited&&!state.enemy.unavailable)r.fillRect(35+state.enemy.x*5.4-2,62+state.enemy.y*5.5-2,5,5,'#b75f52')
    const start=Math.max(0,Math.min(state.actors.length-5,this.closeActorIndex-2))
    state.actors.slice(start,start+5).forEach((actor,i)=>{
      const active=start+i===this.closeActorIndex
      const label=actor.unavailable==='death'?'陣亡':actor.unavailable==='captured'?'被俘':actor.exited?'已離場':CLOSE_SQUAD_ORDERS.find(o=>o.id===actor.order).label
      r.text((active?'▶ ':'　')+actor.label+' '+label,157,59+i*14,7,active?COLORS.cyan:'#ddd0ad')
    })
    if(state.qaDuelTerminal){
      const outcome=state.qaDuelTerminal
      r.text('QA '+outcome.officerName+'・'+(outcome.officerFate==='death'?'陣亡':outcome.officerFate==='edition-dependent'?'說得成功':'被俘'),160,146,9,COLORS.cyan,'center')
      r.text(outcome.armyOutcome==='defeated'?'全軍戰敗・假設身份':outcome.armyOutcome==='officers-captured'?'全軍武將被俘・假設身份':outcome.unitOutcome==='defeated'?'部隊戰敗':'部隊結果未校準',160,161,8,'#efd27d','center')
      r.text(outcome.officerFate==='edition-dependent'?'歸屬未知・僅停止該將 QA 接戰':'其餘小隊去向未知・不改寫存檔',160,174,7,'#a99d82','center')
      r.text('B 返回接戰準備',160,188,7,'#a99d82','center')
      return
    }
    if(state.retreatComplete){
      r.text((state.duelWithdrawal?.side==='defender'?'敵將':'我將')+'已離場・部隊退卻演練完成',160,146,9,COLORS.cyan,'center')
      r.text('不計士氣、兵力或戰役結果',160,164,7,'#a99d82','center')
      r.text('B 返回接戰準備',160,188,7,'#a99d82','center')
      return
    }
    if(state.duelContact&&state.withdrawalDraft){
      r.text('假設'+(state.withdrawalSide==='defender'?'敵將':'我將')+'單挑退卻？',160,146,9,COLORS.cyan,'center')
      r.text('返回部隊戰並演練全隊退卻',160,161,8,'#efd27d','center')
      r.text('士氣下降僅為定性規則・不改存檔',160,174,7,'#a99d82','center')
      r.text('←→ 選擇退卻方　C 確認　B 取消',160,188,7,'#a99d82','center')
      return
    }
    if(state.duelContact){
      r.text('武將接觸・一騎討預備',160,146,9,COLORS.cyan,'center')
      r.text(state.duelContact.attackerName+' ／ '+state.duelContact.defenderName,160,161,8,'#efd27d','center')
      r.text(this.localDuelEnabled()?'START QA 單挑　↑↓ 假設戰果':'↑↓ 假設戰果・演練暫停',160,174,7,'#a99d82','center')
      r.text('A 假設退卻　C 武器預覽　B 返回',160,188,6,'#a99d82','center')
      return
    }
    if(state.duelWithdrawal){
      r.text((state.qaDuelReason?'QA 模擬':'假設')+(state.duelWithdrawal.side==='defender'?'敵將':'我將')+'退卻・返回部隊戰',160,146,9,COLORS.cyan,'center')
      r.text('士氣下降・數值未校準',160,161,8,'#efd27d','center')
      r.text('START 退卻一步　B 返回',160,188,7,'#a99d82','center')
      return
    }
    r.text('命令：'+CLOSE_SQUAD_ORDERS[this.closeOrderIndex].label+'　敵將：'+
      (state.enemyOrder==='approach'?'接近':'待機'),160,146,8,COLORS.cyan,'center')
    const selectedActor=state.actors[this.closeActorIndex]
    const target=closeSquadTargets(state).find(row=>row.id===selectedActor.targetId)
    r.text(selectedActor.exited?'已離場・不可再下令':CLOSE_SQUAD_ORDERS[this.closeOrderIndex].id==='retreat'&&!closeRetreatAvailable(state)?'退卻暫不可用・先演練一步':target?'目標：'+target.label+'　C 改令':'↑↓ 選隊　←→ 選令　C 下令',160,161,7,'#a99d82','center')
    r.text('A 敵方行動　START 一步　B 返回',160,174,7,'#a99d82','center')
    r.text('敵隊 '+(state.enemySquads===null?'未知':state.enemySquads.length+' 自訂')+
      '　小隊接觸 '+state.squadContacts.length+'・不計傷亡',160,188,6,'#a99d82','center')
  }

  drawContactPreview(){
    if(this.duelChallenge){
      if(this.duelPrep)this.drawDuelPreparation()
      else this.drawDuelChallenge()
      return
    }
    if(this.closeSquads){this.drawCloseSquads();return}
    if(this.closeDefenseDraft){this.drawCloseDefenseDraft();return}
    const r=this.app.r
    r.panel(20,26,280,166,'#050505','#9b6514')
    r.text('部隊接戰・工程預覽',160,36,10,'#efd27d','center')
    if(!this.contactFormation){
      const pairs=this.contactPairs()
      const index=clamp(this.contactIndex,0,Math.max(0,pairs.length-1))
      const start=Math.max(0,Math.min(pairs.length-6,index-2))
      pairs.slice(start,start+6).forEach((pair,i)=>{
        const active=start+i===index
        r.text((active?'▶ ':'　')+pair.attackerName+' ／ '+pair.defenderName,35,56+i*15,8,active?COLORS.cyan:'#ddd0ad')
      })
      if(!pairs.length)r.text('無接觸部隊',160,90,8,'#ddd0ad','center')
      r.text('↑↓ 選擇　A 挑戰　C 部隊戰　B 返回',160,157,7,'#a99d82','center')
    }else{
      const p=this.contactFormation
      r.text(this.contactPair.attackerName+' ／ '+this.contactPair.defenderName,160,57,9,COLORS.cyan,'center')
      const roleLabel=role=>role==='army-commander'?'總大將':role==='unit-commander'?'部隊大將':'未知'
      const ownRole=fieldDuelRolePreview(this.conflict,'attacker',this.contactPair.attackerName)
      const enemyRole=fieldDuelRolePreview(this.conflict,'defender',this.contactPair.defenderName)
      r.text('身份演練：'+roleLabel(ownRole)+' ／ '+roleLabel(enemyRole),160,68,6,'#a99d82','center')
      if(p.phase==='formation'){
        r.text('決定陣形',160,78,9,'#efd27d','center')
        for(let i=0;i<CLOSE_FORMATION_COUNT;i++){
          r.text(String(i+1),64+i*48,99,13,i===p.index?COLORS.cyan:'#ddd0ad','center')
        }
        r.text('←→ 選擇　C 決定　B 返回',160,157,7,'#a99d82','center')
      }else{
        r.text(p.phase==='blocked'?'快速：不提供陣形選擇':'本次預覽陣形 '+p.selected,160,99,9,'#efd27d','center')
        r.text(p.phase==='confirmed'?'C 小隊命令　A 自訂敵隊　B 返回':'B 返回接觸名冊',160,157,7,'#a99d82','center')
      }
    }
    r.text('暫定接觸／編號・不結算戰果或改寫存檔',160,177,6,'#a99d82','center')
  }

  updateInspection(button){
    if(button==='B'){
      this.window=this.window==='officer-status'?'officer-roster':this.window==='officer-roster'?'status':null
      this.app.audio.cancel()
      return
    }
    const rows=battleOfficerInspectionRows(this.conflict,this.app.store)
    this.inspectionIndex=clamp(this.inspectionIndex,0,Math.max(0,rows.length-1))
    if(this.window==='status'){
      if(button==='C'&&rows.length){
        this.inspectionIndex=0
        this.window='officer-roster'
        this.app.audio.confirm()
      }
      return
    }
    if(!rows.length)return
    if(button==='UP'||button==='DOWN'){
      this.inspectionIndex=(this.inspectionIndex+rows.length+(button==='UP'?-1:1))%rows.length
      this.app.audio.move()
    }else if(button==='C'&&this.window==='officer-roster'){
      this.window='officer-status'
      this.app.audio.confirm()
    }
  }

  drawOfficerInspection(){
    const r=this.app.r
    const rows=battleOfficerInspectionRows(this.conflict,this.app.store)
    const index=clamp(this.inspectionIndex,0,Math.max(0,rows.length-1))
    r.panel(18,20,284,166,'#050505','#9b6514')
    if(this.window==='officer-roster'){
      r.text('參戰武將・名冊預覽',160,30,10,'#efd27d','center')
      const start=Math.max(0,Math.min(rows.length-7,index-3))
      rows.slice(start,start+7).forEach((row,i)=>{
        const active=start+i===index
        r.text((active?'▶ ':'　')+(row.side==='attacker'?'攻方　':'守方　')+row.status.name,34,48+i*15,8,active?COLORS.cyan:'#ddd0ad')
      })
      if(!rows.length)r.text('無已記錄的參戰武將',160,86,8,'#ddd0ad','center')
      r.text('C 查看　B 返回戰力',160,171,6,'#a99d82','center')
      return
    }
    const row=rows[index]
    r.text(row?.status.name??'—',160,30,11,'#efd27d','center')
    OFFICER_STATUS_FIELDS.forEach((field,i)=>{
      const x=30+(i%2)*140,y=49+Math.floor(i/2)*14
      r.text(field.label+'　'+(row?.status[field.id]??'—'),x,y,8,'#ddd0ad')
    })
    r.text('↑↓ 換將　B 返回・戰鬥效果未校準',160,171,6,'#a99d82','center')
  }

  updateFormation(button){
    if(!this.runtime.formationDraft){
      this.runtime.formationDraft=initialFormationDraft(this.conflict,this.runtime.formationPlan)
    }
    const previous=structuredClone(this.conflict.runtime)
    const previousPhase=this.phase
    try{
      if(this.runtime.formationDraft.phase==='review'&&['A','LEFT','RIGHT'].includes(button)){
        cycleFieldCommanderDraft(this.conflict,button==='A'?'attacker':'defender',button==='LEFT'?-1:1)
        this.saveRuntime()
        this.app.audio.move()
        return
      }
      const result=transitionFormationDraft(this.conflict,this.runtime.formationDraft,button)
      if(result.status==='ignored')return
      if(result.status==='limit'){
        this.message='每位武將目前最多只可編列 15 小隊；實際武官級與單隊兵數尚未校準。'
        this.app.audio.alert()
        return
      }
      if(result.status==='back'){
        setFieldBattlePhase(this.conflict,'speed')
      }else if(result.status==='updated'){
        this.conflict.runtime.formationDraft=result.draft
        if(result.draft.phase==='edit')this.conflict.runtime.commanderDraft=null
      }else if(result.status==='committed'){
        const speed=this.runtime.speed??BATTLE_SPEEDS[this.speedIndex]?.id??'normal'
        battlePreparation(this.conflict,speed)
        setFieldBattleSpeed(this.conflict,speed)
        this.conflict.runtime.formationPlan=result.plan
        this.conflict.runtime.commanderPreview=this.conflict.runtime.commanderDraft
        this.conflict.runtime.commanderDraft=null
        this.conflict.runtime.formationDraft=null
        setFieldBattlePhase(this.conflict,'battle')
      }
      this.saveRuntime()
      this.phase=this.runtime.phase
      if(result.status==='committed'){
        this.message='已保存編成預覽。武官級、每小隊兵數與實際分兵尚未校準，不改變兵力或戰場小隊。'
      }
      if(result.status==='back'||button==='B')this.app.audio.cancel()
      else this.app.audio.confirm()
    }catch(error){
      this.conflict.runtime=previous
      this.runtime=ensureFieldBattleRuntime(this.conflict)
      this.phase=previousPhase
      this.message='編成未保存：'+(error instanceof Error?error.message:'存儲不可用')
      this.app.audio.alert()
    }
  }

  beginMoveDraft(){
    const previous=structuredClone(this.conflict.runtime)
    try{
      this.conflict.runtime.moveDraft=initialFieldMoveDraft(this.conflict)
      this.window='move-officer'
      this.saveRuntime()
      this.app.audio.confirm()
    }catch(error){
      this.conflict.runtime=previous
      this.runtime=ensureFieldBattleRuntime(this.conflict)
      this.window='command'
      this.message=error instanceof Error?error.message:'部隊移動準備失敗。'
      this.app.audio.alert()
    }
  }

  updateMoveDraft(b){
    if(!this.runtime.moveDraft){
      this.window='command'
      return
    }
    const prior=structuredClone(this.conflict.runtime)
    const previousWindow=this.window
    try{
      const result=transitionFieldMoveDraft(this.conflict,this.runtime.moveDraft,b)
      if(result.status==='ignored')return
      if(result.status==='cancelled'){
        this.conflict.runtime.moveDraft=null
        this.window='command'
      }else if(result.status==='updated'){
        this.conflict.runtime.moveDraft=result.draft
        this.window=result.draft.phase==='officer'?'move-officer':'move-destination'
      }else if(result.status==='committed'){
        setFieldBattleOrder(this.conflict,result.order)
        this.window=null
        const move=result.order.move
        this.message=`${move.officerName}：已記錄目標 (${move.target.x},${move.target.y})。`+
          (this.conflict.runtime.tacticalPreview?'換日時暫定移動一格；敵接觸時停下，不結算傷亡。':'名冊不完整，僅記錄意向。')
      }
      this.saveRuntime()
      if(result.status==='cancelled'||b==='B')this.app.audio.cancel()
      else this.app.audio.confirm()
    }catch(error){
      this.conflict.runtime=prior
      this.runtime=ensureFieldBattleRuntime(this.conflict)
      this.window=previousWindow
      this.message=error instanceof Error?error.message:'移動命令未保存。'
      this.app.audio.alert()
    }
  }

  executeCommand(){
    const command=FIELD_BATTLE_COMMANDS[this.commandIndex]
    if(!command)return
    const context=this.commandContext()
    if(command.id==='move'){
      if(!fieldBattleCommandAvailable('move',context)){
        this.message='本戰鬥日的命令已結束。'
        this.app.audio.alert()
        return
      }
      this.beginMoveDraft()
      return
    }
    if(command.id==='strategy'){
      if(!fieldBattleCommandAvailable(command.id,context)){
        this.message='計略只在敵軍位於執行部隊兩日移動範圍內時可選；目前戰場距離尚未校準。'
        this.app.audio.alert()
        return
      }
      this.window='strategy'
      this.tacticIndex=0
      this.app.audio.confirm()
      return
    }
    const order=fieldBattleOrder(command.id,context)
    if(!order){
      if(command.id==='siege')this.message='攻城只在部隊接觸敵城時可選。'
      else if(command.id==='retreat')this.message='退卻的精確可用時機仍待實機量測。'
      else this.message='此命令目前條件未滿足。'
      this.app.audio.alert()
      return
    }
    const ambush=order.commandId==='wait'
      ?fieldBattleAmbushState({
        commandId:'wait',
        ownTerrain:this.conflict.ownTerrain??null,
        troops:this.conflict.attackerTroops,
      }):null
    const applied=this.persistBattleMutation(()=>{
      setFieldBattleOrder(this.conflict,order)
      if(ambush)setFieldBattleAmbush(this.conflict,ambush.active)
    })
    if(!applied.ok)return
    this.window=null
    if(order.commandId==='siege'){
      this.message='攻城命令已受理；城防下降與進入城內部隊戰的機率公式尚未校準。'
    }else if(order.commandId==='retreat'){
      this.message='退卻命令已受理；退卻路徑與完成判定尚未校準。'
    }else if(order.commandId==='wait'){
      this.message=ambush.active
        ?'待機命令已受理；符合森林且兵力5000以下條件，部隊進入伏兵狀態。伏兵戰鬥效果仍待校準。'
        :'待機命令已受理；目前不符合已確認的伏兵條件。'
    }else if(order.commandId==='end'){
      this.message='本戰鬥日命令已結束；按 START 手動進入下一日（工程控制，非原版計時）。'
    }
    this.app.audio.confirm()
  }

  executeTactic(){
    const tactic=FIELD_BATTLE_TACTICS[this.tacticIndex]
    if(!tactic)return
    const order=fieldBattleTacticOrder(tactic.id,this.tacticContext())
    if(!order){
      this.message=tactic.id==='chain'
        ?'連環只可對河中的敵部隊使用。'
        :tactic.id==='rockfall'
          ?'落石需要自軍在山上、敵軍在平地。'
          :tactic.id==='immobilize'
            ?'止足對山地或森林中的敵軍有效。'
            :'目前尚未滿足此計略的已知條件。'
      this.app.audio.alert()
      return
    }
    const applied=this.persistBattleMutation(()=>setFieldBattleOrder(this.conflict,order))
    if(!applied.ok)return
    this.window=null
    this.message=`${tactic.label}命令已受理；成功率、士氣與兵力變化公式尚未校準，本次不修改數值。`
    this.app.audio.confirm()
  }

  draw(){
    if(this.localDuel){this.localDuel.scene.draw();return}
    const r=this.app.r
    const af=FACTION_BY_ID[this.conflict?.attacker]
    const df=FACTION_BY_ID[this.conflict?.defender]
    r.clear('#6f603f')
    if(this.phase!=='battle'){
      r.fillRect(0,0,320,28,'#101010')
      r.text(`部隊戰　第${this.runtime.day}日`,160,7,12,'#efd27d','center','top',SERIF,'700')
      r.text(`${af?.label??''} ${this.conflict?.attackerTroops??0}`,12,18,6.5,af?.color??'#fff')
      r.text(`${df?.label??''} ${this.conflict?.defenderTroops??0}`,308,18,6.5,df?.color??'#fff','right')
    }

    if(this.phase==='speed'){
      r.panel(86,62,148,92,'#050505','#9b6514')
      r.text('戰鬥速度',160,73,10,'#efd27d','center','top',SERIF,'700')
      BATTLE_SPEEDS.forEach((option,index)=>r.text(`${index===this.speedIndex?'▶':'　'}${option.label}`,160,99+index*18,8,index===this.speedIndex?COLORS.cyan:'#ddd0ad','center'))
      r.text('C 決定',160,139,6,'#8e846f','center')
      if(this.pauseConfirm)this.drawPauseConfirm()
      return
    }

    if(this.phase==='formation'){
      const draft=this.runtime.formationDraft
      r.panel(35,37,250,152,'#050505','#9b6514')
      r.text('小隊編成・工程預覽',160,46,10,'#efd27d','center','top',SERIF,'700')
      r.text(`每武將最多 ${MAX_SQUADS_PER_UNIT} 小隊・非實際分兵`,160,65,6.6,COLORS.cyan,'center')
      if(draft?.phase==='review'){
        r.text('編成核對',160,84,9,COLORS.cyan,'center')
        const totals=draft.rows.map((row)=>`${row.officerName}：${formationRowSquads(row)}`)
        r.wrapText(totals.join('　')||'沒有具名武將，將保留零小隊預覽',160,104,219,12,7,'#e5d4ac','center')
        const commander=this.runtime.commanderDraft
        r.text('總大將演練（非原版身份）',160,132,7,COLORS.cyan,'center')
        r.text('攻 '+(commander?.attackerName??'未知')+' ／ 守 '+(commander?.defenderName??'未知'),160,145,7,'#ddd0ad','center')
        r.text('A 攻方　←→ 守方　可選未知',160,160,6,'#a99d82','center')
        r.text('C 確認預覽　B 返回調整',160,176,6.5,'#a99d82','center')
      }else{
        const rows=draft?.rows??[]
        const index=draft?.officerIndex??0
        const row=rows[index]
        r.text(row?`${index+1}/${rows.length} 武將：${row.officerName}`:'缺少具名武將，無法分兵',160,83,8,COLORS.cyan,'center')
        const selected=draft?.typeIndex??0
        BATTLE_SQUAD_TYPES.forEach((type,i)=>{
          const active=i===selected
          r.text(`${active?'▶':'　'}${type.label}　${row?.[type.id]??0}`,110,98+i*16,8,active?COLORS.cyan:'#ddd0ad')
        })
        r.text(`合計 ${formationRowSquads(row)}/${MAX_SQUADS_PER_UNIT}`,160,149,7,'#e5d4ac','center')
        r.text('A 換將　↑↓ 兵種　←→ 數量',160,166,6,'#a99d82','center')
        r.text('C 核對　B 返回速度',160,179,6,'#a99d82','center')
      }
      if(this.message){
        r.panel(37,86,246,67,'#050505','#9b6514')
        r.wrapText(this.message,160,99,220,11,7,'#f0e4c5','center')
      }
      if(this.pauseConfirm)this.drawPauseConfirm()
      return
    }

    const offsetX=this.window==='move-destination'?0:this.scrollX*3
    const offsetY=this.window==='move-destination'?0:this.scrollY*3
    r.fillRect(0,0,320,190,'#82734e')
    r.line(0,109+offsetY,320,89+offsetY,'#514829',2,.65)
    const preview=this.qaMovement?this.contactConflict()?.runtime.tacticalPreview:this.runtime.tacticalPreview
    if(preview){
      const contacts=new Set(this.localDuelEnabled()&&this.qaContactResults.length
        ?this.contactPairs().map(pair=>pair.attackerName):tacticalPreviewContacts(preview)),index={attacker:0,defender:0}
      for(const unit of preview.units){
        if(!this.qaUnitAvailable(unit.side,unit.officerName))continue
        const own=unit.side==='attacker',x=unit.position.x+offsetX,y=unit.position.y+offsetY
        if(own&&unit.target&&!this.qaMovement)r.line(x,y,unit.target.x+offsetX,unit.target.y+offsetY,'#ead48e',.7,.6)
        drawBattleMapMarker(r,{x,y,color:own?(af?.color??'#587cc7'):(df?.color??'#b75f52'),label:(own?'我':'敵')+(++index[unit.side])})
        if(own&&contacts.has(unit.officerName))r.strokeRect(x-9,y-10,18,20,COLORS.cyan,1)
      }
    }else{
      drawBattleMapMarker(r,{x:57+offsetX,y:101+offsetY,color:af?.color??'#587cc7',label:'自'})
      drawBattleMapMarker(r,{x:263+offsetX,y:81+offsetY,color:df?.color??'#b75f52',label:'敵'})
    }
    drawBattleMapDay(r,this.runtime.day)
    r.fillRect(6,6,88,11,'#17150f')
    r.text(preview?'暫定移動・非原版座標':'工程預覽・非部隊位置',50,8,6,'#f0e4c5','center')

    const order=this.runtime.order
    const command=FIELD_BATTLE_COMMANDS.find((item)=>item.id===order?.commandId)
    const tactic=FIELD_BATTLE_TACTICS.find((item)=>item.id===order?.tacticId)
    const orderLabel=tactic?`${command?.label??''}・${tactic.label}`
      :order?.commandId==='move'&&order.move
        ?`移動 ${order.move.officerName} → ${order.move.target.x},${order.move.target.y}`
        :(command?.label??'未下令')
    r.fillRect(0,190,320,34,'rgba(8,8,8,.88)')
    r.text(`目前命令：${orderLabel}`,12,196,6.5,'#e8dec4')
    const qaResults=this.localDuelEnabled()?this.qaContactResults:[]
    const endedArmy=qaResults.find(result=>result.armyOutcome!==null)
    const qaSummary=this.qaBattleSummary()
    r.text(qaResults.length?'A 戰果 '+qaResults.length+'　方向鍵捲動畫面':'A 戰力　C 命令　方向鍵捲動畫面',308,196,6.2,'#d0c5ad','right')
    const timingHint=qaResults.length
      ?endedArmy?'QA '+(endedArmy.side==='attacker'?'我軍':'敵軍')+'已終止・假設總大將・不保存'
        :qaSummary?.status==='ended'?'QA 一方無可用部隊・A 戰果'
          :qaSummary?.status==='contacts-available'?'QA START 下一接戰・不保存'
          :qaSummary?'QA 暫無接觸・START 接近一步':'QA 參戰資料失效・不保存'
      :this.runtime.carryoverPending
      ?'30日段落　START 暫定跨月　P 保存'
      :this.runtime.ordersClosed
        ?'START 手動換日（非原版計時）'
        :preview&&tacticalPreviewContacts(preview).length?'START 接戰預覽・不結算傷亡':'未校準的傷害／速度／勝負公式不套用'
    r.text(timingHint,160,211,6,'#9f947b','center')

    if(this.window==='move-destination'&&this.runtime.moveDraft?.target){
      const target=this.runtime.moveDraft.target
      r.strokeRect(target.x-7,target.y-7,14,14,COLORS.cyan,1.5)
      r.line(target.x-10,target.y,target.x+10,target.y,COLORS.cyan,1,.8)
      r.line(target.x,target.y-10,target.x,target.y+10,COLORS.cyan,1,.8)
      r.panel(25,43,270,41,'#050505','#9b6514')
      r.text('移動目標：'+this.runtime.moveDraft.officerName,160,50,8,'#efd27d','center')
      r.text('方向鍵選點　C 記錄意向　B 返回武將',160,69,6.5,'#d8ccb0','center')
    }

    if(this.window==='move-officer'){
      const candidates=fieldMoveOfficers(this.conflict)
      const cursor=this.runtime.moveDraft?.officerIndex??0
      const start=Math.max(0,Math.min(candidates.length-7,cursor-3))
      r.panel(70,37,180,149,'#050505','#9b6514')
      r.text('選擇出陣武將',160,46,10,'#efd27d','center')
      r.text(preview?'右側為暫定位置 → 目標':'右側為上次記錄目標（非實際位置）',160,59,5.5,'#a99d82','center')
      candidates.slice(start,start+7).forEach((name,i)=>{
        const active=start+i===cursor
        r.text(`${active?'▶':'　'}${name}`,83,68+i*14,8,active?COLORS.cyan:'#ddd0ad')
        const recorded=this.runtime.recordedMoves.find((move)=>move.officerName===name)
        const unit=preview?.units.find(row=>row.side==='attacker'&&row.officerName===name)
        if(unit)r.text(`${unit.position.x},${unit.position.y}`+(unit.target?` → ${unit.target.x},${unit.target.y}`:''),238,68+i*14,5.5,'#a99d82','right')
        else if(recorded)r.text(`${recorded.target.x},${recorded.target.y}`,238,68+i*14,6.5,'#a99d82','right')
      })
      r.text('C 指定位置　B 返回命令',160,173,6,'#a99d82','center')
    }

    if(this.window==='status'){
      const status=fieldBattleStatusProjection(this.conflict)
      r.panel(48,47,224,123,'#050505','#9b6514')
      r.text('戰力',160,57,10,'#efd27d','center','top',SERIF,'700')
      r.text(`我方 兵${status.attacker.troops} 攻${status.attacker.attack??'—'} 士氣${status.attacker.morale??'—'}`,65,84,7,af?.color??'#fff')
      r.text(`敵方 兵${status.defender.troops} 攻${status.defender.attack??'—'} 士氣${status.defender.morale??'—'}`,65,104,7,df?.color??'#fff')
      r.text(`我方武將　${status.attacker.officers.join('、')||'—'}`,65,126,6.5,'#d8ccb0')
      r.text(`敵方武將　${status.defender.officers.join('、')||'—'}`,65,142,6.5,'#d8ccb0')
      const hasOfficers=battleOfficerInspectionRows(this.conflict,this.app.store).length>0
      r.text(hasOfficers?'C 武將　B 關閉':'B 關閉',160,157,5.8,'#8e846f','center')
    }

    if(this.window==='officer-roster'||this.window==='officer-status')this.drawOfficerInspection()
    if(this.window==='contact')this.drawContactPreview()
    if(this.window==='qa-results')this.drawQaResults()

    if(this.window==='command'){
      const context=this.commandContext()
      r.panel(88,36,144,154,'#050505','#9b6514')
      r.text('命令',160,46,10,'#efd27d','center','top',SERIF,'700')
      FIELD_BATTLE_COMMANDS.forEach((command,index)=>{
        const active=index===this.commandIndex
        const available=fieldBattleCommandAvailable(command.id,context)
        r.text(`${active?'▶':'　'}${command.label}`,111,70+index*18,8,active?COLORS.cyan:available?'#ddd0ad':'#6b6458')
      })
      r.text('C 決定　B 關閉',160,176,6,'#8e846f','center')
    }

    if(this.window==='strategy'){
      const context=this.tacticContext()
      r.panel(88,36,144,154,'#050505','#9b6514')
      r.text('計略',160,46,10,'#efd27d','center','top',SERIF,'700')
      FIELD_BATTLE_TACTICS.forEach((tactic,index)=>{
        const active=index===this.tacticIndex
        const available=fieldBattleTacticAvailable(tactic.id,context)
        r.text(`${active?'▶':'　'}${tactic.label}`,111,70+index*18,8,active?COLORS.cyan:available?'#ddd0ad':'#6b6458')
      })
      r.text('C 決定　B 返回',160,176,6,'#8e846f','center')
    }

    if(this.message){
      r.panel(35,74,250,66,'#050505','#9b6514')
      r.wrapText(this.message,160,86,220,11,7,'#f0e4c5','center')
      r.text('A / B / C 關閉',160,126,6,'#8a806e','center')
    }
    if(this.pauseConfirm)this.drawPauseConfirm()
    else r.text(this.localDuelEnabled()&&this.qaContactResults.length?'QA 戰果僅限本次會話':'P：保存並返回標題',160,217,5.5,'#c5b99c','center')
  }

  drawPauseConfirm(){
    const r=this.app.r
    r.panel(33,70,254,78,'#050505','#9b6514')
    r.text('保存目前戰鬥並返回標題？',160,85,9,'#efd27d','center')
    r.text('C / START 確定　B 取消',160,117,7,COLORS.cyan,'center')
  }
}
