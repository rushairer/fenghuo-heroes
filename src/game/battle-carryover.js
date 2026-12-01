import { OBSERVED_BATTLE_SEGMENT_DAYS } from './battle-time-parity.js'
import { fieldBattleRationPlan } from './field-battle-runtime.js'
import { siegeAttackerRationPlan } from './siege-runtime.js'

// Single-human engineering intermission only. The manuals describe monthly
// continuation, not this browser's explicit day clock or ordering of rulers.
export function battleCarryoverReady(state,conflict){
  if(!state||!Array.isArray(state.humanFactions)||state.humanFactions.length!==1||
    state.activeHumanIndex!==0||!conflict||conflict.attacker!==state.humanFactions[0])return false
  const runtime=conflict.runtime,segment=conflict.battleSegment??1
  if(!runtime||runtime.day!==OBSERVED_BATTLE_SEGMENT_DAYS||runtime.carryoverPending!==true||
    !Number.isSafeInteger(segment)||segment<1||segment>=Number.MAX_SAFE_INTEGER)return false
  const store={state,pendingConflict:conflict}
  if(conflict.kind==='field'){
    if(runtime.phase!=='battle'||runtime.ordersClosed!==true||
      !Number.isSafeInteger(runtime.commandEpoch)||runtime.commandEpoch<0||
      runtime.commandEpoch>=Number.MAX_SAFE_INTEGER)return false
    return Boolean(fieldBattleRationPlan(store,conflict))
  }
  if(conflict.kind==='siege')return runtime.phase==='siege'&&Boolean(siegeAttackerRationPlan(store,conflict))
  return false
}

// Copy on write: the suspended snapshot remains untouched if saving fails.
// Preserve formation, speed, destinations, and the persistent army balances.
// No ration, casualty, winner or movement is settled by the reset itself.
export function resumeBattleSegment(conflict){
  const runtime={...conflict.runtime,day:1,carryoverPending:false,moveDraft:null}
  if(conflict.kind==='field'){
    Object.assign(runtime,{ordersClosed:false,order:null,ambush:false,commandEpoch:runtime.commandEpoch+1})
  }else{
    Object.assign(runtime,{usedOfficerNames:[],lastAttackIntent:null})
  }
  return {...conflict,battleSegment:(conflict.battleSegment??1)+1,runtime}
}
