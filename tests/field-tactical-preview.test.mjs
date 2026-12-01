import test from 'node:test'
import assert from 'node:assert/strict'
import { setFieldBattleOrder, ensureFieldBattleRuntime, advanceFieldBattleDayForStore } from '../src/game/field-battle-runtime.js'
import { tacticalPreviewContacts } from '../src/game/field-tactical-preview.js'
import { resumeBattleSegment } from '../src/game/battle-carryover.js'

function fixture(){
  const conflict={kind:'field',attackerOfficers:['A','B'],defenderOfficers:['C'],runtime:{phase:'battle',speed:'normal',day:1}}
  const store={state:{armies:[]},pendingConflict:conflict,save(){}}
  const move=(name,x,y)=>setFieldBattleOrder(conflict,{commandId:'move',move:{officerName:name,target:{x,y}}})
  const step=()=>{setFieldBattleOrder(conflict,{commandId:'end'});return advanceFieldBattleDayForStore(store)}
  const units=()=>ensureFieldBattleRuntime(conflict).tacticalPreview?.units
  return {conflict,store,move,step,units}
}
test('independent named moves advance on closed days and persist through reload and intermission',()=>{
  const f=fixture()
  f.move('A',80,96);f.move('B',64,120)
  assert.deepEqual(f.units().map(u=>u.position.x),[56,56,264])
  f.step()
  assert.deepEqual(f.units().map(u=>u.position.x),[64,64,264])
  f.step()
  assert.deepEqual(f.units().map(u=>u.position.x),[72,64,264])
  assert.equal(f.units()[1].position.y,120)
  assert.deepEqual(f.store.state.armies,[])
  const restored=JSON.parse(JSON.stringify(f.conflict))
  assert.deepEqual(ensureFieldBattleRuntime(restored).tacticalPreview.units,f.units())
  const resumed=resumeBattleSegment(restored)
  assert.deepEqual(ensureFieldBattleRuntime(resumed).tacticalPreview.units,f.units())
})
test('wait holds preview units and opposing contact stops an attacker without damage',()=>{
  const f=fixture()
  f.move('A',264,104);f.step()
  setFieldBattleOrder(f.conflict,{commandId:'wait'})
  const before=structuredClone(f.units().map(u=>u.position))
  f.step()
  assert.deepEqual(f.units().map(u=>u.position),before)
  f.move('A',264,104)
  for(let i=0;i<24;i++)f.step()
  assert.deepEqual(tacticalPreviewContacts(f.conflict.runtime.tacticalPreview),['A'])
  const stopped=structuredClone(f.units())
  f.step()
  assert.deepEqual(f.units(),stopped)
  assert.equal(f.conflict.winner,undefined)
})
test('save failure rolls back preview and invalid coordinates or duplicate names fail closed',()=>{
  const f=fixture()
  f.move('A',80,96)
  setFieldBattleOrder(f.conflict,{commandId:'end'})
  const before=structuredClone(f.conflict.runtime)
  f.store.save=()=>{throw Error('storage failure')}
  assert.throws(()=>advanceFieldBattleDayForStore(f.store),/storage failure/)
  assert.deepEqual(f.conflict.runtime,before)
  f.conflict.runtime.tacticalPreview.units[0].position.x=57
  assert.equal(ensureFieldBattleRuntime(f.conflict).tacticalPreview,null)
  f.conflict.defenderOfficers=['A']
  f.conflict.runtime.ordersClosed=false;f.conflict.runtime.order=null
  f.move('A',80,96)
  assert.equal(ensureFieldBattleRuntime(f.conflict).tacticalPreview,null)
})
