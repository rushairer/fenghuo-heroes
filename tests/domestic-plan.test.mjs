import test from 'node:test'
import assert from 'node:assert/strict'
import { GameStore } from '../src/game/store.js'
import { newInspectionActionDraft } from '../src/game/inspection-action-draft.js'
import { domesticPlanForCity, reservedDomesticOfficerNames } from '../src/game/domestic-plan.js'
import { validateSavedGameState } from '../src/game/save-validation.js'
function fixture(category='domestic'){
  let raw=null,fail=false
  const storage={getItem:()=>raw,setItem:(_,value)=>{if(fail)throw Error('write failed');raw=value}}
  const store=new GameStore(storage)
  store.newGame({humanFactions:['cao']})
  store.lockInspectionCategory(category)
  return {store,storage,fail:()=>{fail=true}}
}
function draft(store,id='develop',gold=2){return {...newInspectionActionDraft(store,'xuchang',id),phase:'review',gold}}
test('separate plans survive save and month changes without settlement',()=>{
  const {store,storage}=fixture()
  const before=structuredClone(store.state.cities.xuchang)
  const plan=store.setDomesticPlan(draft(store))
  store.setDomesticPlan(draft(store,'welfare',3))
  store.finishCurrentTurn()
  store.finishCurrentTurn()
  const loaded=new GameStore(storage)
  assert.equal(loaded.load(),true)
  assert.deepEqual(domesticPlanForCity(loaded,'xuchang','develop'),plan)
  assert.equal(domesticPlanForCity(loaded,'xuchang','welfare').gold,3)
  const {domesticPlans,...city}=loaded.state.cities.xuchang
  assert.deepEqual(city,before)
})
test('replacing a plan requires valid ownership, roster, budget and category',()=>{
  const {store}=fixture()
  const d=draft(store)
  store.setDomesticPlan(d)
  store.setDomesticPlan({...d,gold:3})
  const before=structuredClone(store.state)
  assert.throws(()=>store.setDomesticPlan({...d,gold:0}))
  assert.throws(()=>store.setDomesticPlan({...d,gold:store.state.cities.xuchang.gold+1}))
  assert.throws(()=>store.setDomesticPlan({...d,phase:'gold'}))
  assert.throws(()=>store.setDomesticPlan({...d,commandId:'educate'}))
  assert.deepEqual(store.state,before)
  store.state.cities.xuchang.owner='liu'
  assert.equal(domesticPlanForCity(store,'xuchang','develop'),null)
  assert.throws(()=>store.setDomesticPlan(d))
  store.state.cities.xuchang.owner='cao'
  store.state.armies=[{faction:'cao',officerNames:[d.candidates[d.officerIndex].name]}]
  assert.throws(()=>store.setDomesticPlan(d))
  store.state.armies=[]
  store.state.inspectionCategories.cao='military'
  assert.throws(()=>store.setDomesticPlan(d))
})
test('failed write leaves old configuration and resources intact',()=>{
  const {store,fail}=fixture()
  const d=draft(store)
  store.setDomesticPlan(d)
  const before=structuredClone(store.state)
  fail()
  assert.throws(()=>store.setDomesticPlan({...d,gold:3}),/write failed/)
  assert.deepEqual(store.state,before)
})
test('legacy saves remain valid but malformed or applied configurations are rejected',()=>{
  const {store}=fixture()
  assert.equal(validateSavedGameState(store.state,store.mapProfile).ok,true)
  store.setDomesticPlan(draft(store))
  assert.equal(validateSavedGameState(store.state,store.mapProfile).ok,true)
  store.state.cities.xuchang.domesticPlans.develop={...store.state.cities.xuchang.domesticPlans.develop,status:'applied'}
  assert.equal(validateSavedGameState(store.state,store.mapProfile).ok,false)
})

test('defense configuration persists across military and domestic months without effects',()=>{
  const {store,storage}=fixture('military')
  const before=structuredClone(store.state.cities.xuchang)
  const defense=draft(store,'defense',7)
  assert.throws(()=>store.setDomesticPlan(draft(store,'develop')))
  const plan=store.setDomesticPlan(defense)
  store.finishCurrentTurn()
  assert.throws(()=>store.setDomesticPlan(defense))
  store.finishCurrentTurn()
  store.lockInspectionCategory('domestic')
  assert.throws(()=>store.setDomesticPlan(defense))
  store.setDomesticPlan(draft(store,'welfare',3))
  const loaded=new GameStore(storage)
  assert.equal(loaded.load(),true)
  assert.deepEqual(domesticPlanForCity(loaded,'xuchang','defense'),plan)
  assert.equal(domesticPlanForCity(loaded,'xuchang','welfare').gold,3)
  const {domesticPlans,...city}=loaded.state.cities.xuchang
  assert.deepEqual(city,before)
  assert.equal(newInspectionActionDraft(loaded,'xuchang','defense').gold,7)
})
test('defense update rejects deployed officers and rolls back a failed save',()=>{
  const {store,fail}=fixture('military')
  const d=draft(store,'defense',7)
  store.setDomesticPlan(d)
  const before=structuredClone(store.state)
  store.state.armies=[{faction:'cao',officerNames:[d.candidates[d.officerIndex].name]}]
  assert.throws(()=>store.setDomesticPlan(d))
  delete store.state.armies
  fail()
  assert.throws(()=>store.setDomesticPlan({...d,gold:8}),/write failed/)
  assert.deepEqual(store.state,before)
})

test('clear a reviewed recurring plan with no funds, retaining other plans and resources after reload',()=>{
  const {store,storage}=fixture()
  const plan=store.setDomesticPlan(draft(store))
  const welfare=store.setDomesticPlan(draft(store,'welfare',3))
  store.state.cities.xuchang.gold=0
  const before=structuredClone(store.state)
  assert.deepEqual(store.clearDomesticPlan('xuchang','develop',plan),plan)
  delete before.cities.xuchang.domesticPlans.develop
  assert.deepEqual(store.state,before)
  const loaded=new GameStore(storage)
  assert.equal(loaded.load(),true)
  assert.equal(domesticPlanForCity(loaded,'xuchang','develop'),null)
  assert.deepEqual(domesticPlanForCity(loaded,'xuchang','welfare'),welfare)
  assert.deepEqual(loaded.state.cities.xuchang,before.cities.xuchang)
})

test('stale cancellation, other category, foreign city, and pending conflict are rejected atomically',()=>{
  const {store}=fixture()
  const old=store.setDomesticPlan(draft(store))
  const current=store.setDomesticPlan(draft(store,'develop',3))
  let before=structuredClone(store.state)
  assert.throws(()=>store.clearDomesticPlan('xuchang','develop',old),/已變更/)
  assert.deepEqual(store.state,before)
  store.state.inspectionCategories.cao='military'
  before=structuredClone(store.state)
  assert.throws(()=>store.clearDomesticPlan('xuchang','develop',current))
  assert.deepEqual(store.state,before)
  store.state.inspectionCategories.cao='domestic'
  store.state.cities.xuchang.owner='liu'
  before=structuredClone(store.state)
  assert.throws(()=>store.clearDomesticPlan('xuchang','develop',current))
  assert.deepEqual(store.state,before)
  store.state.cities.xuchang.owner='cao'
  store.pendingConflict={kind:'field'}
  before=structuredClone(store.state)
  assert.throws(()=>store.clearDomesticPlan('xuchang','develop',current))
  assert.deepEqual(store.state,before)
})

test('removing the final defense configuration removes the empty ledger; failed save restores it',()=>{
  const {store,fail}=fixture('military')
  const plan=store.setDomesticPlan(draft(store,'defense'))
  const ledger=store.state.cities.xuchang.domesticPlans
  const before=structuredClone(store.state)
  fail()
  assert.throws(()=>store.clearDomesticPlan('xuchang','defense',plan),/write failed/)
  assert.equal(store.state.cities.xuchang.domesticPlans,ledger)
  assert.deepEqual(store.state,before)
  const other=fixture('military').store
  const otherPlan=other.setDomesticPlan(draft(other,'defense'))
  other.clearDomesticPlan('xuchang','defense',otherPlan)
  assert.equal(Object.hasOwn(other.state.cities.xuchang,'domesticPlans'),false)
})

test('recurring duties reserve distinct officers and reject a stale competing review',()=>{
  const {store,storage}=fixture()
  const first=draft(store,'develop')
  const stale=draft(store,'welfare')
  const plan=store.setDomesticPlan(first)
  const before=structuredClone(store.state)
  assert.throws(()=>store.setDomesticPlan(stale),/武將已不可/)
  assert.deepEqual(store.state,before)
  const next=draft(store,'welfare',3)
  assert.ok(next.candidates.every(row=>row.name!==plan.officerName))
  const welfare=store.setDomesticPlan(next)
  assert.notEqual(welfare.officerName,plan.officerName)
  assert.equal(draft(store,'develop').candidates[draft(store,'develop').officerIndex].name,plan.officerName)
  const loaded=new GameStore(storage)
  assert.equal(loaded.load(),true)
  assert.ok(reservedDomesticOfficerNames(loaded,'xuchang','defense').has(plan.officerName))
  assert.ok(reservedDomesticOfficerNames(loaded,'xuchang','defense').has(welfare.officerName))
  loaded.clearDomesticPlan('xuchang','develop',plan)
  assert.ok(newInspectionActionDraft(loaded,'xuchang','welfare').candidates.some(row=>row.name===plan.officerName))
})

test('recurring reservation is faction-wide, ignores former-owner plans, and leaves education targets alone',()=>{
  const {store}=fixture()
  const plan=store.setDomesticPlan(draft(store))
  const secondCity=Object.keys(store.state.cities).find(id=>id!=='xuchang')
  store.state.cities[secondCity].owner='cao'
  assert.ok(reservedDomesticOfficerNames(store,secondCity,'develop').has(plan.officerName))
  assert.ok(!reservedDomesticOfficerNames(store,'xuchang','develop').has(plan.officerName))
  assert.equal(reservedDomesticOfficerNames(store,'xuchang','educate').size,0)
  store.state.cities.xuchang.owner='liu'
  assert.equal(reservedDomesticOfficerNames(store,secondCity,'develop').size,0)
})

test('legacy duplicate configurations load and can be resolved without deleting unrelated plans',()=>{
  const {store,storage}=fixture()
  const plan=store.setDomesticPlan(draft(store))
  store.state.cities.xuchang.domesticPlans.welfare={...plan}
  store.save()
  const loaded=new GameStore(storage)
  assert.equal(loaded.load(),true)
  assert.ok(!newInspectionActionDraft(loaded,'xuchang','develop').candidates.some(row=>row.name===plan.officerName))
  loaded.clearDomesticPlan('xuchang','welfare',plan)
  assert.deepEqual(domesticPlanForCity(loaded,'xuchang','develop'),plan)
  assert.ok(newInspectionActionDraft(loaded,'xuchang','develop').candidates.some(row=>row.name===plan.officerName))
})

test('pending battle rejects a new recurring configuration before any write',()=>{
  const {store}=fixture()
  const d=draft(store)
  store.pendingConflict={kind:'field'}
  const before=structuredClone(store.state)
  assert.throws(()=>store.setDomesticPlan(d))
  assert.deepEqual(store.state,before)
})
