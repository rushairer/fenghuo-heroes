// The HK manual describes the city total as officer-assigned plus
// unassigned soldiers. Neither the positive split nor the active/reserve
// categories have been calibrated. Never distribute a total by guessing.
const count=value=>Number.isSafeInteger(value)&&value>=0
const nameOf=row=>typeof row==='string'?row:row?.name
const validName=name=>typeof name==='string'&&name.length>0&&name.trim()===name

// The partial ledger records proven zero balances. A separate complete
// allocation ledger records explicitly assigned soldiers, never guessed splits.
// Existing march/transfer mutation boundaries invalidate both when uncertain.
export function validKnownZeroTroopOfficers(city){
  if(!Object.hasOwn(city,'knownZeroTroopOfficers'))return true
  const names=city.knownZeroTroopOfficers
  return Array.isArray(names)&&names.length>0&&new Set(names).size===names.length&&
    names.every(name=>validName(name)&&Array.isArray(city.officers)&&
      city.officers.filter(row=>row?.name===name).length===1)
}

export function validOfficerTroopAllocations(city){
  if(!Object.hasOwn(city,'officerTroopAllocations'))return true
  const rows=city.officerTroopAllocations,roster=city.officers
  if(Object.hasOwn(city,'knownZeroTroopOfficers')||!count(city.troops)||!Array.isArray(roster)||
    city.officerCount!==roster.length||!Array.isArray(rows)||rows.length!==roster.length||!rows.length||
    !roster.every(row=>validName(row?.name)&&['officer','ruler'].includes(row.role))||
    new Set(roster.map(row=>row.name)).size!==roster.length)return false
  const names=new Set(roster.map(row=>row.name))
  let sum=0
  for(const row of rows){
    if(!row||!names.delete(row.name)||!count(row.troops))return false
    sum+=row.troops
    if(!count(sum)||sum>city.troops)return false
  }
  return names.size===0
}

// Read the historical single-officer scalar or a complete multi-officer
// dispatch snapshot. The snapshot is not a casualty model: settlement
// separately checks that its total still matches the surviving army.
export function marchAssignedTroopRows(army){
  const names=army?.officerNames, marker=army?.marchAssignedTroops
  if(!Array.isArray(names)||!names.length)return null
  if(count(marker)&&marker>0&&names.length===1&&
    typeof names[0]==='string'&&names[0].trim()){
    return [{name:names[0],troops:marker}]
  }
  if(!Array.isArray(marker)||names.length<2||marker.length!==names.length||
    army.officerCount!==names.length||!names.every(validName)||
    new Set(names).size!==names.length)return null
  const remaining=new Set(names)
  let sum=0
  for(const row of marker){
    if(!row||!remaining.delete(row.name)||!count(row.troops))return null
    sum+=row.troops
    if(!count(sum))return null
  }
  return sum>0&&remaining.size===0?marker:null
}

export function withoutKnownZeroTroops(city){
  const next={...city}
  delete next.knownZeroTroopOfficers
  delete next.officerTroopAllocations
  return next
}

export function cityTroopBreakdown(store,cityId){
  const state=store?.state,city=state?.cities?.[cityId]
  const total=count(city?.troops)?city.troops:null
  const result=(status,officers=[],assigned=null,unassigned=null)=>Object.freeze({
    total,assigned,unassigned,status,
    officers:Object.freeze(officers.map(row=>Object.freeze(row))),
  })
  if(!city||total===null||!store.mapProfile?.canonical||
    !Object.hasOwn(store.mapProfile.cityById??{},cityId)||
    ![189,200,215].includes(state.scenarioYear)||
    !['scenarioOwnershipStatus','scenarioEconomyStatus','scenarioOfficerPlacementStatus']
      .every(key=>state[key]==='source-backed-'+state.scenarioYear))return result('unverified')
  if(!Array.isArray(city.officers)||city.officerCount!==city.officers.length||
    !city.officers.every(row=>validName(row?.name)&&['officer','ruler'].includes(row.role))||
    new Set(city.officers.map(row=>row.name)).size!==city.officers.length)return result('invalid-roster')
  const allRows=Object.values(state.cities).flatMap(c=>Array.isArray(c?.officers)?c.officers:[])
  const armies=Array.isArray(state.armies)?state.armies:[]
  const stationed=[]
  for(const row of city.officers){
    if(allRows.filter(other=>nameOf(other)===row.name).length!==1)return result('invalid-roster')
    const deployed=armies.filter(army=>Array.isArray(army?.officerNames)&&
      army.officerNames.some(name=>typeof name==='string'&&name.trim()===row.name))
    if(deployed.length>1||deployed.some(army=>army.faction!==city.owner||
      army.officerNames.filter(name=>typeof name==='string'&&name.trim()===row.name).length!==1))
      return result('invalid-roster')
    if(!deployed.length)stationed.push({name:row.name,troops:null})
  }
  if(!validKnownZeroTroopOfficers(city)||!validOfficerTroopAllocations(city))return result('invalid-roster')
  const active=armies.some(army=>army?.from===cityId||
    army?.officerNames?.some?.(name=>city.officers.some(row=>row.name===String(name).trim())))
  if(city.officerTroopAllocations&&!active){
    const balances=new Map(city.officerTroopAllocations.map(row=>[row.name,row.troops]))
    const rows=stationed.map(row=>({...row,troops:balances.get(row.name)}))
    const assigned=rows.reduce((sum,row)=>sum+row.troops,0)
    return result('explicit-allocation',rows,assigned,total-assigned)
  }
  // A zero sum of nonnegative soldier balances determines every stationed
  // officer's balance, but says nothing about soldiers already on the map.
  if(total===0)return result('derived-zero-total',stationed.map(row=>({...row,troops:0})),0,0)
  // A complete, empty city roster has no officer to own city soldiers.
  // This is an accounting inference, not proof of an original reserve UI.
  if(city.officers.length===0&& !armies.some(army=>army?.from===cityId))
    return result('derived-empty-roster',[],0,total)
  // Do not trust a persisted allocation while the city's dispatch ledger
  // is active, even if an old or externally edited save retained it.
  if(city.knownZeroTroopOfficers&&!armies.some(army=>army?.from===cityId||
    army?.officerNames?.some?.(name=>city.officers.some(row=>row.name===name)))){
    const known=new Set(city.knownZeroTroopOfficers)
    const rows=stationed.map(row=>({...row,troops:known.has(row.name)?0:null}))
    if(rows.every(row=>row.troops===0))return result('known-zero-officers',rows,0,total)
    return result('partial-known-zero',rows)
  }
  return result('unknown-split',stationed)
}

export function stationedOfficerTroops(store,cityId,officerName){
  return cityTroopBreakdown(store,cityId).officers.find(row=>row.name===officerName)?.troops??null
}
