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
