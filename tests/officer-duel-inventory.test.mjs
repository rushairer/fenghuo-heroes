import test from 'node:test'
import assert from 'node:assert/strict'
import { officerDuelInventory,validOfficerDuelInventory } from '../src/game/officer-duel-inventory.js'
import { validateSavedGameState } from '../src/game/save-validation.js'
import { fieldDuelPreparation } from '../src/game/battle-officer-inspection.js'

test('optional explicit inventory distinguishes absent, empty, valid and malformed values',()=>{
  assert.equal(officerDuelInventory({}),null)
  assert.deepEqual(officerDuelInventory({duelWeaponInventory:[]}),[])
  const row={duelWeaponInventory:['甲','乙']}
  const copy=officerDuelInventory(row)
  assert.deepEqual(copy,row.duelWeaponInventory)
  assert.ok(Object.isFrozen(copy))
  row.duelWeaponInventory.push('丙')
  assert.deepEqual(copy,['甲','乙'])
  for(const bad of [null,'甲',[null],[''],[' 甲'],['甲','甲'],new Array(1),['甲\n乙']]){
    assert.equal(validOfficerDuelInventory(bad),false)
    assert.equal(officerDuelInventory({duelWeaponInventory:bad}),null)
  }
})

test('save validation rejects malformed optional inventory but accepts legacy absence',()=>{
  const city={owner:'cao',gold:0,food:0,troops:0,development:0,rule:0,defense:0,training:0,
    officerCount:1,officers:[{name:'A',role:'officer'}]}
  const map={id:'runtime-scaffold',cities:[{id:'home'}]}
  const state={scenarioYear:189,scenarioStateId:'runtime-scaffold:189',year:189,month:1,
    humanFactions:['cao'],activeHumanIndex:0,activeCity:'home',cursor:{x:0,y:0},
    cities:{home:city},armies:[]}
  const errors=()=>validateSavedGameState(state,map).errors
  assert.ok(!errors().includes('invalid-officer-duel-inventory:home'))
  city.officers[0].duelWeaponInventory=['甲','甲']
  assert.ok(errors().includes('invalid-officer-duel-inventory:home'))
  city.officers[0].duelWeaponInventory=[]
  assert.ok(!errors().includes('invalid-officer-duel-inventory:home'))
})

test('unverified or ambiguous participants never borrow QA weapons',()=>{
  const conflict={kind:'field',qaFixture:true,attackerOfficers:['A'],defenderOfficers:['B']}
  const store={pendingConflict:conflict}
  const pair={attackerName:'A',defenderName:'B'}
  assert.deepEqual(fieldDuelPreparation(conflict,store,pair),{
    attacker:{name:'A',weapons:null},defender:{name:'B',weapons:null},applied:false})
  assert.equal(fieldDuelPreparation(conflict,{},pair),null)
  assert.equal(fieldDuelPreparation(conflict,store,{...pair,defenderName:'C'}),null)
  conflict.defenderOfficers.push('A')
  assert.equal(fieldDuelPreparation(conflict,store,pair),null)
})
