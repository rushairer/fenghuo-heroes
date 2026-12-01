import test from 'node:test'
import assert from 'node:assert/strict'
import { advanceFieldBattleDayForStore, fieldBattleRationPlan, setFieldBattleOrder } from '../src/game/field-battle-runtime.js'

function fixture(){
  const army=(id,faction,from,name,troops,food)=>({id,faction,from,troops,food,
    status:'engaged',officerNames:[name],officerCount:1,starvingDaysTotal:0})
  const attacker=army('a','cao','x','曹操',250,8)
  const defender=army('b','liu','y','關羽',123,1)
  const other=army('c','sun','z','孫權',100,7)
  const conflict={kind:'field',attacker:'cao',defender:'liu',from:'x',
    attackerArmyId:'a',defenderArmyId:'b',attackerTroops:250,defenderTroops:123,
    attackerOfficers:['曹操'],defenderOfficers:['關羽'],
    runtime:{phase:'battle',day:1,ordersClosed:true}}
  const store={state:{armies:[attacker,defender,other]},pendingConflict:conflict,
    saves:0,save(){this.saves++}}
  return {store,conflict,attacker,defender,other}
}

test('field day charges both actual armies once, tracks shortage without guessing casualties',()=>{
  const {store,conflict,attacker,defender,other}=fixture()
  const result=advanceFieldBattleDayForStore(store)
  assert.equal(result.day,2)
  assert.deepEqual(result.rations,[{side:'attacker',ration:3,consumed:3,starving:false},
    {side:'defender',ration:2,consumed:1,starving:true}])
  assert.equal(store.state.armies[0].food,5)
  assert.equal(store.state.armies[1].food,0)
  assert.equal(store.state.armies[1].starvingDaysTotal,1)
  assert.equal(store.state.armies[1].lastTurnStarvingDays,1)
  assert.equal(store.state.armies[1].troops,123)
  assert.equal(store.state.armies[2],other)
  assert.equal(attacker.food,8)
  assert.equal(defender.food,1)
  assert.equal(store.saves,1)
  assert.throws(()=>advanceFieldBattleDayForStore(store),/先結束/)
  assert.equal(store.saves,1)
  // Recreated from saved state: only an explicitly closed next day may debit.
  store.state=JSON.parse(JSON.stringify(store.state))
  store.pendingConflict=JSON.parse(JSON.stringify(conflict))
  setFieldBattleOrder(store.pendingConflict,{commandId:'end'})
  advanceFieldBattleDayForStore(store)
  assert.equal(store.state.armies[0].food,2)
  assert.equal(store.state.armies[1].starvingDaysTotal,2)
})

test('ambiguous or legacy field participants never cause a one-sided debit',()=>{
  for(const corrupt of [
    s=>delete s.state.armies,
    s=>{s.state.armies[1].food=-1},
    s=>{s.state.armies[1].troops=124},
    s=>{s.state.armies[1].officerCount=2},
    s=>{s.state.armies[1].starvingDaysTotal=Number.MAX_SAFE_INTEGER},
    s=>{s.state.armies[1].status='waiting'},
    s=>{s.state.armies[2].officerNames=['曹操']},
    s=>{s.state.armies.push({...s.state.armies[1]})},
  ]){
    const {store,conflict}=fixture()
    corrupt(store)
    const before=JSON.stringify(store.state)
    assert.equal(fieldBattleRationPlan(store,conflict),null)
    assert.equal(advanceFieldBattleDayForStore(store).rations,null)
    assert.equal(JSON.stringify(store.state),before)
    assert.equal(conflict.runtime.day,2)
  }
})

test('field logistics and day transition roll back on failed storage and retry at day 30 once',()=>{
  const {store,conflict}=fixture()
  conflict.runtime.day=29
  const prior=conflict.runtime,armies=store.state.armies
  store.save=()=>{throw Error('storage failure')}
  assert.throws(()=>advanceFieldBattleDayForStore(store),/storage failure/)
  assert.equal(conflict.runtime,prior)
  assert.equal(store.state.armies,armies)
  store.save=()=>{store.saves++}
  const result=advanceFieldBattleDayForStore(store)
  assert.equal(result.day,30)
  assert.equal(store.state.armies[0].food,5)
  assert.throws(()=>advanceFieldBattleDayForStore(store),/30日段落/)
  assert.equal(store.state.armies[0].food,5)
  assert.equal(store.saves,1)
})
