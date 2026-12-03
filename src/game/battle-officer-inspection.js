import { officerDuelInventory } from './officer-duel-inventory.js'
import { officerStatusProjection, validOfficerMorale } from './officer-roster.js'
import { marchAssignedTroopRows, validOfficerTroopAllocations } from './city-troop-breakdown.js'

// Read the authoritative live source row while a named officer is deployed.
// Do not turn a faction roster or an army-wide statistic into a personal value.
function deployedStatus(store,conflict,side,name){
  const base=officerStatusProjection({name,role:null})
  const state=store?.state
  if(!state||!store.mapProfile?.canonical||store.pendingConflict!==conflict||
    ![189,200,215].includes(state.scenarioYear)||
    !['scenarioOwnershipStatus','scenarioEconomyStatus','scenarioOfficerPlacementStatus']
      .every(key=>state[key]==='source-backed-'+state.scenarioYear))return base
  const armies=Array.isArray(state.armies)?state.armies:[]
  const siege=conflict.kind==='siege'
  if(siege&&side!=='attacker')return base
  const armyId=siege?conflict.armyId:conflict[side+'ArmyId']
  if(typeof armyId!=='string'||!armyId.trim())return base
  if(!siege&&conflict.attackerArmyId===conflict.defenderArmyId)return base
  const matches=armies.filter(army=>army?.id===armyId)
  if(matches.length!==1)return base
  const army=matches[0]
  if(army.faction!==conflict[side]||
    (side==='attacker'&&army.from!==conflict.from)||army.status!==(siege?'besieging':'engaged')||
    !Array.isArray(army.officerNames)||army.officerNames.filter(n=>typeof n==='string'&&n.trim()===name).length!==1||
    !army.officerNames.includes(name)||
    armies.some(other=>other!==army&&Array.isArray(other?.officerNames)&&
      other.officerNames.some(n=>typeof n==='string'&&n.trim()===name)))return base
  const city=state.cities?.[army.from]
  if(!Object.hasOwn(store.mapProfile.cityById??{},army.from)||city?.owner!==army.faction||
    !Array.isArray(city.officers)||city.officerCount!==city.officers.length)return base
  const people=Object.values(state.cities??{}).flatMap(c=>Array.isArray(c?.officers)?c.officers:[])
    .filter(row=>String(typeof row==='string'?row:row?.name??'').trim()===name)
  const person=city.officers.find(row=>row?.name===name&&['officer','ruler'].includes(row.role))
  if(!person||people.length!==1)return base
  const morale=validOfficerMorale(person.morale)?person.morale:null
  const snapshot=marchAssignedTroopRows(army)
  const exact=snapshot&&army.troops===conflict[side+'Troops']&&
    snapshot.reduce((sum,row)=>sum+row.troops,0)===army.troops&&
    army.starving===false&&army.lastTurnStarvingDays===0&&army.starvingDaysTotal===0&&
    Array.isArray(city.officerTroopAllocations)&&validOfficerTroopAllocations(city)&&
    snapshot.every(entry=>city.officerTroopAllocations.find(row=>row.name===entry.name)?.troops===0)&&
    !armies.some(other=>other!==army&&(other?.from===army.from||
      (Array.isArray(other?.officerNames)&&other.officerNames.some(n=>
        city.officers.some(row=>row.name===String(n).trim())))))
  const troops=exact?snapshot.find(row=>row.name===name)?.troops??null:null
  const inventory=officerDuelInventory(person)
  if(morale===null&&troops===null&&inventory===null)return base
  return Object.freeze({...base,morale,troops,...(inventory===null?{}:{duelWeaponInventory:inventory}),evidence:'explicit-runtime-deployed-officer; tactical-effects-unverified'})
}

// Only conflict participants, never a faction-wide opening roster or
// invented tactical positions. Unknown officer values stay unknown.
export function battleOfficerInspectionRows(conflict,store=null){
  if(!['siege','field'].includes(conflict?.kind))return Object.freeze([])
  const rows=[]
  for(const side of ['attacker','defender']){
    const names=conflict[side+'Officers']
    if(!Array.isArray(names))continue
    for(const name of new Set(names.filter(n=>typeof n==='string').map(n=>n.trim()).filter(Boolean))){
      rows.push(Object.freeze({side,status:deployedStatus(store,conflict,side,name)}))
    }
  }
  return Object.freeze(rows)
}


 // Read the two actual contact participants independently. Unknown inventory
 // must not fall back to the isolated duel QA weapons.
export function fieldDuelPreparation(conflict,store,pair){
  if(conflict?.kind!=='field'||!pair||store?.pendingConflict!==conflict||
    typeof pair.attackerName!=='string'||typeof pair.defenderName!=='string'||
    pair.attackerName===pair.defenderName)return null
  const names=[conflict.attackerOfficers,conflict.defenderOfficers]
  if(!names.every(ns=>Array.isArray(ns)&&ns.every(n=>typeof n==='string'&&n.length&&n.trim()===n))||
    new Set(names.flat()).size!==names[0].length+names[1].length||
    !names[0].includes(pair.attackerName)||!names[1].includes(pair.defenderName))return null
  const rows=battleOfficerInspectionRows(conflict,store)
  const participant=(side,name)=>{
    const status=rows.find(row=>row.side===side&&row.status.name===name)?.status
    return Object.freeze({name,weapons:status?.duelWeaponInventory??null})
  }
  return Object.freeze({attacker:participant('attacker',pair.attackerName),
    defender:participant('defender',pair.defenderName),applied:false})
}
