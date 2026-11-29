import { cityWorldPoint, WORLD_W, WORLD_H } from './world.js'
import { MARCH_RUNTIME_PROJECTION } from './march-runtime-projection.js'
import { transportLoadOption, transportLoadStatus, transportTargetStatus } from './transport-parity.js'

// Narrow engineering projection, NOT calibrated transport path or clock.
// Only a verified canonical city connection is eligible. Never use scaffold
// adjacency, teleport cargo, or infer an interception winner.
export const TRANSPORT_STEPS_PER_DAY = 2
const count=value=>Number.isSafeInteger(value)&&value>=0
const validPoint=p=>p&&count(p.x)&&count(p.y)&&p.x<=WORLD_W&&p.y<=WORLD_H

function canonicalCampaign(state,profile){
  return profile?.canonical===true&&state?.mapProfileId===profile.id&&
    state.scenarioOwnershipStatus===`source-backed-${state.scenarioYear}`&&
    state.scenarioEconomyStatus===`source-backed-${state.scenarioYear}`
}

export function transportRoute(profile,from,to){
  if(!profile?.canonical||from===to)return null
  const source=profile.cityById?.[from],target=profile.cityById?.[to]
  if(!source||!target||!source.neighbors?.includes(to))return null
  const start=cityWorldPoint(source),end=cityWorldPoint(target)
  if(!validPoint(start)||!validPoint(end)||(start.x===end.x&&start.y===end.y))return null
  const route=[start],step=MARCH_RUNTIME_PROJECTION.routeStepWorld
  let x=start.x,y=start.y
  while(x!==end.x||y!==end.y){
    x+=Math.sign(end.x-x)*Math.min(step,Math.abs(end.x-x))
    y+=Math.sign(end.y-y)*Math.min(step,Math.abs(end.y-y))
    route.push({x,y})
  }
  return route
}

export function transportRuntimeReady(store,from,to){
  return canonicalCampaign(store.state,store.mapProfile)&&
    Boolean(transportRoute(store.mapProfile,from,to))
}

export function readTransports(store){
  return Array.isArray(store?.state?.transports)?store.state.transports:[]
}

export function transportLedgerErrors(state,profile){
  if(!Object.hasOwn(state,'transports')&&!Object.hasOwn(state,'nextTransportId'))return []
  if(!canonicalCampaign(state,profile)||!Array.isArray(state.transports)||
    !Number.isSafeInteger(state.nextTransportId)||state.nextTransportId<1)return ['invalid-transport-ledger']
  const seen=new Set(),errors=[]
  for(const unit of state.transports){
    const load=transportLoadOption(unit?.loadId)
    const route=transportRoute(profile,unit?.from,unit?.to)
    const match=typeof unit?.id==='string'&&/^transport-[1-9][0-9]*$/.test(unit.id)
    const serial=match?Number(unit.id.slice(10)):NaN
    const point=route?.[unit?.routeIndex]
    if(!match||!Number.isSafeInteger(serial)||serial>=state.nextTransportId||seen.has(unit.id)||
      typeof unit.faction!=='string'||unit.faction==='neutral'||!unit.faction.trim()||
      !state.cities?.[unit.from]||!state.cities?.[unit.to]||
      !load||unit.gold!==load.gold||unit.food!==load.food||
      !count(unit.routeIndex)||!point||unit.x!==point.x||unit.y!==point.y||
      !['moving','held'].includes(unit.status)){
      errors.push('invalid-transport-unit')
    }
    if(match)seen.add(unit.id)
  }
  return errors
}

export function dispatchTransport(store,{from,to,loadId}){
  store.assertState()
  if(store.pendingConflict||store.mode!=='inspection'||store.inspectionCategoryForActive()!=='domestic'){
    throw Error('只可在內政視察月發出運輸。')
  }
  if(!transportRuntimeReady(store,from,to))throw Error('運輸路線尚未校準。')
  const target=transportTargetStatus(store,from,to),load=transportLoadStatus(store,from,loadId)
  if(!target.ok)throw Error(target.reason)
  if(!load.ok)throw Error(load.reason)
  if(transportLedgerErrors(store.state,store.mapProfile).length)throw Error('運輸資料無效。')
  const state=store.state,serial=state.nextTransportId??1
  if(serial>=Number.MAX_SAFE_INTEGER)throw Error('運輸編號已用盡。')
  const start=transportRoute(store.mapProfile,from,to)[0]
  const unit={id:`transport-${serial}`,faction:store.humanFaction,from,to,loadId,
    gold:load.load.gold,food:load.load.food,routeIndex:0,...start,status:'moving'}
  const previous={...state,log:[...state.log]}
  const source=state.cities[from]
  try{
    state.cities={...state.cities,[from]:{...source,gold:source.gold-unit.gold,food:source.food-unit.food}}
    state.transports=[...readTransports(store),unit]
    state.nextTransportId=serial+1
    store.addLog('運輸隊已出發：'+load.load.label)
    store.save()
    return unit
  }catch(error){
    for(const key of Object.keys(state))if(!Object.hasOwn(previous,key))delete state[key]
    Object.assign(state,previous)
    throw error
  }
}

// Called within the existing final-human even-month transaction. An opposing
// army anywhere in the window conservatively holds the convoy: simultaneous
// movement/contact timing is not calibrated. No loot is applied.
export function advanceTransportWindow(store,{armiesAtStart=[],days=MARCH_RUNTIME_PROJECTION.executionDaysPerEvenMonth}={}){
  const state=store.state,units=readTransports(store)
  if(!units.length)return []
  if(store.pendingConflict||store.mode!=='march'||!count(days))throw Error('無效的運輸結算時機。')
  if(transportLedgerErrors(state,store.mapProfile).length)throw Error('運輸資料無效。')
  if(days===0)return []
  const armies=[...armiesAtStart,...(state.armies??[])]
  const next=[],events=[]
  let cities=state.cities
  for(const unit of units){
    const source=cities[unit.from],target=cities[unit.to]
    if(source.owner!==unit.faction||target.owner!==unit.faction||
      armies.some(army=>army.faction!==unit.faction)){
      next.push({...unit,status:'held'})
      continue
    }
    const route=transportRoute(store.mapProfile,unit.from,unit.to)
    const routeIndex=Math.min(route.length-1,unit.routeIndex+days*TRANSPORT_STEPS_PER_DAY)
    const moved={...unit,...route[routeIndex],routeIndex,status:'moving'}
    if(routeIndex===route.length-1){
      if(!count(target.gold)||!count(target.food)||!count(target.gold+unit.gold)||!count(target.food+unit.food)){
        next.push({...moved,status:'held'})
        continue
      }
      cities={...cities,[unit.to]:{...target,gold:target.gold+unit.gold,food:target.food+unit.food}}
      events.push({id:unit.id,status:'delivered',to:unit.to,gold:unit.gold,food:unit.food})
    }else next.push(moved)
  }
  state.cities=cities
  state.transports=next
  return events
}
