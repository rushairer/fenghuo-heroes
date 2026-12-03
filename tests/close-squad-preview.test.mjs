import test from 'node:test'
import assert from 'node:assert/strict'
import { initialCloseSquadPreview, orderCloseSquadPreview, advanceCloseSquadPreview, setCloseEnemyOrder } from '../src/game/close-squad-preview.js'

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
