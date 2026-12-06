import test from 'node:test'
import assert from 'node:assert/strict'
import { advanceFieldBattleDayForStore, fieldBattleRationPlan } from '../src/game/field-battle-runtime.js'
import { advanceSiegeDayForStore, siegeAttackerRationPlan, siegeHeadquartersProjection } from '../src/game/siege-runtime.js'

function fixture(kind){
  const army=(id,faction,from,name,status)=>({id,faction,from,status,
    troops:1000,food:22,gold:50,officerCount:1,officerNames:[name],starvingDaysTotal:0})
  const a=army('a','cao','home','A',kind==='field'?'engaged':'besieging')
  const b=army('b','liu','target','B','engaged')
  const conflict={kind,armyId:'a',attacker:'cao',defender:'liu',from:'home',target:'target',
    attackerArmyId:'a',defenderArmyId:'b',attackerTroops:1000,defenderTroops:1000,
    attackerOfficers:['A'],defenderOfficers:['B'],
    runtime:{phase:kind==='field'?'battle':'siege',speed:'normal',day:3,ordersClosed:true}}
  let writes=0
  const store={pendingConflict:conflict,state:{armies:[a,b],cities:{target:{owner:'liu',food:100}}},
    save(){writes++;if(this.fail)throw Error('storage failed')}}
  const advance=()=>kind==='field'?advanceFieldBattleDayForStore(store):advanceSiegeDayForStore(store)
  const plan=()=>kind==='field'?fieldBattleRationPlan(store,conflict):siegeAttackerRationPlan(store,conflict)
  return {store,conflict,a,b,advance,plan,writes:()=>writes}
}

test('both battle day settlements publish once, preserve identity on failure and debit only valid army owners',()=>{
  for(const kind of ['field','siege']){
    const {store,conflict,a,b,advance,writes}=fixture(kind)
    const runtime=conflict.runtime,armies=store.state.armies,city=store.state.cities.target
    store.fail=true
    assert.throws(advance,/storage failed/)
    assert.equal(conflict.runtime,runtime)
    assert.equal(store.state.armies,armies)
    assert.equal(a.food,22)
    assert.equal(b.food,22)
    assert.equal(runtime.day,3)
    store.fail=false
    const result=advance()
    assert.equal(result.day,4)
    assert.equal(writes(),2)
    assert.equal(store.state.armies[0].food,11)
    assert.equal(store.state.armies[1].food,kind==='field'?11:22)
    assert.equal(store.state.cities.target,city)
    assert.equal(city.food,100)
    assert.equal(store.pendingConflict,conflict)
  }
})

test('duplicate army identity and cross-army officer reuse cannot partially debit either field or siege rations',()=>{
  for(const kind of ['field','siege']){
    for(const corrupt of [
      h=>h.store.state.armies.push({...h.a,faction:'sun'}),
      h=>{h.b.officerNames=['A']},
    ]){
      const h=fixture(kind)
      corrupt(h)
      assert.equal(h.plan(),null)
      const before=h.store.state.armies
      const result=h.advance()
      assert.equal(result.day,4)
      assert.equal(kind==='field'?result.rations:result.ration,null)
      assert.equal(h.store.state.armies,before)
      assert.equal(h.a.food,22)
    }
  }
})

test('siege cannot debit against an inherited city or display an ambiguous headquarters owner',()=>{
  const h=fixture('siege')
  h.store.state.cities=Object.create({target:{owner:'liu',food:100}})
  assert.equal(h.plan(),null)
  assert.equal(h.advance().ration,null)
  assert.equal(h.a.food,22)
  h.store.state.armies.push({...h.a,faction:'sun'})
  const view=siegeHeadquartersProjection(h.store,h.conflict)
  assert.equal(view.gold,null)
  assert.equal(view.food,null)
})

test('field command epoch overflow cannot advance or debit; prior runtime remains intact',()=>{
  const h=fixture('field')
  h.conflict.runtime.commandEpoch=Number.MAX_SAFE_INTEGER
  const previous=h.conflict.runtime,armies=h.store.state.armies
  assert.throws(h.advance,/序號已達上限/)
  assert.equal(h.conflict.runtime,previous)
  assert.equal(h.store.state.armies,armies)
  assert.equal(h.a.food,22)
  assert.equal(h.writes(),0)
})
