import test from 'node:test'
import assert from 'node:assert/strict'
import { initialCloseSquadPreview, orderCloseSquadPreview, advanceCloseSquadPreview, setCloseEnemyOrder, closeRetreatAvailable, resumeCloseSquadAfterDuelWithdrawal } from '../src/game/close-squad-preview.js'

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

test('optional opposing commander approaches the prior friendly position, and hold stops it',()=>{
  const initial=initialCloseSquadPreview(conflict,plan,pair)
  assert.equal(initial.enemyOrder,'hold')
  const active=setCloseEnemyOrder(initial,'approach')
  const next=advanceCloseSquadPreview(active)
  assert.equal(next.enemy.x,16)
  assert.equal(next.enemy.y,6)
  assert.deepEqual(next.actors,initial.actors)
  assert.equal(initial.enemy.x,17)
  assert.equal(setCloseEnemyOrder(active,'unknown'),active)
  const held=setCloseEnemyOrder(next,'hold')
  assert.deepEqual(advanceCloseSquadPreview(held).enemy,held.enemy)
})

test('simultaneous commander approach detects exchanged cells and freezes both sides',()=>{
  let state=initialCloseSquadPreview(conflict,plan,pair)
  state=setCloseEnemyOrder(state,'approach')
  state=orderCloseSquadPreview(state,'officer','approach')
  for(let i=0;i<7;i++)state=advanceCloseSquadPreview(state)
  assert.equal(state.duelContact,null)
  assert.deepEqual([state.actors[0].x,state.enemy.x],[9,10])
  const stopped=advanceCloseSquadPreview(state)
  assert.deepEqual([stopped.actors[0].x,stopped.enemy.x],[10,9])
  assert.deepEqual(stopped.duelContact,{attackerName:'B',defenderName:'C'})
  assert.equal(advanceCloseSquadPreview(stopped),stopped)
  assert.equal(setCloseEnemyOrder(stopped,'hold'),stopped)
})

test('moving enemy can reach a waiting commander but ordinary squad overlap is not a duel',()=>{
  let state=setCloseEnemyOrder(initialCloseSquadPreview(conflict,plan,pair),'approach')
  // Place one ordinary squad on the enemy path, not on the commander.
  state={...state,actors:state.actors.map((a,i)=>i===1?{...a,x:16,y:6}:a)}
  state=advanceCloseSquadPreview(state)
  assert.equal(state.enemy.x,16)
  assert.equal(state.duelContact,null)
  for(let i=0;i<14;i++)state=advanceCloseSquadPreview(state)
  assert.deepEqual(state.duelContact,{attackerName:'B',defenderName:'C'})
  assert.equal(state.ticks,15)
})

test('explicit defender plan keeps unknown distinct from empty and validates identity and cap',()=>{
  assert.equal(initialCloseSquadPreview(conflict,plan,pair).enemySquads,null)
  const row={officerName:'C',infantry:0,cavalry:0,archers:0}
  assert.deepEqual(initialCloseSquadPreview(conflict,plan,pair,row).enemySquads,[])
  const state=initialCloseSquadPreview(conflict,plan,pair,{...row,infantry:10,cavalry:3,archers:2})
  assert.equal(state.enemySquads.length,15)
  assert.equal(new Set(state.enemySquads.map(a=>a.id)).size,15)
  assert.equal(new Set(state.enemySquads.map(a=>a.x+','+a.y)).size,15)
  assert.equal(initialCloseSquadPreview(conflict,plan,pair,{...row,infantry:15,cavalry:1}),null)
  assert.equal(initialCloseSquadPreview(conflict,plan,pair,{...row,officerName:'B'}),null)
  assert.equal(initialCloseSquadPreview(conflict,plan,pair,{...row,archers:-1}),null)
})

test('explicit defending squads hold or advance from the shared previous snapshot',()=>{
  const initial=initialCloseSquadPreview(conflict,plan,pair,{officerName:'C',infantry:1,cavalry:1,archers:0})
  assert.deepEqual(advanceCloseSquadPreview(initial).enemySquads,initial.enemySquads)
  const next=advanceCloseSquadPreview(setCloseEnemyOrder(initial,'approach'))
  assert.equal(next.enemySquads[0].x,initial.enemySquads[0].x-1)
  assert.equal(initial.enemySquads[0].x,16)
  assert.deepEqual(next.actors,initial.actors)
})

test('ordinary squads exchanging cells report contact without freezing commanders or applying damage',()=>{
  let state=initialCloseSquadPreview(conflict,plan,pair,{officerName:'C',infantry:1,cavalry:0,archers:0})
  state={...state,actors:state.actors.map((a,i)=>i===1?{...a,x:9,y:2,order:'right'}:a),
    enemySquads:[{...state.enemySquads[0],x:10,y:2}]}
  const next=advanceCloseSquadPreview(setCloseEnemyOrder(state,'approach'))
  assert.deepEqual(next.squadContacts,[{attackerId:'infantry-1',defenderId:'enemy-infantry-1'}])
  assert.equal(next.duelContact,null)
  assert.equal(next.actors.length,state.actors.length)
  assert.equal(next.enemySquads.length,1)
  assert.equal(advanceCloseSquadPreview(next).ticks,next.ticks+1)
})

test('explicit target follows the selected enemy squad rather than the commander',()=>{
  const initial=initialCloseSquadPreview(conflict,plan,pair,{officerName:'C',infantry:1,cavalry:1,archers:0})
  const state=orderCloseSquadPreview(initial,'infantry-1','target','enemy-cavalry-1')
  assert.equal(state.actors[1].targetId,'enemy-cavalry-1')
  assert.equal(initial.actors[1].targetId,undefined)
  let next=state
  for(let i=0;i<30;i++)next=advanceCloseSquadPreview(next)
  assert.deepEqual([next.actors[1].x,next.actors[1].y],[16,4])
  assert.deepEqual(next.squadContacts,[{attackerId:'infantry-1',defenderId:'enemy-cavalry-1'}])
  assert.equal(next.duelContact,null)
  assert.deepEqual(next.actors[0],initial.actors[0])
  assert.deepEqual(orderCloseSquadPreview(next,'infantry-1','hold').actors[1].targetId,undefined)
})

test('unknown defender composition and invalid target IDs never invent an enemy',()=>{
  const state=initialCloseSquadPreview(conflict,plan,pair)
  assert.equal(orderCloseSquadPreview(state,'infantry-1','target','enemy-infantry-1'),state)
  const commanded=orderCloseSquadPreview(state,'infantry-1','target','enemy-officer')
  const stale={...commanded,actors:commanded.actors.map(a=>a.id==='infantry-1'?{...a,targetId:'missing'}:a)}
  assert.deepEqual(advanceCloseSquadPreview(stale).actors,stale.actors)
  assert.equal(advanceCloseSquadPreview(commanded).actors[1].x,5)
})

test('explicit pursuit uses pre-step enemy squad position and detects exchanged cells',()=>{
  let state=initialCloseSquadPreview(conflict,plan,pair,{officerName:'C',infantry:1,cavalry:0,archers:0})
  state={...state,actors:state.actors.map(a=>a.id==='infantry-1'?{...a,x:9,y:2}:a),
    enemySquads:[{...state.enemySquads[0],x:10,y:2}]}
  state=setCloseEnemyOrder(orderCloseSquadPreview(state,'infantry-1','target','enemy-infantry-1'),'approach')
  const next=advanceCloseSquadPreview(state)
  assert.equal(next.actors[1].x,10)
  assert.equal(next.enemySquads[0].x,9)
  assert.deepEqual(next.squadContacts,[{attackerId:'infantry-1',defenderId:'enemy-infantry-1'}])
  assert.equal(next.duelContact,null)
})


test('retreat is gated until a rehearsal step and a squad exit is not a unit retreat',()=>{
  const initial=initialCloseSquadPreview(conflict,plan,pair)
  assert.equal(closeRetreatAvailable(initial),false)
  assert.equal(orderCloseSquadPreview(initial,'infantry-1','retreat'),initial)
  let state=advanceCloseSquadPreview(initial)
  assert.equal(closeRetreatAvailable(state),true)
  state=orderCloseSquadPreview(state,'infantry-1','retreat')
  for(let i=0;i<11;i++)state=advanceCloseSquadPreview(state)
  assert.equal(state.actors[1].exited,true)
  assert.equal(state.retreatComplete,false)
  assert.equal(state.duelContact,null)
  assert.deepEqual(state.actors[0],initial.actors[0])
  assert.equal(orderCloseSquadPreview(state,'infantry-1','left'),state)
  assert.equal(advanceCloseSquadPreview(state).ticks,state.ticks+1)
  assert.equal(initial.actors[1].exited,undefined)
})

test('commander exit completes and freezes local retreat, never becoming a duel',()=>{
  let state=advanceCloseSquadPreview(initialCloseSquadPreview(conflict,plan,pair))
  state=orderCloseSquadPreview(state,'officer','retreat')
  for(let i=0;i<6;i++)state=advanceCloseSquadPreview(state)
  assert.equal(state.actors[0].y,12)
  assert.equal(state.retreatComplete,false)
  state=advanceCloseSquadPreview(state)
  assert.equal(state.actors[0].exited,true)
  assert.equal(state.retreatComplete,true)
  assert.equal(state.duelContact,null)
  assert.equal(closeRetreatAvailable(state),false)
  assert.equal(advanceCloseSquadPreview(state),state)
  assert.equal(orderCloseSquadPreview(state,'infantry-1','right'),state)
  assert.equal(setCloseEnemyOrder(state,'approach'),state)
  assert.equal(state.actors[1].exited,undefined)
})

test('an ordinary squad that has left the rehearsal cannot generate new contact',()=>{
  let state=advanceCloseSquadPreview(initialCloseSquadPreview(conflict,plan,pair))
  state={...state,actors:state.actors.map(a=>a.id==='infantry-1'?{...a,x:17,y:12,order:'retreat'}:a),
    enemy:{...state.enemy,x:17,y:12}}
  const next=advanceCloseSquadPreview(state)
  assert.equal(next.actors[1].exited,true)
  assert.equal(next.squadContacts.some(c=>c.attackerId==='infantry-1'),false)
  assert.equal(next.duelContact,null)
})


test('hypothetical duel withdrawal resumes only the matching frozen named unit and reaches commander exit',()=>{
  let state=initialCloseSquadPreview(conflict,plan,pair)
  assert.equal(resumeCloseSquadAfterDuelWithdrawal(state,pair),state)
  state=orderCloseSquadPreview(state,'officer','approach')
  for(let i=0;i<15;i++)state=advanceCloseSquadPreview(state)
  assert.deepEqual(state.duelContact,pair)
  const before=structuredClone(state)
  assert.equal(resumeCloseSquadAfterDuelWithdrawal(state,{...pair,defenderName:'X'}),state)
  let next=resumeCloseSquadAfterDuelWithdrawal(state,pair)
  assert.equal(next.duelContact,null)
  assert.equal(next.duelWithdrawal.reason,'retreat')
  assert.equal(next.duelWithdrawal.moraleEffect,'decrease')
  assert.equal(next.duelWithdrawal.applied,false)
  assert.equal(next.duelWithdrawal.armyOutcome,null)
  assert.equal(next.ticks,state.ticks)
  assert.ok(next.actors.every(actor=>actor.exited||actor.order==='retreat'))
  assert.equal(setCloseEnemyOrder(next,'approach'),next)
  assert.equal(orderCloseSquadPreview(next,'officer','hold'),next)
  assert.equal(resumeCloseSquadAfterDuelWithdrawal(next,pair),next)
  for(let i=0;i<7;i++){
    next=advanceCloseSquadPreview(next)
    assert.equal(next.duelContact,null)
    assert.deepEqual(next.squadContacts,[])
  }
  assert.equal(next.retreatComplete,true)
  assert.equal(next.actors[0].exited,true)
  assert.deepEqual(next.enemy,state.enemy)
  assert.equal(advanceCloseSquadPreview(next),next)
  assert.deepEqual(state,before)
})


test('opposing duel withdrawal preserves the pair and exits only the hypothetical defending unit',()=>{
  let state=initialCloseSquadPreview(conflict,plan,pair,{officerName:'C',infantry:1,cavalry:0,archers:0})
  state=orderCloseSquadPreview(state,'officer','approach')
  for(let i=0;i<15;i++)state=advanceCloseSquadPreview(state)
  assert.deepEqual(state.duelContact,pair)
  const before=structuredClone(state)
  assert.equal(resumeCloseSquadAfterDuelWithdrawal(state,pair,'invalid'),state)
  let next=resumeCloseSquadAfterDuelWithdrawal(state,pair,'defender')
  assert.equal(next.duelWithdrawal.reason,'enemy-retreat')
  assert.equal(next.duelWithdrawal.side,'defender')
  assert.equal(next.duelWithdrawal.applied,false)
  assert.equal(next.duelWithdrawal.moraleEffect,'decrease')
  assert.equal(next.duelWithdrawal.armyOutcome,null)
  assert.ok(next.actors.every(actor=>actor.exited||actor.order==='hold'))
  const held=structuredClone(next.actors)
  assert.equal(resumeCloseSquadAfterDuelWithdrawal(next,pair,'defender'),next)
  for(let i=0;i<6;i++)next=advanceCloseSquadPreview(next)
  assert.equal(next.retreatComplete,false)
  assert.equal(next.enemy.y,12)
  next=advanceCloseSquadPreview(next)
  assert.equal(next.retreatComplete,true)
  assert.equal(next.enemy.exited,true)
  assert.equal(next.enemySquads[0].y,9)
  assert.deepEqual(next.actors,held)
  assert.equal(next.duelContact,null)
  assert.deepEqual(next.squadContacts,[])
  assert.equal(advanceCloseSquadPreview(next),next)
  assert.deepEqual(state,before)
})

test('opposing withdrawal with unknown squad composition never fabricates squads',()=>{
  let state=initialCloseSquadPreview(conflict,plan,pair)
  state=orderCloseSquadPreview(state,'officer','approach')
  for(let i=0;i<15;i++)state=advanceCloseSquadPreview(state)
  let next=resumeCloseSquadAfterDuelWithdrawal(state,pair,'defender')
  for(let i=0;i<7;i++)next=advanceCloseSquadPreview(next)
  assert.equal(next.enemySquads,null)
  assert.equal(next.retreatComplete,true)
})
