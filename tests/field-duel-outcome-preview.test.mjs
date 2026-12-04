import test from 'node:test'
import assert from 'node:assert/strict'
import { fieldDuelOutcomePreview, FIELD_DUEL_OUTCOME_REASONS } from '../src/game/field-duel-outcome-preview.js'

const pair={attackerName:'A',defenderName:'B'}
function fixture(){
  return {kind:'field',attackerOfficers:['A'],defenderOfficers:['B','C'],runtime:{
    phase:'battle',speed:'normal',commanderPreview:{attackerName:'A',defenderName:'C',applied:false},
    tacticalPreview:{status:'engineering-preview',units:[
      {side:'attacker',officerName:'A',position:{x:80,y:96},target:null},
      {side:'defender',officerName:'B',position:{x:88,y:96},target:null},
      {side:'defender',officerName:'C',position:{x:88,y:104},target:null},
    ]}}}
}

test('named outcome distinguishes affected side and explicit army commander from a unit commander',()=>{
  const conflict=fixture(), before=structuredClone(conflict)
  const death=fieldDuelOutcomePreview(conflict,pair,'player-defeated')
  assert.equal(death.officerName,'A')
  assert.equal(death.armyOutcome,'defeated')
  assert.equal(death.role,'army-commander')
  const enemy=fieldDuelOutcomePreview(conflict,pair,'enemy-defeated')
  assert.equal(enemy.officerName,'B')
  assert.equal(enemy.role,'unit-commander')
  assert.equal(fieldDuelOutcomePreview(conflict,{...pair,defenderName:'C'},'enemy-surrender').armyOutcome,'officers-captured')
  assert.equal(fieldDuelOutcomePreview(conflict,pair,'enemy-surrender').officerFate,'captured')
  for(const reason of FIELD_DUEL_OUTCOME_REASONS){
    const projection=fieldDuelOutcomePreview(conflict,pair,reason)
    assert.equal(projection.applied,false)
    assert.equal(projection.status,'uncalibrated-preview')
    assert.ok(Object.isFrozen(projection))
  }
  assert.deepEqual(conflict,before)
})

test('unknown identity never widens defeat or capture and retreat never widens to the army',()=>{
  const conflict=fixture()
  assert.equal(fieldDuelOutcomePreview(conflict,pair,'retreat').armyOutcome,null)
  assert.equal(fieldDuelOutcomePreview(conflict,pair,'retreat').moraleEffect,'decrease')
  assert.equal(fieldDuelOutcomePreview(conflict,pair,'persuaded').officerFate,'edition-dependent')
  conflict.runtime.commanderPreview=null
  for(const reason of ['player-defeated','enemy-surrender']){
    const result=fieldDuelOutcomePreview(conflict,pair,reason)
    assert.equal(result.role,null)
    assert.equal(result.armyOutcome,null)
  }
})

test('invalid or stale contact, closed day, and nonterminal result cannot generate an outcome',()=>{
  const conflict=fixture()
  assert.equal(fieldDuelOutcomePreview(conflict,pair,'taunt'),null)
  assert.equal(fieldDuelOutcomePreview(conflict,{attackerName:'B',defenderName:'A'},'retreat'),null)
  conflict.runtime.tacticalPreview.units[1].position={x:160,y:96}
  assert.equal(fieldDuelOutcomePreview(conflict,pair,'enemy-defeated'),null)
  conflict.runtime.ordersClosed=true
  assert.equal(fieldDuelOutcomePreview(conflict,{...pair,defenderName:'C'},'retreat'),null)
})
