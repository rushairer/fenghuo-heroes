import test from 'node:test'
import assert from 'node:assert/strict'
import { GameStore } from '../src/game/store.js'
import { StrategyScene } from '../src/scenes/strategy-full-map.js'
import { inspectionCommandItems } from '../src/game/inspection-command-parity.js'

const key=(scene,k)=>scene.update(0,{consume:()=>k})
function fixture(category='domestic',humanFactions=['liu']){
  let raw=null,writes=0
  const storage={getItem:()=>raw,setItem:(_,value)=>{raw=value;writes++}}
  const store=new GameStore(storage)
  store.newGame({humanFactions})
  store.lockInspectionCategory(category)
  const city=store.mapProfile.cities.find(c=>store.state.cities[c.id].owner===store.humanFaction)
  const scene=new StrategyScene({store,audio:{confirm(){},cancel(){},move(){},alert(){}}})
  const index=inspectionCommandItems(category).findIndex(item=>item.id==='end')
  Object.assign(scene,{stage:'command',view:'commands',category,targetCity:city.id,menuIndex:index})
  return {scene,store,city,index,writes:()=>writes}
}

for(const category of ['domestic','diplomacy','military']){
  test(category+' end command requires affirmative C; cancelling preserves command context',()=>{
    const {scene,store,city,index,writes}=fixture(category,['liu','cao'])
    const before=structuredClone(store.state),count=writes()
    key(scene,'c')
    assert.equal(scene.view,'end-confirm')
    assert.equal(scene.endConfirmIndex,1)
    key(scene,'z')
    key(scene,'Enter')
    assert.equal(scene.view,'end-confirm')
    key(scene,'c')
    assert.equal(scene.view,'commands')
    assert.equal(scene.menuIndex,index)
    assert.equal(scene.targetCity,city.id)
    key(scene,'c')
    key(scene,'ArrowUp')
    key(scene,'x')
    assert.equal(scene.view,'commands')
    assert.deepEqual(store.state,before)
    assert.equal(writes(),count)
    key(scene,'c')
    key(scene,'ArrowUp')
    key(scene,'c')
    assert.equal(store.humanFaction,'cao')
    assert.equal(store.state.month,1)
    assert.equal(scene.view,'map')
  })
}

test('last human affirmative end opens save prompt; B preserves command and C advances once',()=>{
  const {scene,store,city,index,writes}=fixture()
  const before=structuredClone(store.state),count=writes()
  key(scene,'c')
  key(scene,'ArrowUp')
  key(scene,'c')
  assert.equal(scene.view,'save')
  assert.deepEqual(store.state,before)
  assert.equal(writes(),count)
  key(scene,'x')
  assert.equal(scene.view,'commands')
  assert.equal(scene.menuIndex,index)
  assert.equal(scene.targetCity,city.id)
  key(scene,'c')
  key(scene,'ArrowUp')
  key(scene,'c')
  key(scene,'ArrowDown')
  key(scene,'c')
  assert.equal(store.state.month,2)
  assert.equal(scene.view,'map')
})
