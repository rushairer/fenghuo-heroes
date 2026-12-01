import test from 'node:test'
import assert from 'node:assert/strict'
import { GameStore } from '../src/game/store.js'
import { advanceFieldBattleDayForStore, setFieldBattleOrder } from '../src/game/field-battle-runtime.js'
import { advanceSiegeDayForStore, queueSiegeAttackIntent } from '../src/game/siege-runtime.js'

class Storage{
  raw=null
  fail=false
  getItem(){return this.raw}
  setItem(_key,value){if(this.fail)throw Error('storage failure');this.raw=value}
}
function fixture(kind){
  const storage=new Storage(),store=new GameStore(storage)
  store.newGame({humanFactions:['cao']})
  store.finishCurrentTurn()
  const attacker={id:'a',faction:'cao',from:'xuchang',status:kind==='field'?'engaged':'besieging',
    troops:250,food:80,gold:9,officerNames:['曹操'],officerCount:1,starvingDaysTotal:0}
  const defender={id:'b',faction:'liu',from:'xinye',status:'engaged',
    troops:123,food:40,gold:5,officerNames:['關羽'],officerCount:1,starvingDaysTotal:0}
  store.state.armies=kind==='field'?[attacker,defender]:[attacker]
  const common={kind,attacker:'cao',defender:'liu',from:'xuchang',attackerTroops:250,attackerOfficers:['曹操']}
  if(kind==='siege')store.state.cities.xinye.owner='liu'
  store.pendingConflict=kind==='field'?{...common,attackerArmyId:'a',defenderArmyId:'b',
    defenderTroops:123,defenderOfficers:['關羽'],runtime:{phase:'battle',speed:'normal',day:29,
      order:{commandId:'end'},ordersClosed:true,commandEpoch:28}}:
    {...common,armyId:'a',target:'xinye',defenderTroops:300,defenderDefense:42,
      runtime:{phase:'siege',speed:'normal',day:29,attackOrders:4}}
  if(kind==='field')advanceFieldBattleDayForStore(store)
  else advanceSiegeDayForStore(store)
  return {store,storage}
}
for(const kind of ['field','siege']){
  test(kind+' carryover survives inspection save/reload and resumes without charging provisions twice',()=>{
    const {store,storage}=fixture(kind)
    const balances=structuredClone(store.state.armies),original=store.pendingConflict
    store.suspendBattleSegment()
    assert.equal(store.state.month,3)
    assert.equal(store.pendingConflict,null)
    assert.equal(store.state.suspendedBattle,original)
    assert.deepEqual(store.state.armies,balances)
    const loaded=new GameStore(storage)
    assert.equal(loaded.load(),true)
    assert.equal(loaded.pendingConflict,null)
    assert.deepEqual(loaded.state.armies,balances)
    loaded.finishCurrentTurn()
    assert.equal(loaded.state.month,4)
    assert.equal(loaded.pendingConflict.kind,kind)
    assert.equal(loaded.pendingConflict.battleSegment,2)
    assert.equal(loaded.pendingConflict.runtime.day,1)
    assert.equal(loaded.pendingConflict.runtime.speed,'normal')
    assert.equal(loaded.pendingConflict.runtime.carryoverPending,false)
    assert.equal(Object.hasOwn(loaded.state,'suspendedBattle'),false)
    assert.deepEqual(loaded.state.armies,balances)
    const resumed=new GameStore(storage)
    assert.equal(resumed.load(),true)
    assert.equal(resumed.pendingConflict.battleSegment,2)
    if(kind==='field'){
      setFieldBattleOrder(resumed.pendingConflict,{commandId:'end'})
      advanceFieldBattleDayForStore(resumed)
    }else{
      queueSiegeAttackIntent(resumed.pendingConflict,'曹操')
      advanceSiegeDayForStore(resumed)
    }
    assert.equal(resumed.state.armies[0].food,balances[0].food-3)
  })
  test(kind+' suspension and resumption roll back atomically; corrupt paused save is preserved',()=>{
    const {store,storage}=fixture(kind)
    const before=structuredClone(store.state),conflict=store.pendingConflict,raw=storage.raw
    storage.fail=true
    assert.throws(()=>store.suspendBattleSegment(),/storage failure/)
    assert.deepEqual(store.state,before)
    assert.equal(store.pendingConflict,conflict)
    assert.equal(storage.raw,raw)
    storage.fail=false
    store.suspendBattleSegment()
    const paused=structuredClone(store.state),pausedRaw=storage.raw
    storage.fail=true
    assert.throws(()=>store.finishCurrentTurn(),/storage failure/)
    assert.deepEqual(store.state,paused)
    assert.equal(store.pendingConflict,null)
    assert.equal(storage.raw,pausedRaw)
    storage.fail=false
    const bad=JSON.parse(pausedRaw)
    bad.suspendedBattle.runtime.day=29
    storage.raw=JSON.stringify(bad)
    const invalid=storage.raw
    assert.equal(new GameStore(storage).load(),false)
    assert.equal(storage.raw,invalid)
    storage.raw=pausedRaw
    store.finishCurrentTurn()
    assert.equal(store.pendingConflict.runtime.day,1)
  })
}
test('unsupported multiplayer and premature carryover do not change state',()=>{
  const {store,storage}=fixture('field')
  for(const kind of ['early','multiplayer']){
    const runtime=store.pendingConflict.runtime
    if(kind==='early')runtime.day=29
    else{runtime.day=30;store.state.humanFactions=['cao','liu']}
    const before=structuredClone(store.state),raw=storage.raw
    assert.throws(()=>store.suspendBattleSegment(),/跨月續戰條件/)
    assert.deepEqual(store.state,before)
    assert.equal(storage.raw,raw)
  }
})
