import { officerStatusProjection, validOfficerMorale } from './officer-roster.js'
import { marchAssignedTroopRows, validOfficerTroopAllocations } from './city-troop-breakdown.js'

// Read the authoritative live source row while a named officer is deployed.
// Do not turn a faction roster or an army-wide statistic into a personal value.
function attackerStatus(store,conflict,name){
  const base=officerStatusProjection({name,role:null})
  const state=store?.state
  if(!state||!store.mapProfile?.canonical||store.pendingConflict!==conflict||
    ![189,200,215].includes(state.scenarioYear)||
    !['scenarioOwnershipStatus','scenarioEconomyStatus','scenarioOfficerPlacementStatus']
      .every(key=>state[key]==='source-backed-'+state.scenarioYear))return base
  const armies=Array.isArray(state.armies)?state.armies:[]
  const matches=armies.filter(army=>army?.id===conflict.armyId)
  if(matches.length!==1)return base
  const army=matches[0]
  if(army.faction!==conflict.attacker||army.from!==conflict.from||army.status!=='besieging'||
    !Array.isArray(army.officerNames)||army.officerNames.filter(n=>n===name).length!==1||
    armies.some(other=>other!==army&&Array.isArray(other?.officerNames)&&
      other.officerNames.some(n=>typeof n==='string'&&n.trim()===name)))return base
  const city=state.cities?.[army.from]
  if(!Object.hasOwn(store.mapProfile.cityById??{},army.from)||city?.owner!==army.faction||
    !Array.isArray(city.officers)||city.officerCount!==city.officers.length)return base
  const people=Object.values(state.cities).flatMap(c=>Array.isArray(c?.officers)?c.officers:[])
    .filter(row=>(typeof row==='string'?row:row?.name)===name)
  const person=city.officers.find(row=>row?.name===name&&['officer','ruler'].includes(row.role))
  if(!person||people.length!==1)return base
  const morale=validOfficerMorale(person.morale)?person.morale:null
  const snapshot=marchAssignedTroopRows(army)
  const exact=snapshot&&army.troops===conflict.attackerTroops&&
    snapshot.reduce((sum,row)=>sum+row.troops,0)===army.troops&&
    army.starving===false&&army.lastTurnStarvingDays===0&&army.starvingDaysTotal===0&&
    Array.isArray(city.officerTroopAllocations)&&validOfficerTroopAllocations(city)&&
    snapshot.every(entry=>city.officerTroopAllocations.find(row=>row.name===entry.name)?.troops===0)&&
    !armies.some(other=>other!==army&&(other?.from===army.from||
      (Array.isArray(other?.officerNames)&&other.officerNames.some(n=>
        city.officers.some(row=>row.name===n)))))
  const troops=exact?snapshot.find(row=>row.name===name)?.troops??null:null
  if(morale===null&&troops===null)return base
  return Object.freeze({...base,morale,troops,evidence:'explicit-runtime-deployed-officer; tactical-effects-unverified'})
}

// Only conflict participants, never a faction-wide opening roster or
// invented tactical positions. Unknown officer values stay unknown.
export function siegeInspectionRows(conflict,store=null){
  if(conflict?.kind!=='siege')return Object.freeze([])
  const rows=[]
  for(const side of ['attacker','defender']){
    const names=conflict[side+'Officers']
    if(!Array.isArray(names))continue
    for(const name of new Set(names.filter(n=>typeof n==='string').map(n=>n.trim()).filter(Boolean))){
      rows.push(Object.freeze({side,status:side==='attacker'?attackerStatus(store,conflict,name):officerStatusProjection({name,role:null})}))
    }
  }
  return Object.freeze(rows)
}

export function siegeStrengthRows(conflict){
  if(conflict?.kind!=='siege')return Object.freeze([])
  const value=(key)=>Number.isFinite(conflict[key])?conflict[key]:null
  return Object.freeze(['attacker','defender'].map(side=>Object.freeze({
    side,troops:value(side+'Troops'),attack:value(side+'Attack'),morale:value(side+'Morale'),
  })))
}
