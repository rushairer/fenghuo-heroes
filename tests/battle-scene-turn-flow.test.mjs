import test from 'node:test'
import assert from 'node:assert/strict'
import { FIELD_BATTLE_COMMANDS } from '../src/game/field-battle-parity.js'
import { FieldBattleScene } from '../src/scenes/field-battle.js'
import { SiegeScene } from '../src/scenes/siege.js'

function battleScene(Scene,conflict){
  const saves=[]
  const navigation=[]
  const store={
    pendingConflict:conflict,
    suspendBattleSegment(){throw new Error('此戰鬥不符合暫定跨月續戰條件。')},
    save(){saves.push(structuredClone(conflict))},
  }
  const app={
    store,
    audio:{confirm(){},cancel(){},alert(){},move(){}},
    go(name,options){navigation.push({name,options})},
    toggleHd(){},
  }
  const scene=new Scene(app)
  const send=(key)=>scene.update(0,{consume:()=>key})
  return {scene,send,saves,navigation,store}
}

test('field end order synchronizes UI state, allowing manual day advancement without fake casualties',()=>{
  const conflict={
    kind:'field',attackerTroops:1200,defenderTroops:900,
    runtime:{phase:'battle',speed:'normal'},
  }
  const {scene,send,saves,store}=battleScene(FieldBattleScene,conflict)
  scene.window='command'
  scene.commandIndex=FIELD_BATTLE_COMMANDS.findIndex((cmd)=>cmd.id==='end')
  scene.executeCommand()
  assert.equal(scene.runtime.ordersClosed,true)
  assert.equal(conflict.runtime.ordersClosed,true)
  assert.equal(conflict.runtime.day,1)
  send('c') // dismiss the command-result text
  send('Enter')
  assert.equal(scene.runtime.day,2)
  assert.equal(scene.runtime.ordersClosed,false)
  assert.equal(scene.runtime.order,null)
  assert.equal(store.pendingConflict,conflict)
  assert.deepEqual([conflict.attackerTroops,conflict.defenderTroops],[1200,900])
  assert.ok(saves.length>=2)
})

test('a day-30 boundary pauses rather than inventing a winner or dropping the conflict',()=>{
  const conflict={
    kind:'field',attackerTroops:1200,defenderTroops:900,
    runtime:{phase:'battle',speed:'normal',day:29,ordersClosed:true,order:{commandId:'end'}},
  }
  const {scene,send,navigation,store}=battleScene(FieldBattleScene,conflict)
  send('Enter')
  assert.equal(scene.runtime.day,30)
  assert.equal(scene.runtime.carryoverPending,true)
  assert.equal(scene.runtime.ordersClosed,true)
  assert.equal(conflict.runtime.winner,undefined)
  send('c') // dismiss 30-day status
  send('Enter')
  assert.equal(scene.runtime.day,30)
  assert.match(scene.message,/30日段落未能續戰.*跨月續戰條件/)
  assert.equal(store.pendingConflict,conflict)
  assert.deepEqual(navigation,[])
})

test('siege scene refreshes its attack count on successive commands',()=>{
  const conflict={
    kind:'siege',attackerOfficers:['曹操','曹仁'],attackerTroops:1200,defenderTroops:800,defenderDefense:40,
    runtime:{phase:'siege',speed:'normal'},
  }
  const {scene,send,saves,store}=battleScene(SiegeScene,conflict)
  send('c');send('c')
  assert.equal(scene.runtime.attackOrders,1)
  assert.equal(scene.runtime.lastAttackIntent.sequence,1)
  send('c') // dismiss message
  send('c');send('c') // same unit, same day: reject
  assert.equal(scene.runtime.attackOrders,1)
  send('c') // dismiss rejection, stay in menu
  send('ArrowDown');send('c')
  assert.equal(scene.runtime.attackOrders,2)
  assert.equal(scene.runtime.lastAttackIntent.officerName,'曹仁')
  assert.equal(scene.runtime.defenseRateSnapshot,40)
  assert.equal(scene.runtime.lastAttackIntent.numericDelta,null)
  assert.equal(store.pendingConflict,conflict)
  assert.ok(saves.length>=2)
})

test('manual day advancement reports the new day rather than a stale scene reference',()=>{
  const conflict={kind:'field',runtime:{
    phase:'battle',speed:'normal',day:8,ordersClosed:true,order:{commandId:'end'},
  }}
  const {scene,send}=battleScene(FieldBattleScene,conflict)
  send('Enter')
  assert.equal(scene.runtime.day,9)
  assert.match(scene.message,/第9日/)
  assert.equal(conflict.runtime.day,9)
})

test('siege reaches the preview month boundary without discarding the conflict or blocking inspection',()=>{
  const conflict={kind:'siege',attackerOfficers:['曹操'],attackerTroops:1200,
    defenderTroops:800,defenderDefense:40,runtime:{phase:'siege',speed:'normal',day:29}}
  const {scene,send,saves,store,navigation}=battleScene(SiegeScene,conflict)
  send('c');send('ArrowDown');send('c')
  assert.equal(scene.runtime.day,30)
  assert.equal(scene.runtime.carryoverPending,true)
  assert.match(scene.message,/跨月續戰/)
  send('c');send('c')
  assert.equal(scene.orderMenu,false)
  assert.match(scene.message,/30日段落未能續戰.*跨月續戰條件/)
  assert.equal(saves.length,1)
  send('c');send('z')
  assert.equal(scene.inspection,'strength')
  send('z');send('Enter')
  assert.equal(scene.inspection,'roster')
  assert.equal(store.pendingConflict,conflict)
  assert.equal(conflict.defenderDefense,40)
  assert.deepEqual(navigation,[])
})

test('siege move cursor can cancel and commit without applying physical combat',()=>{
  const conflict={kind:'siege',attackerOfficers:['曹操','曹仁'],attackerTroops:1200,defenderDefense:40,
    runtime:{phase:'siege',speed:'normal'}}
  const {scene,send,store}=battleScene(SiegeScene,conflict)
  send('c');send('ArrowRight');send('c');send('ArrowRight');send('x')
  assert.equal(scene.runtime.moveDraft,null)
  assert.deepEqual(scene.runtime.usedOfficerNames,[])
  send('c');send('ArrowRight')
  const before=structuredClone(conflict.runtime)
  store.save=()=>{throw Error('quota')}
  send('c')
  assert.deepEqual(conflict.runtime,before)
  store.save=()=>{}
  send('c');send('c')
  assert.deepEqual(scene.runtime.recordedMoves,[{officerName:'曹操',target:{x:64,y:104}}])
  assert.deepEqual(scene.runtime.usedOfficerNames,['曹操'])
  assert.equal(scene.runtime.attackOrders,0)
  assert.equal(conflict.defenderDefense,40)
})
