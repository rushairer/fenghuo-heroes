import { formationOfficerNames, normalizeFormationDraft, normalizeFormationPlan } from './battle-formation.js'
import { OBSERVED_BATTLE_SEGMENT_DAYS } from './battle-time-parity.js'
import { battleArmyRationPlan, commitBattleDay } from './battle-rations.js'
import { uniqueBattleArmy } from './battle-participants.js'

import { validFieldMoveOrder, normalizeFieldMoveDraft } from './field-battle-move.js'

const PHASES=new Set(['speed','formation','siege'])
const SPEEDS=new Set(['normal','fast'])

export const SIEGE_RUNTIME_EVIDENCE=Object.freeze({
  targetEdition:'zh-hk-manual',
  attackEffect:'lowers-city-defense-rate',
  lowerDefenseEffect:'raises-probability-of-entering-city-unit-battle',
  headquarters:'fixed-after-placement',
  commander:'attacker-commander-guards-headquarters-and-may-move',
  commanderDefeat:'attacker-loses-surviving-officers-captured',
  deploymentPoints:'map-specific-triangle-markers',
  unitOrdersPerDay:1,
  dayAdvance:'explicit-engineering-preview',
  carryover:'manual-confirmed-monthly-resumption',
  previewSegmentDays:OBSERVED_BATTLE_SEGMENT_DAYS,
  numericDefenseDelta:'unverified',
  entryBattleProbability:'unverified',
})

export function ensureSiegeRuntime(conflict){
  if(!conflict||conflict.kind!=='siege')throw new Error('攻城資料不存在。')
  const current=conflict.runtime&&typeof conflict.runtime==='object'?conflict.runtime:{}
  // Same conservative preview boundary as field battle; the manual confirms
  // monthly resumption, not an exact 30-day siege clock.
  const day=Number.isSafeInteger(current.day)&&current.day>=1
    ?Math.min(current.day,OBSERVED_BATTLE_SEGMENT_DAYS):1
  const names=formationOfficerNames(conflict)
  const usedOfficerNames=Array.isArray(current.usedOfficerNames)
    ?[...new Set(current.usedOfficerNames.filter(name=>names.includes(name)))]:[]
  const recordedMoves=[]
  for(const candidate of Array.isArray(current.recordedMoves)?current.recordedMoves:[]){
    const move=validFieldMoveOrder(conflict,candidate)
    if(!move)continue
    const index=recordedMoves.findIndex(item=>item.officerName===move.officerName)
    if(index<0)recordedMoves.push(move)
    else recordedMoves[index]=move
  }
  const draft=normalizeFieldMoveDraft(conflict,current.moveDraft)
  conflict.runtime={
    recordedMoves,
    moveDraft:current.phase==='siege'&&day<OBSERVED_BATTLE_SEGMENT_DAYS&&
      draft?.phase==='destination'&&!usedOfficerNames.includes(draft.officerName)?draft:null,
    day,
    carryoverPending:day>=OBSERVED_BATTLE_SEGMENT_DAYS,
    usedOfficerNames,
    phase:PHASES.has(current.phase)?current.phase:'speed',
    speed:SPEEDS.has(current.speed)?current.speed:null,
    attackOrders:Math.max(0,Math.floor(Number(current.attackOrders)||0)),
    defenseRateSnapshot:Number.isFinite(current.defenseRateSnapshot)
      ?current.defenseRateSnapshot
      :Number.isFinite(conflict.defenderDefense)?conflict.defenderDefense:null,
    lastAttackIntent:current.lastAttackIntent&&typeof current.lastAttackIntent==='object'
      ?{...current.lastAttackIntent}
      :null,
    commanderDraftName:formationOfficerNames(conflict).includes(current.commanderDraftName)
      ?current.commanderDraftName:null,
    commanderPreview:normalizeSiegeCommanderPreview(conflict,current.commanderPreview),
    formationPlan:normalizeFormationPlan(conflict,current.formationPlan),
    formationDraft:current.phase==='siege'
      ?null:normalizeFormationDraft(conflict,current.formationDraft),
  }
  return conflict.runtime
}

// Commander selection is a semantic preview; no headquarters position,
// resource transfer, unit placement or defeat/capture effect is inferred.
function normalizeSiegeCommanderPreview(conflict,preview){
  if(!preview||!formationOfficerNames(conflict).includes(preview.officerName))return null
  return Object.freeze({officerName:preview.officerName,status:'uncalibrated-preview',applied:false})
}

export function siegeCommanderCandidate(conflict){
  const names=formationOfficerNames(conflict)
  const draft=conflict?.runtime?.commanderDraftName
  return names.includes(draft)?draft:names[0]??null
}

export function cycleSiegeCommander(conflict){
  const runtime=ensureSiegeRuntime(conflict)
  if(runtime.phase!=='formation'||runtime.formationDraft?.phase!=='review'){
    throw new Error('尚未進入攻城編成核對。')
  }
  const names=formationOfficerNames(conflict)
  if(!names.length)return null
  const index=names.indexOf(siegeCommanderCandidate(conflict))
  runtime.commanderDraftName=names[(index+1)%names.length]
  return runtime.commanderDraftName
}

export function confirmSiegeCommander(conflict){
  const runtime=ensureSiegeRuntime(conflict)
  if(runtime.phase!=='formation'||runtime.formationDraft?.phase!=='review'){
    throw new Error('尚未進入攻城編成核對。')
  }
  const officerName=siegeCommanderCandidate(conflict)
  runtime.commanderPreview=normalizeSiegeCommanderPreview(conflict,{officerName})
  runtime.commanderDraftName=null
  return runtime.commanderPreview
}

export function setSiegePhase(conflict,phase){
  const runtime=ensureSiegeRuntime(conflict)
  if(!PHASES.has(phase))throw new Error('未知的攻城階段。')
  runtime.phase=phase
  return runtime
}

export function setSiegeSpeed(conflict,speed){
  const runtime=ensureSiegeRuntime(conflict)
  if(!SPEEDS.has(speed))throw new Error('未知的攻城速度。')
  runtime.speed=speed
  return runtime
}

export function queueSiegeAttackIntent(conflict,officerName){
  const runtime=ensureSiegeRuntime(conflict)
  if(runtime.phase!=='siege')throw new Error('尚未進入攻城階段。')
  if(runtime.carryoverPending)throw new Error('30日工程段落已結束，待校準跨月續戰。')
  if(!formationOfficerNames(conflict).includes(officerName))throw new Error('必須指定參戰的己方武將。')
  if(runtime.usedOfficerNames.includes(officerName))throw new Error('此部隊本日已接受命令。')
  runtime.usedOfficerNames.push(officerName)
  if(runtime.moveDraft?.officerName===officerName)runtime.moveDraft=null
  runtime.attackOrders+=1
  runtime.lastAttackIntent={
    sequence:runtime.attackOrders,
    day:runtime.day,
    officerName,
    effect:'lower-defense-rate',
    numericDelta:null,
    entryBattleProbability:null,
  }
  return Object.freeze({...runtime.lastAttackIntent})
}

// Move and attack share the same unit/day budget. No physical motion is applied.
export function queueSiegeMoveIntent(conflict,candidate){
  const runtime=ensureSiegeRuntime(conflict)
  if(runtime.phase!=='siege')throw new Error('尚未進入攻城階段。')
  if(runtime.carryoverPending)throw new Error('30日工程段落已結束，待校準跨月續戰。')
  const move=validFieldMoveOrder(conflict,candidate)
  if(!move)throw new Error('移動武將或目的地無效。')
  if(runtime.usedOfficerNames.includes(move.officerName))throw new Error('此部隊本日已接受命令。')
  runtime.usedOfficerNames.push(move.officerName)
  const index=runtime.recordedMoves.findIndex(item=>item.officerName===move.officerName)
  if(index<0)runtime.recordedMoves.push(move)
  else runtime.recordedMoves[index]=move
  runtime.moveDraft=null
  return move
}

// Explicit command-day transition only. Persistent army provisions are
// settled by advanceSiegeDayForStore; no automatic clock or battle result.
export function advanceSiegeOrderDay(conflict){
  const runtime=ensureSiegeRuntime(conflict)
  if(runtime.phase!=='siege')throw new Error('尚未進入攻城階段。')
  if(runtime.carryoverPending)throw new Error('30日工程段落已結束，待校準跨月續戰。')
  runtime.day+=1
  runtime.carryoverPending=runtime.day>=OBSERVED_BATTLE_SEGMENT_DAYS
  runtime.usedOfficerNames=[]
  runtime.moveDraft=null
  return runtime.day
}

export function siegeRuntimeSnapshot(conflict){
  const runtime=ensureSiegeRuntime(conflict)
  return Object.freeze({
    phase:runtime.phase,
    speed:runtime.speed,
    day:runtime.day,
    carryoverPending:runtime.carryoverPending,
    usedOfficerNames:Object.freeze([...runtime.usedOfficerNames]),
    attackOrders:runtime.attackOrders,
    defenseRateSnapshot:runtime.defenseRateSnapshot,
    lastAttackIntent:runtime.lastAttackIntent?Object.freeze({...runtime.lastAttackIntent}):null,
  })
}

// Manual-confirmed headquarters role, projected from the actual besieging
// army. The army ledger remains the sole resource owner until a calibrated
// tactical transfer exists. No position or deployed entity is synthesized.
export function siegeHeadquartersProjection(store,conflict){
  if(conflict?.kind!=='siege')return null
  const candidateArmy=uniqueBattleArmy(store?.state,conflict.armyId)
  const army=candidateArmy?.faction===conflict.attacker?candidateArmy:null
  const amount=value=>Number.isSafeInteger(value)&&value>=0?value:null
  const candidate=conflict.runtime?.commanderPreview?.officerName
  const commanderName=formationOfficerNames(conflict).includes(candidate)?candidate:null
  return Object.freeze({
    commanderName,
    commanderMayMove:true,
    fixedAfterPlacement:true,
    position:null,
    deployed:false,
    resourceSource:army?'attacker-army-ledger':'unavailable',
    gold:amount(army?.gold),
    food:amount(army?.food),
  })
}

// Only the besieging army's carried provisions have an identified resource
// owner. Do not infer that defenders consume the entire city treasury/rice
// stock, or that a city roster is the deployed defending force.
export function siegeAttackerRationPlan(store,conflict){
  const plan=conflict?.kind==='siege'?battleArmyRationPlan(store,conflict):null
  if(!plan)return null
  const {side,...entry}=plan[0]
  return entry
}

// Close one explicit preview day and debit the actual attacking army in a
// single durable write. Legacy or ambiguous saves still advance the preview
// without a debit; the defending city's stock is never touched.
export function advanceSiegeDayForStore(store,conflict=store?.pendingConflict){
  if(!conflict||store?.pendingConflict!==conflict)throw new Error('攻城資料已變更。')
  const plan=siegeAttackerRationPlan(store,conflict)
  const day=commitBattleDay(store,conflict,plan?[plan]:null,advanceSiegeOrderDay)
  return Object.freeze({day,carryoverPending:conflict.runtime.carryoverPending,
    ration:plan?Object.freeze({ration:plan.ration,consumed:plan.consumed,starving:plan.starving}):null})
}
