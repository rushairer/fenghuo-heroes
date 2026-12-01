import test from 'node:test'
import assert from 'node:assert/strict'
import { trainingPreview } from '../src/game/training-preview.js'
import { officerStatusProjectionForCity, validOfficerMorale } from '../src/game/officer-roster.js'
import { StrategyScene } from '../src/scenes/strategy-full-map.js'

function fixture(){
  const city={owner:'liu',gold:0,troops:200,training:99,officerCount:2,
    officers:[{name:'關羽',role:'officer',morale:0},{name:'張飛',role:'officer'}],
    officerTroopAllocations:[{name:'關羽',troops:100},{name:'張飛',troops:0}]}
  return {mode:'inspection',humanFaction:'liu',inspectionCategoryForActive:()=> 'military',
    mapProfile:{canonical:true,cityById:{home:{id:'home'}}},
    state:{scenarioYear:189,scenarioOwnershipStatus:'source-backed-189',
      scenarioEconomyStatus:'source-backed-189',scenarioOfficerPlacementStatus:'source-backed-189',
      cities:{home:city},armies:[]},save(){throw Error('preview must not save')}}
}
test('personal morale is independent of city training and assigned soldiers; unknown is not zero',()=>{
  const store=fixture(),city=store.state.cities.home
  const first=trainingPreview(store,'home')
  assert.equal(first.ok,true)
  assert.deepEqual(first.rows.map(({troops,morale})=>[troops,morale]),[[100,0],[0,null]])
  assert.equal(first.cost,null)
  assert.equal(first.moraleGain,null)
  city.officerTroopAllocations=[{name:'關羽',troops:0},{name:'張飛',troops:100}]
  const next=trainingPreview(store,'home')
  assert.deepEqual(next.rows.map(({troops,morale})=>[troops,morale]),[[0,0],[100,null]])
  assert.equal(officerStatusProjectionForCity(store,'home',{name:'關羽',role:'武將'}).morale,0)
  for(const value of [-1,1.5,NaN,null,'0',Infinity])assert.equal(validOfficerMorale(value),false)
})
test('training preview rejects wrong phase, owner, category or conflict and excludes deployed officers',()=>{
  for(const kind of ['phase','owner','category','conflict']){
    const store=fixture()
    if(kind==='phase')store.mode='march'
    if(kind==='owner')store.state.cities.home.owner='cao'
    if(kind==='category')store.inspectionCategoryForActive=()=> 'domestic'
    if(kind==='conflict')store.pendingConflict={}
    assert.equal(trainingPreview(store,'home').ok,false,kind)
  }
  const store=fixture()
  store.state.armies=[{from:'home',faction:'liu',officerNames:['關羽']}]
  assert.deepEqual(trainingPreview(store,'home').rows.map(row=>row.name),['張飛'])
})
test('production training picker rechecks the live officer and never commits uncalibrated effects',()=>{
  const store=fixture(),scene=Object.create(StrategyScene.prototype)
  scene.app={store,audio:{confirm(){},move(){},cancel(){},alert(){}}}
  scene.targetCity='home'
  const before=structuredClone(store.state)
  scene.beginTrainingPreview()
  assert.equal(scene.view,'training-preview')
  assert.equal(scene.trainingOfficer,'關羽')
  scene.updateTrainingPreview('DOWN')
  assert.equal(scene.trainingOfficer,'張飛')
  scene.updateTrainingPreview('C')
  assert.match(scene.trainingError,/未執行/)
  assert.deepEqual(store.state,before)
  store.state.armies=[{from:'home',faction:'liu',officerNames:['張飛']}]
  scene.updateTrainingPreview('C')
  assert.match(scene.trainingError,/重新選擇/)
  scene.updateTrainingPreview('B')
  assert.equal(scene.view,'commands')
})
