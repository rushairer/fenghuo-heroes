import test from 'node:test'
import assert from 'node:assert/strict'
import { cityTroopBreakdown, validOfficerTroopAllocations, withoutKnownZeroTroops } from '../src/game/city-troop-breakdown.js'
import { newTroopAllocationDraft, commitTroopAllocation } from '../src/game/troop-allocation.js'

function fixture(){
  const city={owner:'liu',troops:123,food:20,gold:50,officers:[{name:'關羽',role:'officer'},{name:'張飛',role:'officer'}],officerCount:2,knownZeroTroopOfficers:['關羽','張飛']}
  return {mapProfile:{canonical:true,cityById:{home:{id:'home'}}},mode:'inspection',humanFaction:'liu',
    inspectionCategoryForActive:()=> 'military',pendingConflict:null,
    state:{scenarioYear:189,scenarioOwnershipStatus:'source-backed-189',scenarioEconomyStatus:'source-backed-189',
      scenarioOfficerPlacementStatus:'source-backed-189',cities:{home:city},armies:[],log:[]},
    addLog(message){this.state.log.unshift(message)},save(){if(this.fail)throw Error('storage failure');this.raw=JSON.stringify(this.state)}}
}
test('explicit allocation and release conserve total, preserve other officers and persist',()=>{
  const s=fixture()
  let d=newTroopAllocationDraft(s,'home')
  d=commitTroopAllocation(s,d,'關羽',100)
  assert.equal(d.unassigned,23)
  d=commitTroopAllocation(s,d,'張飛',23)
  assert.equal(d.unassigned,0)
  d=commitTroopAllocation(s,d,'關羽',10)
  assert.equal(d.unassigned,90)
  assert.equal(d.total,123)
  assert.deepEqual(d.officers.map(r=>r.troops),[10,23])
  assert.equal(s.state.cities.home.gold,50)
  assert.equal(s.state.cities.home.food,20)
  const reloaded={...s,state:JSON.parse(s.raw)}
  assert.deepEqual(cityTroopBreakdown(reloaded,'home').officers,d.officers)
})
test('unknown, deployed, stale and out-of-range allocations cannot mutate the city',()=>{
  for(const kind of ['unknown','deployed','scaffold','owner','phase','conflict','stale','overflow','negative','fraction']){
    const s=fixture(),d=newTroopAllocationDraft(s,'home')
    if(kind==='unknown')delete s.state.cities.home.knownZeroTroopOfficers
    if(kind==='deployed')s.state.armies=[{from:'home',faction:'liu',officerNames:['張飛']}]
    if(kind==='scaffold')s.mapProfile.canonical=false
    if(kind==='owner')s.state.cities.home.owner='cao'
    if(kind==='phase')s.mode='march'
    if(kind==='conflict')s.pendingConflict={}
    if(kind==='stale')s.state.cities.home.troops=124
    const before=structuredClone(s.state)
    assert.throws(()=>commitTroopAllocation(s,d,'關羽',kind==='negative'?-1:kind==='fraction'?1.5:kind==='overflow'?124:10),undefined,kind)
    assert.deepEqual(s.state,before,kind)
  }
})
test('failed persistence rolls back and retry applies once; malformed ledgers fail closed',()=>{
  const s=fixture(),d=newTroopAllocationDraft(s,'home'),cities=s.state.cities,before=structuredClone(s.state)
  s.fail=true
  assert.throws(()=>commitTroopAllocation(s,d,'關羽',50),/storage failure/)
  assert.deepEqual(s.state,before)
  assert.equal(s.state.cities,cities)
  s.fail=false
  commitTroopAllocation(s,d,'關羽',50)
  assert.throws(()=>commitTroopAllocation(s,d,'關羽',50),/變更/)
  const city=s.state.cities.home
  assert.equal(validOfficerTroopAllocations(city),true)
  assert.equal(Object.hasOwn(withoutKnownZeroTroops(city),'officerTroopAllocations'),false)
  for(const rows of [[{name:'關羽',troops:50}],[{name:'關羽',troops:50},{name:'關羽',troops:0}],
    [{name:'關羽',troops:124},{name:'張飛',troops:0}],[{name:'關羽',troops:50},{name:'張飛',troops:-1}]]){
    city.officerTroopAllocations=rows
    assert.equal(validOfficerTroopAllocations(city),false)
    assert.equal(cityTroopBreakdown(s,'home').assigned,null)
  }
})
