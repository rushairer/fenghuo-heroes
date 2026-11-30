import test from 'node:test'
import assert from 'node:assert/strict'
import { cityTroopBreakdown, stationedOfficerTroops } from '../src/game/city-troop-breakdown.js'
import { officerStatusProjectionForCity, officerStatusProjection } from '../src/game/officer-roster.js'
import { StrategyScene } from '../src/scenes/strategy-officers.js'

function fixture(troops=0){
  const city={owner:'liu',troops,officers:[{name:'關羽',role:'officer'},{name:'張飛',role:'officer'}],officerCount:2}
  return {mapProfile:{canonical:true,cityById:{home:{id:'home'},other:{id:'other'}}},
    state:{scenarioYear:189,scenarioOwnershipStatus:'source-backed-189',
      scenarioEconomyStatus:'source-backed-189',scenarioOfficerPlacementStatus:'source-backed-189',
      cities:{home:city,other:{owner:'liu',troops:100,officers:[],officerCount:0}},armies:[]}}
}
test('zero city total proves stationed balances without modifying state or assigning deployed troops',()=>{
  const store=fixture()
  store.state.armies=[{faction:'liu',from:'home',officerNames:['張飛'],troops:100}]
  const before=structuredClone(store.state)
  const breakdown=cityTroopBreakdown(store,'home')
  assert.deepEqual(breakdown,{total:0,assigned:0,unassigned:0,status:'derived-zero-total',officers:[{name:'關羽',troops:0}]})
  assert.equal(stationedOfficerTroops(store,'home','張飛'),null)
  assert.equal(stationedOfficerTroops(store,'home','關羽'),0)
  assert.ok(Object.isFrozen(breakdown.officers[0]))
  assert.deepEqual(store.state,before)
})
test('positive split stays unknown; explicitly empty roster has only unassigned city soldiers',()=>{
  const store=fixture(123)
  const home=cityTroopBreakdown(store,'home')
  assert.equal(home.total,123)
  assert.equal(home.assigned,null)
  assert.equal(home.unassigned,null)
  assert.equal(home.status,'unknown-split')
  assert.equal(stationedOfficerTroops(store,'home','關羽'),null)
  assert.deepEqual(cityTroopBreakdown(store,'other'),{total:100,assigned:0,unassigned:100,status:'derived-empty-roster',officers:[]})
  store.state.armies=[{from:'other',faction:'liu',officerNames:[]}]
  assert.equal(cityTroopBreakdown(store,'other').unassigned,null)
})
test('unverified, malformed and contradictory rosters never establish individual counts',()=>{
  for(const kind of ['scaffold','year','count','duplicate','army-conflict','invalid-total']){
    const store=fixture()
    if(kind==='scaffold')store.mapProfile.canonical=false
    if(kind==='year')store.state.scenarioEconomyStatus='source-backed-200'
    if(kind==='count')store.state.cities.home.officerCount=1
    if(kind==='duplicate')store.state.cities.other.officers=[{name:'關羽',role:'officer'}]
    if(kind==='army-conflict')store.state.armies=[{faction:'cao',officerNames:['關羽']}]
    if(kind==='invalid-total')store.state.cities.home.troops=-1
    assert.equal(stationedOfficerTroops(store,'home','關羽'),null,kind)
    assert.equal(cityTroopBreakdown(store,'home').assigned,null,kind)
  }
})
test('production city officer status shows only derived troops and follows live roster navigation',()=>{
  const store=fixture(),scene=Object.create(StrategyScene.prototype)
  scene.app={store,audio:{confirm(){},move(){},alert(){}}}
  scene.officerListCity='home'
  scene.officerListCursor=0
  scene.updateOfficerList({consume:()=> 'c'})
  assert.equal(scene.view,'officer-status')
  assert.equal(scene.officerStatusRow.name,'關羽')
  assert.equal(scene.officerStatusRow.troops,0)
  assert.equal(scene.officerStatusRow.stamina,null)
  store.state.cities.home.troops=123
  scene.updateOfficerStatus({consume:()=> 'ArrowDown'})
  assert.equal(scene.officerStatusRow.name,'張飛')
  assert.equal(scene.officerStatusRow.troops,null)
  assert.equal(officerStatusProjection({name:'關羽',role:'武將'}).troops,null)
  assert.equal(officerStatusProjectionForCity(store,'home',null),null)
})

test('persisted known zero balances do not invent positive allocations or survive active dispatch',()=>{
  const store=fixture(123),city=store.state.cities.home
  city.knownZeroTroopOfficers=['關羽']
  assert.equal(cityTroopBreakdown(store,'home').status,'partial-known-zero')
  assert.equal(stationedOfficerTroops(store,'home','關羽'),0)
  assert.equal(stationedOfficerTroops(store,'home','張飛'),null)
  city.knownZeroTroopOfficers.push('張飛')
  assert.equal(cityTroopBreakdown(store,'home').unassigned,123)
  store.state.armies=[{from:'home',faction:'liu',officerNames:['張飛']}]
  assert.equal(stationedOfficerTroops(store,'home','關羽'),null)
  store.state.armies=[]
  city.knownZeroTroopOfficers.push('不存在')
  assert.equal(cityTroopBreakdown(store,'home').status,'invalid-roster')
})


test('malformed persisted zero records are rejected even when total is zero or roster empty',()=>{
  const store=fixture()
  store.state.cities.home.knownZeroTroopOfficers=['不存在']
  store.state.cities.other.knownZeroTroopOfficers=['不存在']
  for(const id of ['home','other']){
    assert.equal(cityTroopBreakdown(store,id).status,'invalid-roster')
    assert.equal(cityTroopBreakdown(store,id).assigned,null)
  }
})
