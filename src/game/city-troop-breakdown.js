// The HK manual describes the city total as officer-assigned plus
// unassigned soldiers. Neither the positive split nor the active/reserve
// categories have been calibrated. Never distribute a total by guessing.
const count=value=>Number.isSafeInteger(value)&&value>=0
const nameOf=row=>typeof row==='string'?row:row?.name
const validName=name=>typeof name==='string'&&name.length>0&&name.trim()===name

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
  // A zero sum of nonnegative soldier balances determines every stationed
  // officer's balance, but says nothing about soldiers already on the map.
  if(total===0)return result('derived-zero-total',stationed.map(row=>({...row,troops:0})),0,0)
  // A complete, empty city roster has no officer to own city soldiers.
  // This is an accounting inference, not proof of an original reserve UI.
  if(city.officers.length===0&& !armies.some(army=>army?.from===cityId))
    return result('derived-empty-roster',[],0,total)
  return result('unknown-split',stationed)
}

export function stationedOfficerTroops(store,cityId,officerName){
  return cityTroopBreakdown(store,cityId).officers.find(row=>row.name===officerName)?.troops??null
}
