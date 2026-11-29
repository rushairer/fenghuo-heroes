import test from 'node:test'
import assert from 'node:assert/strict'
import { GameStore } from '../src/game/store.js'
import { StrategyScene } from '../src/scenes/strategy.js'

function makeScene(category='domestic'){
  const store=new GameStore(null)
  store.newGame({humanFactions:['cao']})
  store.lockInspectionCategory(category)
  const scene=Object.create(StrategyScene.prototype)
  scene.app={store,audio:{confirm(){},move(){},cancel(){},alert(){}}}
  Object.assign(scene,{
    view:'commands',stage:'command',category,
    commandSubmenu:[],menuIndex:0,targetCity:'xuchang',
    actionDraft:null,message:'',messageReturnView:'map',
  })
  return scene
}

test('development saves a recurring configuration without applying its effect',()=>{
  const scene=makeScene()
  const before=structuredClone(scene.app.store.state)
  scene.updateCommands('C')
  assert.equal(scene.view,'action-draft')
  assert.equal(scene.actionDraft.commandId,'develop')
  scene.updateActionDraft('C')
  assert.equal(scene.actionDraft.phase,'gold')
  scene.updateActionDraft('RIGHT')
  assert.equal(scene.actionDraft.gold,2)
  scene.updateActionDraft('C')
  assert.equal(scene.actionDraft.phase,'review')
  scene.updateActionDraft('C')
  assert.equal(scene.view,'message')
  assert.match(scene.message,/不扣金、不執行/)
  scene.updateMessage('B')
  assert.equal(scene.view,'commands')
  const plan=scene.app.store.state.cities.xuchang.domesticPlans.develop
  assert.equal(plan.gold,2)
  assert.equal(plan.status,'configured-unapplied')
  assert.equal(scene.app.store.state.cities.xuchang.gold,before.cities.xuchang.gold)
  before.cities.xuchang.domesticPlans={develop:plan}
  assert.deepEqual(scene.app.store.state,before)
  scene.beginInspectionActionDraft('develop')
  assert.equal(scene.actionDraft.phase,'manage')
  scene.updateActionDraft('C')
  assert.equal(scene.actionDraft.gold,2)
  assert.equal(scene.actionDraft.candidates[scene.actionDraft.officerIndex].name,plan.officerName)
})

test('education refuses ruler targets and cancellation never changes a city',()=>{
  const scene=makeScene()
  const before=JSON.stringify(scene.app.store.state)
  scene.beginInspectionActionDraft('educate')
  assert.equal(scene.view,'action-draft')
  assert.ok(scene.actionDraft.candidates.every((x)=>x.role!=='君主'))
  scene.updateActionDraft('C')
  scene.updateActionDraft('B')
  assert.equal(scene.actionDraft.phase,'officer')
  scene.updateActionDraft('B')
  assert.equal(scene.view,'commands')
  assert.equal(scene.actionDraft,null)
  assert.equal(JSON.stringify(scene.app.store.state),before)
})

test('an unaffordable draft returns a visible message to the menu',()=>{
  const scene=makeScene()
  scene.app.store.state.cities.xuchang.gold=0
  scene.beginInspectionActionDraft('welfare')
  assert.equal(scene.view,'message')
  assert.match(scene.message,/無可投入/)
  scene.updateMessage('C')
  assert.equal(scene.view,'commands')
})


test('domestic action confirmation rejects a lost city and never executes',()=>{
  const scene=makeScene()
  scene.beginInspectionActionDraft('develop')
  scene.updateActionDraft('C')
  scene.updateActionDraft('C')
  scene.app.store.state.cities.xuchang.owner='liu'
  const before=structuredClone(scene.app.store.state)
  scene.updateActionDraft('C')
  assert.equal(scene.view,'message')
  assert.match(scene.message,/不是本國/)
  scene.updateMessage('C')
  assert.equal(scene.view,'action-draft')
  assert.equal(scene.actionDraft.phase,'review')
  assert.deepEqual(scene.app.store.state,before)
})

test('domestic action confirmation rejects an officer deployed after selection',()=>{
  const scene=makeScene()
  scene.beginInspectionActionDraft('welfare')
  const name=scene.actionDraft.candidates[0].name
  scene.app.store.state.armies=[{faction:'cao',officerNames:[name]}]
  scene.updateActionDraft('C')
  assert.equal(scene.view,'message')
  assert.match(scene.message,/武將已不可/)
  scene.updateMessage('C')
  assert.equal(scene.view,'action-draft')
  assert.equal(scene.actionDraft.phase,'officer')
})

test('military defense enters the recurring configuration from the real menu',()=>{
  const scene=makeScene('military')
  scene.menuIndex=4 // recruit, weapons, intel, talent, defense
  const before=structuredClone(scene.app.store.state)
  scene.updateCommands('C')
  assert.equal(scene.view,'action-draft')
  assert.equal(scene.actionDraft.commandId,'defense')
  scene.updateActionDraft('C')
  scene.updateActionDraft('RIGHT')
  scene.updateActionDraft('C')
  scene.updateActionDraft('C')
  const plan=scene.app.store.state.cities.xuchang.domesticPlans.defense
  assert.equal(plan.gold,2)
  assert.equal(plan.status,'configured-unapplied')
  before.cities.xuchang.domesticPlans={defense:plan}
  assert.deepEqual(scene.app.store.state,before)
  scene.updateMessage('B')
  assert.equal(scene.view,'commands')
  assert.equal(scene.menuIndex,4)
})

test('existing plan can be explicitly cleared even without funds; B keeps it intact',()=>{
  const scene=makeScene()
  const store=scene.app.store
  scene.beginInspectionActionDraft('develop')
  for(let i=0;i<3;i++)scene.updateActionDraft('C')
  scene.updateMessage('C')
  store.state.cities.xuchang.gold=0
  const before=structuredClone(store.state)
  scene.beginInspectionActionDraft('develop')
  assert.equal(scene.actionDraft.phase,'manage')
  scene.updateActionDraft('A')
  assert.equal(scene.actionDraft.phase,'cancel-plan')
  scene.updateActionDraft('B')
  assert.equal(scene.actionDraft.phase,'manage')
  scene.updateActionDraft('B')
  assert.equal(scene.view,'commands')
  assert.deepEqual(store.state,before)
  scene.beginInspectionActionDraft('develop')
  scene.updateActionDraft('A')
  scene.updateActionDraft('C')
  assert.equal(scene.view,'message')
  assert.match(scene.message,/已解除/)
  delete before.cities.xuchang.domesticPlans
  assert.deepEqual(store.state,before)
})
