import test from 'node:test'
import assert from 'node:assert/strict'
import { advanceSiegeDayForStore, siegeAttackerRationPlan, queueSiegeAttackIntent } from '../src/game/siege-runtime.js'
import { SiegeScene } from '../src/scenes/siege.js'

function fixture(){
  const attacker={id:'a',faction:'cao',from:'x',status:'besieging',troops:250,food:5,gold:9,
    officerNames:['曹操','曹仁'],officerCount:2,starvingDaysTotal:0}
  const other={id:'b',faction:'liu',food:20,officerNames:['關羽']}
  const target={owner:'liu',food:100,gold:20,troops:300,defense:42}
  const conflict={kind:'siege',armyId:'a',attacker:'cao',defender:'liu',from:'x',target:'y',
    attackerTroops:250,defenderTroops:300,defenderDefense:42,attackerOfficers:['曹操','曹仁'],
    runtime:{phase:'siege',day:1}}
  const store={state:{armies:[attacker,other],cities:{y:target}},pendingConflict:conflict,
    saves:0,save(){this.saves++}}
  return {store,conflict,attacker,other,target}
}

test('siege days debit carried attacker provisions, leave city and other army untouched',()=>{
  const {store,conflict,attacker,other,target}=fixture()
  queueSiegeAttackIntent(conflict,'曹操')
  const result=advanceSiegeDayForStore(store)
  assert.equal(result.day,2)
  assert.deepEqual(result.ration,{ration:4,consumed:4,starving:false})
  assert.equal(store.state.armies[0].food,1)
  assert.deepEqual(conflict.runtime.usedOfficerNames,[])
  assert.equal(store.state.armies[1],other)
  assert.equal(store.state.cities.y,target)
  assert.equal(target.food,100)
  assert.equal(attacker.food,5)
  assert.equal(store.saves,1)
  store.state=JSON.parse(JSON.stringify(store.state))
  store.pendingConflict=JSON.parse(JSON.stringify(conflict))
  assert.deepEqual(advanceSiegeDayForStore(store).ration,{ration:4,consumed:1,starving:true})
  assert.equal(store.state.armies[0].food,0)
  assert.equal(store.state.armies[0].starvingDaysTotal,1)
  assert.equal(store.state.armies[0].lastTurnStarvingDays,1)
  assert.equal(store.state.armies[0].troops,250)
  assert.equal(store.state.armies[0].gold,9)
  assert.equal(store.state.cities.y.food,100)
})

test('legacy or inconsistent siege records advance without debiting either side',()=>{
  for(const corrupt of [
    s=>delete s.state.armies,
    s=>delete s.state.cities,
    s=>{s.state.cities.y.owner='cao'},
    s=>{s.state.armies[0].food=-1},
    s=>{s.state.armies[0].troops=249},
    s=>{s.state.armies[0].officerCount=1},
    s=>{s.state.armies[0].starvingDaysTotal=Number.MAX_SAFE_INTEGER;s.state.armies[0].food=0},
    s=>{s.state.armies[0].status='waiting'},
    s=>{s.state.armies[0].from='z'},
    s=>{s.state.armies[1].officerNames=['曹操']},
    s=>{s.state.armies.push({...s.state.armies[0]})},
    s=>{s.pendingConflict.attackerOfficers=['曹操','曹操']},
  ]){
    const {store,conflict}=fixture()
    corrupt(store)
    const before=JSON.stringify(store.state)
    assert.equal(siegeAttackerRationPlan(store,conflict),null)
    assert.equal(advanceSiegeDayForStore(store).ration,null)
    assert.equal(JSON.stringify(store.state),before)
    assert.equal(conflict.runtime.day,2)
  }
})

test('siege logistics roll back with the day, reject stale conflicts and stop at day 30',()=>{
  const {store,conflict}=fixture()
  conflict.runtime.day=29
  queueSiegeAttackIntent(conflict,'曹操')
  const before=conflict.runtime,armies=store.state.armies
  assert.throws(()=>advanceSiegeDayForStore(store,{...conflict}),/已變更/)
  store.save=()=>{throw Error('storage failure')}
  assert.throws(()=>advanceSiegeDayForStore(store),/storage failure/)
  assert.equal(conflict.runtime,before)
  assert.equal(store.state.armies,armies)
  store.save=()=>{store.saves++}
  const result=advanceSiegeDayForStore(store)
  assert.equal(result.day,30)
  assert.equal(result.carryoverPending,true)
  assert.equal(store.state.armies[0].food,1)
  assert.throws(()=>advanceSiegeDayForStore(store),/30日工程段落/)
  assert.equal(store.state.armies[0].food,1)
  assert.equal(store.saves,1)
})

test('production siege end-day menu saves exactly once and exposes the attacker debit',()=>{
  const {store,conflict}=fixture()
  const scene=new SiegeScene({store,audio:{confirm(){},alert(){},cancel(){},move(){}}})
  scene.orderMenu=true
  scene.orderIndex=2
  scene.updateOrders('C')
  assert.equal(scene.runtime.day,2)
  assert.equal(conflict.runtime.day,2)
  assert.equal(store.state.armies[0].food,1)
  assert.equal(store.saves,1)
  assert.equal(scene.orderMenu,false)
  assert.match(scene.message,/攻方米-4/)
  assert.match(scene.message,/守方兵糧未校準/)
})
