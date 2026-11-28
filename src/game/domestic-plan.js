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
