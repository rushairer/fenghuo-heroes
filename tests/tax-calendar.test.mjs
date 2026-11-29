import test from 'node:test'
import assert from 'node:assert/strict'
import { taxSettlementForMonth } from '../src/game/tax-parity.js'
import { GameStore } from '../src/game/store.js'

class MemoryStorage{
  raw=null
  fail=false
  getItem(){return this.raw}
  setItem(_key,value){if(this.fail)throw new Error('QuotaExceededError');this.raw=value}
}

test('only April gold and October rice are blocked seasonal milestones',()=>{
  const months=Array.from({length:12},(_,i)=>taxSettlementForMonth(i+1))
  assert.deepEqual(months.filter(Boolean),[
    {month:4,resource:'gold',status:'blocked-unverified-formula',applied:false},
    {month:10,resource:'food',status:'blocked-unverified-formula',applied:false},
  ])
  for(const value of [0,13,4.5,'4',null])assert.equal(taxSettlementForMonth(value),null)
  assert.equal(Object.isFrozen(months[3]),true)
})

test('only last human entering a settlement month reports it without changing city resources',()=>{
  const store=new GameStore(null)
  store.newGame({humanFactions:['cao','liu']})
  store.lockInspectionCategory('domestic')
  store.setTaxRate('xuchang',45)
  const before=structuredClone(store.state.cities)
  const milestones=[]
  for(let i=0;i<24;i++){
    const result=store.finishCurrentTurn()
    if(!result.monthAdvanced)assert.equal(result.taxSettlement,null)
    if(result.taxSettlement){
      assert.equal(result.monthAdvanced,true)
      milestones.push(result.taxSettlement)
    }
  }
  assert.deepEqual(milestones,[taxSettlementForMonth(4),taxSettlementForMonth(10)])
  assert.equal(store.state.month,1)
  assert.equal(store.state.year,190)
  assert.deepEqual(store.state.cities,before)
})

test('failed milestone transition rolls back calendar and log; retry reports once',()=>{
  const storage=new MemoryStorage()
  const store=new GameStore(storage)
  store.newGame({humanFactions:['cao']})
  store.finishCurrentTurn();store.finishCurrentTurn()
  const before=structuredClone(store.state),raw=storage.raw
  storage.fail=true
  assert.throws(()=>store.finishCurrentTurn(),/QuotaExceededError/)
  assert.deepEqual(store.state,before)
  assert.equal(storage.raw,raw)
  storage.fail=false
  assert.deepEqual(store.finishCurrentTurn().taxSettlement,taxSettlementForMonth(4))
  assert.equal(store.state.log.filter(line=>line.includes('4月金收入')).length,1)
  assert.deepEqual(store.state.cities,before.cities)
})

test('loading in April does not replay the milestone',()=>{
  const storage=new MemoryStorage()
  const store=new GameStore(storage)
  store.newGame({humanFactions:['cao']})
  store.finishCurrentTurn();store.finishCurrentTurn();store.finishCurrentTurn()
  const loaded=new GameStore(storage)
  assert.equal(loaded.load(),true)
  assert.equal(loaded.state.log.filter(line=>line.includes('4月金收入')).length,1)
  assert.equal(loaded.finishCurrentTurn().taxSettlement,null)
  assert.equal(loaded.state.month,5)
})
