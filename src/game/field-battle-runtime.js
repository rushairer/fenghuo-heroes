import { dailyFoodFor } from './march.js'
import { FIELD_BATTLE_COMMANDS, FIELD_BATTLE_TACTICS, fieldBattleCommandAvailable, fieldBattleCommandContext, fieldBattleTacticAvailable } from './field-battle-parity.js'
import { OBSERVED_BATTLE_SEGMENT_DAYS, advanceBattleDay, battleDayState } from './battle-time-parity.js'
import { normalizeFieldMoveDraft, validFieldMoveOrder } from './field-battle-move.js'
import { normalizeFormationDraft, normalizeFormationPlan } from './battle-formation.js'

import { advanceTacticalPreview, holdTacticalPreview, normalizeTacticalPreview, orderTacticalMove } from './field-tactical-preview.js'

const PHASES=new Set(['speed','formation','battle'])
const SPEEDS=new Set(['normal','fast'])
const COMMANDS=new Set(FIELD_BATTLE_COMMANDS.map((item)=>item.id))
const TACTICS=new Set(FIELD_BATTLE_TACTICS.map((item)=>item.id))

// Keep the last recorded destination per named participant. These are
// semantic observations of player input, not active simulated movement.
function recordedMoveOrders(conflict,records,order){
  const moves=new Map()
  for(const candidate of Array.isArray(records)?records:[]){
    const move=validFieldMoveOrder(conflict,candidate)
    if(move)moves.set(move.officerName,move)
  }
  // Legacy saves only retained the last command. Recover that move if present.
  if(order?.commandId==='move'&&order.move)moves.set(order.move.officerName,order.move)
  return [...moves.values()]
}

// Explicit scenario-local commander rehearsal. Never infer a commander from
// roster order, ruler status, or an isolated duel fixture. Both sides may be
// unknown. A name is admissible only in an unambiguous current side roster.
function fieldCommanderNames(conflict,side){
  const names=conflict?.[side+'Officers']
  const other=conflict?.[side==='attacker'?'defenderOfficers':'attackerOfficers']
  if(!Array.isArray(names)||!names.every(n=>typeof n==='string'&&n.length&&n.trim()===n)||
    new Set(names).size!==names.length||
    (Array.isArray(other)&&other.some(n=>names.includes(typeof n==='string'?n.trim():n))))return []
  return names
}

function normalizeFieldCommanderPreview(conflict,record){
  if(!record||typeof record!=='object'||Array.isArray(record))return null
  const attackerName=fieldCommanderNames(conflict,'attacker').includes(record.attackerName)?record.attackerName:null
  const defenderName=fieldCommanderNames(conflict,'defender').includes(record.defenderName)?record.defenderName:null
  if(attackerName===null&&defenderName===null)return null
  return Object.freeze({attackerName,defenderName,status:'uncalibrated-preview',applied:false})
}

export function cycleFieldCommanderDraft(conflict,side,delta=1){
  if(!['attacker','defender'].includes(side)||![1,-1].includes(delta)||
    conflict?.runtime?.phase!=='formation'||conflict.runtime.formationDraft?.phase!=='review'){
    throw new Error('尚未進入部隊戰編成核對。')
  }
  const runtime=ensureFieldBattleRuntime(conflict)
  if(runtime.formationDraft?.phase!=='review')throw new Error('編成草稿已失效。')
  const names=[null,...fieldCommanderNames(conflict,side)]
  const key=side+'Name',previous=runtime.commanderDraft
  const index=names.indexOf(previous?.[key]??null)
  runtime.commanderDraft=normalizeFieldCommanderPreview(conflict,{
    ...previous,[key]:names[(index+delta+names.length)%names.length],
  })
  return runtime.commanderDraft
}

// Read only the explicitly selected hypothetical role, not a verified
// original-game army commander identity. Unknown remains unknown.
export function fieldDuelRolePreview(conflict,side,name){
  if(conflict?.kind!=='field'||!['attacker','defender'].includes(side)||
    !fieldCommanderNames(conflict,side).includes(name))return null
  const commander=normalizeFieldCommanderPreview(conflict,conflict.runtime?.commanderPreview)?.[side+'Name']
  return commander?(name===commander?'army-commander':'unit-commander'):null
}

export function ensureFieldBattleRuntime(conflict) {
  if(!conflict||conflict.kind!=='field')throw new Error('部隊戰資料不存在。')
  const current=conflict.runtime&&typeof conflict.runtime==='object'?conflict.runtime:{}
  // A saved incomplete move or tactic is not a real accepted order.
  // Do not re-evaluate historical valid orders against today's conditions.
  const phase=PHASES.has(current.phase)?current.phase:'speed'
  const saved=current.order
  const move=saved?.commandId==='move'?validFieldMoveOrder(conflict,saved.move):null
  const order=phase==='battle'&&saved&&COMMANDS.has(saved.commandId)&&
    (saved.commandId!=='move'||move)&&
    (saved.commandId!=='strategy'||TACTICS.has(saved.tacticId))
    ?{
      commandId:saved.commandId,
      ...(saved.commandId==='strategy'?{tacticId:saved.tacticId}:{}),
      ...(move?{move}:{}),
    }:null
  const day=Math.min(OBSERVED_BATTLE_SEGMENT_DAYS,
    Math.max(1,Math.floor(Number(current.day)||1)))
  const carryoverPending=day>=OBSERVED_BATTLE_SEGMENT_DAYS
  conflict.runtime={
    phase,
    speed:SPEEDS.has(current.speed)?current.speed:null,
    order,
    recordedMoves:recordedMoveOrders(conflict,current.recordedMoves,order),
    tacticalPreview:phase==='battle'?normalizeTacticalPreview(conflict,current.tacticalPreview):null,
    ordersClosed:carryoverPending||Boolean(current.ordersClosed)||order?.commandId==='end',
    commandEpoch:Number.isSafeInteger(current.commandEpoch)&&current.commandEpoch>=0?current.commandEpoch:0,
    day,
    carryoverPending,
    ambush:Boolean(current.ambush),
    moveDraft:phase!=='battle'||carryoverPending||Boolean(current.ordersClosed)||order?.commandId==='end'
      ?null:normalizeFieldMoveDraft(conflict,current.moveDraft),
    formationPlan:normalizeFormationPlan(conflict,current.formationPlan),
    commanderDraft:phase==='formation'&&current.formationDraft?.phase==='review'
      ?normalizeFieldCommanderPreview(conflict,current.commanderDraft):null,
    commanderPreview:normalizeFieldCommanderPreview(conflict,current.commanderPreview),
    formationDraft:current.phase==='battle'
      ?null:normalizeFormationDraft(conflict,current.formationDraft),
  }
  return conflict.runtime
}

export function setFieldBattlePhase(conflict,phase) {
  const runtime=ensureFieldBattleRuntime(conflict)
  if(!PHASES.has(phase))throw new Error('未知的部隊戰階段。')
  runtime.phase=phase
  return runtime
}

export function setFieldBattleSpeed(conflict,speed) {
  const runtime=ensureFieldBattleRuntime(conflict)
  if(!SPEEDS.has(speed))throw new Error('未知的戰鬥速度。')
  runtime.speed=speed
  return runtime
}

export function setFieldBattleOrder(conflict,order) {
  const runtime=ensureFieldBattleRuntime(conflict)
  if(!order||!COMMANDS.has(order.commandId))throw new Error('未知的部隊戰命令。')
  if(runtime.phase!=='battle')throw new Error('尚未進入部隊戰階段。')
  if(runtime.ordersClosed||runtime.carryoverPending){
    throw new Error('本日命令已結束，必須先進入下一個戰鬥日。')
  }
  if((order.commandId==='strategy'&&!TACTICS.has(order.tacticId))||
    (order.commandId!=='strategy'&&order.tacticId!=null)){
    throw new Error('計略命令和戰術不相符。')
  }
  const move=order.commandId==='move'?validFieldMoveOrder(conflict,order.move):null
  if(order.commandId==='move'&&!move){
    throw new Error('移動命令必須指定出征武將和合法的戰場目的地。')
  }
  if(order.commandId!=='move'&&order.move!=null){
    throw new Error('只有移動命令可以指定戰場目的地。')
  }
  const context=fieldBattleCommandContext(conflict,runtime)
  if(!fieldBattleCommandAvailable(order.commandId,context)){
    throw new Error('此命令目前條件未滿足。')
  }
  if(order.commandId==='strategy'&&!fieldBattleTacticAvailable(order.tacticId,context)){
    throw new Error('此計略目前條件未滿足。')
  }
  runtime.order={
    commandId:order.commandId,
    ...(TACTICS.has(order.tacticId)?{tacticId:order.tacticId}:{}),
    ...(move?{move}:{}),
  }
  if(move){
    runtime.recordedMoves=recordedMoveOrders(conflict,runtime.recordedMoves,runtime.order)
    runtime.tacticalPreview=orderTacticalMove(conflict,runtime.tacticalPreview,move)
  }else if(order.commandId==='wait')runtime.tacticalPreview=holdTacticalPreview(conflict,runtime.tacticalPreview)
  runtime.ordersClosed=order.commandId==='end'
  runtime.moveDraft=null
  return runtime
}

// Retained for existing integration points, but an order window can only
// reopen by completing a real one-day transition. No same-day override.
export function reopenFieldBattleOrders(conflict) {
  advanceFieldBattleDayRuntime(conflict,1)
  return ensureFieldBattleRuntime(conflict)
}

export function fieldBattleRuntimeSnapshot(conflict) {
  const runtime=ensureFieldBattleRuntime(conflict)
  return Object.freeze({
    phase:runtime.phase,
    speed:runtime.speed,
    order:runtime.order?Object.freeze({...runtime.order}):null,
    ordersClosed:runtime.ordersClosed,
    commandEpoch:runtime.commandEpoch,
    day:runtime.day,
    carryoverPending:runtime.carryoverPending,
    ambush:runtime.ambush,
  })
}


export function setFieldBattleAmbush(conflict,active){
  const runtime=ensureFieldBattleRuntime(conflict)
  runtime.ambush=Boolean(active)
  return runtime
}

export function advanceFieldBattleDayRuntime(conflict,delta=1){
  const runtime=ensureFieldBattleRuntime(conflict)
  if(delta!==1)throw new Error('每次只能前進一個戰鬥日。')
  if(runtime.phase!=='battle'||!runtime.ordersClosed){
    throw new Error('必須先結束本日命令才能推進戰鬥日。')
  }
  if(runtime.carryoverPending||runtime.day>=OBSERVED_BATTLE_SEGMENT_DAYS){
    throw new Error('30日段落已結束，不能擅自重開下一日。')
  }
  const next=advanceBattleDay(runtime.day,delta)
  runtime.tacticalPreview=advanceTacticalPreview(conflict,runtime.tacticalPreview)
  runtime.day=Math.max(1,next.day)
  runtime.carryoverPending=next.segmentComplete
  if(next.segmentComplete){
    runtime.ordersClosed=true
  }else{
    runtime.commandEpoch+=1
    runtime.ordersClosed=false
    runtime.order=null
    runtime.moveDraft=null
    runtime.ambush=false
  }
  return Object.freeze({...next})
}


// A battle day uses the same documented daily ration rule as marching.
// The manual confirms consumption during combat, but the START/day clock
// and integer rounding are still the existing engineering projection.
// Legacy/ambiguous encounters must not partially debit one side.
export function fieldBattleRationPlan(store,conflict){
  if(store?.pendingConflict!==conflict||conflict?.kind!=='field')return null
  const armies=store.state?.armies
  if(!Array.isArray(armies)||conflict.attackerArmyId===conflict.defenderArmyId||
    conflict.attacker===conflict.defender)return null
  const count=value=>Number.isSafeInteger(value)&&value>=0
  const validName=name=>typeof name==='string'&&name.length>0&&name.trim()===name
  const plan=[]
  for(const side of ['attacker','defender']){
    const id=conflict[side+'ArmyId'],faction=conflict[side],names=conflict[side+'Officers']
    if(!validName(id)||!validName(faction)||!Array.isArray(names)||!names.length||
      !names.every(validName)||new Set(names).size!==names.length)return null
    const matches=armies.filter(army=>army?.id===id)
    if(matches.length!==1)return null
    const army=matches[0]
    if(army.faction!==faction||army.status!=='engaged'||
      (side==='attacker'&&army.from!==conflict.from)||
      !count(army.food)||!count(army.troops)||army.troops!==conflict[side+'Troops']||
      army.officerCount!==names.length||!Array.isArray(army.officerNames)||
      army.officerNames.length!==names.length||new Set(army.officerNames).size!==names.length||
      !names.every(name=>army.officerNames.includes(name))||
      !count(army.starvingDaysTotal))return null
    if(armies.some(other=>other!==army&&Array.isArray(other?.officerNames)&&
      other.officerNames.some(name=>names.includes(name))))return null
    const ration=dailyFoodFor(army.troops,army.officerCount)
    const consumed=Math.min(army.food,ration),starving=consumed<ration
    const starvingDaysTotal=army.starvingDaysTotal+(starving?1:0)
    if(!count(ration)||!count(starvingDaysTotal))return null
    plan.push({army,side,ration,consumed,starving,starvingDaysTotal})
  }
  return plan
}

// The explicit day boundary and both army debits are a single durable write.
// Only isolated preview positions move; no casualty, health, strategic position or battle result is calculated.
export function advanceFieldBattleDayForStore(store,conflict=store?.pendingConflict){
  if(!conflict||store?.pendingConflict!==conflict)throw new Error('部隊戰資料已變更。')
  const previous=conflict.runtime
  const state=store.state,oldArmies=state?.armies
  const plan=fieldBattleRationPlan(store,conflict)
  try{
    const next=advanceFieldBattleDayRuntime(conflict)
    if(plan){
      state.armies=oldArmies.map(army=>{
        const entry=plan.find(item=>item.army===army)
        return entry?{...army,food:army.food-entry.consumed,dailyFood:entry.ration,
          starving:entry.starving,starvingDaysTotal:entry.starvingDaysTotal,
          lastTurnFoodConsumed:entry.consumed,lastTurnStarvingDays:entry.starving?1:0}:army
      })
    }
    store.save()
    return Object.freeze({...next,rations:plan?Object.freeze(plan.map(({side,ration,consumed,starving})=>
      Object.freeze({side,ration,consumed,starving}))):null})
  }catch(error){
    if(previous===undefined)delete conflict.runtime
    else conflict.runtime=previous
    if(plan)state.armies=oldArmies
    throw error
  }
}
