import test from 'node:test'
import assert from 'node:assert/strict'
import { GameStore } from '../src/game/store.js'
import { buildCanonicalRuntimeMap } from '../src/game/canonical-map-profile.js'
import { completeCanonicalMapEvidence } from './fixtures/canonical-map-evidence.mjs'
import { canonical189TestScenarioFactory,completeCanonicalScenarioEvidence } from './fixtures/canonical-scenario-state.mjs'
import { dispatchTransport,readTransports,transportRuntimeReady,transportRoute } from '../src/game/transport-runtime.js'

class MemoryStorage{
  raw=null
  fail=false
  getItem(){return this.raw}
  setItem(_key,value){if(this.fail)throw Error('QuotaExceededError');this.raw=value}
}
function fixture(){
  const mapProfile=buildCanonicalRuntimeMap(completeCanonicalMapEvidence())
  const scenarioEvidence=completeCanonicalScenarioEvidence()
  // Test-only two-city ownership; preserve the independent shared fixture.
  scenarioEvidence.ownership[0].factionId='cao'
  const options={mapProfile,scenarioStartStateFactory:canonical189TestScenarioFactory({scenarioEvidence})}
  const storage=new MemoryStorage(),store=new GameStore(storage,options)
  store.newGame({humanFactions:['cao']})
  const [source,target]=mapProfile.cities
  store.lockInspectionCategory('domestic')
  return {store,storage,options,from:source.id,to:target.id}
}
test('canonical transport debits fixed cargo, persists, then delivers exactly once',()=>{
  const {store,storage,options,from,to}=fixture()
  const unit=dispatchTransport(store,{from,to,loadId:'both'})
  assert.equal(store.state.cities[from].gold,10000)
  assert.equal(store.state.cities[from].food,10000)
  assert.equal(store.state.cities[to].gold,20000)
  const loaded=new GameStore(storage,options)
  assert.equal(loaded.load(),true)
  assert.deepEqual(readTransports(loaded),[unit])
  loaded.finishCurrentTurn()
  assert.equal(readTransports(loaded).length,1)
  loaded.finishCurrentTurn()
  assert.equal(readTransports(loaded).length,0)
  assert.equal(loaded.state.cities[to].gold,30000)
  assert.equal(loaded.state.cities[to].food,30000)
  loaded.finishCurrentTurn();loaded.finishCurrentTurn()
  assert.equal(loaded.state.cities[to].gold,30000)
})
test('failed dispatch and delivery restore original ledger and balances',()=>{
  const {store,storage,from,to}=fixture()
  const before=structuredClone(store.state)
  storage.fail=true
  assert.throws(()=>dispatchTransport(store,{from,to,loadId:'both'}),/QuotaExceededError/)
  assert.deepEqual(store.state,before)
  storage.fail=false
  dispatchTransport(store,{from,to,loadId:'food'})
  store.finishCurrentTurn()
  const snapshot=structuredClone(store.state),cities=store.state.cities,units=store.state.transports,raw=storage.raw
  storage.fail=true
  assert.throws(()=>store.finishCurrentTurn(),/QuotaExceededError/)
  assert.deepEqual(store.state,snapshot)
  assert.equal(store.state.cities,cities)
  assert.equal(store.state.transports,units)
  assert.equal(storage.raw,raw)
})
test('changed destination ownership holds cargo rather than losing or redirecting it',()=>{
  const {store,from,to}=fixture()
  dispatchTransport(store,{from,to,loadId:'gold'})
  store.finishCurrentTurn()
  store.state.cities[to].owner='liu'
  store.finishCurrentTurn()
  assert.equal(readTransports(store)[0].status,'held')
  assert.equal(readTransports(store)[0].gold,10000)
  assert.equal(store.state.cities[to].gold,20000)
})
test('legacy scaffold remains preview-only and corrupt cargo fails save loading',()=>{
  const scaffold=new GameStore(null)
  scaffold.newGame({humanFactions:['cao']})
  const [a,b]=scaffold.mapProfile.cities.filter(c=>scaffold.state.cities[c.id].owner==='cao')
  assert.equal(transportRuntimeReady(scaffold,a.id,b.id),false)
  const {store,storage,options,from,to}=fixture()
  dispatchTransport(store,{from,to,loadId:'both'})
  const bad=JSON.parse(storage.raw);bad.transports[0].gold=1
  storage.raw=JSON.stringify(bad)
  assert.equal(new GameStore(storage,options).load(),false)
})

function enemyArmy(points,status='waiting'){
  return {id:'army-1',faction:'liu',...points[0],route:points,routeIndex:0,
    status,troops:100,food:100,gold:0,officerCount:1,officerNames:[]}
}

test('distant opposing army no longer freezes a disjoint convoy',()=>{
  const {store,from,to}=fixture()
  dispatchTransport(store,{from,to,loadId:'gold'})
  store.finishCurrentTurn()
  store.state.armies=[enemyArmy([{x:640,y:448}])]
  store.finishCurrentTurn()
  assert.equal(readTransports(store).length,0)
  assert.equal(store.state.cities[to].gold,30000)
})

test('stationary opposing army on the route holds cargo without awarding loot',()=>{
  const {store,from,to}=fixture()
  const unit=dispatchTransport(store,{from,to,loadId:'both'})
  store.finishCurrentTurn()
  const point=transportRoute(store.mapProfile,from,to)[1]
  const enemy=enemyArmy([point])
  store.state.armies=[enemy]
  store.finishCurrentTurn()
  assert.deepEqual(readTransports(store),[{...unit,status:'held'}])
  assert.equal(enemy.gold,0)
  assert.equal(enemy.food,100)
  assert.equal(store.state.cities[to].gold,20000)
})

test('enemy passing through the convoy path blocks delivery even when both endpoints are disjoint',()=>{
  const {store,from,to}=fixture()
  const unit=dispatchTransport(store,{from,to,loadId:'gold'})
  store.finishCurrentTurn()
  // The synthetic route begins at (0,0) and passes through (8,8).
  const enemy=enemyArmy([{x:0,y:8},{x:8,y:8},{x:16,y:8},{x:24,y:8},{x:32,y:8}], 'marching')
  store.state.armies=[enemy]
  store.finishCurrentTurn()
  assert.equal(enemy.routeIndex,4)
  assert.deepEqual(readTransports(store),[{...unit,status:'held'}])
  assert.equal(store.state.cities[to].gold,20000)
  // The later window is now spatially disjoint, so the intact cargo can arrive.
  store.finishCurrentTurn();store.finishCurrentTurn()
  assert.equal(readTransports(store).length,0)
  assert.equal(store.state.cities[to].gold,30000)
})

test('unknown enemy position fails closed without losing cargo',()=>{
  const {store,from,to}=fixture()
  const unit=dispatchTransport(store,{from,to,loadId:'food'})
  store.finishCurrentTurn()
  store.state.armies=[{id:'army-1',faction:'liu',status:'waiting'}]
  store.finishCurrentTurn()
  assert.deepEqual(readTransports(store),[{...unit,status:'held'}])
  assert.equal(store.state.cities[to].food,20000)
})

function overlappingConvoyFixture(loadId='both'){
  const context=fixture()
  const {store,from,to}=context
  const unit=dispatchTransport(store,{from,to,loadId})
  store.finishCurrentTurn()
  const point=transportRoute(store.mapProfile,from,to)[1]
  // Synthetic already-in-transit snapshot, not an observed original frame.
  store.state.transports=[{...unit,...point,routeIndex:1,status:'held'}]
  store.state.armies=[enemyArmy([point])]
  return {...context,point}
}
test('one stationary opposing army already overlapping an intermediate convoy point receives intact cargo once',()=>{
  const {store,storage,options,to}=overlappingConvoyFixture()
  store.finishCurrentTurn()
  assert.equal(readTransports(store).length,0)
  assert.equal(store.state.armies[0].gold,10000)
  assert.equal(store.state.armies[0].food,10100)
  assert.equal(store.state.cities[to].gold,20000)
  assert.equal(store.state.cities[to].food,20000)
  assert.equal(store.state.log.filter(line=>line.includes('運輸遭截獲')).length,1)
  const loaded=new GameStore(storage,options)
  assert.equal(loaded.load(),true)
  loaded.finishCurrentTurn();loaded.finishCurrentTurn()
  assert.equal(loaded.state.armies[0].gold,10000)
  assert.equal(loaded.state.armies[0].food,10100)
})
test('competing overlap and overflowing recipient leave the cargo intact',()=>{
  for(const reason of ['competing','overflow','escort']){
    const {store,point,to}=overlappingConvoyFixture()
    if(reason==='overflow')store.state.armies[0].gold=Number.MAX_SAFE_INTEGER
    else store.state.armies.push({...enemyArmy([point]),id:'army-2',faction:reason==='escort'?'cao':'dong'})
    const before=structuredClone(store.state.armies)
    store.finishCurrentTurn()
    assert.deepEqual(store.state.armies,before)
    assert.equal(readTransports(store)[0].status,'held')
    assert.equal(readTransports(store)[0].gold,10000)
    assert.equal(store.state.cities[to].gold,20000)
  }
})
test('failed exact-overlap settlement restores original army and convoy ledgers and can retry',()=>{
  const {store,storage}=overlappingConvoyFixture('gold')
  const before=structuredClone(store.state),armies=store.state.armies,units=store.state.transports,raw=storage.raw
  storage.fail=true
  assert.throws(()=>store.finishCurrentTurn(),/QuotaExceededError/)
  assert.deepEqual(store.state,before)
  assert.equal(store.state.armies,armies)
  assert.equal(store.state.transports,units)
  assert.equal(storage.raw,raw)
  storage.fail=false
  store.finishCurrentTurn()
  assert.equal(readTransports(store).length,0)
  assert.equal(store.state.armies[0].gold,10000)
})
