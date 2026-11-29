export const TAX_RATE_MIN=0
export const TAX_RATE_MAX=99

export function isTaxRate(value) {
  return Number.isInteger(value)&&value>=TAX_RATE_MIN&&value<=TAX_RATE_MAX
}

export function clampTaxRate(value) {
  const numeric=Number.isFinite(Number(value))?Math.round(Number(value)):TAX_RATE_MIN
  return Math.max(TAX_RATE_MIN,Math.min(TAX_RATE_MAX,numeric))
}

export function adjustTaxRate(value,delta) {
  return clampTaxRate(clampTaxRate(value)+delta)
}

// HK manual pp.20–21 confirms the months, not the intra-month timing or amount.
const TAX_SETTLEMENT_MILESTONES=Object.freeze({
  4:Object.freeze({month:4,resource:'gold',status:'blocked-unverified-formula',applied:false}),
  10:Object.freeze({month:10,resource:'food',status:'blocked-unverified-formula',applied:false}),
})

export function taxSettlementForMonth(month){
  return Number.isInteger(month)?TAX_SETTLEMENT_MILESTONES[month]??null:null
}
