import test from 'node:test'
import assert from 'node:assert/strict'
import { GameStore } from '../src/game/store.js'
import { StrategyScene } from '../src/scenes/strategy-full-map.js'
import { queueMarch, advanceMarchArmies } from '../src/game/march.js'
import { cityWorldPoint } from '../src/game/world.js'

function fixture(){
  let raw=null,fail=false
  const storage={getItem:()=>raw,setItem:(_,v)=>{if(fail)throw Error('storage failed');raw=v}}
  const store=new GameStore(storage)
  store.newGame({humanFactions:['cao']})
  store.finishCurrentTurn()
  const city=store.state.cities.xuchang
  city.troops=150
  const scene=Object.create(StrategyScene.prototype)
  scene.app={store,audio:{confirm(){},move(){},cancel(){},alert(){}}}
  scene.beginMarchCompose('xuchang')
  scene.composeFocus=1
  const point=cityWorldPoint(store.mapProfile.cityById.xuchang)
  const command={from:'xuchang',route:[point,{x:point.x+8,y:point.y}],troops:10,food:1,gold:0,officerNames:[...scene.selectedOfficerNames]}
  return {store,scene,city,storage,command,fail:()=>{fail=true}}
}

test('named ten-soldier sortie is composed, debited, saved and moves with existing ration accounting',()=>{
  const {store,scene,city,storage}=fixture()
  assert.equal(scene.marchTroops,0)
  scene.updateMarchCompose('C')
  assert.equal(scene.marchTroopStep,10)
  scene.updateMarchCompose('RIGHT')
  assert.equal(scene.marchTroops,10)
  assert.equal(city.troops,150)
  scene.composeFocus=4
  scene.updateMarchCompose('C')
  scene.updateMarchRoute('RIGHT')
  scene.updateMarchRoute('C')
  assert.equal(scene.view,'message')
  assert.equal(store.state.armies[0].troops,10)
  assert.equal(city.troops,140)
  const loaded=new GameStore(storage)
  assert.equal(loaded.load(),true)
  assert.equal(loaded.state.armies[0].troops,10)
  assert.equal(loaded.state.armies[0].dailyFood,1)
  advanceMarchArmies(loaded,1)
  assert.equal(loaded.state.armies[0].routeIndex,1)
  assert.equal(loaded.state.armies[0].troops,10)
})

test('fine input retains the live garrison limit and allows single-person adjustment',()=>{
  const {scene,city}=fixture()
  scene.updateMarchCompose('RIGHT')
  assert.equal(scene.marchTroops,50)
  scene.updateMarchCompose('A')
  scene.updateMarchCompose('C')
  assert.equal(scene.marchTroopStep,1)
  scene.updateMarchCompose('LEFT')
  assert.equal(scene.marchTroops,49)
  city.troops=121
  scene.updateMarchCompose('RIGHT')
  assert.equal(scene.marchTroops,21)
  scene.updateMarchCompose('C')
  assert.equal(scene.marchTroopStep,100)
})

test('small sorties require roster membership, retain garrison and roll back failed writes',()=>{
  const {store,command,fail}=fixture()
  const before=structuredClone(store.state)
  for(const invalid of [
    {...command,officerNames:[]},
    {...command,officerNames:['不存在']},
    {...command,troops:51},
    {...command,troops:10.5},
  ]){
    assert.throws(()=>queueMarch(store,invalid))
    assert.deepEqual(store.state,before)
  }
  fail()
  assert.throws(()=>queueMarch(store,command),/storage failed/)
  assert.deepEqual(store.state,before)
})
