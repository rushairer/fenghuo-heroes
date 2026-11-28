import test from 'node:test'
import assert from 'node:assert/strict'
import { GameStore } from '../src/game/store.js'
import { StrategyScene } from '../src/scenes/strategy-full-map.js'

function fixture(){
  let raw=null,fail=false
  const storage={getItem:()=>raw,setItem:(_,value)=>{if(fail)throw Error('storage failed');raw=value}}
  const store=new GameStore(storage)
  store.newGame({humanFactions:['liu'],animation:false,textSpeed:'fast'})
  const scene=new StrategyScene({store,audio:{confirm(){},cancel(){},move(){},alert(){}}})
  Object.assign(scene,{stage:'command',view:'category',menuIndex:1})
  return {store,scene,storage,fail:()=>{fail=true}}
}
const press=(scene,key,dt=0)=>scene.update(dt,{consume:()=>key})

test('A opens settings without locking category; B discards changes',()=>{
  const {scene,store}=fixture(),before=structuredClone(store.state)
  press(scene,'z')
  assert.equal(scene.view,'presentation-settings')
  assert.deepEqual(scene.presentationDraft,{animation:false,textSpeed:'fast'})
  press(scene,'ArrowDown')
  press(scene,'ArrowRight')
  press(scene,'ArrowDown')
  assert.deepEqual(scene.presentationDraft,{animation:true,textSpeed:'slow'})
  press(scene,'x')
  assert.equal(scene.view,'category')
  assert.equal(scene.menuIndex,1)
  assert.deepEqual(store.state,before)
  assert.equal(store.inspectionCategoryForActive(),null)
})

test('C persists only presentation values and preserves category selection',()=>{
  const {scene,store,storage}=fixture(),before=structuredClone(store.state)
  press(scene,'z')
  press(scene,'ArrowUp')
  press(scene,'ArrowRight')
  press(scene,'ArrowDown')
  press(scene,'c')
  assert.equal(scene.view,'category')
  assert.equal(scene.menuIndex,1)
  assert.deepEqual(store.state,{...before,animation:true,textSpeed:'slow'})
  const loaded=new GameStore(storage)
  assert.equal(loaded.load(),true)
  assert.equal(loaded.state.animation,true)
  assert.equal(loaded.state.textSpeed,'slow')
  press(scene,'c')
  assert.equal(store.inspectionCategoryForActive(),'diplomacy')
  assert.equal(scene.view,'target')
})

test('settings save failure rolls back values and preserves the draft',()=>{
  const {scene,store,fail}=fixture(),before=structuredClone(store.state)
  press(scene,'z')
  press(scene,'ArrowDown')
  fail()
  press(scene,'c')
  assert.equal(scene.view,'presentation-settings')
  assert.equal(scene.presentationDraft.animation,true)
  assert.ok(scene.presentationError)
  assert.deepEqual(store.state,before)
  assert.throws(()=>store.setPresentationSettings({animation:true,textSpeed:'invalid'}),RangeError)
})

test('strategic message reveal obeys selected speed and existing dismissal',()=>{
  const {scene,store}=fixture()
  const text='一二三四五六七八九十'.repeat(8)
  for(const [speed,length] of [['slow',4],['normal',8],['fast',16]]){
    store.setPresentationSettings({animation:true,textSpeed:speed})
    scene.view='message'
    scene.message=text
    press(scene,null,250)
    assert.equal(scene.visibleMessage(),text.slice(0,length))
    press(scene,'c')
    assert.equal(scene.view,'map')
  }
})
