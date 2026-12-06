import { WORLD_H, WORLD_W, cityWorldPoint } from './world.js'
import { MARCH_RUNTIME_PROJECTION } from './march-runtime-projection.js'
import { openingOfficerListForCity } from './officer-roster.js'
import { nextArmyIdentity } from './army-identity.js'
import { battleParticipants, uniqueBattleArmy } from './battle-participants.js'
import { cityTroopBreakdown, marchAssignedTroopRows, validOfficerTroopAllocations, withoutKnownZeroTroops } from './city-troop-breakdown.js'

const clamp = (value, min, max) => Math.max(min, Math.min(max, value))

export function ensureMarchState(store) {
  store.assertState?.()
  if (!store?.state) throw new Error('行軍狀態不存在。')
  if (!Array.isArray(store.state.armies)) store.state.armies = []
  if (!Number.isInteger(store.state.nextArmyId)) store.state.nextArmyId = 1
  return store.state.armies
}

export function dailyFoodFor(troops, officerCount = 1) {
  return Math.floor(Math.max(0, troops) / 100) + Math.max(0, Math.floor(officerCount))
}

// Protect the player-owned city ledger before any mutable march state is created.
// The existing 100-soldier garrison rule is a runtime constraint, not a claim
// about an unverified Chinese-ROM recruitment or casualty formula.
export function validateMarchAllocation(source,{troops,food,gold},{namedRoster=false}={}){
  const wholeNonNegative=(value)=>Number.isSafeInteger(value)&&value>=0
  if(!source||!wholeNonNegative(source.troops)||!wholeNonNegative(source.food)||!wholeNonNegative(source.gold)){
    throw new Error('出發城的兵力、兵糧或軍資金資料無效。')
  }
  // A reported original-game ten-soldier sortie disproves a universal
  // hundred-soldier minimum. Only the known named-roster path may use
  // smaller allocations; the retained garrison and anonymous legacy guard
  // are engineering constraints, not calibrated original limits.
  if(!wholeNonNegative(troops)||(troops!==0&&((!namedRoster&&troops<100)||troops>source.troops-100))){
    throw new Error('出陣兵力不足：至少須留下100兵守城。')
  }
  if(!wholeNonNegative(food)||food>source.food){
    throw new Error('出陣兵糧必須是城內存量以內的整數。')
  }
  if(!wholeNonNegative(gold)||gold>source.gold){
    throw new Error('出陣軍資金必須是城內存量以內的整數。')
  }
  return Object.freeze({troops,food,gold})
}

function validatedRoute(route,start){
  if(!Array.isArray(route)||route.length<2)throw new Error('請先用方框指定行軍路線。')
  const points=route.map((point)=>{
    if(!point||!Number.isFinite(point.x)||!Number.isFinite(point.y)||
      point.x<0||point.x>WORLD_W||point.y<0||point.y>WORLD_H){
      throw new Error('行軍路線含有無效或超出地圖範圍的座標。')
    }
    return {x:Math.round(point.x),y:Math.round(point.y)}
  })
  if(points[0].x!==start.x||points[0].y!==start.y){
    throw new Error('行軍路線必須從部隊目前位置開始。')
  }
  // Each route node is one bounded movement step in the provisional runtime
  // projection. A distant destination can no longer be reached in one day.
  const step=MARCH_RUNTIME_PROJECTION.routeStepWorld
  for(let i=1;i<points.length;i++){
    const dx=Math.abs(points[i].x-points[i-1].x)
    const dy=Math.abs(points[i].y-points[i-1].y)
    if((dx===0&&dy===0)||Math.max(dx,dy)>step){
      throw new Error('行軍路線節點超出每格步長或重複。')
    }
  }
  return points
}

export function deployedOfficerNames(store, faction = store?.humanFaction) {
  const names=new Set()
  // Queries must not initialize army state: rejected dispatches are atomic.
  const armies=Array.isArray(store?.state?.armies)?store.state.armies:[]
  for(const army of armies){
    if(army.faction!==faction)continue
    for(const name of army.officerNames??[]){
      const normalized=String(name??'').trim()
      if(normalized)names.add(normalized)
    }
  }
  return names
}

// Chinese-edition player report (PTT, 2011-03-02): one officer must
// remain to guard a city. Verified placement permits a city-local check.
// The scaffold can only prevent exhausting the known faction roster; it
// cannot prove the identity or number of officers remaining in a city.
export function marchOfficerLimit(store,cityId){
  const roster=openingOfficerListForCity(store,cityId)
  if(!roster.cityAssignmentVerified&&!roster.rows.length)return null
  const deployed=deployedOfficerNames(store,roster.factionId)
  const stationed=new Set(roster.rows.map(row=>row.name).filter(name=>!deployed.has(name)))
  return Math.max(0,stationed.size-1)
}

// Read-only lookup: never allocate a ledger or consume/reset an army ID.
export function readArmies(store){
  return Array.isArray(store?.state?.armies)?store.state.armies:[]
}

export function armyAt(store, x, y, tolerance = 10, faction = store.humanFaction) {
  // Neighboring armies may share the cursor's hit region. Prefer the
  // closest marker instead of letting array order hide an exact hit.
  // Keep the existing square hit region and stable order for equal distances.
  let nearest=null
  let nearestDistance=Infinity
  for(const army of readArmies(store)){
    if(army.faction!==faction)continue
    const distance=Math.max(Math.abs(army.x-x),Math.abs(army.y-y))
    if(distance<=tolerance&&distance<nearestDistance){
      nearest=army
      nearestDistance=distance
    }
  }
  return nearest
}

export const MARCH_COMMAND_EVIDENCE = Object.freeze({
  sources:Object.freeze(['jp-manual-pages-24-25','zh-hk-manual-pages-24-25']),
  conditionSemantics:'manual-confirmed',
  targetAttackTransition:'zh-hk-manual-immediate-field-battle',
  japaneseAttackTransition:'jp-manual-after-march-orders',
  adjacencySemantics:'adjacent-on-original-map',
  enemyArmyAdjacencyProjection:`provisional-${MARCH_RUNTIME_PROJECTION.enemyArmyAdjacencyWorld}px-route-step`,
  enemyCityAdjacencyProjection:`provisional-${MARCH_RUNTIME_PROJECTION.enemyCityAdjacencyWorld}px-city-tolerance`,
  splitGroupingProjection:'same-map-point-engineering',
  villageProjection:'map-profile-evidence',
})

export const MARCH_COMMAND_ORDER = Object.freeze([
  'move','split','supply','attack','siege','end',
])

export function marchCommandOptions({
  canSplit=false,
  inVillage=false,
  enemyArmyAdjacent=false,
  enemyCityAdjacent=false,
  enemyCityName='',
}={}) {
  const options=[Object.freeze({id:'move',label:'移動'})]
  if(canSplit)options.push(Object.freeze({id:'split',label:'分散'}))
  if(inVillage)options.push(Object.freeze({id:'supply',label:'補給'}))
  if(enemyArmyAdjacent)options.push(Object.freeze({id:'attack',label:'攻擊'}))
  if(enemyCityAdjacent){
    const suffix=enemyCityName?' '+enemyCityName:''
    options.push(Object.freeze({id:'siege',label:'攻城'+suffix}))
  }
  options.push(Object.freeze({id:'end',label:'結束'}))
  return Object.freeze(options)
}
export const MARCH_ADJACENCY_STEP = MARCH_RUNTIME_PROJECTION.enemyArmyAdjacencyWorld

export function friendlyArmyStack(store, armyId) {
  const armies = readArmies(store)
  const army = armies.find((item) => item.id === armyId)
  if (!army) return Object.freeze([])
  return Object.freeze(
    armies.filter((item) =>
      item.faction === army.faction && item.x === army.x && item.y === army.y
    ),
  )
}

export function canSplitArmy(store,armyId){
  return friendlyArmyStack(store,armyId).length>=2
}

// Both the menu and the command commit use the same existing map projection.
function validArmyPoint(army){
  return Boolean(army)&&Number.isSafeInteger(army.x)&&Number.isSafeInteger(army.y)&&
    army.x>=0&&army.x<=WORLD_W&&army.y>=0&&army.y<=WORLD_H
}

function isEnemyArmyInRange(army,enemy,tolerance){
  if(!validArmyPoint(army)||!validArmyPoint(enemy)||enemy.id===army.id||
    enemy.faction===army.faction)return false
  const distance=Math.max(Math.abs(enemy.x-army.x),Math.abs(enemy.y-army.y))
  return distance>0&&distance<=tolerance
}

export function enemyArmyNearArmy(store, armyId, tolerance = MARCH_ADJACENCY_STEP) {
  const armies = readArmies(store)
  const army = armies.find((item) => item.id === armyId)
  if (!army) return null
  return armies.find(item=>isEnemyArmyInRange(army,item,tolerance)) ?? null
}

export function queueMarch(store, {
  from,
  route,
  troops,
  food,
  gold,
  officerCount = 1,
  officerNames = [],
}) {
  store.assertState()
  if(store.pendingConflict)throw new Error('戰鬥尚未結束，不能編成新的行軍部隊。')
  if (store.mode !== 'march') throw new Error('偶數月才能下達行軍命令。')
  const source = store.state.cities[from]
  const city = store.mapProfile?.cityById?.[from]
  if (!source || !city || source.owner !== store.humanFaction) throw new Error('必須從本國城池出陣。')
  if (!Array.isArray(route) || route.length < 2) throw new Error('請先用方框指定行軍路線。')

  if(!Array.isArray(officerNames)||officerNames.some((name)=>typeof name!=='string')){
    throw new Error('出陣武將名單格式無效。')
  }
  const names=[...new Set(officerNames.map((name)=>name.trim()).filter(Boolean))]
  const identity=nextArmyIdentity(store.state)
  const deployed=deployedOfficerNames(store,store.humanFaction)
  const duplicate=names.find((name)=>deployed.has(name))
  if(duplicate)throw new Error(`${duplicate}已隨其他部隊出陣。`)
  const roster=openingOfficerListForCity(store,from)
  if(roster.cityAssignmentVerified&&!names.length){
    throw new Error('已校準城池出陣必須選擇實際駐城武將。')
  }
  // Even the provisional 189 scaffold must not accept made-up commanders.
  // The fallback only grants membership in this faction's opening roster;
  // it must never imply verified officer-to-city placement.
  if(names.length&&(roster.cityAssignmentVerified||roster.rows.length)){
    const allowed=new Set(roster.rows.map((row)=>row.name))
    const displaced=names.find((name)=>!allowed.has(name))
    if(displaced)throw new Error(roster.cityAssignmentVerified
      ?`${displaced}不在目前的出發城駐守。`
      :`${displaced}不屬於本勢力的暫定開局武將名冊。`)
  }
  const officerLimit=marchOfficerLimit(store,from)
  if(names.length&&officerLimit!==null&&names.length>officerLimit){
    throw new Error(roster.cityAssignmentVerified
      ?'出陣須至少留一名武將守城。'
      :'暫定名冊須至少留一名未出陣武將。')
  }
  // Officer-only marching is reported in both Chinese and Japanese play records.
  // Do not extend the anonymous legacy army path to this case.
  if(troops===0&&(!names.length||!roster.rows.length)){
    throw new Error('無兵出陣必須選擇名冊內的實際武將。')
  }
  const nOfficers=names.length||officerCount
  if(!Number.isSafeInteger(nOfficers)||nOfficers<1){
    throw new Error('出陣武將人數必須是有效正整數。')
  }
  const start = cityWorldPoint(city)
  const normalized = validatedRoute(route,start)
  const allocation = validateMarchAllocation(source,{troops,food,gold},{namedRoster:names.length>0&&roster.rows.length>0})
  const nTroops=allocation.troops
  const nFood=allocation.food
  const nGold=allocation.gold
  // Preserve a complete personal split only when the selected officers'
  // known balances sum to the exact positive dispatch amount.
  // Any other composition retains the existing conservative invalidation.
  const breakdown=cityTroopBreakdown(store,from)
  const assignedRows=names.map(name=>({name,troops:breakdown.officers.find(row=>row.name===name)?.troops}))
  const preserveAssignment=breakdown.status==='explicit-allocation'&&names.length>0&&
    nTroops>0&&assignedRows.every(row=>Number.isSafeInteger(row.troops)&&row.troops>=0)&&
    assignedRows.reduce((sum,row)=>sum+row.troops,0)===nTroops

  // All checks are complete. Persist the whole command or roll back its
  // city debit, army creation, ID sequence and log on a storage failure.
  const state=store.state
  const hadArmies=Object.hasOwn(state,'armies')
  const originalArmies=state.armies
  const oldArmyCount=Array.isArray(originalArmies)?originalArmies.length:0
  const hadNextId=Object.hasOwn(state,'nextArmyId')
  const oldNextId=state.nextArmyId
  const hadLog=Object.hasOwn(state,'log')
  const oldLog=Array.isArray(state.log)?[...state.log]:state.log
  const previousResources={troops:source.troops,food:source.food,gold:source.gold}
  const hadKnownZero=Object.hasOwn(source,'knownZeroTroopOfficers'),previousKnownZero=source.knownZeroTroopOfficers
  const hadAllocation=Object.hasOwn(source,'officerTroopAllocations'),previousAllocation=source.officerTroopAllocations
  let army
  try{
    const armies=ensureMarchState(store)
    state.nextArmyId=identity.nextArmyId
    delete source.knownZeroTroopOfficers
    delete source.officerTroopAllocations
    if(preserveAssignment){
      // The departing officer still belongs to the source roster but owns
      // no soldiers in its city ledger while deployed.
      source.officerTroopAllocations=previousAllocation.map(row=>({
        ...row,troops:names.includes(row.name)?0:row.troops,
      }))
    }
    source.troops-=nTroops
    source.food-=nFood
    source.gold-=nGold
    army={
      id:identity.id,
      faction:store.humanFaction,
      from,
      x:start.x,
      y:start.y,
      route:normalized,
      routeIndex:0,
      troops:nTroops,
      food:nFood,
      gold:nGold,
      officerCount:nOfficers,
      officerNames:names,
      ...(preserveAssignment?{marchAssignedTroops:names.length===1?nTroops:assignedRows}:{}),
      dailyFood:dailyFoodFor(nTroops,nOfficers),
      starving:false,
      lastTurnFoodConsumed:0,
      lastTurnStarvingDays:0,
      starvingDaysTotal:0,
      status:'marching',
    }
    armies.push(army)
    store.addLog(`${city.name}軍出陣。武將${nOfficers} 兵${nTroops} 米${nFood}`)
    store.save()
  }catch(error){
    Object.assign(source,previousResources)
    if(hadKnownZero)source.knownZeroTroopOfficers=previousKnownZero
    if(hadAllocation)source.officerTroopAllocations=previousAllocation
    if(hadArmies){
      if(Array.isArray(originalArmies))originalArmies.length=oldArmyCount
      state.armies=originalArmies
    }else delete state.armies
    if(hadNextId)state.nextArmyId=oldNextId
    else delete state.nextArmyId
    if(hadLog)state.log=oldLog
    else delete state.log
    throw error
  }
  return army
}

export function rerouteArmy(store, armyId, route, {reason='move'}={}) {
  store.assertState?.()
  if(store.pendingConflict)throw new Error('戰鬥尚未結束，不能重新指定行軍路線。')
  if(store.mode!=='march')throw new Error('只有行軍月能調整行軍路線。')
  const army=(Array.isArray(store.state?.armies)?store.state.armies:[])
    .find((item)=>item.id===armyId&&item.faction===store.humanFaction)
  if(!army)throw new Error('找不到可操作的行軍部隊。')
  if(army.status==='engaged'||army.status==='besieging')throw new Error('戰鬥中的部隊不能變更行軍路線。')
  if(reason==='split'&&!canSplitArmy(store,armyId))throw new Error('分散命令需要至少兩支同位置的己方部隊。')
  const normalized=validatedRoute(route,{x:army.x,y:army.y})
  const oldRoute=army.route,oldIndex=army.routeIndex,oldStatus=army.status
  const oldLog=Array.isArray(store.state.log)?[...store.state.log]:store.state.log
  try{
    army.route=normalized
    army.routeIndex=0
    army.status='marching'
    store.addLog('行軍部隊已變更路線。')
    store.save()
  }catch(error){
    army.route=oldRoute
    army.routeIndex=oldIndex
    army.status=oldStatus
    store.state.log=oldLog
    throw error
  }
  return army
}

// Saved routes are not passed through the new-order validator when resumed.
// Validate all moving armies before changing the first army's food or position.
// This only enforces existing engineering bounds; it adds no game formula.
function assertMarchExecutionReady(army){
  const count=value=>Number.isSafeInteger(value)&&value>=0
  const point=value=>value&&Number.isSafeInteger(value.x)&&Number.isSafeInteger(value.y)&&
    value.x>=0&&value.x<=WORLD_W&&value.y>=0&&value.y<=WORLD_H
  if(!count(army.troops)||!count(army.food)||!count(army.officerCount)){
    throw new Error('行軍部隊的兵力、兵糧或武將數無效。')
  }
  const route=army.route,index=army.routeIndex
  if(!Array.isArray(route)||!count(index)||index>=route.length||!point(route[index])){
    throw new Error('行軍部隊的路線或進度無效。')
  }
  if(!point(army)||army.x!==route[index].x||army.y!==route[index].y){
    throw new Error('行軍部隊的位置與路線進度不符。')
  }
  const step=MARCH_RUNTIME_PROJECTION.routeStepWorld
  for(let i=index+1;i<route.length;i++){
    if(!point(route[i]))throw new Error('行軍部隊的路線座標無效。')
    const distance=Math.max(Math.abs(route[i].x-route[i-1].x),Math.abs(route[i].y-route[i-1].y))
    if(distance===0||distance>step)throw new Error('行軍部隊的路線節點超出每格步長或重複。')
  }
}

// A Chinese-edition recorded-play description reports an officer-only loop
// returning to its home city. Only close the no-cargo, no-soldier case here.
// Resource delivery, other-city relocation, health and experience remain
// uncalibrated. Exact endpoint matching is an engineering projection.
function canReturnOfficerOnlyArmy(store,army,{allowCargo=false,allowTroops=false}={}){
  if((!allowTroops&&army.troops!==0)||(!allowCargo&&(army.food!==0||army.gold!==0)))return false
  const city=store.mapProfile?.cityById?.[army.from]
  const runtime=store.state.cities?.[army.from]
  if(!city||runtime?.owner!==army.faction)return false
  const point=cityWorldPoint(city)
  if(army.x!==point.x||army.y!==point.y)return false
  const names=army.officerNames
  if(!Array.isArray(names)||!names.length||names.length!==army.officerCount||
    new Set(names).size!==names.length)return false
  const roster=openingOfficerListForCity(store,army.from)
  const allowed=new Set(roster.rows.map(row=>row.name))
  if(!names.every(name=>typeof name==='string'&&allowed.has(name)))return false
  return !readArmies(store).some(other=>other!==army&&other.faction===army.faction&&
    Array.isArray(other.officerNames)&&other.officerNames.some(name=>names.includes(name)))
}

// Settle a completed owned-city arrival using the existing conservative
// ledger projection. This is not a measured original-game arrival rule.
// Legacy scaffold no-cargo return and neutral occupation remain separate.
function trySettleCanonicalOwnedCity(store,army){
  const state=store.state
  if(!store.mapProfile?.canonical||
    !['scenarioOwnershipStatus','scenarioEconomyStatus','scenarioOfficerPlacementStatus']
      .every(key=>String(state[key]??'').startsWith('source-backed-')))return null
  const validBalance=value=>Number.isSafeInteger(value)&&value>=0
  if(!validBalance(army.gold)||!validBalance(army.food)||!validBalance(army.troops))return null
  const names=army.officerNames
  if(!Array.isArray(names)||!names.length||names.length!==army.officerCount||
    new Set(names).size!==names.length||
    !names.every(name=>typeof name==='string'&&name.trim()&&name.trim()===name))return null
  // No casualty formula is calibrated. Only fed troop-bearing armies settle.
  if(army.troops>0&&(army.starving!==false||army.lastTurnStarvingDays!==0||
    army.starvingDaysTotal!==0))return null
  const matches=store.mapProfile.cities.filter(c=>{
    const point=cityWorldPoint(c)
    return point.x===army.x&&point.y===army.y
  })
  if(matches.length!==1)return null
  const id=matches[0].id
  const source=state.cities[army.from],target=state.cities[id]
  if(!store.mapProfile.cityById[army.from]||source?.owner!==army.faction||
    target?.owner!==army.faction||army.faction==='neutral')return null
  const validRoster=city=>Array.isArray(city.officers)&&city.officerCount===city.officers.length
  if(!validRoster(source)||!validRoster(target)||
    !openingOfficerListForCity(store,army.from).cityAssignmentVerified||
    !openingOfficerListForCity(store,id).cityAssignmentVerified)return null
  const people=names.map(name=>source.officers.find(row=>row?.name===name&&row.role==='officer'))
  if(people.some(row=>!row))return null
  const allRows=Object.values(state.cities).flatMap(city=>Array.isArray(city.officers)?city.officers:[])
  if(names.some(name=>allRows.filter(row=>(typeof row==='string'?row:row?.name)===name).length!==1))return null
  if(readArmies(store).some(other=>other!==army&&((other.x===army.x&&other.y===army.y)||
    (Array.isArray(other.officerNames)&&other.officerNames.some(name=>names.includes(name))))))return null
  if(Object.values(state.cities).some(city=>city.owner===army.faction&&
    Object.values(city.domesticPlans??{}).some(plan=>plan?.owner===army.faction&&names.includes(plan.officerName))))return null
  if(!validBalance(target.gold)||!validBalance(target.food)||
    !validBalance(target.gold+army.gold)||!validBalance(target.food+army.food))return null
  if(army.troops>0&&(!validBalance(target.troops)||!validBalance(target.troops+army.troops)))return null
  const home=id===army.from
  const remaining=source.officers.filter(row=>!people.includes(row))
  if(!home){
    // Moving the officer rows must not leave the source without a stationed
    // officer. Do not silently release recurring assignments or change roles.
    const deployed=deployedOfficerNames(store,army.faction)
    if(!remaining.some(row=>row?.name&&!deployed.has(row.name)))return null
  }
  const balances={gold:target.gold+army.gold,food:target.food+army.food,
    ...(army.troops>0?{troops:target.troops+army.troops}:{})}
  // An exact dispatch may carry a complete personal split across settlement.
  const hasOtherLinkedArmy=(cityId,city)=>readArmies(store).some(other=>other!==army&&
    (other.from===cityId||(Array.isArray(other.officerNames)&&other.officerNames.some(name=>
      city.officers.some(row=>row?.name===String(name).trim())))))
  const assignedRows=marchAssignedTroopRows(army)
  const exactAssignment=army.troops>0&&assignedRows&&
    assignedRows.reduce((sum,row)=>sum+row.troops,0)===army.troops&&
    Array.isArray(source.officerTroopAllocations)&&validOfficerTroopAllocations(source)&&
    names.every(name=>source.officerTroopAllocations.find(row=>row.name===name)?.troops===0)&&
    !hasOtherLinkedArmy(army.from,source)
  // Copy-on-write lets both march persistence wrappers restore city records.
  if(home){
    if(army.gold||army.food||army.troops){
      const settled={...withoutKnownZeroTroops(target),...balances}
      // Restore only an unchanged, explicit source split paired with the
      // exact personal dispatch. A second linked army or an invalidated
      // city ledger prevents restoration; never reconstruct unknown splits.
      if(exactAssignment){
        settled.officerTroopAllocations=target.officerTroopAllocations.map(row=>({
          ...row,troops:assignedRows.find(entry=>entry.name===row.name)?.troops??row.troops,
        }))
      }
      state.cities={...state.cities,[id]:settled}
    }
  }else{
    const arrived={...withoutKnownZeroTroops(target),...balances,officers:[...target.officers,...people],
      officerCount:target.officerCount+people.length}
    // A fed officer-only arrival adds no soldiers. Preserve known destination
    // zeros and record the arriving officers as zero in this ledger projection.
    // Do not infer reassignment of any existing soldiers or trust an active
    // destination dispatch ledger.
    if(army.troops===0&&army.starving===false&&army.lastTurnStarvingDays===0&&
      army.starvingDaysTotal===0&&validBalance(target.troops)&&target.troops>0&&
      !hasOtherLinkedArmy(id,target)){
      const breakdown=cityTroopBreakdown(store,id)
      if(breakdown.status==='explicit-allocation'){
        // An officer-only arrival cannot redistribute the destination's
        // existing soldiers. Preserve its complete ledger and append zeros.
        arrived.officerTroopAllocations=[
          ...target.officerTroopAllocations.map(row=>({...row})),
          ...names.map(name=>({name,troops:0})),
        ]
      }else if(!['invalid-roster','unverified'].includes(breakdown.status)){
        arrived.knownZeroTroopOfficers=[...breakdown.officers.filter(row=>row.troops===0).map(row=>row.name),...names]
      }
    }
    const departed={...withoutKnownZeroTroops(source),officers:remaining,officerCount:remaining.length}
    // Keep both splits only when the destination is also completely known.
    // Otherwise retain the existing conservative invalidation behavior.
    if(exactAssignment&&!hasOtherLinkedArmy(id,target)){
      const breakdown=cityTroopBreakdown(store,id)
      if(breakdown.unassigned!==null&&breakdown.officers.length===target.officers.length&&
        breakdown.officers.every(row=>validBalance(row.troops))){
        departed.officerTroopAllocations=source.officerTroopAllocations.filter(row=>!names.includes(row.name))
        arrived.officerTroopAllocations=[
          ...(target.officerTroopAllocations??breakdown.officers).map(row=>({...row})),
          ...assignedRows.map(row=>({...row})),
        ]
      }
    }
    state.cities={...state.cities,[army.from]:departed,[id]:arrived}
  }
  return id
}

// Cross-edition play reports establish occupation of empty cities and delivery
// of carried gold/rice. Only the unambiguous officer-only, empty-ledger case is
// enabled here; exact arrival/contact, troop allocation and capture order remain
// uncalibrated. Do not reinterpret the coordinate-derived scaffold as empty.
function tryOccupyEmptyCity(store,army){
  const state=store.state
  if(!store.mapProfile?.canonical||
    !['scenarioOwnershipStatus','scenarioEconomyStatus','scenarioOfficerPlacementStatus']
      .every(key=>String(state[key]??'').startsWith('source-backed-')))return null
  if(army.troops!==0||army.officerCount!==1||!Array.isArray(army.officerNames)||
    army.officerNames.length!==1||!Number.isSafeInteger(army.gold)||army.gold<0||
    !Number.isSafeInteger(army.food)||army.food<0)return null
  const name=army.officerNames[0]
  if(typeof name!=='string'||!name.trim()||name.trim()!==name)return null
  const matches=store.mapProfile.cities.filter(city=>{
    const point=cityWorldPoint(city)
    return point.x===army.x&&point.y===army.y
  })
  if(matches.length!==1||matches[0].id===army.from)return null
  const id=matches[0].id
  const source=state.cities[army.from],target=state.cities[id]
  if(!source||source.owner!==army.faction||!Array.isArray(source.officers)||
    source.officerCount!==source.officers.length||target?.owner!=='neutral'||
    !Array.isArray(target.officers)||target.officers.length!==0||target.officerCount!==0||
    target.gold!==0||target.food!==0||target.troops!==0||
    Object.keys(target.domesticPlans??{}).length)return null
  // Avoid ruler relocation, conflicting occupation, or implicit release of
  // another configured duty. Wait for evidence for these cases.
  const person=source.officers.find(row=>row?.name===name&&row.role==='officer')
  if(!person||openingOfficerListForCity(store,army.from).rows.some(row=>row.name===name&&row.role==='君主'))return null
  const allRows=Object.values(state.cities).flatMap(city=>Array.isArray(city.officers)?city.officers:[])
  if(allRows.filter(row=>(typeof row==='string'?row:row?.name)===name).length!==1)return null
  if(Object.values(state.cities).some(city=>city.owner===army.faction&&
    Object.values(city.domesticPlans??{}).some(plan=>plan?.owner===army.faction&&plan.officerName===name)))return null
  const others=readArmies(store).filter(other=>other!==army)
  if(others.some(other=>(other.x===army.x&&other.y===army.y)||
    (Array.isArray(other.officerNames)&&other.officerNames.includes(name))))return null
  const remaining=source.officers.filter(row=>row!==person)
  const deployed=deployedOfficerNames(store,army.faction)
  if(!remaining.some(row=>row?.name&&!deployed.has(row.name)))return null
  // Copy-on-write is required: both march transaction wrappers snapshot the
  // top-level state. Never mutate the original city records/roster arrays.
  state.cities={...state.cities,
    [army.from]:{...withoutKnownZeroTroops(source),officers:remaining,officerCount:remaining.length},
    [id]:{...withoutKnownZeroTroops(target),owner:army.faction,gold:army.gold,food:army.food,
      officers:[person],officerCount:1},
  }
  return id
}

export function executeMarchTurn(store, days = MARCH_RUNTIME_PROJECTION.executionDaysPerEvenMonth) {
  store.assertState()
  if(store.pendingConflict)throw new Error('戰鬥尚未結束，不能移動其他部隊。')
  if(store.mode!=='march')throw new Error('只有行軍月可以結算行軍移動。')
  if(!Number.isSafeInteger(days)||days<0)throw new Error('行軍日數必須是非負整數。')
  const events = []
  const maxDays = days
  const moving=readArmies(store).filter(army=>army?.status==='marching')
  const routeNodeDays=MARCH_RUNTIME_PROJECTION.routeNodeDays
  // An elapsed window too short for one projected step must not clear
  // starvation history or mark an army as having completed its march.
  if(maxDays<routeNodeDays){
    return moving.map(army=>({
      armyId:army.id,steps:0,daysElapsed:0,foodConsumed:0,starvingDays:0,status:army.status,
    }))
  }
  for(const army of moving)assertMarchExecutionReady(army)
  const returned=new Set()
  for (const army of moving) {
    // A restored marching army may already be at the final route node.
    // Normalize its status without recording an elapsed day or clearing
    // the previous ration/starvation accounting.
    if(army.routeIndex===army.route.length-1){
      army.status='waiting'
      events.push({armyId:army.id,steps:0,daysElapsed:0,foodConsumed:0,starvingDays:0,status:army.status})
      continue
    }
    const ration = dailyFoodFor(army.troops, army.officerCount)
    army.dailyFood = ration
    let steps = 0
    let daysElapsed = 0
    let foodConsumed = 0
    let starvingDays = 0
    while (
      daysElapsed + routeNodeDays <= maxDays &&
      army.routeIndex < army.route.length - 1
    ) {
      for(let day=0;day<routeNodeDays;day++){
        if (army.food >= ration) {
          army.food -= ration
          foodConsumed += ration
        } else {
          foodConsumed += Math.max(0, army.food)
          army.food = 0
          starvingDays++
        }
      }

      daysElapsed += routeNodeDays
      steps++
      army.routeIndex++
      const point = army.route[army.routeIndex]
      army.x = point.x
      army.y = point.y
    }

    army.lastTurnFoodConsumed = foodConsumed
    army.lastTurnStarvingDays = starvingDays
    army.starvingDaysTotal = Math.max(0, Math.floor(army.starvingDaysTotal ?? 0)) + starvingDays
    army.starving = starvingDays > 0
    if (army.routeIndex >= army.route.length - 1) {
      army.status = 'waiting'
      // Only the legacy scaffold may use the old immediate no-cargo return.
      // Canonical contact is assessed after every army's movement window.
      if(!store.mapProfile?.canonical&&canReturnOfficerOnlyArmy(store,army)){
        army.status='returned'
        returned.add(army)
      }
    }

    events.push({
      armyId: army.id,
      steps,
      daysElapsed,
      foodConsumed,
      starvingDays,
      status: army.status,
    })
  }

  // Resolve only completed, uncontested arrivals after all armies have moved.
  // A pass-through city or a restored terminal route does not trigger capture.
  for(const event of events){
    if(event.steps===0||event.status!=='waiting')continue
    const army=moving.find(item=>item.id===event.armyId)
    const stationedCityId=trySettleCanonicalOwnedCity(store,army)
    if(stationedCityId){
      const home=stationedCityId===army.from
      army.status=home?'returned':'relocated'
      event.status=army.status
      if(home)event.returnedCityId=stationedCityId
      else event.relocatedCityId=stationedCityId
      returned.add(army)
      const cityName=store.mapProfile.cityById[stationedCityId].name
      const action=home?'歸城':'入城駐守'
      store.addLog(army.troops>0?`${cityName} ${action}，兵${army.troops}及剩餘軍資金、兵糧入庫。`:
        army.gold||army.food?`${cityName} ${action}，軍資金與兵糧入庫。`:`${cityName} ${action}。`)
      continue
    }
    const occupiedCityId=tryOccupyEmptyCity(store,army)
    if(!occupiedCityId)continue
    army.status='occupied'
    event.status=army.status
    event.occupiedCityId=occupiedCityId
    returned.add(army)
    store.addLog(`${store.mapProfile.cityById[occupiedCityId].name} 已佔領。`)
  }

  // Replace rather than splice the array so both existing transaction wrappers
  // can restore the original ledger and army object identities on failed save.
  if(returned.size)store.state.armies=readArmies(store).filter(army=>!returned.has(army))
  return events
}

export function advanceMarchArmies(store, days = MARCH_RUNTIME_PROJECTION.executionDaysPerEvenMonth) {
  store.assertState()
  // The standalone stepping API has the same persistence guarantees as
  // GameStore.finishCurrentTurn; do not commit a partially saved movement.
  const state=store.state
  const previous={...state,log:Array.isArray(state.log)?[...state.log]:state.log}
  const armies=(Array.isArray(state.armies)?state.armies:[]).map(army=>[army,{...army}])
  try{
    const events=executeMarchTurn(store,days)
    if(events.length)store.addLog(`行軍部隊移動：${events.length}隊。`)
    store.save()
    return events.map(event=>event.armyId)
  }catch(error){
    for(const [army,before] of armies){
      for(const key of Object.keys(army))if(!Object.hasOwn(before,key))delete army[key]
      Object.assign(army,before)
    }
    for(const key of Object.keys(state))if(!Object.hasOwn(previous,key))delete state[key]
    Object.assign(state,previous)
    throw error
  }
}

function isEnemyCityInRange(store,army,city,tolerance){
  const runtime=store.state.cities[city.id]
  if(!runtime||!validArmyPoint(army)||runtime.owner===army.faction)return false
  const point=cityWorldPoint(city)
  return Math.abs(point.x-army.x)<=tolerance&&Math.abs(point.y-army.y)<=tolerance
}

export function enemyCityNearArmy(store, armyId, tolerance = MARCH_RUNTIME_PROJECTION.enemyCityAdjacencyWorld) {
  const army = readArmies(store).find((item) => item.id === armyId)
  if (!army) return null
  return (store.mapProfile?.cities??[]).find((city)=>
    isEnemyCityInRange(store,army,city,tolerance)
  ) ?? null
}

// Combat references, army statuses and the command log must commit together.
// Browser storage failures must never leave half-started or half-dismissed
// battles in the live strategic state.
function commitCombatTransition(store,armies,action){
  const previousConflict=store.pendingConflict
  const previousStatuses=armies.map((army)=>({
    army,hadStatus:Object.hasOwn(army,'status'),status:army.status,
  }))
  const hadLog=Object.hasOwn(store.state,'log')
  const previousLog=Array.isArray(store.state.log)?[...store.state.log]:store.state.log
  try{
    const value=action()
    store.save()
    return value
  }catch(error){
    store.pendingConflict=previousConflict
    for(const entry of previousStatuses){
      if(entry.hadStatus)entry.army.status=entry.status
      else delete entry.army.status
    }
    if(hadLog)store.state.log=previousLog
    else delete store.state.log
    throw error
  }
}

export function beginSiegeFromArmy(store, armyId, targetCityId) {
  store.assertState()
  if(store.pendingConflict)throw new Error('已有尚未結束的戰鬥。')
  if(store.mode!=='march')throw new Error('只有行軍月可以發動攻城。')
  const army=uniqueBattleArmy(store.state,armyId)
  const target=Object.hasOwn(store.state.cities,targetCityId)?store.state.cities[targetCityId]:null
  if(!army||army.faction!==store.humanFaction||!target||target.owner===army.faction)throw new Error('目前無可攻擊的敵城。')
  if(army.status==='engaged'||army.status==='besieging'){
    throw new Error('已進入戰鬥的部隊不可重複發動攻城。')
  }
  const targetCity=(store.mapProfile?.cities??[]).find((city)=>city.id===targetCityId)
  if(!targetCity||!isEnemyCityInRange(store,army,targetCity,MARCH_RUNTIME_PROJECTION.enemyCityAdjacencyWorld)){
    throw new Error('部隊尚未接近敵城。')
  }
  const previousArmyStatus=army.status??'waiting'
  return commitCombatTransition(store,[army],()=>{
    army.status='besieging'
    store.pendingConflict={
      kind:'siege',
      previousArmyStatus,
      armyId:army.id,
      from:army.from,
      target:targetCityId,
      attacker:army.faction,
      defender:target.owner,
      attackerTroops:army.troops,
      defenderTroops:target.troops,
      defenderDefense:Number.isFinite(target.defense)?target.defense:null,
      attackerOfficers:[...(army.officerNames??[])],
    }
    store.addLog(`${store.mapProfile?.cityById?.[targetCityId]?.name??targetCityId}攻城準備。`)
    return store.pendingConflict
  })
}

export function cancelSiegeFromArmy(store) {
  const conflict = store.pendingConflict
  if (!conflict || conflict.kind !== 'siege') return false
  const participants=battleParticipants(store.state,conflict)
  if(!participants||participants.attacker.status!=='besieging')return false
  const army=participants.attacker
  return commitCombatTransition(store,[army],()=>{
    army.status=conflict.previousArmyStatus??'waiting'
    store.pendingConflict=null
    store.addLog(`${store.mapProfile?.cityById?.[conflict.target]?.name??conflict.target}中止攻城。`)
    return true
  })
}


export function beginFieldBattleFromArmies(store, attackerArmyId, defenderArmyId) {
  store.assertState()
  if(store.pendingConflict)throw new Error('已有尚未結束的戰鬥。')
  if(store.mode!=='march')throw new Error('只有行軍月可以發動部隊戰。')
  const attacker=uniqueBattleArmy(store.state,attackerArmyId)
  const defender=uniqueBattleArmy(store.state,defenderArmyId)
  if(!attacker||!defender||attacker.faction!==store.humanFaction||
    defender.faction===store.humanFaction)throw new Error('目前無可攻擊的敵行軍部隊。')
  if([attacker,defender].some((army)=>army.status==='engaged'||army.status==='besieging')){
    throw new Error('戰鬥中的部隊不可重複發動攻擊。')
  }
  if(!isEnemyArmyInRange(attacker,defender,MARCH_ADJACENCY_STEP))throw new Error('敵部隊尚未進入可攻擊範圍。')

  const previousArmyStatuses=Object.freeze({
    [attacker.id]:attacker.status??'waiting',
    [defender.id]:defender.status??'waiting',
  })
  return commitCombatTransition(store,[attacker,defender],()=>{
    attacker.status='engaged'
    defender.status='engaged'
    store.pendingConflict={
      kind:'field',
      armyId:attacker.id,
      attackerArmyId:attacker.id,
      defenderArmyId:defender.id,
      from:attacker.from,
      attacker:attacker.faction,
      defender:defender.faction,
      attackerTroops:attacker.troops,
      defenderTroops:defender.troops,
      attackerOfficers:[...(attacker.officerNames??[])],
      defenderOfficers:[...(defender.officerNames??[])],
      previousArmyStatuses,
      battleOrder:null,
      battleSpeed:null,
    }
    store.addLog('與敵行軍部隊接觸，進入部隊戰。')
    return store.pendingConflict
  })
}

export function cancelFieldBattleFromArmies(store) {
  const conflict=store.pendingConflict
  if(!conflict||conflict.kind!=='field')return false
  const resolved=battleParticipants(store.state,conflict)
  if(!resolved||resolved.attacker.status!=='engaged'||resolved.defender.status!=='engaged')return false
  const statuses=conflict.previousArmyStatuses??{}
  const participants=[resolved.attacker,resolved.defender]
  return commitCombatTransition(store,participants,()=>{
    for(const army of participants)army.status=statuses[army.id]??'waiting'
    store.pendingConflict=null
    store.addLog('部隊戰中止；未套用未校準的戰鬥結果。')
    return true
  })
}
