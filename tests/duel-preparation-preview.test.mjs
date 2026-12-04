import test from 'node:test'
import assert from 'node:assert/strict'
import {initialDuelPreparationPreview,transitionDuelPreparationPreview,duelPreparationBlockers} from '../src/game/duel-preparation-preview.js'

const review={attacker:{name:'A',weapons:['甲','乙']},defender:{name:'B',weapons:['丙']},applied:false}
const fixture=(r=review)=>{
  let state=initialDuelPreparationPreview(r)
  const press=(button,live=r)=>{
    const result=transitionDuelPreparationPreview(state,live,button)
    state=result.state
    return result.status
  }
  return {press,state:()=>state}
}
test('weapon before mode; both manual and auto remain local choices',()=>{
  const f=fixture(),before=structuredClone(review)
  assert.equal(f.press('START'),'ignored')
  assert.equal(f.press('DOWN'),'updated')
  assert.equal(f.press('C'),'updated')
  assert.equal(f.state().selected,'乙')
  assert.equal(f.state().phase,'mode')
  assert.equal(f.press('LEFT'),'updated')
  assert.equal(f.press('C'),'updated')
  assert.equal(f.state().mode,'auto')
  assert.equal(f.press('START'),'blocked')
  assert.equal(f.press('C'),'blocked')
  assert.equal(f.state().phase,'ready')
  assert.deepEqual(review,before)
  assert.equal(f.press('B'),'updated')
  assert.equal(f.press('B'),'updated')
  assert.equal(f.state().selected,null)
  assert.equal(f.press('C'),'updated')
  assert.equal(f.press('C'),'updated')
  assert.equal(f.state().mode,'manual')
})
test('unknown or empty own inventory cannot select a weapon or mode',()=>{
  for(const weapons of [null,[]]){
    const f=fixture({...review,attacker:{name:'A',weapons}})
    assert.equal(f.press('DOWN'),'ignored')
    assert.equal(f.press('C'),'blocked')
    assert.equal(f.state().phase,'weapon')
    assert.equal(f.press('B'),'cancelled')
    assert.equal(f.state(),null)
  }
})
test('inventory changes invalidate all stages, including a confirmed mode',()=>{
  for(const stage of ['weapon','mode','ready']){
    const f=fixture()
    if(stage!=='weapon')f.press('C')
    if(stage==='ready')f.press('C')
    assert.equal(f.state().phase,stage)
    const changed={...review,defender:{name:'B',weapons:[]}}
    assert.equal(f.press('C',changed),'stale')
    assert.equal(f.state(),null)
  }
})
test('blockers distinguish enemy inventory states and never imply calibrated effects',()=>{
  for(const [weapons,expected] of [[null,'enemy-inventory-unknown'],[[],'enemy-inventory-empty'],[['丙'],'enemy-weapon-selection-unverified']]){
    const blockers=duelPreparationBlockers({...review,defender:{name:'B',weapons}})
    assert.equal(blockers[0],expected)
    assert.ok(blockers.includes('weapon-strength-weight-unverified'))
    assert.ok(blockers.includes('officer-stamina-unverified'))
    assert.ok(blockers.includes('duel-effects-unverified'))
  }
})

test('explicit opposing weapon rehearsal is reversible and never enables launch',()=>{
  const live={...review,defender:{name:'B',weapons:['丙','丁']}}
  const before=structuredClone(live),f=fixture(live)
  f.press('C');f.press('C')
  assert.equal(f.press('A'),'updated')
  assert.equal(f.state().phase,'enemy-weapon')
  assert.equal(f.press('DOWN'),'updated')
  assert.equal(f.press('B'),'updated')
  assert.equal(f.state().enemySelected,null)
  f.press('A');f.press('UP');f.press('C')
  assert.equal(f.state().enemySelected,'丁')
  assert.equal(f.state().phase,'ready')
  f.press('A');assert.equal(f.state().enemyIndex,1)
  f.press('DOWN');f.press('B')
  assert.equal(f.state().enemySelected,'丁')
  assert.equal(f.press('START'),'blocked')
  assert.equal(f.press('C'),'blocked')
  assert.ok(duelPreparationBlockers(live).includes('enemy-weapon-selection-unverified'))
  assert.deepEqual(live,before)
  f.press('B')
  assert.equal(f.state().enemySelected,null)
  assert.equal(f.state().phase,'mode')
})
test('opposing inventory absence blocks rehearsal and a changed inventory invalidates it',()=>{
  for(const weapons of [null,[]]){
    const live={...review,defender:{name:'B',weapons}}
    const f=fixture(live)
    f.press('C');f.press('C')
    assert.equal(f.press('A'),'blocked')
    assert.equal(f.state().phase,'ready')
  }
  const f=fixture()
  f.press('C');f.press('C');f.press('A')
  assert.equal(f.press('C',{...review,defender:{name:'B',weapons:['丁']}}),'stale')
  assert.equal(f.state(),null)
})
