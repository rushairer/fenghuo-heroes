import { cityTroopBreakdown, withoutKnownZeroTroops } from './city-troop-breakdown.js'

// Existing soldiers only. This is a provisional conservation transaction,
// not a recruitment price, capacity rule or measured original input flow.
function snapshot(store,cityId){
  const city=store?.state?.cities?.[cityId]
  if(!city||store.mode!=='inspection'||store.pendingConflict||
    store.inspectionCategoryForActive()!=='military'||city.owner!==store.humanFaction)
    throw Error('只可在本國軍備視察月分配兵力。')
  const b=cityTroopBreakdown(store,cityId)
  if(b.unassigned===null||!b.officers.length||b.officers.length!==city.officers?.length||
    (store.state.armies??[]).some(a=>a?.from===cityId||
      a?.officerNames?.some?.(name=>city.officers.some(row=>row.name===String(name).trim()))))
    throw Error('兵力分配尚未完整確認，或部隊仍在行軍。')
  return Object.freeze({cityId,total:b.total,unassigned:b.unassigned,
    officers:Object.freeze(b.officers.map(row=>Object.freeze({...row})))})
}
export function newTroopAllocationDraft(store,cityId){
  return snapshot(store,cityId)
}
export function commitTroopAllocation(store,draft,officerName,amount){
  const current=snapshot(store,draft?.cityId)
  if(JSON.stringify(current)!==JSON.stringify(draft))throw Error('兵力資料已變更，請重新核對。')
  const officer=current.officers.find(row=>row.name===officerName)
  if(!officer||!Number.isSafeInteger(amount)||amount<0||amount>officer.troops+current.unassigned)
    throw Error('分配兵數超出可用兵力。')
  if(amount===officer.troops)return current
  const state=store.state,previousCities=state.cities,previousLog=Array.isArray(state.log)?[...state.log]:state.log
  const next=withoutKnownZeroTroops(state.cities[current.cityId])
  next.officerTroopAllocations=current.officers.map(row=>({...row,troops:row.name===officerName?amount:row.troops}))
  try{
    state.cities={...previousCities,[current.cityId]:next}
    store.addLog(officerName+' 所屬兵調整為 '+amount+'（暫定分配）。')
    store.save()
  }catch(error){
    state.cities=previousCities
    state.log=previousLog
    throw error
  }
  return snapshot(store,current.cityId)
}
