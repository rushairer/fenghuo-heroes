import test from 'node:test'
import assert from 'node:assert/strict'
import { GameStore } from '../src/game/store.js'
import { marchOfficerLimit, queueMarch } from '../src/game/march.js'
import { StrategyScene } from '../src/scenes/strategy-parity.js'
import { cityWorldPoint } from '../src/game/world.js'

function fixture(verified=false){
  const store=new GameStore(null)
  store.newGame({humanFactions:['cao']})
  store.finishCurrentTurn()
  if(verified){
    store.state.scenarioOfficerPlacementStatus='source-backed-test'
    store.state.cities.xuchang.officers=['曹操','曹仁']
  }
  const start=cityWorldPoint(store.mapProfile.cityById.xuchang)
  const command={from:'xuchang',route:[start,{x:start.x+8,y:start.y}],troops:0,food:0,gold:0}
  return {store,command}
}

test('verified city cannot dispatch its last stationed officer, even without soldiers',()=>{
  const {store,command}=fixture(true)
  assert.equal(marchOfficerLimit(store,'xuchang'),1)
  const before=structuredClone(store.state)
  assert.throws(()=>queueMarch(store,{...command,officerNames:['曹操','曹仁']}),/留一名武將守城/)
  assert.deepEqual(store.state,before)
  queueMarch(store,{...command,officerNames:['曹操']})
  assert.equal(marchOfficerLimit(store,'xuchang'),0)
  const after=structuredClone(store.state)
  assert.throws(()=>queueMarch(store,{...command,officerNames:['曹仁']}),/留一名武將守城/)
  assert.deepEqual(store.state,after)
})

test('scaffold guard is a faction-roster limit, not inferred city placement',()=>{
  const {store,command}=fixture()
  const roster=store.state.openingRosters.cao
  const names=[...new Set([roster.ruler,...roster.officers])]
  assert.equal(marchOfficerLimit(store,'xuchang'),names.length-1)
  const before=structuredClone(store.state)
  assert.throws(()=>queueMarch(store,{...command,officerNames:names}),/暫定名冊/)
  assert.deepEqual(store.state,before)
  queueMarch(store,{...command,officerNames:names.slice(0,-1)})
  assert.equal(marchOfficerLimit(store,'chenliu'),0)
})

test('two-officer city lets the picker switch the single permitted officer',()=>{
  const {store}=fixture(true)
  const scene=Object.create(StrategyScene.prototype)
  scene.app={store,audio:{confirm(){},alert(){},cancel(){},move(){}}}
  scene.beginMarchCompose('xuchang')
  assert.deepEqual(scene.selectedOfficerNames,['曹操'])
  scene.officerCursor=1
  scene.updateMarchOfficers({consume:()=> 'c'})
  assert.deepEqual(scene.selectedOfficerNames,['曹仁'])
})

test('single verified stationed officer cannot enter a route via composition',()=>{
  const {store}=fixture(true)
  store.state.cities.xuchang.officers=['曹操']
  const scene=Object.create(StrategyScene.prototype)
  scene.app={store,audio:{confirm(){},alert(){},cancel(){},move(){}}}
  scene.beginMarchCompose('xuchang')
  assert.deepEqual(scene.selectedOfficerNames,[])
  scene.officerCursor=0
  scene.updateMarchOfficers({consume:()=> 'c'})
  assert.deepEqual(scene.selectedOfficerNames,[])
  scene.composeFocus=4
  scene.updateMarchCompose('C')
  assert.equal(scene.view,'message')
  assert.equal(store.state.armies?.length??0,0)
})
