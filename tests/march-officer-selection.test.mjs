import test from 'node:test'
import assert from 'node:assert/strict'
import { StrategyScene } from '../src/scenes/strategy-parity.js'
import { GameStore } from '../src/game/store.js'
import { queueMarch, advanceMarchArmies } from '../src/game/march.js'
import { cityWorldPoint } from '../src/game/world.js'

function sceneWithStore(store,cityId='home'){
  const scene=Object.create(StrategyScene.prototype)
  scene.app={store}
  scene.marchFrom=cityId
  return scene
}

test('source-backed city officer placement drives march selection instead of the whole faction roster',()=>{
  const store={
    humanFaction:'liu',
    state:{
      scenarioOfficerPlacementStatus:'source-backed-189',
      openingRosters:{liu:{ruler:'劉備',officers:['關羽','張飛','趙雲']}},
      cities:{
        home:{
          owner:'liu',
          officers:[
            {name:'關羽',role:'officer'},
            {name:'張飛',role:'officer'},
          ],
        },
      },
      armies:[],
    },
    assertState(){},
  }
  assert.deepEqual(sceneWithStore(store).availableOfficerNames(),['關羽','張飛'])
})

test('officers already deployed by the faction disappear from later march composition',()=>{
  const store={
    humanFaction:'liu',
    state:{
      scenarioOfficerPlacementStatus:'source-backed-189',
      openingRosters:{liu:{ruler:'劉備',officers:['關羽','張飛']}},
      cities:{
        home:{
          owner:'liu',
          officers:[
            {name:'關羽',role:'officer'},
            {name:'張飛',role:'officer'},
          ],
        },
      },
      armies:[
        {id:'army-1',faction:'liu',officerNames:['關羽']},
        {id:'army-2',faction:'cao',officerNames:['張飛']},
      ],
    },
    assertState(){},
  }
  assert.deepEqual(sceneWithStore(store).availableOfficerNames(),['張飛'])
})

test('a city with exactly 200 soldiers proposes only 100 instead of an impossible 500',()=>{
  const store=new GameStore(null)
  store.newGame({humanFactions:['cao']})
  store.finishCurrentTurn()
  store.state.cities.xuchang.troops=200
  const app={store,audio:{confirm(){},move(){},alert(){},cancel(){}}}
  const scene=Object.create(StrategyScene.prototype)
  scene.app=app
  scene.beginMarchCompose('xuchang')
  assert.equal(scene.view,'march-compose')
  assert.equal(scene.marchTroops,100)
  assert.ok(scene.selectedOfficerNames.length>=1)
  const start=cityWorldPoint(store.mapProfile.cityById.xuchang)
  const army=queueMarch(store,{
    from:'xuchang',route:[start,{x:start.x+8,y:start.y}],
    troops:scene.marchTroops,food:scene.marchFood,gold:scene.marchGold,
    officerNames:scene.selectedOfficerNames,
  })
  assert.equal(army.troops,100)
  assert.equal(store.state.cities.xuchang.troops,100)
})

test('sub-200 garrison can dispatch a named officer without deducting soldiers',()=>{
  const store=new GameStore(null)
  store.newGame({humanFactions:['cao']})
  store.finishCurrentTurn()
  store.state.cities.xuchang.troops=199
  const scene=Object.create(StrategyScene.prototype)
  scene.app={store,audio:{confirm(){},move(){},alert(){},cancel(){}}}
  scene.beginMarchCompose('xuchang')
  assert.equal(scene.view,'march-compose')
  assert.equal(scene.marchTroops,0)
  scene.composeFocus=1
  scene.updateMarchCompose('RIGHT')
  assert.equal(scene.marchTroops,99)
  scene.updateMarchCompose('LEFT')
  assert.equal(scene.marchTroops,0)
  const start=cityWorldPoint(store.mapProfile.cityById.xuchang)
  const army=queueMarch(store,{from:'xuchang',route:[start,{x:start.x+8,y:start.y}],
    troops:0,food:1,gold:0,officerNames:scene.selectedOfficerNames})
  assert.equal(army.troops,0)
  assert.equal(army.dailyFood,1)
  assert.equal(store.state.cities.xuchang.troops,199)
  advanceMarchArmies(store,1)
  assert.equal(army.x,start.x+8)
  assert.equal(army.food,0)
  assert.equal(army.troops,0)
})

test('march officer picker removes newly unavailable officers and clamps its cursor before handling input',()=>{
  const store=new GameStore(null)
  store.newGame({humanFactions:['cao']})
  store.finishCurrentTurn()
  const scene=sceneWithStore(store,'xuchang')
  scene.app.audio={confirm(){},move(){},alert(){},cancel(){}}
  scene.beginMarchCompose('xuchang')
  scene.availableOfficerNames=()=>['夏侯惇']
  scene.selectedOfficerNames=['曹操']
  scene.officerCursor=5
  scene.view='march-officers'
  scene.updateMarchOfficers({consume:()=> 'c'})
  assert.equal(scene.officerCursor,0)
  assert.deepEqual(scene.selectedOfficerNames,['夏侯惇'])
})

test('route confirmation refuses to proceed after all selected officers become unavailable',()=>{
  const store=new GameStore(null)
  store.newGame({humanFactions:['cao']})
  store.finishCurrentTurn()
  const scene=sceneWithStore(store,'xuchang')
  scene.app.audio={confirm(){},move(){},alert(){},cancel(){}}
  scene.beginMarchCompose('xuchang')
  scene.availableOfficerNames=()=>[]
  scene.composeFocus=4
  scene.updateMarchCompose('C')
  assert.equal(scene.view,'message')
  assert.deepEqual(scene.selectedOfficerNames,[])
  assert.match(scene.message,/沒有可出陣/)
})

test('zero-soldier allocation from a normal garrison requires a known named officer and persists',()=>{
  let raw=null
  const storage={getItem:()=>raw,setItem:(_,v)=>{raw=v}}
  const store=new GameStore(storage)
  store.newGame({humanFactions:['cao']})
  store.finishCurrentTurn()
  const scene=sceneWithStore(store,'xuchang')
  scene.app.audio={confirm(){},move(){},alert(){},cancel(){}}
  scene.beginMarchCompose('xuchang')
  scene.composeFocus=1
  for(let i=0;i<40;i++)scene.updateMarchCompose('LEFT')
  assert.equal(scene.marchTroops,0)
  const start=cityWorldPoint(store.mapProfile.cityById.xuchang)
  const command={from:'xuchang',route:[start,{x:start.x+8,y:start.y}],troops:0,food:0,gold:0}
  const before=structuredClone(store.state)
  assert.throws(()=>queueMarch(store,command),/無兵出陣/)
  assert.throws(()=>queueMarch(store,{...command,officerNames:['不存在']}))
  assert.deepEqual(store.state,before)
  const army=queueMarch(store,{...command,officerNames:scene.selectedOfficerNames})
  assert.equal(army.troops,0)
  assert.equal(store.state.cities.xuchang.troops,before.cities.xuchang.troops)
  const loaded=new GameStore(storage)
  assert.equal(loaded.load(),true)
  assert.deepEqual(loaded.state.armies[0],army)
  advanceMarchArmies(loaded,1)
  assert.equal(loaded.state.armies[0].starving,true)
  assert.equal(loaded.state.armies[0].troops,0)
})
