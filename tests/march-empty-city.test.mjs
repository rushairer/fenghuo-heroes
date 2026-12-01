import test from 'node:test'
import assert from 'node:assert/strict'
import { GameStore } from '../src/game/store.js'
import { StrategyScene } from '../src/scenes/strategy-full-map.js'
import { buildCanonicalRuntimeMap } from '../src/game/canonical-map-profile.js'
import { advanceMarchArmies, queueMarch, dailyFoodFor } from '../src/game/march.js'
import { stationedOfficerListForCity } from '../src/game/officer-roster.js'
import { cityTroopBreakdown } from '../src/game/city-troop-breakdown.js'
import { cityWorldPoint } from '../src/game/world.js'
import { MARCH_RUNTIME_PROJECTION } from '../src/game/march-runtime-projection.js'
import { completeCanonicalMapEvidence } from './fixtures/canonical-map-evidence.mjs'
import { canonical189TestScenarioFactory, completeCanonicalScenarioEvidence } from './fixtures/canonical-scenario-state.mjs'

class Storage{
  raw=null
  fail=false
  getItem(){return this.raw}
  setItem(_key,value){if(this.fail)throw Error('storage failure');this.raw=value}
}
function setup(){
  const storage=new Storage()
  const mapProfile=buildCanonicalRuntimeMap(completeCanonicalMapEvidence())
  // The shared fixture's Liu ownership and officer placement are deliberately
  // independent. This scenario requires both at the same departure city.
  const scenarioEvidence=completeCanonicalScenarioEvidence()
  scenarioEvidence.ownership=scenarioEvidence.ownership.map(row=>({
    ...row,factionId:row.city==='代縣'?'liu':row.factionId==='liu'?'neutral':row.factionId,
  }))
  const options={mapProfile,scenarioStartStateFactory:canonical189TestScenarioFactory({scenarioEvidence})}
  const store=new GameStore(storage,options)
  store.newGame({humanFactions:['liu']})
  store.finishCurrentTurn()
  const source=mapProfile.cities.find(c=>store.state.cities[c.id].owner==='liu')
  const target=mapProfile.cities.find(c=>c.canonicalName==='晉陽')
  assert.equal(source.canonicalName,'代縣')
  assert.equal(store.state.cities[target.id].owner,'neutral')
  assert.deepEqual(store.state.cities[source.id].officers.map(row=>row.name).sort(),['張飛','關羽'].sort())
  Object.assign(store.state.cities[target.id],{gold:0,food:0,troops:0})
  const end=cityWorldPoint(target),start=cityWorldPoint(source)
  const route=[start]
  const step=MARCH_RUNTIME_PROJECTION.routeStepWorld
  let {x,y}=start
  while(x!==end.x||y!==end.y){
    x+=Math.sign(end.x-x)*Math.min(step,Math.abs(end.x-x))
    y+=Math.sign(end.y-y)*Math.min(step,Math.abs(end.y-y))
    route.push({x,y})
  }
  const days=(route.length-1)*MARCH_RUNTIME_PROJECTION.routeNodeDays
  return {store,source,target,route,days,storage,options}
}
function dispatch(f,route=f.route){
  return queueMarch(f.store,{from:f.source.id,route,troops:0,food:500,gold:123,officerNames:['關羽']})
}

test('uncontested officer-only empty-city arrival transfers remaining cargo and one real officer',()=>{
  const f=setup(),{store,source,target,days}=f
  const before=structuredClone(store.state.cities)
  const army=dispatch(f)
  advanceMarchArmies(store,days)
  assert.equal(store.state.armies.length,0)
  assert.equal(army.status,'occupied')
  assert.equal(store.state.cities[target.id].owner,'liu')
  assert.equal(store.state.cities[target.id].gold,123)
  assert.equal(store.state.cities[target.id].food,500-days*dailyFoodFor(0,1))
  assert.equal(store.state.cities[target.id].troops,0)
  assert.equal(store.state.cities[source.id].gold,before[source.id].gold-123)
  assert.equal(store.state.cities[source.id].food,before[source.id].food-500)
  assert.deepEqual(stationedOfficerListForCity(store,target.id).rows.map(r=>r.name),['關羽'])
  assert.deepEqual(stationedOfficerListForCity(store,source.id).rows.map(r=>r.name),['張飛'])
  const loaded=new GameStore(f.storage,f.options)
  assert.equal(loaded.load(),true)
  assert.deepEqual(loaded.state.cities,store.state.cities)
  assert.deepEqual(loaded.state.armies,[])
})

test('nonempty neutral city remains untouched; no silent overwriting of resources',()=>{
  for(const field of ['gold','food','troops']){
    const f=setup()
    f.store.state.cities[f.target.id][field]=1
    const before=structuredClone(f.store.state.cities[f.target.id])
    const army=dispatch(f)
    advanceMarchArmies(f.store,f.days)
    assert.deepEqual(f.store.state.cities[f.target.id],before)
    assert.equal(army.status,'waiting')
    assert.equal(f.store.state.armies.length,1)
  }
})

test('passing through an empty city does not occupy it',()=>{
  const f=setup()
  const end=f.route.at(-1),step=MARCH_RUNTIME_PROJECTION.routeStepWorld
  const army=dispatch(f,[...f.route,{x:end.x+step,y:end.y}])
  advanceMarchArmies(f.store,f.days+MARCH_RUNTIME_PROJECTION.routeNodeDays)
  assert.equal(army.status,'waiting')
  assert.equal(f.store.state.cities[f.target.id].owner,'neutral')
})

test('occupation and officer relocation roll back on failed save in both march entry points',()=>{
  for(const monthly of [false,true]){
    const f=setup(),army=dispatch(f)
    const state=structuredClone(f.store.state),cities=f.store.state.cities,raw=f.storage.raw
    f.storage.fail=true
    const step=()=>monthly?f.store.finishCurrentTurn():advanceMarchArmies(f.store,f.days)
    assert.throws(step,/storage failure/)
    assert.deepEqual(f.store.state,state)
    assert.equal(f.store.state.cities,cities)
    assert.equal(f.store.state.armies[0],army)
    assert.equal(f.storage.raw,raw)
    f.storage.fail=false
    step()
    assert.equal(f.store.state.cities[f.target.id].owner,'liu')
    assert.equal(f.store.state.armies.length,0)
  }
})


test('another army at the empty-city endpoint blocks occupation without destroying cargo',()=>{
  const f=setup(),army=dispatch(f)
  const end=f.route.at(-1)
  const other={id:'army-contested',faction:'cao',x:end.x,y:end.y,status:'waiting',officerNames:[]}
  f.store.state.armies.push(other)
  const before=structuredClone(f.store.state.cities[f.target.id])
  advanceMarchArmies(f.store,f.days)
  assert.deepEqual(f.store.state.cities[f.target.id],before)
  assert.equal(army.status,'waiting')
  assert.equal(army.gold,123)
  assert.equal(army.food,500-f.days*dailyFoodFor(0,1))
  assert.equal(f.store.state.armies.length,2)
})

function homeLoop(f){
  return [f.route[0],f.route[1],f.route[0]]
}

test('canonical officer-only home arrival returns remaining cargo and restores availability',()=>{
  const f=setup(),id=f.source.id
  const before=structuredClone(f.store.state.cities[id])
  const army=dispatch(f,homeLoop(f))
  const days=2*MARCH_RUNTIME_PROJECTION.routeNodeDays
  advanceMarchArmies(f.store,days)
  assert.equal(army.status,'returned')
  assert.equal(f.store.state.armies.length,0)
  assert.deepEqual(f.store.state.cities[id],{...before,food:before.food-days*dailyFoodFor(0,1)})
  assert.deepEqual(stationedOfficerListForCity(f.store,id).rows.map(row=>row.name).sort(),['張飛','關羽'].sort())
  const loaded=new GameStore(f.storage,f.options)
  assert.equal(loaded.load(),true)
  assert.deepEqual(loaded.state.cities,f.store.state.cities)
  assert.deepEqual(loaded.state.armies,[])
})

test('contested, reassigned and overflowing home arrivals preserve carried resources',()=>{
  for(const kind of ['contested','owner','overflow','assignment']){
    const f=setup(),id=f.source.id,army=dispatch(f,homeLoop(f))
    if(kind==='contested'){
      const point=f.route[0]
      f.store.state.armies.push({id:'army-contested',faction:'cao',...point,status:'waiting',officerNames:[]})
    }
    if(kind==='owner')f.store.state.cities[id].owner='cao'
    if(kind==='overflow')f.store.state.cities[id].gold=Number.MAX_SAFE_INTEGER
    if(kind==='assignment')f.store.state.cities[id].domesticPlans={develop:{owner:'liu',officerName:'關羽'}}
    const before=structuredClone(f.store.state.cities[id])
    advanceMarchArmies(f.store,2*MARCH_RUNTIME_PROJECTION.routeNodeDays)
    assert.equal(army.status,'waiting',kind)
    assert.equal(army.gold,123,kind)
    assert.equal(army.food,500-2*MARCH_RUNTIME_PROJECTION.routeNodeDays,kind)
    assert.deepEqual(f.store.state.cities[id],before,kind)
    assert.ok(f.store.state.armies.includes(army),kind)
  }
})

test('home cargo settlement is atomic for both monthly and standalone persistence',()=>{
  for(const monthly of [false,true]){
    const f=setup(),army=dispatch(f,homeLoop(f)),id=f.source.id
    const before=structuredClone(f.store.state),cities=f.store.state.cities,raw=f.storage.raw
    const days=2*MARCH_RUNTIME_PROJECTION.routeNodeDays
    const step=()=>monthly?f.store.finishCurrentTurn():advanceMarchArmies(f.store,days)
    f.storage.fail=true
    assert.throws(step,/storage failure/)
    assert.deepEqual(f.store.state,before)
    assert.equal(f.store.state.cities,cities)
    assert.equal(f.store.state.armies[0],army)
    assert.equal(f.storage.raw,raw)
    f.storage.fail=false
    step()
    assert.equal(f.store.state.cities[id].gold,before.cities[id].gold+123)
    assert.equal(f.store.state.cities[id].food,before.cities[id].food+500-days)
    assert.equal(f.store.state.armies.length,0)
  }
})

test('production route editor reaches an off-lattice empty city and settles occupation',()=>{
  const {store,source,target}=setup()
  const scene=Object.create(StrategyScene.prototype)
  scene.app={store,audio:{confirm(){},move(){},cancel(){},alert(){}}}
  scene.beginMarchCompose(source.id)
  scene.selectedOfficerNames=['關羽']
  scene.marchTroops=0
  scene.marchFoodDays=20
  scene.marchFood=20
  scene.marchGold=123
  scene.beginNewMarchRoute()
  const start=cityWorldPoint(source),end=cityWorldPoint(target)
  assert.deepEqual(start,{x:28,y:44})
  assert.deepEqual(end,{x:42,y:66})
  for(const key of ['RIGHT','RIGHT','DOWN','DOWN','DOWN'])scene.updateMarchRoute(key)
  assert.deepEqual(scene.marchRoute.at(-1),{x:44,y:68})
  const before=structuredClone(store.state.cities)
  scene.updateMarchRoute('A')
  assert.deepEqual(scene.marchRoute.at(-1),end)
  scene.updateMarchRoute('B')
  assert.deepEqual(store.state.cursor,{x:44,y:68})
  scene.updateMarchRoute('A')
  assert.deepEqual(store.state.cities,before)
  scene.updateMarchRoute('C')
  assert.equal(scene.view,'message')
  assert.equal(store.state.armies.length,1)
  assert.deepEqual(store.state.armies[0].route.at(-1),end)
  advanceMarchArmies(store,6*MARCH_RUNTIME_PROJECTION.routeNodeDays)
  assert.equal(store.state.cities[target.id].owner,'liu')
  assert.equal(store.state.cities[target.id].gold,123)
  assert.equal(store.state.cities[target.id].food,14)
})

test('canonical route marker shortcut refuses equal-distance targets and preserves a draft',()=>{
  const scene=Object.create(StrategyScene.prototype)
  let alerts=0
  scene.app={store:{mapProfile:{canonical:true,cities:[
    {x:6,y:8,coordinateSpace:'world-640x448'},
    {x:10,y:8,coordinateSpace:'world-640x448'},
  ],villages:[]},state:{cursor:{x:8,y:8}},setCursor(){throw Error('unexpected movement')}},
  audio:{alert(){alerts++}}}
  scene.marchRoute=[{x:8,y:8}]
  scene.updateMarchRoute('A')
  assert.equal(alerts,1)
  assert.deepEqual(scene.marchRoute,[{x:8,y:8}])
})

test('canonical home return with exactly exhausted provisions releases the officer without changing the treasury',()=>{
  const f=setup(),id=f.source.id,days=2*MARCH_RUNTIME_PROJECTION.routeNodeDays
  const army=queueMarch(f.store,{from:id,route:homeLoop(f),troops:0,food:days,gold:0,officerNames:['關羽']})
  const cities=f.store.state.cities
  advanceMarchArmies(f.store,days)
  assert.equal(army.status,'returned')
  assert.equal(army.food,0)
  assert.equal(army.lastTurnStarvingDays,0)
  assert.equal(f.store.state.cities,cities)
  assert.deepEqual(f.store.state.armies,[])
  assert.deepEqual(stationedOfficerListForCity(f.store,id).rows.map(row=>row.name).sort(),['張飛','關羽'].sort())
})

test('zero-balance canonical home return cannot bypass contact, roster or assignment guards',()=>{
  for(const kind of ['stationary','moving','assignment','duplicate','unverified']){
    const f=setup(),id=f.source.id,days=2*MARCH_RUNTIME_PROJECTION.routeNodeDays
    const army=queueMarch(f.store,{from:id,route:homeLoop(f),troops:0,food:days,gold:0,officerNames:['關羽']})
    const [home,away]=homeLoop(f)
    if(kind==='stationary'){
      f.store.state.armies.push({id:'army-contested',faction:'cao',...home,status:'waiting',officerNames:[]})
    }
    if(kind==='moving'){
      f.store.state.armies.push({...army,id:'army-contested',faction:'cao',...away,route:[away,home],
        routeIndex:0,status:'marching',officerNames:[],officerCount:0,food:0,gold:0})
    }
    if(kind==='assignment')f.store.state.cities[id].domesticPlans={develop:{owner:'liu',officerName:'關羽'}}
    if(kind==='duplicate'){
      const other=f.store.state.cities[f.target.id]
      other.officers=[{name:'關羽',role:'officer'}]
      other.officerCount=1
    }
    if(kind==='unverified')f.store.state.scenarioEconomyStatus='unverified'
    const before=structuredClone(f.store.state.cities)
    advanceMarchArmies(f.store,days)
    assert.equal(army.status,'waiting',kind)
    assert.equal(army.food,0,kind)
    assert.ok(f.store.state.armies.includes(army),kind)
    assert.deepEqual(f.store.state.cities,before,kind)
    assert.ok(!stationedOfficerListForCity(f.store,id).rows.some(row=>row.name==='關羽'),kind)
  }
})

test('canonical zero-balance return rolls back and retries in both persistence paths',()=>{
  for(const monthly of [false,true]){
    const f=setup(),id=f.source.id,days=2*MARCH_RUNTIME_PROJECTION.routeNodeDays
    const army=queueMarch(f.store,{from:id,route:homeLoop(f),troops:0,food:days,gold:0,officerNames:['關羽']})
    const before=structuredClone(f.store.state),ledger=f.store.state.armies,raw=f.storage.raw
    const step=()=>monthly?f.store.finishCurrentTurn():advanceMarchArmies(f.store,days)
    f.storage.fail=true
    assert.throws(step,/storage failure/)
    assert.deepEqual(f.store.state,before)
    assert.equal(f.store.state.armies,ledger)
    assert.equal(f.store.state.armies[0],army)
    assert.equal(f.storage.raw,raw)
    f.storage.fail=false
    step()
    assert.equal(army.status,'returned')
    assert.deepEqual(f.store.state.armies,[])
    assert.deepEqual(f.store.state.cities,before.cities)
  }
})

test('fed canonical troop return conserves troops and cargo through reload',()=>{
  for(const troops of [10,123]){
    const f=setup(),id=f.source.id,days=2*MARCH_RUNTIME_PROJECTION.routeNodeDays
    const before=structuredClone(f.store.state.cities[id])
    const food=days*dailyFoodFor(troops,1)
    const army=queueMarch(f.store,{from:id,route:homeLoop(f),troops,food,gold:17,officerNames:['關羽']})
    assert.equal(f.store.state.cities[id].troops,before.troops-troops)
    advanceMarchArmies(f.store,days)
    assert.equal(army.status,'returned')
    assert.equal(army.lastTurnStarvingDays,0)
    assert.deepEqual(f.store.state.cities[id],{...before,food:before.food-food})
    assert.deepEqual(f.store.state.armies,[])
    const loaded=new GameStore(f.storage,f.options)
    assert.equal(loaded.load(),true)
    assert.deepEqual(loaded.state.cities,f.store.state.cities)
    assert.deepEqual(loaded.state.armies,[])
    assert.ok(stationedOfficerListForCity(loaded,id).rows.some(row=>row.name==='關羽'))
  }
})

test('troop home return holds on starvation, unsafe garrison or conflict',()=>{
  for(const kind of ['starvation','prior-starvation','overflow','invalid','contested']){
    const f=setup(),id=f.source.id,days=2*MARCH_RUNTIME_PROJECTION.routeNodeDays
    const army=queueMarch(f.store,{from:id,route:homeLoop(f),troops:123,
      food:kind==='starvation'?0:500,gold:17,officerNames:['關羽']})
    const city=f.store.state.cities[id]
    if(kind==='prior-starvation')army.starvingDaysTotal=1
    if(kind==='overflow')city.troops=Number.MAX_SAFE_INTEGER
    if(kind==='invalid')city.troops=-1
    if(kind==='contested')f.store.state.armies.push({id:'army-contested',faction:'cao',
      ...f.route[0],status:'waiting',officerNames:[]})
    const before=structuredClone(f.store.state.cities)
    advanceMarchArmies(f.store,days)
    assert.equal(army.status,'waiting',kind)
    assert.equal(army.troops,123,kind)
    assert.equal(army.gold,17,kind)
    assert.deepEqual(f.store.state.cities,before,kind)
    assert.ok(f.store.state.armies.includes(army),kind)
  }
})

test('fed troop return is atomic in both march persistence paths',()=>{
  for(const monthly of [false,true]){
    const f=setup(),id=f.source.id,days=2*MARCH_RUNTIME_PROJECTION.routeNodeDays
    const army=queueMarch(f.store,{from:id,route:homeLoop(f),troops:123,food:500,gold:17,officerNames:['關羽']})
    const before=structuredClone(f.store.state),cities=f.store.state.cities,ledger=f.store.state.armies,raw=f.storage.raw
    const step=()=>monthly?f.store.finishCurrentTurn():advanceMarchArmies(f.store,days)
    f.storage.fail=true
    assert.throws(step,/storage failure/)
    assert.deepEqual(f.store.state,before)
    assert.equal(f.store.state.cities,cities)
    assert.equal(f.store.state.armies,ledger)
    assert.equal(f.store.state.armies[0],army)
    assert.equal(f.storage.raw,raw)
    f.storage.fail=false
    step()
    assert.equal(army.status,'returned')
    assert.deepEqual(f.store.state.armies,[])
    assert.deepEqual(f.store.state.cities[id],{...before.cities[id],
      troops:before.cities[id].troops+123,gold:before.cities[id].gold+17,
      food:before.cities[id].food+500-days*dailyFoodFor(123,1)})
  }
})


function friendlyTarget(f){
  const city=f.store.state.cities[f.target.id]
  Object.assign(city,{owner:'liu',gold:70,food:90,troops:200})
  return city
}

test('canonical owned-city arrival moves a named officer and credits the surviving ledger once',()=>{
  const f=setup(),{store,source,target,days}=f
  const destination=friendlyTarget(f)
  const before=structuredClone(store.state.cities)
  const person=store.state.cities[source.id].officers.find(row=>row.name==='關羽')
  const army=queueMarch(store,{from:source.id,route:f.route,troops:123,food:500,gold:17,officerNames:['關羽']})
  advanceMarchArmies(store,days)
  assert.equal(army.status,'relocated')
  assert.deepEqual(store.state.armies,[])
  assert.deepEqual(store.state.cities[source.id],{...before[source.id],
    troops:before[source.id].troops-123,food:before[source.id].food-500,gold:before[source.id].gold-17,
    officers:before[source.id].officers.filter(row=>row.name!=='關羽'),officerCount:1})
  assert.deepEqual(store.state.cities[target.id],{...destination,gold:87,
    food:590-days*dailyFoodFor(123,1),troops:323,officers:[person],officerCount:1})
  assert.deepEqual(stationedOfficerListForCity(store,target.id).rows.map(row=>row.name),['關羽'])
  assert.deepEqual(stationedOfficerListForCity(store,source.id).rows.map(row=>row.name),['張飛'])
  const settled=structuredClone(store.state.cities)
  advanceMarchArmies(store,days)
  assert.deepEqual(store.state.cities,settled)
  const loaded=new GameStore(f.storage,f.options)
  assert.equal(loaded.load(),true)
  assert.deepEqual(loaded.state.cities,settled)
  assert.deepEqual(loaded.state.armies,[])
})

test('multi-officer canonical home return restores all selected officers without duplicating the roster',()=>{
  const f=setup(),id=f.source.id,days=2*MARCH_RUNTIME_PROJECTION.routeNodeDays
  const city=f.store.state.cities[id]
  city.officers=[...city.officers,{name:'簡雍',role:'officer'}]
  city.officerCount=city.officers.length
  const before=structuredClone(city)
  const army=queueMarch(f.store,{from:id,route:homeLoop(f),troops:123,food:500,gold:17,officerNames:['關羽','張飛']})
  advanceMarchArmies(f.store,days)
  assert.equal(army.status,'returned')
  assert.deepEqual(f.store.state.armies,[])
  assert.deepEqual(f.store.state.cities[id],{...before,food:before.food-days*dailyFoodFor(123,2)})
  assert.deepEqual(stationedOfficerListForCity(f.store,id).rows.map(row=>row.name).sort(),['關羽','張飛','簡雍'].sort())
})

test('owned-city arrivals preserve cargo and assignments when contested or invalid',()=>{
  for(const kind of ['contested','assignment','duplicate','overflow','garrison','starvation','ruler','unverified','foreign']){
    const f=setup(),{store,source,target,days}=f
    const destination=friendlyTarget(f)
    const army=queueMarch(store,{from:source.id,route:f.route,troops:123,
      food:kind==='starvation'?0:500,gold:17,officerNames:['關羽']})
    const city=store.state.cities[source.id]
    if(kind==='contested')store.state.armies.push({id:'army-contested',faction:'cao',
      ...f.route.at(-1),status:'waiting',officerNames:[]})
    if(kind==='assignment')city.domesticPlans={develop:{owner:'liu',officerName:'關羽'}}
    if(kind==='duplicate'){destination.officers=[{name:'關羽',role:'officer'}];destination.officerCount=1}
    if(kind==='overflow')destination.troops=Number.MAX_SAFE_INTEGER
    if(kind==='garrison'){city.officers=city.officers.filter(row=>row.name==='關羽');city.officerCount=1}
    if(kind==='ruler')city.officers=city.officers.map(row=>row.name==='關羽'?{...row,role:'ruler'}:row)
    if(kind==='unverified')store.state.scenarioEconomyStatus='unverified'
    if(kind==='foreign')destination.owner='cao'
    const before=structuredClone(store.state.cities)
    advanceMarchArmies(store,days)
    assert.equal(army.status,'waiting',kind)
    assert.equal(army.gold,17,kind)
    assert.equal(army.troops,123,kind)
    assert.deepEqual(store.state.cities,before,kind)
    assert.ok(store.state.armies.includes(army),kind)
  }
})

test('owned-city relocation is atomic in both persistence paths',()=>{
  for(const monthly of [false,true]){
    const f=setup(),{store,source,target,days}=f
    friendlyTarget(f)
    const army=dispatch(f)
    const before=structuredClone(store.state),cities=store.state.cities,ledger=store.state.armies,raw=f.storage.raw
    const step=()=>monthly?store.finishCurrentTurn():advanceMarchArmies(store,days)
    f.storage.fail=true
    assert.throws(step,/storage failure/)
    assert.deepEqual(store.state,before)
    assert.equal(store.state.cities,cities)
    assert.equal(store.state.armies,ledger)
    assert.equal(store.state.armies[0],army)
    assert.equal(f.storage.raw,raw)
    f.storage.fail=false
    step()
    assert.equal(army.status,'relocated')
    assert.deepEqual(store.state.armies,[])
    assert.equal(store.state.cities[target.id].gold,193)
    assert.equal(store.state.cities[target.id].food,590-days)
    assert.equal(store.state.cities[source.id].officerCount,1)
    assert.equal(store.state.cities[target.id].officerCount,1)
  }
})


test('fed zero-troop owned-city arrival preserves destination zeros and makes arrivals known-zero across reload',()=>{
  const f=setup(),{store,source,target,days}=f
  const destination=friendlyTarget(f)
  Object.assign(destination,{officers:[{name:'測試武將',role:'officer'}],officerCount:1,knownZeroTroopOfficers:['測試武將']})
  const army=dispatch(f)
  const before=structuredClone(store.state),cities=store.state.cities
  f.storage.fail=true
  assert.throws(()=>advanceMarchArmies(store,days),/storage failure/)
  assert.deepEqual(store.state,before)
  assert.equal(store.state.cities,cities)
  f.storage.fail=false
  advanceMarchArmies(store,days)
  assert.equal(army.status,'relocated')
  assert.equal(store.state.cities[target.id].troops,200)
  assert.equal(store.state.cities[source.id].troops,before.cities[source.id].troops)
  assert.deepEqual(store.state.cities[target.id].knownZeroTroopOfficers,['測試武將','關羽'])
  assert.equal(cityTroopBreakdown(store,target.id).unassigned,200)
  const loaded=new GameStore(f.storage,f.options)
  assert.equal(loaded.load(),true)
  assert.equal(cityTroopBreakdown(loaded,target.id).unassigned,200)
})

test('starved or active destination arrivals do not establish a zero allocation ledger',()=>{
  for(const kind of ['starved','active']){
    const f=setup(),{store,source,target,days}=f
    const destination=friendlyTarget(f)
    Object.assign(destination,{officers:[{name:'測試武將',role:'officer'}],officerCount:1,knownZeroTroopOfficers:['測試武將']})
    const army=queueMarch(store,{from:source.id,route:f.route,troops:0,food:kind==='starved'?0:500,gold:0,officerNames:['關羽']})
    if(kind==='active')store.state.armies.push({id:'army-existing',faction:'liu',from:target.id,...f.route[0],status:'waiting',officerNames:['測試武將']})
    advanceMarchArmies(store,days)
    assert.equal(army.status,'relocated',kind)
    assert.equal(Object.hasOwn(store.state.cities[target.id],'knownZeroTroopOfficers'),false,kind)
    assert.equal(cityTroopBreakdown(store,target.id).assigned,null,kind)
  }
})


function assignedHome(f){
  const city=f.store.state.cities[f.source.id]
  city.officerTroopAllocations=[{name:'關羽',troops:123},{name:'張飛',troops:77}]
  return city
}

test('exact personal troop sortie preserves the source split through reload and fed home return',()=>{
  const f=setup(),id=f.source.id,days=2*MARCH_RUNTIME_PROJECTION.routeNodeDays
  const city=assignedHome(f),before=structuredClone(city)
  const army=queueMarch(f.store,{from:id,route:homeLoop(f),troops:123,food:500,gold:17,officerNames:['關羽']})
  assert.equal(army.marchAssignedTroops,123)
  assert.deepEqual(city.officerTroopAllocations,[{name:'關羽',troops:0},{name:'張飛',troops:77}])
  assert.equal(city.troops,before.troops-123)
  assert.equal(cityTroopBreakdown(f.store,id).assigned,null)
  const loaded=new GameStore(f.storage,f.options)
  assert.equal(loaded.load(),true)
  advanceMarchArmies(loaded,days)
  assert.deepEqual(loaded.state.armies,[])
  assert.deepEqual(loaded.state.cities[id],{...before,food:before.food-days*dailyFoodFor(123,1)})
  assert.equal(cityTroopBreakdown(loaded,id).unassigned,before.troops-200)
})

test('mismatched or invalidated personal dispatch does not fabricate a restored split',()=>{
  for(const kind of ['mismatch','invalidated']){
    const f=setup(),id=f.source.id
    assignedHome(f)
    const army=queueMarch(f.store,{from:id,route:homeLoop(f),troops:kind==='mismatch'?124:123,
      food:500,gold:0,officerNames:['關羽']})
    if(kind==='mismatch')assert.equal(Object.hasOwn(army,'marchAssignedTroops'),false)
    else delete f.store.state.cities[id].officerTroopAllocations
    advanceMarchArmies(f.store,2*MARCH_RUNTIME_PROJECTION.routeNodeDays)
    assert.equal(army.status,'returned')
    assert.equal(Object.hasOwn(f.store.state.cities[id],'officerTroopAllocations'),false)
    assert.equal(cityTroopBreakdown(f.store,id).assigned,null)
  }
})

test('exact assigned dispatch and return roll back on storage failure',()=>{
  for(const monthly of [false,true]){
    const f=setup(),id=f.source.id,city=assignedHome(f),allocation=city.officerTroopAllocations
    const order={from:id,route:homeLoop(f),troops:123,food:500,gold:17,officerNames:['關羽']}
    const initial=structuredClone(f.store.state)
    f.storage.fail=true
    assert.throws(()=>queueMarch(f.store,order),/storage failure/)
    assert.deepEqual(f.store.state,initial)
    assert.equal(city.officerTroopAllocations,allocation)
    f.storage.fail=false
    const army=queueMarch(f.store,order)
    const before=structuredClone(f.store.state),cities=f.store.state.cities,raw=f.storage.raw
    const step=()=>monthly?f.store.finishCurrentTurn():advanceMarchArmies(f.store,2*MARCH_RUNTIME_PROJECTION.routeNodeDays)
    f.storage.fail=true
    assert.throws(step,/storage failure/)
    assert.deepEqual(f.store.state,before)
    assert.equal(f.store.state.cities,cities)
    assert.equal(f.store.state.armies[0],army)
    assert.equal(f.storage.raw,raw)
    f.storage.fail=false
    step()
    assert.deepEqual(f.store.state.cities[id].officerTroopAllocations,allocation)
    assert.deepEqual(f.store.state.armies,[])
  }
})

test('exact personal troop relocation preserves both city splits and unassigned pools',()=>{
  for(const monthly of [false,true]){
    const f=setup(),{store,source,target,days}=f
    const city=assignedHome(f),destination=friendlyTarget(f)
    Object.assign(destination,{officers:[{name:'測試武將',role:'officer'}],officerCount:1,
      officerTroopAllocations:[{name:'測試武將',troops:50}]})
    const sourceTotal=city.troops
    const army=queueMarch(store,{from:source.id,route:f.route,troops:123,food:500,gold:17,officerNames:['關羽']})
    const before=structuredClone(store.state),cities=store.state.cities,raw=f.storage.raw
    const step=()=>monthly?store.finishCurrentTurn():advanceMarchArmies(store,days)
    f.storage.fail=true
    assert.throws(step,/storage failure/)
    assert.deepEqual(store.state,before)
    assert.equal(store.state.cities,cities)
    assert.equal(store.state.armies[0],army)
    assert.equal(f.storage.raw,raw)
    f.storage.fail=false
    step()
    assert.equal(army.status,'relocated')
    assert.deepEqual(store.state.armies,[])
    assert.deepEqual(store.state.cities[source.id].officerTroopAllocations,[{name:'張飛',troops:77}])
    assert.deepEqual(store.state.cities[target.id].officerTroopAllocations,
      [{name:'測試武將',troops:50},{name:'關羽',troops:123}])
    assert.equal(cityTroopBreakdown(store,source.id).unassigned,sourceTotal-200)
    assert.equal(cityTroopBreakdown(store,target.id).unassigned,150)
    const loaded=new GameStore(f.storage,f.options)
    assert.equal(loaded.load(),true)
    assert.deepEqual(loaded.state.cities,store.state.cities)
  }
})

test('exact personal troop relocation does not reconstruct an unknown or invalidated split',()=>{
  for(const kind of ['unknown-destination','invalidated-source']){
    const f=setup(),{store,source,target,days}=f
    assignedHome(f)
    const destination=friendlyTarget(f)
    Object.assign(destination,{officers:[{name:'測試武將',role:'officer'}],officerCount:1})
    if(kind==='invalidated-source')destination.officerTroopAllocations=[{name:'測試武將',troops:50}]
    const army=queueMarch(store,{from:source.id,route:f.route,troops:123,food:500,gold:17,officerNames:['關羽']})
    if(kind==='invalidated-source')delete store.state.cities[source.id].officerTroopAllocations
    advanceMarchArmies(store,days)
    assert.equal(army.status,'relocated')
    assert.equal(store.state.cities[target.id].troops,323)
    assert.equal(Object.hasOwn(store.state.cities[source.id],'officerTroopAllocations'),false)
    assert.equal(Object.hasOwn(store.state.cities[target.id],'officerTroopAllocations'),false)
  }
})

function multiAssignedHome(f){
  const city=assignedHome(f)
  city.troops=500
  city.officers=[...city.officers,{name:'簡雍',role:'officer'}]
  city.officerCount=city.officers.length
  city.officerTroopAllocations.push({name:'簡雍',troops:25})
  return city
}

test('exact multi-officer dispatch preserves personal balances on home return and owned-city relocation',()=>{
  for(const home of [true,false]){
    for(const monthly of [false,true]){
      const f=setup(),{store,source,target}=f
      const city=multiAssignedHome(f),before=structuredClone(city)
      if(!home){
        const destination=friendlyTarget(f)
        Object.assign(destination,{officers:[{name:'測試武將',role:'officer'}],officerCount:1,
          officerTroopAllocations:[{name:'測試武將',troops:50}]})
      }
      const route=home?homeLoop(f):f.route
      const days=home?2*MARCH_RUNTIME_PROJECTION.routeNodeDays:f.days
      const order={from:source.id,route,troops:200,food:500,gold:17,officerNames:['張飛','關羽']}
      const initial=structuredClone(store.state),originalRows=city.officerTroopAllocations
      f.storage.fail=true
      assert.throws(()=>queueMarch(store,order),/storage failure/)
      assert.deepEqual(store.state,initial)
      assert.equal(city.officerTroopAllocations,originalRows)
      f.storage.fail=false
      const army=queueMarch(store,order)
      assert.deepEqual(army.marchAssignedTroops,[{name:'張飛',troops:77},{name:'關羽',troops:123}])
      assert.deepEqual(city.officerTroopAllocations,[{name:'關羽',troops:0},{name:'張飛',troops:0},{name:'簡雍',troops:25}])
      const loaded=new GameStore(f.storage,f.options)
      assert.equal(loaded.load(),true)
      const snapshot=structuredClone(loaded.state),raw=f.storage.raw
      const step=()=>monthly?loaded.finishCurrentTurn():advanceMarchArmies(loaded,days)
      f.storage.fail=true
      assert.throws(step,/storage failure/)
      assert.deepEqual(loaded.state,snapshot)
      assert.equal(f.storage.raw,raw)
      f.storage.fail=false
      step()
      assert.deepEqual(loaded.state.armies,[])
      const returned=loaded.state.cities[source.id]
      if(home){
        assert.deepEqual(returned.officerTroopAllocations,before.officerTroopAllocations)
        assert.equal(returned.troops,500)
      }else{
        assert.deepEqual(returned.officerTroopAllocations,[{name:'簡雍',troops:25}])
        assert.equal(returned.troops,300)
        assert.deepEqual(loaded.state.cities[target.id].officerTroopAllocations,
          [{name:'測試武將',troops:50},{name:'張飛',troops:77},{name:'關羽',troops:123}])
        assert.equal(cityTroopBreakdown(loaded,target.id).unassigned,150)
      }
      assert.equal(cityTroopBreakdown(loaded,source.id).unassigned,275)
      const reloaded=new GameStore(f.storage,f.options)
      assert.equal(reloaded.load(),true)
      assert.deepEqual(reloaded.state.cities,loaded.state.cities)
    }
  }
})

test('inexact or changed multi-officer dispatch does not reconstruct a personal split',()=>{
  for(const kind of ['different-dispatch','changed-army','invalidated-source']){
    const f=setup(),id=f.source.id
    multiAssignedHome(f)
    const army=queueMarch(f.store,{from:id,route:homeLoop(f),
      troops:kind==='different-dispatch'?201:200,food:500,gold:0,officerNames:['關羽','張飛']})
    if(kind==='different-dispatch')assert.equal(Object.hasOwn(army,'marchAssignedTroops'),false)
    if(kind==='changed-army')army.troops=199
    if(kind==='invalidated-source')delete f.store.state.cities[id].officerTroopAllocations
    advanceMarchArmies(f.store,2*MARCH_RUNTIME_PROJECTION.routeNodeDays)
    assert.equal(army.status,'returned')
    assert.equal(Object.hasOwn(f.store.state.cities[id],'officerTroopAllocations'),false)
  }
})

test('malformed multi-officer dispatch markers fail closed on load',()=>{
  for(const marker of [
    [{name:'關羽',troops:200},{name:'關羽',troops:0}],
    [{name:'關羽',troops:123},{name:'陌生人',troops:77}],
    [{name:'關羽',troops:-1},{name:'張飛',troops:201}],
    [{name:'關羽',troops:0},{name:'張飛',troops:0}],
    [{name:'關羽',troops:Number.MAX_SAFE_INTEGER},{name:'張飛',troops:1}],
    [{name:'關羽',troops:200}],200,
  ]){
    const f=setup()
    multiAssignedHome(f)
    const army=queueMarch(f.store,{from:f.source.id,route:homeLoop(f),troops:200,
      food:500,gold:0,officerNames:['關羽','張飛']})
    army.marchAssignedTroops=marker
    f.store.save()
    const raw=f.storage.raw,loaded=new GameStore(f.storage,f.options)
    assert.equal(loaded.load(),false)
    assert.equal(f.storage.raw,raw)
  }
})


test('production march composition can select exact personal troops without manual rounding',()=>{
  const f=setup(),{store,source}=f
  const city=multiAssignedHome(f)
  const scene=Object.create(StrategyScene.prototype)
  scene.app={store,audio:{confirm(){},move(){},cancel(){},alert(){}}}
  scene.beginMarchCompose(source.id)
  scene.selectedOfficerNames=['張飛','關羽']
  scene.composeFocus=1
  const before=structuredClone(store.state.cities)
  scene.updateMarchCompose('START')
  assert.equal(scene.marchTroops,200)
  assert.deepEqual(scene.reviewedMarchAllocation.rows,[{name:'張飛',troops:77},{name:'關羽',troops:123}])
  assert.equal(scene.marchFood,scene.marchFoodDays*dailyFoodFor(200,2))
  assert.deepEqual(store.state.cities,before)
  scene.beginNewMarchRoute()
  scene.updateMarchRoute('RIGHT')
  scene.updateMarchRoute('C')
  assert.equal(scene.view,'message')
  assert.equal(store.state.armies.length,1)
  assert.deepEqual(store.state.armies[0].marchAssignedTroops,[{name:'張飛',troops:77},{name:'關羽',troops:123}])
  assert.equal(city.troops,300)
})

test('exact composition refuses a changed per-officer split even if its total is unchanged',()=>{
  const f=setup(),{store,source}=f
  const city=multiAssignedHome(f)
  const scene=Object.create(StrategyScene.prototype)
  scene.app={store,audio:{confirm(){},move(){},cancel(){},alert(){}}}
  scene.beginMarchCompose(source.id)
  scene.selectedOfficerNames=['關羽','張飛']
  scene.composeFocus=1
  scene.updateMarchCompose('START')
  scene.beginNewMarchRoute()
  scene.updateMarchRoute('RIGHT')
  city.officerTroopAllocations=[{name:'關羽',troops:122},{name:'張飛',troops:78},{name:'簡雍',troops:25}]
  const before=structuredClone(store.state.cities)
  scene.updateMarchRoute('C')
  assert.match(scene.message,/所屬兵分配已變更/)
  assert.deepEqual(store.state.cities,before)
  assert.deepEqual(store.state.armies??[],[])
})

test('exact composition shortcut does not infer unknown splits or exceed the garrison guard',()=>{
  for(const kind of ['unknown','garrison']){
    const f=setup(),{store,source}=f
    const city=multiAssignedHome(f)
    if(kind==='unknown')delete city.officerTroopAllocations
    else city.troops=250
    const scene=Object.create(StrategyScene.prototype)
    let alerts=0
    scene.app={store,audio:{confirm(){},move(){},cancel(){},alert(){alerts++}}}
    scene.beginMarchCompose(source.id)
    scene.selectedOfficerNames=['關羽','張飛']
    scene.composeFocus=1
    const before=scene.marchTroops
    scene.updateMarchCompose('START')
    assert.equal(alerts,1)
    assert.equal(scene.marchTroops,before)
    assert.equal(scene.reviewedMarchAllocation,null)
  }
})


test('fed officer-only arrival keeps a complete destination troop split, including positive balances',()=>{
  for(const monthly of [false,true]){
    const f=setup(),{store,source,target,days}=f
    const destination=friendlyTarget(f)
    Object.assign(destination,{officers:[{name:'測試武將',role:'officer'},{name:'測試副將',role:'officer'}],
      officerCount:2,officerTroopAllocations:[{name:'測試副將',troops:0},{name:'測試武將',troops:50}]})
    const army=dispatch(f)
    const before=structuredClone(store.state),raw=f.storage.raw,rows=destination.officerTroopAllocations
    const step=()=>monthly?store.finishCurrentTurn():advanceMarchArmies(store,days)
    f.storage.fail=true
    assert.throws(step,/storage failure/)
    assert.deepEqual(store.state,before)
    assert.equal(store.state.cities[target.id].officerTroopAllocations,rows)
    assert.equal(f.storage.raw,raw)
    f.storage.fail=false
    step()
    assert.equal(army.status,'relocated')
    assert.deepEqual(store.state.armies,[])
    const arrived=store.state.cities[target.id]
    assert.equal(arrived.troops,200)
    assert.deepEqual(arrived.officerTroopAllocations,[{name:'測試副將',troops:0},{name:'測試武將',troops:50},{name:'關羽',troops:0}])
    assert.equal(Object.hasOwn(arrived,'knownZeroTroopOfficers'),false)
    assert.equal(cityTroopBreakdown(store,target.id).unassigned,150)
    const loaded=new GameStore(f.storage,f.options)
    assert.equal(loaded.load(),true)
    assert.deepEqual(loaded.state.cities,store.state.cities)
    assert.equal(cityTroopBreakdown(loaded,target.id).unassigned,150)
  }
})

test('starvation or another destination-linked army blocks complete zero-arrival ledger preservation',()=>{
  for(const kind of ['starved','active']){
    const f=setup(),{store,source,target,days}=f
    const destination=friendlyTarget(f)
    Object.assign(destination,{officers:[{name:'測試武將',role:'officer'}],officerCount:1,
      officerTroopAllocations:[{name:'測試武將',troops:50}]})
    const army=queueMarch(store,{from:source.id,route:f.route,troops:0,
      food:kind==='starved'?0:500,gold:0,officerNames:['關羽']})
    if(kind==='active')store.state.armies.push({id:'army-existing',faction:'liu',from:target.id,
      ...f.route[0],status:'waiting',officerNames:['測試武將']})
    advanceMarchArmies(store,days)
    assert.equal(army.status,'relocated')
    assert.equal(store.state.cities[target.id].troops,200)
    assert.equal(Object.hasOwn(store.state.cities[target.id],'officerTroopAllocations'),false)
    assert.equal(Object.hasOwn(store.state.cities[target.id],'knownZeroTroopOfficers'),false)
  }
})
