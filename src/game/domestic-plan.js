// HK manual pp.20–23: development, welfare and defense can recur monthly.
// Defense reuses the provisional officer/budget draft; its exact UI is unmeasured.
// The legacy domesticPlans save key is retained for compatibility.
export const DOMESTIC_PLAN_COMMANDS=Object.freeze(['develop','welfare','defense'])
export function isDomesticPlanCommand(id){return DOMESTIC_PLAN_COMMANDS.includes(id)}
export function domesticPlanCategory(id){
  return isDomesticPlanCommand(id)?(id==='defense'?'military':'domestic'):null
}
export function validDomesticPlan(plan){
  return Boolean(plan)&&typeof plan==='object'&&!Array.isArray(plan)&&
    typeof plan.owner==='string'&&plan.owner.trim().length>0&&
    typeof plan.officerName==='string'&&plan.officerName.trim()===plan.officerName&&plan.officerName.length>0&&
    Number.isSafeInteger(plan.gold)&&plan.gold>0&&
    ['source-backed-city-officers','provisional-faction-roster'].includes(plan.evidence)&&
    plan.status==='configured-unapplied'
}
export function domesticPlanForCity(store,cityId,commandId){
  if(!isDomesticPlanCommand(commandId))return null
  const city=store?.state?.cities?.[cityId],plan=city?.domesticPlans?.[commandId]
  return validDomesticPlan(plan)&&plan.owner===city.owner?Object.freeze({...plan}):null
}

/**
 * A configured officer cannot be promised to two recurring duties at once.
 * Scope by owner (scaffold has faction-wide names, not verified placement).
 * Exclude the slot being edited; do not reserve stale former-owner plans.
 * Legacy overlapping plans remain loadable and can be cleared/reassigned.
 * This is a configuration guard, not monthly execution or a march lock.
 */
export function reservedDomesticOfficerNames(store,cityId,commandId){
  if(!isDomesticPlanCommand(commandId))return new Set()
  const owner=store?.state?.cities?.[cityId]?.owner
  const reserved=new Set()
  if(!owner||owner==='neutral')return reserved
  for(const [otherId,city] of Object.entries(store.state.cities)){
    if(city?.owner!==owner)continue
    for(const id of DOMESTIC_PLAN_COMMANDS){
      if(otherId===cityId&&id===commandId)continue
      const plan=domesticPlanForCity(store,otherId,id)
      if(plan)reserved.add(plan.officerName)
    }
  }
  return reserved
}
