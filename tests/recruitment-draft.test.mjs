import test from 'node:test'
import assert from 'node:assert/strict'
import { GameStore } from '../src/game/store.js'
import { StrategyScene } from '../src/scenes/strategy-full-map.js'
import { newRecruitmentDraft, transitionRecruitmentDraft, RECRUITMENT_DRAFT_MAX } from '../src/game/recruitment-draft.js'

function fixture(){
  const store=new GameStore(null)
  store.newGame({humanFactions:['liu']})
  store.lockInspectionCategory('military')
  const city=store.mapProfile.cities.find(c=>store.state.cities[c.id].owner==='liu')
  store.state.cities[city.id].gold=2000
  const scene=new StrategyScene({store,audio:{confirm(){},cancel(){},move(){},alert(){}}})
  Object.assign(scene,{stage:'command',view:'commands',category:'military',targetCity:city.id,menuIndex:0})
  return {store,city,scene}
}
const press=(scene,key)=>scene.update(0,{consume:()=>key})

test('recruitment uses hundred-person increments and a bounded draft',()=>{
  const {store,city}=fixture()
  let d=newRecruitmentDraft(store,city.id)
  const step=key=>{const r=transitionRecruitmentDraft(store,d,key);d=r.draft;return r}
  assert.equal(step('LEFT').draft.amount,0)
  assert.equal(step('C').status,'invalid')
  assert.equal(step('RIGHT').draft.amount,100)
  assert.equal(step('UP').draft.amount,1100)
  d={...d,amount:RECRUITMENT_DRAFT_MAX}
  assert.equal(step('UP').draft.amount,RECRUITMENT_DRAFT_MAX)
  assert.equal(transitionRecruitmentDraft(store,{...d,amount:101},'C').status,'invalid')
})

test('production recruitment opens amount then named officer selection without mutating resources',()=>{
  const {store,scene}=fixture(),before=structuredClone(store.state)
  press(scene,'c')
  assert.equal(scene.view,'recruit-draft')
  press(scene,'ArrowUp')
  press(scene,'c')
  assert.equal(scene.recruitmentDraft.phase,'officer')
  assert.ok(scene.recruitmentDraft.officerName)
  press(scene,'ArrowDown')
  press(scene,'c')
  assert.equal(scene.view,'message')
  assert.match(scene.message,/1000/)
  press(scene,'c')
  assert.equal(scene.view,'commands')
  assert.equal(scene.menuIndex,0)
  assert.deepEqual(store.state,before)
})

test('recruitment cancel restores the amount and menu without changes',()=>{
  const {store,scene}=fixture(),before=structuredClone(store.state)
  press(scene,'c');press(scene,'ArrowRight');press(scene,'c')
  press(scene,'x')
  assert.equal(scene.recruitmentDraft.phase,'amount')
  assert.equal(scene.recruitmentDraft.amount,100)
  press(scene,'x')
  assert.equal(scene.view,'commands')
  assert.deepEqual(store.state,before)
})

test('recruitment rejects stale city, phase, and deployed officer before confirmation',()=>{
  const {store,city}=fixture()
  let d=newRecruitmentDraft(store,city.id)
  d=transitionRecruitmentDraft(store,d,'RIGHT').draft
  d=transitionRecruitmentDraft(store,d,'C').draft
  store.state.armies=[{faction:'liu',officerNames:[d.officerName]}]
  assert.equal(transitionRecruitmentDraft(store,d,'C').status,'invalid')
  store.state.cities[city.id].owner='cao'
  assert.equal(transitionRecruitmentDraft(store,d,'C').status,'invalid')
  store.state.cities[city.id].owner='liu'
  store.state.month=2
  assert.equal(transitionRecruitmentDraft(store,d,'C').status,'invalid')
  assert.throws(()=>newRecruitmentDraft(store,city.id))
})
