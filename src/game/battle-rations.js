import { battleParticipants } from './battle-participants.js'
import { dailyFoodFor } from './march.js'

const count=value=>Number.isSafeInteger(value)&&value>=0
const validName=value=>typeof value==='string'&&value.length>0&&value.trim()===value

// Shared resource-owner validation for field and siege day settlements.
// This is a conservation boundary, not an original casualty or clock formula.
export function battleArmyRationPlan(store,conflict){
  if(!conflict||store?.pendingConflict!==conflict)return null
  const state=store.state
  const participants=battleParticipants(state,conflict)
  if(!participants)return null
  const sides=conflict.kind==='field'?['attacker','defender']:['attacker']
  const status=conflict.kind==='field'?'engaged':'besieging'
  const plan=[]
  for(const side of sides){
    const army=participants[side],names=conflict[side+'Officers']
    if(!Array.isArray(names)||!names.length||!names.every(validName)||
      new Set(names).size!==names.length||army.status!==status||
      (side==='attacker'&&(army.from!==conflict.from||
        (conflict.kind==='siege'&&!validName(conflict.from))))||
      !count(army.food)||!count(army.troops)||army.troops!==conflict[side+'Troops']||
      army.officerCount!==names.length||!Array.isArray(army.officerNames)||
      army.officerNames.length!==names.length||new Set(army.officerNames).size!==names.length||
      !names.every(name=>army.officerNames.includes(name))||
      !count(army.starvingDaysTotal))return null
    if(state.armies.some(other=>other!==army&&Array.isArray(other?.officerNames)&&
      other.officerNames.some(name=>names.includes(name))))return null
    const ration=dailyFoodFor(army.troops,army.officerCount)
    const consumed=Math.min(army.food,ration),starving=consumed<ration
    const starvingDaysTotal=army.starvingDaysTotal+(starving?1:0)
    if(!count(ration)||!count(starvingDaysTotal))return null
    plan.push({army,side,ration,consumed,starving,starvingDaysTotal})
  }
  return plan
}

// Stage a day transition on a detached runtime, then publish runtime and
// the resource ledger together. Preserve the original references and property
// presence on failed storage; legacy preview-only days still debit nothing.
export function commitBattleDay(store,conflict,plan,advance){
  if(!conflict||store?.pendingConflict!==conflict)throw new Error('戰鬥資料已變更。')
  const state=store.state,oldArmies=state?.armies
  const hadRuntime=Object.hasOwn(conflict,'runtime'),previous=conflict.runtime
  const staged={...conflict}
  if(hadRuntime)staged.runtime=structuredClone(previous)
  const next=advance(staged)
  const newArmies=plan?oldArmies.map(army=>{
    const entry=plan.find(item=>item.army===army)
    return entry?{...army,food:army.food-entry.consumed,dailyFood:entry.ration,
      starving:entry.starving,starvingDaysTotal:entry.starvingDaysTotal,
      lastTurnFoodConsumed:entry.consumed,lastTurnStarvingDays:entry.starving?1:0}:army
  }):oldArmies
  try{
    conflict.runtime=staged.runtime
    if(plan)state.armies=newArmies
    store.save()
    return next
  }catch(error){
    if(hadRuntime)conflict.runtime=previous
    else delete conflict.runtime
    if(plan)state.armies=oldArmies
    throw error
  }
}
