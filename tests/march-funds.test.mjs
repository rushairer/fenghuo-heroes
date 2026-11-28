import test from 'node:test'
import assert from 'node:assert/strict'
import { GameStore } from '../src/game/store.js'
import { StrategyScene } from '../src/scenes/strategy-full-map.js'

function fixture(){
  const store=new GameStore(null)
  store.newGame({humanFactions:['cao']})
  store.finishCurrentTurn()
  const scene=Object.create(StrategyScene.prototype)
  scene.app={store,audio:{confirm(){},move(){},cancel(){},alert(){}}}
  scene.beginMarchCompose('xuchang')
  scene.composeFocus=2
  return {store,scene}
}

test('march funds can be allocated to an exact integer and are debited only on route confirmation',()=>{
  const {store,scene}=fixture()
  const city=store.state.cities.xuchang
  const before=city.gold
  scene.marchGold=0
  scene.updateMarchCompose('RIGHT')
  scene.updateMarchCompose('RIGHT')
  scene.updateMarchCompose('RIGHT')
  assert.equal(scene.marchGold,3)
  assert.equal(city.gold,before)
  scene.composeFocus=4
  scene.updateMarchCompose('C')
  scene.updateMarchRoute('RIGHT')
  scene.updateMarchRoute('C')
  assert.equal(scene.view,'message')
  assert.equal(store.state.armies[0].gold,3)
  assert.equal(city.gold,before-3)
})

test('funds step cycles without submitting and clamps to current city treasury',()=>{
  const {store,scene}=fixture()
  const city=store.state.cities.xuchang
  city.gold=137
  scene.marchGold=0
  scene.updateMarchCompose('C')
  assert.equal(scene.marchGoldStep,10)
  scene.updateMarchCompose('RIGHT')
  assert.equal(scene.marchGold,10)
  scene.updateMarchCompose('A')
  scene.updateMarchCompose('RIGHT')
  assert.equal(scene.marchGold,110)
  scene.updateMarchCompose('C')
  scene.updateMarchCompose('RIGHT')
  assert.equal(scene.marchGold,137)
  scene.updateMarchCompose('LEFT')
  assert.equal(scene.marchGold,0)
  scene.updateMarchCompose('C')
  assert.equal(scene.marchGoldStep,1)
  assert.equal(scene.view,'march-compose')
  assert.equal(city.gold,137)
  assert.equal(store.state.armies?.length??0,0)
})

test('army menu reports actual funds, provisions and officer count without mutating the ledger',()=>{
  const {store,scene}=fixture()
  scene.marchGold=3
  scene.beginNewMarchRoute()
  scene.updateMarchRoute('RIGHT')
  scene.updateMarchRoute('C')
  const army=store.state.armies[0]
  scene.marchArmyId=army.id
  scene.armyMenuIndex=0
  const before=structuredClone(store.state), texts=[]
  scene.app.r=new Proxy({}, {get:(_,key)=>key==='text'?(value)=>texts.push(String(value)):()=>{}})
  scene.drawArmyMenu()
  assert.ok(texts.some(value=>value.includes('軍資金 3')))
  assert.ok(texts.some(value=>value.includes('武將數 '+army.officerCount)&&value.includes('兵糧 '+army.food)))
  assert.deepEqual(store.state,before)
})
