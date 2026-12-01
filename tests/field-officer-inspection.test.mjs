import test from 'node:test'
import assert from 'node:assert/strict'
import { battleOfficerInspectionRows } from '../src/game/battle-officer-inspection.js'
import { FieldBattleScene } from '../src/scenes/field-battle.js'

function fixture(){
  const conflict={kind:'field',from:'home',attacker:'cao',defender:'liu',attackerArmyId:'a',defenderArmyId:'b',
    attackerTroops:200,defenderTroops:90,attackerOfficers:['曹操','曹仁'],defenderOfficers:['關羽'],
    runtime:{phase:'battle',speed:'normal'}}
  const a={id:'a',from:'home',faction:'cao',status:'engaged',troops:200,officerCount:2,
    officerNames:['曹操','曹仁'],marchAssignedTroops:[{name:'曹操',troops:120},{name:'曹仁',troops:80}],
    starving:false,lastTurnStarvingDays:0,starvingDaysTotal:0}
  const b={id:'b',from:'enemy',faction:'liu',status:'engaged',troops:90,officerCount:1,
    officerNames:['關羽'],marchAssignedTroops:90,starving:false,lastTurnStarvingDays:0,starvingDaysTotal:0}
  const home={owner:'cao',troops:300,officerCount:3,officers:[
    {name:'曹操',role:'ruler',morale:0},{name:'曹仁',role:'officer',morale:42},{name:'夏侯惇',role:'officer'}],
    officerTroopAllocations:[{name:'曹操',troops:0},{name:'曹仁',troops:0},{name:'夏侯惇',troops:50}]}
  const enemy={owner:'liu',troops:150,officerCount:2,officers:[
    {name:'關羽',role:'officer',morale:65},{name:'張飛',role:'officer'}],
    officerTroopAllocations:[{name:'關羽',troops:0},{name:'張飛',troops:20}]}
  const store={pendingConflict:conflict,mapProfile:{canonical:true,cityById:{home:{},enemy:{}}},
    state:{scenarioYear:189,scenarioOwnershipStatus:'source-backed-189',scenarioEconomyStatus:'source-backed-189',
      scenarioOfficerPlacementStatus:'source-backed-189',cities:{home,enemy},armies:[a,b]}}
  return {store,conflict,a,b,home,enemy}
}
const values=(f)=>battleOfficerInspectionRows(f.conflict,f.store).map(row=>[row.side,row.status.name,row.status.troops,row.status.morale])

test('field inspection projects both deployed sides without conflating origins or changing state',()=>{
  const f=fixture(),before=structuredClone(f.store)
  assert.deepEqual(values(f),[['attacker','曹操',120,0],['attacker','曹仁',80,42],['defender','關羽',90,65]])
  assert.deepEqual(f.store,before)
  assert.ok(battleOfficerInspectionRows(f.conflict,f.store).every(row=>row.status.attack===null))
})
test('field inspection keeps unknown and ambiguous personal values unknown',()=>{
  for(const kind of ['wrong-owner','wrong-status','duplicate-id','duplicate-person','stale-conflict','unverified','same-id']){
    const f=fixture()
    if(kind==='wrong-owner')f.enemy.owner='cao'
    if(kind==='wrong-status')f.b.status='waiting'
    if(kind==='duplicate-id')f.store.state.armies.push({...f.b,officerNames:[]})
    if(kind==='duplicate-person')f.home.officers.push({name:'關羽',role:'officer'})
    if(kind==='stale-conflict')f.store.pendingConflict={...f.conflict}
    if(kind==='unverified')f.store.state.scenarioEconomyStatus='unverified'
    if(kind==='same-id')f.conflict.defenderArmyId='a'
    assert.deepEqual(values(f).at(-1).slice(2),[null,null],kind)
  }
  for(const kind of ['casualty','starvation','invalid-ledger','snapshot-mismatch']){
    const f=fixture()
    if(kind==='casualty')f.b.troops=f.conflict.defenderTroops=89
    if(kind==='starvation')f.b.starvingDaysTotal=1
    if(kind==='invalid-ledger')delete f.enemy.officerTroopAllocations
    if(kind==='snapshot-mismatch')f.conflict.defenderTroops=89
    assert.deepEqual(values(f).at(-1).slice(2),[null,65],kind)
  }
  const f=fixture()
  assert.deepEqual(battleOfficerInspectionRows(f.conflict).map(row=>row.status.troops),[null,null,null])
})
test('field status C opens read-only roster and detail; B unwinds without issuing orders',()=>{
  const f=fixture(),labels=[]
  let saves=0
  f.store.save=()=>saves++
  const app={store:f.store,audio:{confirm(){},move(){},cancel(){},alert(){}},
    r:{panel(){},text(label){labels.push(label)}}}
  const scene=new FieldBattleScene(app)
  const before=structuredClone({state:f.store.state,conflict:f.conflict})
  const press=key=>scene.update(0,{consume:()=>key})
  press('z');assert.equal(scene.window,'status')
  press('c');assert.equal(scene.window,'officer-roster')
  press('ArrowDown');press('ArrowDown');press('c')
  assert.equal(scene.window,'officer-status')
  scene.drawOfficerInspection()
  assert.ok(labels.includes('兵力　90'))
  assert.ok(labels.includes('士氣　65'))
  press('x');assert.equal(scene.window,'officer-roster')
  press('x');assert.equal(scene.window,'status')
  press('x');assert.equal(scene.window,null)
  assert.equal(saves,0)
  assert.deepEqual({state:f.store.state,conflict:f.conflict},before)
})
