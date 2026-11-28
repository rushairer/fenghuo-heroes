import test from 'node:test'
import assert from 'node:assert/strict'
import { GameStore } from '../src/game/store.js'
import { StrategyScene } from '../src/scenes/strategy-full-map.js'
import { dailyFoodFor, advanceMarchArmies } from '../src/game/march.js'

function fixture(){
  const store=new GameStore(null)
  store.newGame({humanFactions:['cao']})
  store.finishCurrentTurn()
  const city=store.state.cities.xuchang
  city.food=2000
  const scene=Object.create(StrategyScene.prototype)
  scene.app={store,audio:{confirm(){},move(){},cancel(){},alert(){}}}
  scene.beginMarchCompose('xuchang')
  scene.marchTroops=0
  scene.marchFoodDays=0
  scene.marchFood=0
  scene.composeFocus=3
  return {store,scene,city}
}

test('provision day shortcuts reach 999 and debit the exact reviewed load on dispatch',()=>{
  const {store,scene,city}=fixture()
  scene.updateMarchCompose('C')
  assert.equal(scene.marchFoodDayStep,10)
  scene.updateMarchCompose('A')
  assert.equal(scene.marchFoodDayStep,100)
  for(let i=0;i<10;i++)scene.updateMarchCompose('RIGHT')
  assert.equal(scene.marchFoodDays,999)
  assert.equal(scene.marchFood,999)
  assert.equal(city.food,2000)
  scene.composeFocus=4
  scene.updateMarchCompose('C')
  scene.updateMarchRoute('RIGHT')
  scene.updateMarchRoute('C')
  assert.equal(scene.view,'message')
  const army=store.state.armies[0]
  assert.equal(army.food,999)
  assert.equal(city.food,1001)
  advanceMarchArmies(store,1)
  assert.equal(army.food,998)
})

test('provision days are bounded by live stock and actual officer ration cost',()=>{
  const {scene,city}=fixture()
  scene.marchTroops=100
  const rate=dailyFoodFor(scene.marchTroops,scene.officerCount())
  city.food=37
  scene.updateMarchCompose('C')
  scene.updateMarchCompose('C')
  scene.updateMarchCompose('RIGHT')
  assert.equal(scene.marchFoodDays,Math.floor(37/rate))
  assert.equal(scene.marchFood,Math.floor(37/rate)*rate)
  scene.updateMarchCompose('C')
  assert.equal(scene.marchFoodDayStep,1)
  scene.updateMarchCompose('LEFT')
  assert.equal(scene.marchFoodDays,Math.floor(37/rate)-1)
  assert.equal(city.food,37)
})

test('route submission refuses a changed officer group or insufficient provision stock instead of silently rewriting the order',()=>{
  for(const change of ['officer','food']){
    const {store,scene,city}=fixture()
    scene.updateMarchCompose('RIGHT')
    scene.composeFocus=4
    scene.updateMarchCompose('C')
    scene.updateMarchRoute('RIGHT')
    if(change==='officer')scene.availableOfficerNames=()=>[]
    else city.food=0
    const before=structuredClone(store.state)
    scene.updateMarchRoute('C')
    assert.equal(scene.view,'message')
    assert.match(scene.message,/已變更/)
    assert.deepEqual(store.state,before)
  }
})
