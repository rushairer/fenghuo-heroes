import test from 'node:test'
import assert from 'node:assert/strict'
import { GameStore } from '../src/game/store.js'
import { newInspectionActionDraft } from '../src/game/inspection-action-draft.js'
import { domesticPlanForCity } from '../src/game/domestic-plan.js'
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
