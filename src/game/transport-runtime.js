import { cityWorldPoint, WORLD_W, WORLD_H } from './world.js'
import { MARCH_RUNTIME_PROJECTION } from './march-runtime-projection.js'
import { transportLoadOption, transportLoadStatus, transportTargetStatus } from './transport-parity.js'

// Narrow engineering projection, NOT calibrated transport path or clock.
// Only a verified canonical city connection is eligible. Never use scaffold
// adjacency or teleport cargo. Only the narrow exact-overlap projection
// below transfers cargo; uncertain crossings still remain held.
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

// The actual march window supplies before/after snapshots, including units
// removed on arrival. Treat every traversed segment as potentially occupied
// for the entire window: the original relative timing is still unknown.
// Bounding rectangles deliberately over-approximate diagonal crossings.
function sweptSegments(points){
  if(!points.length||!points.every(validPoint))return null
  const segments=[]
  for(let i=0;i<points.length;i++){
    const a=points[Math.max(0,i-1)],b=points[i]
    segments.push({left:Math.min(a.x,b.x),right:Math.max(a.x,b.x),
      top:Math.min(a.y,b.y),bottom:Math.max(a.y,b.y)})
  }
  return segments
}
function intersect(a,b){
  return a.left<=b.right&&b.left<=a.right&&a.top<=b.bottom&&b.top<=a.bottom
}
function armySweep(before,after){
  if(!validPoint(before)||!validPoint(after)||before.id!==after.id||
    before.faction!==after.faction)return null
  if(before.status!=='marching'){
    return before.x===after.x&&before.y===after.y?sweptSegments([before]):null
  }
  const route=before.route,first=before.routeIndex,last=after.routeIndex
  if(!Array.isArray(route)||!count(first)||!count(last)||last<first||last>=route.length)return null
  const points=route.slice(first,last+1)
  if(!points.every(validPoint)||points[0].x!==before.x||points[0].y!==before.y||
    points.at(-1).x!==after.x||points.at(-1).y!==after.y)return null
  const step=MARCH_RUNTIME_PROJECTION.routeStepWorld
  for(let i=1;i<points.length;i++){
    const distance=Math.max(Math.abs(points[i].x-points[i-1].x),Math.abs(points[i].y-points[i-1].y))
    if(distance===0||distance>step)return null
  }
  return sweptSegments(points)
}

function possibleTransportContact(unit,points,armyMovement,armies){
  const opposing=armies.filter(army=>army?.faction!==unit.faction)
  // Without a complete observation of the movement window, retain the old
  // fail-closed behavior. Do not assume an unseen army stayed in one place.
  if(!Array.isArray(armyMovement))return opposing.length>0
  const covered=new Set(armyMovement.map(entry=>entry?.after?.id))
  if(opposing.some(army=>!covered.has(army.id)))return true
  const cargoSweep=sweptSegments(points)
  if(!cargoSweep)return true
  for(const entry of armyMovement){
    const before=entry?.before,after=entry?.after
    if(before?.faction===unit.faction&&after?.faction===unit.faction)continue
    const sweep=armySweep(before,after)
    if(!sweep||sweep.some(a=>cargoSweep.some(b=>intersect(a,b))))return true
  }
  return false
}

// Cross-edition reports establish that overlapping a foreign transport can
// yield its gold/rice. The exact recipient ledger is not measured. Limit the
// provisional conservation transfer to one stationary opposing army already
// on an intermediate route point throughout the observed window. Never infer
// a winner from swept rectangles, a city endpoint, or competing armies.
function stationaryInterceptor(store,unit,route,armyMovement,armies){
  if(unit.routeIndex===0||unit.routeIndex===route.length-1||!Array.isArray(armyMovement))return null
  if((store.mapProfile.cities??[]).some(city=>{
    const p=cityWorldPoint(city)
    return p.x===unit.x&&p.y===unit.y
  }))return null
  const pointSweep=sweptSegments([unit])[0]
  if(!pointSweep)return null
  const ids=new Set()
  let candidate=null
  for(const entry of armyMovement){
    const before=entry?.before,after=entry?.after
    if(!before?.id||ids.has(before.id))return null
    ids.add(before.id)
    const sweep=armySweep(before,after)
    if(!sweep)return null
    if(!sweep.some(segment=>intersect(segment,pointSweep)))continue
    if(candidate||before.faction===unit.faction||before.faction==='neutral'||
      typeof before.faction!=='string'||!before.faction.trim()||
      before.status!=='waiting'||after.status!=='waiting'||
      before.x!==unit.x||before.y!==unit.y||
      after.x!==unit.x||after.y!==unit.y)return null
    const live=armies.filter(army=>army.id===after.id)
    if(live.length!==1||live[0].faction!==after.faction||
      live[0].status!=='waiting'||live[0].x!==unit.x||live[0].y!==unit.y)return null
    candidate=live[0]
  }
  if(armies.some(army=>!ids.has(army.id)))return null
  if(!candidate||!count(candidate.gold)||!count(candidate.food)||
    !count(candidate.gold+unit.gold)||!count(candidate.food+unit.food))return null
  return candidate
}

// Called within the existing final-human even-month transaction. Disjoint
// swept paths may progress; ambiguous contact holds cargo without loot.
// This is a conservative spatial filter, not a calibrated simultaneous clock.
export function advanceTransportWindow(store,{armiesAtStart=[],armyMovement=null,days=MARCH_RUNTIME_PROJECTION.executionDaysPerEvenMonth}={}){
  const state=store.state,units=readTransports(store)
  if(!units.length)return []
  if(store.pendingConflict||store.mode!=='march'||!count(days))throw Error('無效的運輸結算時機。')
  if(transportLedgerErrors(state,store.mapProfile).length)throw Error('運輸資料無效。')
  if(days===0)return []
  const armies=[...armiesAtStart,...(state.armies??[])]
  const next=[],events=[]
  let cities=state.cities
  let liveArmies=state.armies??[]
  for(const unit of units){
    const source=cities[unit.from],target=cities[unit.to]
    if(source.owner!==unit.faction||target.owner!==unit.faction){
      next.push({...unit,status:'held'})
      continue
    }
    const route=transportRoute(store.mapProfile,unit.from,unit.to)
    const interceptor=stationaryInterceptor(store,unit,route,armyMovement,liveArmies)
    if(interceptor){
      // Copy the ledger instead of mutating snapshot objects used for march
      // observation and rollback. Later convoys see the updated balances.
      liveArmies=liveArmies.map(army=>army===interceptor
        ?{...army,gold:army.gold+unit.gold,food:army.food+unit.food}:army)
      events.push({id:unit.id,status:'intercepted',armyId:interceptor.id,
        gold:unit.gold,food:unit.food})
      continue
    }
    const routeIndex=Math.min(route.length-1,unit.routeIndex+days*TRANSPORT_STEPS_PER_DAY)
    if(possibleTransportContact(unit,route.slice(unit.routeIndex,routeIndex+1),armyMovement,armies)){
      next.push({...unit,status:'held'})
      continue
    }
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
  if(liveArmies!==state.armies&&events.some(event=>event.status==='intercepted'))state.armies=liveArmies
  state.transports=next
  return events
}
