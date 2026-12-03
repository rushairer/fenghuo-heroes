import test from 'node:test'
import assert from 'node:assert/strict'
import { initialCloseSquadPreview, orderCloseSquadPreview, advanceCloseSquadPreview } from '../src/game/close-squad-preview.js'

const conflict={attackerOfficers:['A','B'],defenderOfficers:['C']}
const pair={attackerName:'B',defenderName:'C'}
const plan={rows:[{officerName:'A',infantry:0,cavalry:0,archers:1},{officerName:'B',infantry:10,cavalry:3,archers:2}]}
test('selected named officer generates exactly the planned 15 squads plus commander',()=>{
  const state=initialCloseSquadPreview(conflict,plan,pair)
  assert.equal(state.actors.length,16)
  assert.equal(new Set(state.actors.map(a=>a.id)).size,16)
  assert.equal(new Set(state.actors.map(a=>a.x+','+a.y)).size,16)
  assert.equal(state.actors[0].label,'B')
  assert.equal(state.actors.filter(a=>a.type==='archers').length,2)
  assert.equal(initialCloseSquadPreview(conflict,null,pair),null)
  assert.equal(initialCloseSquadPreview(conflict,plan,{...pair,defenderName:'X'}),null)
})
test('orders affect only one actor, approach stops at target, hold stops movement',()=>{
  const initial=initialCloseSquadPreview(conflict,plan,pair)
  let state=orderCloseSquadPreview(initial,'infantry-1','approach')
  for(let i=0;i<40;i++)state=advanceCloseSquadPreview(state)
  assert.deepEqual([state.actors[1].x,state.actors[1].y],[state.enemy.x,state.enemy.y])
  assert.deepEqual(state.actors[0],initial.actors[0])
  assert.equal(initial.actors[1].order,'hold')
  state=orderCloseSquadPreview(state,'officer','left')
  for(let i=0;i<8;i++)state=advanceCloseSquadPreview(state)
  assert.equal(state.actors[0].x,0)
  state=orderCloseSquadPreview(state,'officer','hold')
  assert.deepEqual(advanceCloseSquadPreview(state).actors,state.actors)
})


test('only opposing commander overlap triggers a named duel contact and freezes rehearsal',()=>{
  let state=initialCloseSquadPreview(conflict,plan,pair)
  state=orderCloseSquadPreview(state,'infantry-1','approach')
  for(let i=0;i<40;i++)state=advanceCloseSquadPreview(state)
  assert.equal(state.duelContact,null)
  state=orderCloseSquadPreview(state,'officer','approach')
  for(let i=0;i<14;i++)state=advanceCloseSquadPreview(state)
  assert.equal(state.duelContact,null)
  const prior=state
  state=advanceCloseSquadPreview(state)
  assert.deepEqual(state.duelContact,{attackerName:'B',defenderName:'C'})
  assert.equal(state.ticks,prior.ticks+1)
  assert.equal(advanceCloseSquadPreview(state),state)
  assert.equal(orderCloseSquadPreview(state,'officer','left'),state)
  assert.equal(prior.duelContact,null)
})
