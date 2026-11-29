import test from 'node:test'
import assert from 'node:assert/strict'
import { GameStore } from '../src/game/store.js'
import { buildCanonicalRuntimeMap } from '../src/game/canonical-map-profile.js'
import { completeCanonicalMapEvidence } from './fixtures/canonical-map-evidence.mjs'
import { canonical189TestScenarioFactory,completeCanonicalScenarioEvidence } from './fixtures/canonical-scenario-state.mjs'
import { dispatchTransport,readTransports,transportRuntimeReady } from '../src/game/transport-runtime.js'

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
