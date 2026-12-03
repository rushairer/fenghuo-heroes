import { COLORS, SERIF } from '../game/constants.js'
import { drawSiegeForegroundDepth, drawSiegeFortress, drawSiegeStandards } from '../game/battle-art.js'
import { BATTLE_SPEEDS, MAX_SQUADS_PER_UNIT, battlePreparation, cycleBattleSpeed } from '../game/battle-prep.js'
import { FACTION_BY_ID } from '../game/data.js'
import { mdButton } from '../game/input.js'
import {
  BATTLE_SQUAD_TYPES,
  formationRowSquads,
  formationOfficerNames,
  initialFormationDraft,
  transitionFormationDraft,
} from '../game/battle-formation.js'
import { FIELD_MOVE_GRID, fieldMoveOfficers, transitionFieldMoveDraft } from '../game/field-battle-move.js'
import { cancelSiegeFromArmy } from '../game/march.js'
import { OFFICER_STATUS_FIELDS } from '../game/officer-roster.js'
import { siegeInspectionRows, siegeStrengthRows } from '../game/siege-inspection.js'
import { advanceSiegeDayForStore, confirmSiegeCommander, cycleSiegeCommander, ensureSiegeRuntime, queueSiegeAttackIntent, queueSiegeMoveIntent, setSiegePhase, setSiegeSpeed, siegeCommanderCandidate, siegeHeadquartersProjection } from '../game/siege-runtime.js'

export class SiegeScene{
  constructor(app){
    this.app=app
    this.conflict=app.store.pendingConflict
    if(!this.conflict||this.conflict.kind!=='siege'){app.go('strategy');return}
    this.runtime=ensureSiegeRuntime(this.conflict)
    this.speedIndex=Math.max(0,BATTLE_SPEEDS.findIndex((item)=>item.id===this.runtime.speed))
    this.phase=this.runtime.phase
    if(this.phase==='formation'&&!this.runtime.formationDraft){
      this.runtime.formationDraft=initialFormationDraft(this.conflict,this.runtime.formationPlan)
    }
    this.message=''
    this.pauseConfirm=false
    this.retreatConfirm=false
    this.inspection=null
    this.inspectionIndex=0
    this.orderMenu=Boolean(this.runtime.moveDraft)
    this.orderIndex=Math.max(0,formationOfficerNames(this.conflict).indexOf(this.runtime.moveDraft?.officerName))
    this.orderKind=this.runtime.moveDraft?'move':'attack'
  }

  saveRuntime(){
    this.runtime=ensureSiegeRuntime(this.conflict)
    this.app.store.save()
  }

  update(_dt,input){
    const key=input.consume()
    if(!key)return
    const b=mdButton(key)
    if(b==='HD'){this.app.toggleHd();return}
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

    if(this.retreatConfirm){
      if(b==='B'){
        this.retreatConfirm=false
        this.app.audio.cancel()
      }else if(b==='C'||b==='START'){
        this.retreat()
      }
      return
    }

    if(this.message){
      if(['A','B','C','START'].includes(b)){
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
      if(b==='B'){
        this.requestRetreat()
        return
      }
      if(b==='A'||b==='C'||b==='START'){
        const before=structuredClone(this.conflict.runtime)
        try{
          const speed=BATTLE_SPEEDS[this.speedIndex]?.id??'normal'
          setSiegeSpeed(this.conflict,speed)
          setSiegePhase(this.conflict,'formation')
          this.runtime=ensureSiegeRuntime(this.conflict)
          if(!this.runtime.formationDraft){
            this.runtime.formationDraft=initialFormationDraft(this.conflict,this.runtime.formationPlan)
          }
          this.saveRuntime()
          this.phase='formation'
          this.app.audio.confirm()
        }catch(error){
          this.conflict.runtime=before
          this.runtime=ensureSiegeRuntime(this.conflict)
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

    if(this.phase==='siege'){
      if(this.inspection){
        this.updateInspection(b)
        return
      }
      if(this.orderMenu){
        this.updateOrders(b)
        return
      }
      if(b==='A'||b==='START'){
        this.inspection=b==='A'?'strength':'roster'
        this.inspectionIndex=0
        this.app.audio.confirm()
        return
      }
      if(b==='B'){
        this.requestRetreat()
        return
      }
      if(b==='C'){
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
        this.orderMenu=true
        this.orderIndex=0
        this.orderKind='attack'
        this.app.audio.confirm()
      }
    }
  }

  updateOrders(button){
    if(this.runtime.moveDraft){this.updateMoveDestination(button);return}
    const names=formationOfficerNames(this.conflict)
    const count=names.length+1
    if(button==='B'){
      this.orderMenu=false
      this.app.audio.cancel()
      return
    }
    if(button==='UP'||button==='DOWN'){
      this.orderIndex=(this.orderIndex+count+(button==='UP'?-1:1))%count
      this.app.audio.move()
      return
    }
    if(button==='LEFT'||button==='RIGHT'){
      this.orderKind=this.orderKind==='attack'?'move':'attack'
      this.app.audio.move()
      return
    }
    if(button!=='C')return
    const before=structuredClone(this.conflict.runtime)
    const endDay=this.orderIndex===names.length
    try{
      if(endDay){
        const result=advanceSiegeDayForStore(this.app.store,this.conflict)
        this.runtime=this.conflict.runtime
        const ration=result.ration
          ?'攻方米-'+result.ration.consumed+(result.ration.starving?'；缺糧':'')+'。'
          :'攻方兵糧資料不完整，未扣除。'
        this.message=(result.carryoverPending
          ?'30日工程段落已結束；C 暫定跨月續戰。'
          :'工程預覽：進入第'+result.day+'日，未結算戰鬥。')+ration+'守方兵糧未校準。'
      }else if(this.orderKind==='move'){
        const name=names[this.orderIndex]
        if(this.runtime.usedOfficerNames.includes(name))throw new Error('此部隊本日已接受命令。')
        const officerIndex=fieldMoveOfficers(this.conflict).indexOf(name)
        const result=transitionFieldMoveDraft(this.conflict,{phase:'officer',officerIndex,officerName:null,target:null},'C')
        this.conflict.runtime.moveDraft=result.draft
        this.saveRuntime()
        this.app.audio.confirm()
        return
      }else{
        const intent=queueSiegeAttackIntent(this.conflict,names[this.orderIndex])
        this.saveRuntime()
        this.message=intent.officerName+' 第'+intent.day+'日攻城命令已記錄；未結算城防或戰果。'
      }
      this.orderMenu=false
      this.app.audio.confirm()
    }catch(error){
      this.conflict.runtime=before
      this.runtime=ensureSiegeRuntime(this.conflict)
      this.message='攻城命令未保存：'+(error instanceof Error?error.message:'存儲不可用')
      this.app.audio.alert()
    }
  }

  updateMoveDestination(button){
    const before=structuredClone(this.conflict.runtime)
    try{
      const result=transitionFieldMoveDraft(this.conflict,this.runtime.moveDraft,button)
      if(result.status==='ignored')return
      if(result.status==='committed'){
        const move=queueSiegeMoveIntent(this.conflict,result.order.move)
        this.saveRuntime()
        this.orderMenu=false
        this.message=move.officerName+' 移動目的地已記錄；未移動實際部隊。'
        this.app.audio.confirm()
      }else{
        this.conflict.runtime.moveDraft=button==='B'?null:result.draft
        this.saveRuntime()
        if(button==='B')this.app.audio.cancel()
        else this.app.audio.move()
      }
    }catch(error){
      this.conflict.runtime=before
      this.runtime=ensureSiegeRuntime(this.conflict)
      this.message='移動命令未保存：'+(error instanceof Error?error.message:'存儲不可用')
      this.app.audio.alert()
    }
  }

  drawMoveDestination(){
    const r=this.app.r
    const {officerName,target}=this.runtime.moveDraft
    const g=FIELD_MOVE_GRID
    r.panel(8,23,304,169,'#050505','#9b6514')
    for(let x=g.minX;x<=g.maxX;x+=g.step){
      for(let y=g.minY;y<=g.maxY;y+=g.step)r.text('·',x,y,5,'#514829','center')
    }
    r.text('◇',target.x,target.y,12,COLORS.cyan,'center')
    r.panel(18,7,284,20,'#050505','#9b6514')
    r.text(officerName+'・移動目的地（工程座標）',160,12,8,'#efd27d','center')
    r.panel(18,192,284,22,'#050505','#9b6514')
    r.text(target.x+','+target.y+'　方向鍵移動　C 決定　B 返回',160,199,7,'#ddd0ad','center')
  }

  drawOrders(){
    if(this.runtime.moveDraft){this.drawMoveDestination();return}
    const r=this.app.r
    const names=formationOfficerNames(this.conflict)
    const rows=[...names,null]
    const start=Math.max(0,Math.min(rows.length-8,this.orderIndex-3))
    r.panel(18,20,284,176,'#050505','#9b6514')
    r.text('第'+this.runtime.day+'日・部隊命令（預覽）',160,30,10,'#efd27d','center')
    rows.slice(start,start+8).forEach((name,i)=>{
      const active=start+i===this.orderIndex
      const used=this.runtime.usedOfficerNames.includes(name)
      const prior=this.runtime.recordedMoves.find(move=>move.officerName===name)
      const label=name===null?'結束本日・工程推進':name+(used?'　已命令':this.orderKind==='move'?'　移動':'　攻城')+(prior?'　('+prior.target.x+','+prior.target.y+')':'')
      r.text((active?'▶ ':'　')+label,34,48+i*15,8,active?COLORS.cyan:used?'#8e846f':'#ddd0ad')
    })
    r.text('每支具名部隊每日一次；未校準戰鬥效果',160,173,6,'#a99d82','center')
    r.text('↑↓ 選將　←→ 攻城/移動　C 決定　B 返回',160,185,6,'#a99d82','center')
  }

  updateInspection(button){
    if(button==='B'||(button==='A'&&this.inspection==='strength')){
      this.inspection=this.inspection==='officer'?'roster':null
      this.app.audio.cancel()
      return
    }
    if(this.inspection!=='roster')return
    const rows=siegeInspectionRows(this.conflict,this.app.store)
    if(!rows.length)return
    if(button==='UP'||button==='DOWN'){
      this.inspectionIndex=(this.inspectionIndex+rows.length+(button==='UP'?-1:1))%rows.length
      this.app.audio.move()
    }else if(button==='C'&&rows[this.inspectionIndex]){
      this.inspection='officer'
      this.app.audio.confirm()
    }
  }

  drawInspection(){
    const r=this.app.r
    r.panel(18,20,284,176,'#050505','#9b6514')
    if(this.inspection==='strength'){
      r.text('戰力比較',160,30,10,'#efd27d','center')
      siegeStrengthRows(this.conflict).forEach((row,index)=>{
        const y=56+index*48
        r.text(row.side==='attacker'?'攻方':'守方',32,y,9,COLORS.cyan)
        r.text('兵力 '+(row.troops??'—')+'　攻擊力 '+(row.attack??'—'),32,y+14,8,'#ddd0ad')
        r.text('士氣 '+(row.morale??'—'),32,y+28,8,'#ddd0ad')
      })
      const hq=siegeHeadquartersProjection(this.app.store,this.conflict)
      r.text('大本營・軍資金 '+(hq.gold??'—')+'　兵糧 '+(hq.food??'—'),32,151,8,'#ddd0ad')
      r.text('主帥 '+(hq.commanderName??'—')+'　位置未校準',32,164,6.5,'#a99d82')
      r.text('A / B 返回',160,181,7,'#a99d82','center')
      return
    }
    const rows=siegeInspectionRows(this.conflict,this.app.store)
    if(this.inspection==='roster'){
      r.text('參戰武將・名冊預覽',160,30,10,'#efd27d','center')
      const start=Math.max(0,Math.min(rows.length-8,this.inspectionIndex-3))
      rows.slice(start,start+8).forEach((row,i)=>{
        const active=start+i===this.inspectionIndex
        r.text((active?'▶ ':'　')+(row.side==='attacker'?'攻方　':'守方　')+row.status.name,34,48+i*15,8,active?COLORS.cyan:'#ddd0ad')
      })
      if(!rows.length)r.text('無已記錄的參戰武將',160,86,8,'#ddd0ad','center')
      r.text('未記錄的守將不補造；戰場位置未校準',160,173,6,'#a99d82','center')
      r.text('C 查看　B 返回',160,185,6,'#a99d82','center')
      return
    }
    const row=rows[this.inspectionIndex]
    r.text(row?.status.name??'—',160,30,11,'#efd27d','center')
    OFFICER_STATUS_FIELDS.forEach((field,i)=>{
      const x=30+(i%2)*140,y=49+Math.floor(i/2)*15
      r.text(field.label+'　'+(row?.status[field.id]??'—'),x,y,8,'#ddd0ad')
    })
    r.text('已知運行時數值；戰鬥效果未校準　B 返回',160,183,6,'#a99d82','center')
  }

  updateFormation(button){
    if(!this.runtime.formationDraft){
      this.runtime.formationDraft=initialFormationDraft(this.conflict,this.runtime.formationPlan)
    }
    const previous=structuredClone(this.conflict.runtime)
    const previousPhase=this.phase
    try{
      if(button==='A'&&this.runtime.formationDraft.phase==='review'){
        if(!cycleSiegeCommander(this.conflict)){this.app.audio.alert();return}
        this.saveRuntime()
        this.app.audio.move()
        return
      }
      const result=transitionFormationDraft(this.conflict,this.runtime.formationDraft,button)
      if(result.status==='ignored')return
      if(result.status==='limit'){
        this.message='每位武將暫以 15 小隊作為編成上限；武官級與單小隊兵數仍待校準。'
        this.app.audio.alert()
        return
      }
      if(result.status==='back'){
        setSiegePhase(this.conflict,'speed')
      }else if(result.status==='updated'){
        this.conflict.runtime.formationDraft=result.draft
      }else if(result.status==='committed'){
        const speed=this.runtime.speed??BATTLE_SPEEDS[this.speedIndex]?.id??'normal'
        battlePreparation(this.conflict,speed)
        setSiegeSpeed(this.conflict,speed)
        confirmSiegeCommander(this.conflict)
        this.conflict.runtime.formationPlan=result.plan
        this.conflict.runtime.formationDraft=null
        setSiegePhase(this.conflict,'siege')
      }
      this.saveRuntime()
      this.phase=this.runtime.phase
      if(result.status==='committed'){
        this.message='編成意向已保存，未校準的武官級、單隊兵數和攻城結果不進行結算。'
      }
      if(result.status==='back'||button==='B')this.app.audio.cancel()
      else this.app.audio.confirm()
    }catch(error){
      this.conflict.runtime=previous
      this.runtime=ensureSiegeRuntime(this.conflict)
      this.phase=previousPhase
      this.message='編成未保存：'+(error instanceof Error?error.message:'存儲不可用')
      this.app.audio.alert()
    }
  }

  requestRetreat(){
    this.retreatConfirm=true
    this.app.audio.move()
  }

  retreat(){
    try{
      if(!cancelSiegeFromArmy(this.app.store))throw new Error('攻城資料不再有效。')
      this.retreatConfirm=false
      this.app.audio.confirm()
      this.app.go('strategy')
    }catch(error){
      this.retreatConfirm=false
      this.message=error instanceof Error?error.message:'無法中止攻城。'
      this.app.audio.alert()
    }
  }

  draw(){
    const r=this.app.r,c=r.ctx
    const smallPanel=this.app.assets?.getNineSlice('ui.panels.small',{sourceSlice:32,destEdge:6})
    const largeFrame=this.app.assets?.getNineSlice('ui.frames.large',{sourceSlice:48,destEdge:7})
    r.clear('#160d08')
    r.ornateFrame(3,3,314,218,largeFrame)
    const city=this.app.store.mapProfile?.cityById?.[this.conflict?.target]
    r.shadowText(`${city?.name??''} 攻城準備`,160,18,14,'#f2d174','center')

    const af=FACTION_BY_ID[this.conflict?.attacker]
    const df=FACTION_BY_ID[this.conflict?.defender]
    drawSiegeFortress(r,{x:15,y:48,width:290,height:105})
    drawSiegeForegroundDepth(r,{x:15,y:48,width:290,height:105})
    drawSiegeStandards(r,{
      x:15,
      y:48,
      width:290,
      attackerColor:af?.color??'#587cc7',
      defenderColor:df?.color??'#b75f52',
    })

    r.panel(30,157,260,50,'#030303','#7e5315',smallPanel)
    r.text(`${af?.label??''} ${this.conflict?.attackerTroops??0}`,45,164,7,af?.color??'#fff')
    r.text(`${df?.label??''} ${this.conflict?.defenderTroops??0}`,275,164,7,df?.color??'#fff','right')

    if(this.phase==='speed'){
      r.text('戰鬥速度',160,177,8,'#efd27d','center','top',SERIF,'700')
      BATTLE_SPEEDS.forEach((option,index)=>{
        r.text(`${index===this.speedIndex?'▶':'　'}${option.label}`,160,190+index*10,7.5,index===this.speedIndex?COLORS.cyan:'#ddd0ad','center')
      })
      r.text('C 決定　B 中止確認',160,213,5.8,'#8e846f','center')
    }else if(this.phase==='formation'){
      const draft=this.runtime.formationDraft
      r.panel(29,46,262,108,'#050505','#9b6514',smallPanel)
      r.text('小隊編成・工程預覽',160,53,10,'#efd27d','center')
      if(draft?.phase==='review'){
        r.text('編成核對',160,72,8,COLORS.cyan,'center')
        const totals=draft.rows.map((row)=>`${row.officerName} ${formationRowSquads(row)}`)
        r.text('主帥：'+(siegeCommanderCandidate(this.conflict)??'—'),160,86,8,COLORS.cyan,'center')
        r.wrapText(totals.join('　')||'無具名武將，不建立假小隊',160,102,220,10,7,'#e5d4ac','center')
        const hq=siegeHeadquartersProjection(this.app.store,this.conflict)
        r.text('軍資金 '+(hq.gold??'—')+'　兵糧 '+(hq.food??'—')+'（軍隊帳冊）',160,128,6.5,'#a99d82','center')
        r.text('大本營位置未校準；未分兵或轉移資源',160,140,6.5,'#a99d82','center')
        r.text('A 換主帥　C 確認　B 返回',160,179,7,COLORS.cyan,'center')
      }else{
        const row=draft?.rows?.[draft.officerIndex??0]
        r.text(row?`${(draft.officerIndex??0)+1}/${draft.rows.length} ${row.officerName}`:'無具名出征武將',160,70,8,COLORS.cyan,'center')
        BATTLE_SQUAD_TYPES.forEach((type,index)=>{
          const active=index===(draft?.typeIndex??0)
          r.text(`${active?'▶ ':''}${type.label} ${row?.[type.id]??0}`,79+index*83,96,7,active?COLORS.cyan:'#ddd0ad')
        })
        r.text(`當前武將合計 ${formationRowSquads(row)}/${MAX_SQUADS_PER_UNIT}　不消耗兵力`,160,125,7,'#e5d4ac','center')
        r.text('A 換將　↑↓ 兵種　←→ 數量',160,139,6,'#a99d82','center')
        r.text('C 核對　B 返回速度',160,179,7,COLORS.cyan,'center')
      }
      r.text('最多 15 小隊・武官級限制未校準',160,196,6,'#cfc19f','center')
    }else{
      r.text(`主帥 ${this.runtime.commanderPreview?.officerName??'—'}（預覽）`,160,174,6.5,'#e5d4ac','center')
      r.text(`第${this.runtime.day}日　攻城 ${this.runtime.attackOrders} 次　城防 ${this.runtime.defenseRateSnapshot??'—'}`,160,185,7.5,COLORS.cyan,'center')
      r.text(this.runtime.carryoverPending?'C 暫定跨月　A 戰力　START 武將':'C 命令　A 戰力　START 武將　B 中止確認',160,196,6.5,'#cfc19f','center')
      r.text(this.runtime.carryoverPending?'30日工程段落已結束・暫定跨月':'未校準城防下降量與入城戰概率不做假結算',160,210,5.8,'#8e846f','center')
    }

    if(this.inspection&&this.phase==='siege')this.drawInspection()
    if(this.orderMenu&&this.phase==='siege')this.drawOrders()

    if(this.message){
      r.panel(40,75,240,64,'#000','#b07118',smallPanel)
      r.wrapText(this.message,160,88,208,11,7.5,'#f0e4c5','center')
      r.text('A / B / C 關閉',160,124,6,'#8a806e','center')
    }
    if(this.retreatConfirm){
      r.panel(24,65,272,94,'#050505','#9b6514',smallPanel)
      r.text('確定中止攻城？',160,80,10,'#efd27d','center')
      r.wrapText('工程退出：目前無原版退兵損失與追擊公式，退出不結算傷亡。',160,101,240,12,7,'#d8ccb0','center')
      r.text('C / START 確定　B 返回戰場',160,141,6.5,COLORS.cyan,'center')
    }else if(this.pauseConfirm){
      r.panel(33,70,254,78,'#050505','#9b6514',smallPanel)
      r.text('保存目前攻城並返回標題？',160,85,9,'#efd27d','center')
      r.text('C / START 確定　B 取消',160,117,7,COLORS.cyan,'center')
    }else r.text('P：保存並返回標題',160,217,5.5,'#c5b99c','center')
    r.scanlines(.02)
  }
}
