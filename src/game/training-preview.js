import { stationedOfficerListForCity, stationedOfficerMorale } from './officer-roster.js'
import { stationedOfficerTroops } from './city-troop-breakdown.js'

// Prices, increments, eligibility and caps are not calibrated. No training is executed.
export function trainingPreview(store,cityId){
  const fail=reason=>Object.freeze({ok:false,reason,rows:Object.freeze([])})
  if(!store?.state||store.mode!=='inspection'||store.inspectionCategoryForActive()!=='military'||store.pendingConflict)
    return fail('只可在軍備視察月準備訓練。')
  const city=store.state.cities?.[cityId]
  if(!city||!Object.hasOwn(store.mapProfile?.cityById??{},cityId)||city.owner!==store.humanFaction)
    return fail('只能在本國城池準備訓練。')
  if(!Number.isSafeInteger(city.gold)||city.gold<0)return fail('城內金資料無效。')
  const roster=stationedOfficerListForCity(store,cityId)
  const deployed=new Set((store.state.armies??[]).flatMap(army=>Array.isArray(army?.officerNames)?army.officerNames:[]))
  const rows=roster.rows.filter(row=>!deployed.has(row.name)).map(row=>Object.freeze({
    name:row.name,role:row.role,
    troops:stationedOfficerTroops(store,cityId,row.name),
    morale:stationedOfficerMorale(store,cityId,row.name),
  }))
  if(!rows.length)return fail('沒有可查看的武將。')
  return Object.freeze({ok:true,cityId,gold:city.gold,cityAssignmentVerified:roster.cityAssignmentVerified,
    cost:null,moraleGain:null,rows:Object.freeze(rows)})
}
