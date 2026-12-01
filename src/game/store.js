import { FACTION_BY_ID, MAP_PROFILE } from './data.js'
import { assertRuntimeMapProfile } from './map-profile-validation.js'
import { ORIGINAL_189_RULERS } from './original-data.js'
import { defaultScenarioStartStateFactory } from './scenario-start-state.js'
import { isTaxRate, taxSettlementForMonth } from './tax-parity.js'
import { domesticPlanCategory, domesticPlanForCity } from './domestic-plan.js'
import { openingOfficerListForCity } from './officer-roster.js'
import { inspectionActionDraftStatus, inspectionActionDraftSummary } from './inspection-action-draft.js'
import { executeMarchTurn } from './march.js'
import { battleCarryoverReady, resumeBattleSegment } from './battle-carryover.js'
import { advanceTransportWindow } from './transport-runtime.js'
import { assertSavedGameState } from './save-validation.js'
import { WORLD_H, WORLD_W, cityWorldPoint } from './world.js'

const SAVE_KEY = 'fenghuo-heroes.cleanroom.v4'
const clamp = (v, min, max) => Math.max(min, Math.min(max, v))

function sanitizePendingConflict(conflict,state){
  if(!conflict||typeof conflict!=='object')return null
  const armies=Array.isArray(state?.armies)?state.armies:[]
  if(conflict.kind==='field'){
    const attacker=armies.find((army)=>army.id===conflict.attackerArmyId)
    const defender=armies.find((army)=>army.id===conflict.defenderArmyId)
    return attacker&&defender&&attacker.id!==defender.id&&
      attacker.faction===conflict.attacker&&
      defender.faction===conflict.defender&&
      attacker.faction!==defender.faction?conflict:null
  }
  if(conflict.kind==='siege'){
    const army=armies.find((item)=>item.id===conflict.armyId)
    const target=state?.cities?.[conflict.target]
    return army&&target&&army.faction===conflict.attacker&&
      target.owner===conflict.defender&&target.owner!==army.faction?conflict:null
  }
  return null
}

function recoverOrphanedBattleArmyStatuses(state,pendingConflict){
  if(!Array.isArray(state?.armies))return
  const activeIds=new Set()
  if(pendingConflict?.kind==='field'){
    activeIds.add(pendingConflict.attackerArmyId)
    activeIds.add(pendingConflict.defenderArmyId)
  }
  if(pendingConflict?.kind==='siege')activeIds.add(pendingConflict.armyId)
  for(const army of state.armies){
    // The persisted conflict is the authority for battle participation.
    // Recover stale statuses without inferring any battle outcome.
    if(activeIds.has(army.id)){
      army.status=pendingConflict.kind==='field'?'engaged':'besieging'
    }else if(army.status==='engaged'||army.status==='besieging'){
      army.status='waiting'
    }
  }
}
const UNVERIFIED_INSPECTION_EFFECT_MESSAGES = Object.freeze({
  develop:'開發：投入金額、執行武將與產值公式尚未校準，本次不修改數值。',
  welfare:'福利：執行武將、投入金額與統治效果公式尚未校準，本次不修改數值。',
  educate:'教育：對象、投入金額與忠誠／德效果公式尚未校準，本次不修改數值。',
  'appoint-governor':'太守任命：城市配屬與限制條件尚未校準，本次不修改官職。',
  'appoint-strategist':'軍師任命：能力門檻與限制條件尚未校準，本次不修改官職。',
  'appoint-office':'官職任命：文官／武官職表與等級條件尚未校準，本次不修改官職。',
  ally:'同盟：交涉方式、代價與成功判定尚未校準，本次不建立同盟狀態。',
  alienate:'離間：對象條件與成功／忠誠變化公式尚未校準，本次不修改武將狀態。',
  assassinate:'暗殺：對象條件與成功判定尚未校準，本次不修改武將狀態。',
  fire:'火計：目標條件、成功判定與金／米損失公式尚未校準，本次不修改數值。',
  borrow:'借款：已確認需要同盟關係，但借款額與債務規則尚未校準，本次不修改金。',
  repay:'還款：已確認屬同盟債務流程，但償還額與債務規則尚未校準，本次不修改金。',
  recruit:'徵兵：兵源、成本與兵數公式尚未校準，本次不修改兵／金／米。',
  weapons:'武器：品項、價格與能力效果尚未校準，本次不修改數值。',
  defense:'防衛：投入資源與防衛效果公式尚未校準，本次不修改數值。',
  train:'訓練：已確認成本與兵力相關且影響士氣，但精確公式尚未校準，本次不修改數值。',
  'talent-search':'人材／探尋：搜索條件、城市人才池與成功判定尚未校準，本次不新增武將。',
  'talent-persuade':'人材／選拔／說服：目標條件與成功判定尚未校準，本次不修改武將歸屬。',
  'talent-gift':'人材／選拔／貢品：目標條件、金額與成功判定尚未校準，本次不修改金或武將歸屬。',
})

const openingRosters = (year) => year === 189
  ? Object.fromEntries(ORIGINAL_189_RULERS.map((item) => [item.id, {
      ruler: item.ruler,
      officers: [...item.officers],
      zhCommunitySelectable: item.zhCommunitySelectable,
    }]))
  : {}

export class GameStore {
  constructor(storage = null, {mapProfile=MAP_PROFILE,scenarioStartStateFactory=defaultScenarioStartStateFactory} = {}) { this.storage = storage; this.mapProfile = assertRuntimeMapProfile(mapProfile); this.scenarioStartStateFactory = scenarioStartStateFactory; this.state = null; this.pendingConflict = null }
  newGame(options = {}) {
    const scenarioYear = Number(options.scenarioYear ?? 189)
    const humans = [...(options.humanFactions ?? ['liu'])]
    if(!humans.length||humans.length>3||humans.some((id)=>
      typeof id!=='string'||!id.trim()||id==='neutral'||!Object.hasOwn(FACTION_BY_ID,id))||
      new Set(humans).size!==humans.length){
      throw new Error('Human factions must contain one to three distinct playable rulers.')
    }
    const primary = humans[0] ?? 'liu'
    const cities=this.mapProfile.cities
    const cityById=this.mapProfile.cityById
    const scenarioState=this.scenarioStartStateFactory({
      mapProfile:this.mapProfile,
      scenarioYear,
    })
    if(!scenarioState||scenarioState.mapProfileId!==this.mapProfile.id||scenarioState.scenarioYear!==scenarioYear){
      throw new Error('Scenario start state does not match the active map profile/year.')
    }
    const cityStates=scenarioState.cities??{}
    if(humans.some((id)=>!cities.some((city)=>cityStates[city.id]?.owner===id))){
      throw new Error('Selected ruler has no opening city in this scenario.')
    }
    const firstCity=cities.find((city)=>cityStates[city.id]?.owner===primary)??cities[0]
    if(!firstCity)throw new Error('Runtime map profile contains no cities.')
    const first=firstCity.id
    const nextState = { mapProfileId:this.mapProfile.id, scenarioStateId:scenarioState.id, scenarioOwnershipStatus:scenarioState.ownershipStatus, scenarioEconomyStatus:scenarioState.economyStatus, scenarioOfficerPlacementStatus:scenarioState.officerPlacementStatus, scenarioYear, difficulty:options.difficulty??'easy', animation:options.animation??true, textSpeed:options.textSpeed??'normal', year:scenarioYear, month:1, humanFactions:humans, activeHumanIndex:0, activeCity:first, cursor:cityWorldPoint(cityById[first]), inspectionCategories:{}, openingRosters:openingRosters(scenarioYear), cities:cityStates, log:[`${scenarioYear}年，群雄並起。`,'奇數月視察與命令，偶數月行軍。'] }
    const oldState=this.state, oldConflict=this.pendingConflict
    this.state=nextState
    this.pendingConflict=null
    try{
      this.save()
    }catch(error){
      // A localStorage quota/security error must not replace the current
      // in-memory campaign or swallow the real persistence failure.
      this.state=oldState
      this.pendingConflict=oldConflict
      throw error
    }
    return this.state
  }
  get humanFaction(){this.assertState();return this.state.humanFactions[this.state.activeHumanIndex]}
  get mode(){this.assertState();return this.state.month%2===1?'inspection':'march'}
  get isLastHumanTurn(){this.assertState();return this.state.activeHumanIndex>=this.state.humanFactions.length-1}
  assertState(){if(!this.state)throw new Error('Game not initialized')}
  hasGame(){return Boolean(this.state)}
  // A corrupt or incompatible save may not be loadable, but is still the
  // player's data. TitleScene must require an explicit overwrite decision.
  hasStoredSave(){return Boolean(this.storage?.getItem?.(SAVE_KEY))}
  addLog(msg){this.assertState();this.state.log.unshift(msg);this.state.log=this.state.log.slice(0,8)}
  cityAt(x,y,tolerance=7){
    // Canonical markers can be closer than the legacy cursor hit radius.
    // An exact hit must not be shadowed by an earlier nearby city.
    let nearest=null,distance=Infinity
    for(const city of this.mapProfile.cities){
      const p=cityWorldPoint(city)
      const d=Math.max(Math.abs(p.x-x),Math.abs(p.y-y))
      if(d<=tolerance&&d<distance){
        if(!this.mapProfile.canonical)return city
        nearest=city;distance=d
      }
    }
    return nearest
  }
  setCursor(x,y){
    this.assertState()
    // Evidence-backed map markers may lie within the old scaffold's 8-unit
    // display margin. The canonical cursor uses the domain's world bounds.
    const margin=this.mapProfile.canonical?0:8
    this.state.cursor.x=clamp(x,margin,WORLD_W-margin)
    this.state.cursor.y=clamp(y,margin,WORLD_H-margin)
  }
  setActiveCity(id){this.assertState();this.state.activeCity=id}
  inspectionCategoryForActive(){this.assertState();return this.state.inspectionCategories?.[this.humanFaction]??null}
  lockInspectionCategory(category){this.assertState();if(this.mode!=='inspection')return false;if(!this.state.inspectionCategories)this.state.inspectionCategories={};const current=this.state.inspectionCategories[this.humanFaction];if(current&&current!==category)return false;this.state.inspectionCategories[this.humanFaction]=category;this.save();return true}
  setPresentationSettings({animation,textSpeed}={}){
    this.assertState()
    if(typeof animation!=='boolean'||!['slow','normal','fast'].includes(textSpeed)){
      throw new RangeError('無效的動畫或表示速度設定。')
    }
    const previous=Object.fromEntries(['animation','textSpeed'].map(key=>[key,{present:Object.hasOwn(this.state,key),value:this.state[key]}]))
    try{
      this.state.animation=animation
      this.state.textSpeed=textSpeed
      this.save()
    }catch(error){
      for(const [key,entry] of Object.entries(previous)){
        if(entry.present)this.state[key]=entry.value
        else delete this.state[key]
      }
      throw error
    }
  }
  setDomesticPlan(draft){
    this.assertState()
    const category=domesticPlanCategory(draft?.commandId)
    if(!category||draft.phase!=='review'){
      throw new Error('每月委任必須先完成開發、福利或防衛的核對。')
    }
    if(this.pendingConflict||this.mode!=='inspection'||this.inspectionCategoryForActive()!==category){
      throw new Error('只可在相應的內政或軍備視察月設定每月委任。')
    }
    const check=inspectionActionDraftStatus(this,draft)
    if(!check.ok)throw new Error(check.reason)
    const city=this.state.cities[draft.cityId]
    if(!this.mapProfile.cityById[draft.cityId]||!Number.isSafeInteger(city.gold)||
      !Number.isSafeInteger(draft.gold)||draft.gold<1||draft.gold>city.gold){
      throw new Error('投入金額已超過城內現有金或資料無效。')
    }
    const summary=inspectionActionDraftSummary(draft)
    const plan=Object.freeze({owner:city.owner,officerName:summary.officerName,gold:summary.gold,
      evidence:openingOfficerListForCity(this,draft.cityId).cityAssignmentVerified
        ?'source-backed-city-officers':'provisional-faction-roster',status:'configured-unapplied'})
    const had=Object.hasOwn(city,'domesticPlans'),previous=city.domesticPlans
    try{
      city.domesticPlans={...previous,[draft.commandId]:plan}
      this.save()
    }catch(error){
      if(had)city.domesticPlans=previous
      else delete city.domesticPlans
      throw error
    }
    return plan
  }
  // Removing an unapplied configuration is not an original-game settlement.
  // The reviewed snapshot prevents deleting a different, newly edited plan.
  clearDomesticPlan(cityId,commandId,expected){
    this.assertState()
    const category=domesticPlanCategory(commandId)
    if(this.pendingConflict||!category||this.mode!=='inspection'||this.inspectionCategoryForActive()!==category){
      throw new Error('只可在相應的內政或軍備視察月解除每月委任。')
    }
    const city=this.state.cities[cityId]
    if(!Object.hasOwn(this.mapProfile.cityById,cityId)||!city||city.owner!==this.humanFaction){
      throw new Error('只能解除本國城池的委任。')
    }
    const current=domesticPlanForCity(this,cityId,commandId)
    if(!current||!expected||['owner','officerName','gold','evidence','status'].some(key=>current[key]!==expected[key])){
      throw new Error('委任已變更，請重新查看。')
    }
    const previous=city.domesticPlans
    const next={...previous}
    delete next[commandId]
    try{
      if(Object.keys(next).length)city.domesticPlans=next
      else delete city.domesticPlans
      this.save()
    }catch(error){
      city.domesticPlans=previous
      throw error
    }
    return current
  }
  setTaxRate(cityId,rate){
    this.assertState()
    if(this.mode!=='inspection'||this.inspectionCategoryForActive()!=='domestic'){
      throw new Error('只可在內政視察月調整稅率。')
    }
    const city=this.state.cities[cityId]
    if(!city||city.owner!==this.humanFaction)throw new Error('只能設定本國城池稅率。')
    if(!isTaxRate(rate))throw new RangeError('稅率必須是 0 到 99 的整數。')
    const hadRate=Object.hasOwn(city,'taxRate'),oldRate=city.taxRate
    const oldLog=[...this.state.log]
    try{
      city.taxRate=rate
      this.addLog(`${this.mapProfile.cityById[cityId]?.name??cityId} 稅率設定為 ${rate}%。`)
      this.save()
    }catch(error){
      if(hadRate)city.taxRate=oldRate
      else delete city.taxRate
      this.state.log=oldLog
      throw error
    }
    return rate
  }
  // Menu hierarchy is evidence-backed in inspection-command-parity.js.
  // Commands whose numerical effect is still unverified must never mutate game
  // state. Each effect is re-enabled only through an evidence-specific module.
  executeInspection(command,cityId){
    this.assertState()
    const city=this.state.cities[cityId]
    if(!city||city.owner!==this.humanFaction)return'只能向本國城池下令。'
    let result=UNVERIFIED_INSPECTION_EFFECT_MESSAGES[command]??''
    if(!result){
      switch(command){
        case'transfer':result='調動：選擇武將與目的城。';break
        case'intel':result='情報請由四十國狀態畫面查看。';break
        case'appoint':result='任命：等待武將城市配屬與官職條件校準。';break
        case'tax':result='稅率請由設定畫面調整。';break
        case'transport':result='運輸：等待己方城市輸送與截糧規則校準。';break
        case'talent':result='人材：等待搜索條件與武將出現規則校準。';break
        default:result='此命令尚未校準。'
      }
    }
    this.addLog(result)
    this.save()
    return result
  }
  planMarch(){
    this.assertState()
    throw new Error('舊版相鄰城市瞬移行軍已退休；請使用自由路線行軍狀態機。')
  }
  resolveConflict(){
    this.assertState()
    throw new Error('舊版通用即時戰鬥結算已退休；戰鬥結果必須由校準後的野戰／攻城狀態機提交。')
  }
  // Explicit single-human intermission at the existing engineering day boundary.
  // The ordinary month transaction retains ownership of movement and persistence.
  suspendBattleSegment(){
    this.assertState()
    const conflict=this.pendingConflict
    if(this.mode!=='march'||Object.hasOwn(this.state,'suspendedBattle')||
      !battleCarryoverReady(this.state,conflict))throw new Error('此戰鬥不符合暫定跨月續戰條件。')
    const previous=this.state.suspendedBattle
    this.state.suspendedBattle=conflict
    this.pendingConflict=null
    try{return this.finishCurrentTurn()}
    catch(error){
      if(previous===undefined)delete this.state.suspendedBattle
      else this.state.suspendedBattle=previous
      this.pendingConflict=conflict
      throw error
    }
  }
  finishCurrentTurn(){
    this.assertState()
    if(this.pendingConflict)throw new Error('戰鬥尚未結束，不能推進戰略回合。')
    const previousPending=this.pendingConflict
    const previousMode=this.mode,previousFaction=this.humanFaction
    const monthAdvanced=this.isLastHumanTurn
    let taxSettlement=null
    // Keep the existing army references alive while rolling back the scalar
    // movement fields and turn metadata on a failed browser write.
    const previous={...this.state,log:[...this.state.log]}
    const armies=(this.state.armies??[]).map(army=>[army,{...army}])
    try{
      if(!monthAdvanced){
        this.state.activeHumanIndex+=1
        this.addLog(`${this.state.year}年${this.state.month}月：輪到 ${this.humanFaction}。`)
      }else{
        if(previousMode==='march'){
          const events=executeMarchTurn(this)
          if(events.length)this.addLog(`行軍部隊移動：${events.length}隊。`)
          // Use the same snapshots as the rollback transaction. Removed
          // arrivals still have an after-object and must be included.
          const armyMovement=armies.map(([after,before])=>({before,after}))
          const deliveries=advanceTransportWindow(this,{armyMovement})
          for(const delivery of deliveries){
            if(delivery.status==='intercepted')this.addLog(`運輸遭截獲：${delivery.armyId} 金${delivery.gold} 米${delivery.food}（暫定結算）。`)
            else this.addLog(`運輸抵達：${this.mapProfile.cityById[delivery.to].name} 金${delivery.gold} 米${delivery.food}。`)
          }
        }
        this.state.activeHumanIndex=0
        this.state.month+=1
        if(this.state.month>12){this.state.month=1;this.state.year+=1}
        this.state.inspectionCategories={}
        if(previousMode==='inspection'&&Object.hasOwn(this.state,'suspendedBattle')){
          const suspended=this.state.suspendedBattle
          if(!battleCarryoverReady(this.state,suspended))throw new Error('跨月戰鬥資料已變更，無法安全續戰。')
          this.pendingConflict=resumeBattleSegment(suspended)
          delete this.state.suspendedBattle
          this.addLog('未決戰鬥續戰（暫定段落）。')
        }
        // Engineering observation point, not a verified original settlement instant.
        taxSettlement=taxSettlementForMonth(this.state.month)
        if(taxSettlement){
          const label=taxSettlement.resource==='gold'?'金收入':'米收穫'
          this.addLog(`${this.state.month}月${label}：結算公式尚未校準。`)
        }
        this.addLog(`${this.state.year}年${this.state.month}月 ${this.mode==='inspection'?'視察情況':'行軍'}`)
      }
      // Movement and calendar advancement are one durable transition.
      this.save()
      return {monthAdvanced,previousMode,previousFaction,nextFaction:this.humanFaction,taxSettlement}
    }catch(error){
      for(const [army,before] of armies){
        for(const key of Object.keys(army))if(!Object.hasOwn(before,key))delete army[key]
        Object.assign(army,before)
      }
      for(const key of Object.keys(this.state))if(!Object.hasOwn(previous,key))delete this.state[key]
      Object.assign(this.state,previous)
      this.pendingConflict=previousPending
      throw error
    }
  }
  advanceMonth(){
    this.assertState()
    const previousIndex=this.state.activeHumanIndex
    this.state.activeHumanIndex=this.state.humanFactions.length-1
    try{return this.finishCurrentTurn()}
    catch(error){this.state.activeHumanIndex=previousIndex;throw error}
  }
  save(){if(this.state&&this.storage?.setItem){const payload={...this.state,pendingConflict:this.pendingConflict??null};this.storage.setItem(SAVE_KEY,JSON.stringify(payload))}}
  load(){
    if(!this.storage?.getItem)return false
    const raw=this.storage.getItem(SAVE_KEY)
    if(!raw)return false
    try{
      const parsed=JSON.parse(raw)
      const savedConflict=parsed.pendingConflict&&typeof parsed.pendingConflict==='object'?parsed.pendingConflict:null
      delete parsed.pendingConflict
      // Saves created before map-profile tagging are compatible only while the
      // scaffold remains active. Never reinterpret scaffold city IDs as a
      // future canonical profile.
      const savedProfileId=parsed.mapProfileId??(this.mapProfile.id==='runtime-scaffold'?'runtime-scaffold':null)
      if(savedProfileId!==this.mapProfile.id)return false
      parsed.mapProfileId=savedProfileId
      if(!parsed.scenarioStateId&&this.mapProfile.id==='runtime-scaffold'&&Number(parsed.scenarioYear)===189){
        parsed.scenarioStateId='runtime-scaffold:189'
        parsed.scenarioOwnershipStatus='provisional-scaffold'
        parsed.scenarioEconomyStatus='provisional-coordinate-derived'
        parsed.scenarioOfficerPlacementStatus='provisional-roster-only'
      }
      // Never publish a partly parsed or corrupt save into the active game.
      // The original localStorage value remains untouched for diagnostics/recovery.
      assertSavedGameState(parsed,this.mapProfile)
      if(!parsed.inspectionCategories)parsed.inspectionCategories={}
      if(!parsed.openingRosters)parsed.openingRosters=openingRosters(parsed.scenarioYear)
      const conflict=sanitizePendingConflict(savedConflict,parsed)
      const hasSuspended=Object.hasOwn(parsed,'suspendedBattle')
      if(hasSuspended&&(savedConflict||parsed.month%2!==1||
        !battleCarryoverReady(parsed,parsed.suspendedBattle)))return false
      recoverOrphanedBattleArmyStatuses(parsed,hasSuspended?parsed.suspendedBattle:conflict)
      this.state=parsed
      this.pendingConflict=conflict
      return true
    }catch{
      return false
    }
  }
  clearSave(){this.state=null;this.pendingConflict=null;this.storage?.removeItem?.(SAVE_KEY)}
}
