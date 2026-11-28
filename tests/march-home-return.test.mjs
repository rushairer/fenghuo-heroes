import test from 'node:test'
import assert from 'node:assert/strict'
import { GameStore } from '../src/game/store.js'
import { queueMarch, executeMarchTurn, advanceMarchArmies, deployedOfficerNames, rerouteArmy } from '../src/game/march.js'
import { cityWorldPoint } from '../src/game/world.js'
import { MARCH_RUNTIME_PROJECTION } from '../src/game/march-runtime-projection.js'

function fixture(){
  let raw=null,fail=false
  const storage={getItem:()=>raw,setItem:(_,v)=>{if(fail)throw Error('storage failure');raw=v}}
  const store=new GameStore(storage)
  store.newGame({humanFactions:['cao']})
  store.finishCurrentTurn()
  const from=store.mapProfile.cities.find(c=>c.id==='xuchang')
  const start=cityWorldPoint(from),away={x:start.x+MARCH_RUNTIME_PROJECTION.routeStepWorld,y:start.y}
  const input={from:from.id,route:[start,away,start],troops:0,food:0,gold:0,officerNames:['曹操']}
  return {store,storage,input,start,away,fail:()=>{fail=true},recover:()=>{fail=false}}
}

test('a completed officer-only no-cargo loop releases the named officer to the same owned city',()=>{
  const {store,input}=fixture()
  const cities=structuredClone(store.state.cities)
  const army=queueMarch(store,input)
  const next=store.state.nextArmyId
  const [event]=executeMarchTurn(store,2*MARCH_RUNTIME_PROJECTION.routeNodeDays)
  assert.equal(event.status,'returned')
  assert.equal(event.steps,2)
  assert.equal(store.state.armies.length,0)
  assert.equal(deployedOfficerNames(store).has('曹操'),false)
  assert.equal(store.state.nextArmyId,next)
  assert.deepEqual(store.state.cities,cities)
  assert.notEqual(queueMarch(store,input).id,army.id)
})

test('passing through home before the terminal node does not recall the officer',()=>{
  const {store,input,away}=fixture()
  const army=queueMarch(store,{...input,route:[...input.route,away]})
  executeMarchTurn(store,2*MARCH_RUNTIME_PROJECTION.routeNodeDays)
  assert.equal(army.status,'marching')
  assert.equal(store.state.armies[0],army)
  executeMarchTurn(store,MARCH_RUNTIME_PROJECTION.routeNodeDays)
  assert.equal(army.status,'waiting')
  assert.equal(store.state.armies[0],army)
})

test('cargo, positive troops, changed city ownership and a stale terminal save do not trigger the narrow return',()=>{
  for(const kind of ['gold','troops','owner','restored']){
    const {store,input,start}=fixture()
    const army=queueMarch(store,{...input,gold:kind==='gold'?1:0,troops:kind==='troops'?100:0})
    if(kind==='owner')store.state.cities[input.from].owner='liu'
    if(kind==='restored')Object.assign(army,{x:start.x,y:start.y,routeIndex:2})
    executeMarchTurn(store,2*MARCH_RUNTIME_PROJECTION.routeNodeDays)
    assert.equal(army.status,'waiting',kind)
    assert.equal(store.state.armies[0],army,kind)
  }
})

test('an officer-only army can return after receiving a new route in a later march month',()=>{
  const {store,input,start,away}=fixture()
  const army=queueMarch(store,{...input,route:[start,away]})
  advanceMarchArmies(store,MARCH_RUNTIME_PROJECTION.routeNodeDays)
  assert.equal(army.status,'waiting')
  store.finishCurrentTurn()
  store.finishCurrentTurn()
  rerouteArmy(store,army.id,[away,start])
  store.finishCurrentTurn()
  assert.equal(store.state.armies.length,0)
  assert.equal(deployedOfficerNames(store).has('曹操'),false)
})

test('both monthly and standalone save failures restore the original army ledger and allow retry',()=>{
  for(const mode of ['month','step']){
    const {store,storage,input,fail,recover}=fixture()
    const army=queueMarch(store,input),ledger=store.state.armies
    const before=structuredClone(store.state),disk=storage.getItem()
    const run=()=>mode==='month'?store.finishCurrentTurn():advanceMarchArmies(store,2*MARCH_RUNTIME_PROJECTION.routeNodeDays)
    fail()
    assert.throws(run,/storage failure/)
    assert.deepEqual(store.state,before)
    assert.equal(store.state.armies,ledger)
    assert.equal(store.state.armies[0],army)
    assert.equal(storage.getItem(),disk)
    recover()
    run()
    assert.equal(store.state.armies.length,0)
    const resumed=new GameStore(storage)
    assert.equal(resumed.load(),true)
    assert.equal(resumed.state.armies.length,0)
    assert.equal(deployedOfficerNames(resumed).has('曹操'),false)
  }
})
