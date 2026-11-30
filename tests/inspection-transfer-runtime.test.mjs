import test from 'node:test'
import assert from 'node:assert/strict'
import { GameStore } from '../src/game/store.js'
import { StrategyScene } from '../src/scenes/strategy.js'
import { buildCanonicalRuntimeMap } from '../src/game/canonical-map-profile.js'
import { stationedOfficerListForCity } from '../src/game/officer-roster.js'
import { cityTroopBreakdown } from '../src/game/city-troop-breakdown.js'
import { queueMarch } from '../src/game/march.js'
import { cityWorldPoint } from '../src/game/world.js'
import { newInspectionTransferDraft, transitionInspectionTransferDraft, commitInspectionTransfer } from '../src/game/inspection-transfer-draft.js'
import { completeCanonicalMapEvidence } from './fixtures/canonical-map-evidence.mjs'
import { canonical189TestScenarioFactory, completeCanonicalScenarioEvidence } from './fixtures/canonical-scenario-state.mjs'

class Storage{
  raw=null
  fail=false
  getItem(){return this.raw}
  setItem(_key,value){if(this.fail)throw Error('storage failure');this.raw=value}
}
function setup(){
  const storage=new Storage()
  const mapProfile=buildCanonicalRuntimeMap(completeCanonicalMapEvidence())
  const scenarioEvidence=completeCanonicalScenarioEvidence()
  scenarioEvidence.ownership=scenarioEvidence.ownership.map(row=>({...row,
    factionId:['代縣','晉陽'].includes(row.city)?'liu':row.factionId==='liu'?'neutral':row.factionId}))
  scenarioEvidence.cityStates=scenarioEvidence.cityStates.map(row=>row.city==='代縣'?{...row,troops:0}:row)
  const options={mapProfile,scenarioStartStateFactory:canonical189TestScenarioFactory({scenarioEvidence})}
  const store=new GameStore(storage,options)
  store.newGame({humanFactions:['liu']})
  store.lockInspectionCategory('domestic')
  const source=mapProfile.cities.find(c=>c.canonicalName==='代縣').id
  const target=mapProfile.cities.find(c=>c.canonicalName==='晉陽').id
  return {store,source,target,storage,options}
}
function review(f){
  const d=newInspectionTransferDraft(f.store,f.source)
  const selected=Object.freeze({...d,officerIndex:d.candidates.findIndex(row=>row.name==='關羽')})
  const next=transitionInspectionTransferDraft(f.store,selected,'C').draft
  assert.equal(next.phase,'destination')
  const chosen=Object.freeze({...next,destinationIndex:next.destinations.findIndex(row=>row.id===f.target)})
  const result=transitionInspectionTransferDraft(f.store,chosen,'C').draft
  assert.equal(result.phase,'review')
  return result
}
test('canonical zero-soldier inspection transfer moves one real row without changing resources or calendar',()=>{
  const f=setup(),{store,source,target}=f,draft=review(f)
  const before=structuredClone(store.state),person=store.state.cities[source].officers.find(row=>row.name==='關羽')
  assert.equal(transitionInspectionTransferDraft(store,draft,'C').status,'ready-to-commit')
  assert.deepEqual(store.state,before)
  const result=commitInspectionTransfer(store,draft)
  assert.equal(result.effectApplied,true)
  assert.deepEqual(store.state.cities[source],{...before.cities[source],officers:before.cities[source].officers.filter(row=>row.name!=='關羽'),officerCount:1})
  assert.deepEqual(store.state.cities[target],{...before.cities[target],officers:[...before.cities[target].officers,person],officerCount:before.cities[target].officerCount+1,knownZeroTroopOfficers:['關羽']})
  assert.equal(store.state.cities[target].officers.at(-1),person)
  assert.equal(store.state.month,before.month)
  assert.deepEqual(stationedOfficerListForCity(store,source).rows.map(row=>row.name),['張飛'])
  assert.ok(stationedOfficerListForCity(store,target).rows.some(row=>row.name==='關羽'))
  const settled=structuredClone(store.state)
  assert.throws(()=>commitInspectionTransfer(store,draft))
  assert.deepEqual(store.state,settled)
  const loaded=new GameStore(f.storage,f.options)
  assert.equal(loaded.load(),true)
  assert.deepEqual(loaded.state.cities,store.state.cities)
})
test('canonical transfer fails closed on unsafe or stale conditions',()=>{
  for(const kind of ['troops','deployed','remaining-deployed','assignment','duplicate','ruler','foreign','category','conflict','provenance']){
    const f=setup(),{store,source,target}=f,draft=review(f)
    const city=store.state.cities[source],destination=store.state.cities[target]
    if(kind==='troops')city.troops=1
    if(kind==='deployed'||kind==='remaining-deployed')store.state.armies=[{faction:'liu',officerNames:[kind==='deployed'?'關羽':'張飛']}]
    if(kind==='assignment')city.domesticPlans={develop:{owner:'liu',officerName:'關羽'}}
    if(kind==='duplicate'){destination.officers=[{name:'關羽',role:'officer'}];destination.officerCount=1}
    if(kind==='ruler')city.officers=city.officers.map(row=>row.name==='關羽'?{...row,role:'ruler'}:row)
    if(kind==='foreign')destination.owner='cao'
    if(kind==='category')store.state.inspectionCategories.liu='military'
    if(kind==='conflict')store.pendingConflict={kind:'field'}
    if(kind==='provenance')store.state.scenarioEconomyStatus='unverified'
    const before=structuredClone(store.state),raw=f.storage.raw
    assert.throws(()=>commitInspectionTransfer(store,draft),undefined,kind)
    assert.deepEqual(store.state,before,kind)
    assert.equal(f.storage.raw,raw,kind)
  }
})
test('production transfer scene preserves reviewed draft on save failure, then commits on retry',()=>{
  const f=setup(),{store,source}=f
  const scene=Object.create(StrategyScene.prototype)
  Object.assign(scene,{app:{store,audio:{confirm(){},move(){},cancel(){},alert(){}}},view:'transfer-draft',
    targetCity:source,transferDraft:review(f),message:'',messageReturnView:'commands'})
  const before=structuredClone(store.state),cities=store.state.cities,raw=f.storage.raw,draft=scene.transferDraft
  f.storage.fail=true
  scene.updateTransferDraft('C')
  assert.equal(scene.view,'message')
  assert.match(scene.message,/storage failure/)
  assert.equal(scene.transferDraft,draft)
  assert.deepEqual(store.state,before)
  assert.equal(store.state.cities,cities)
  assert.equal(f.storage.raw,raw)
  scene.updateMessage('C')
  assert.equal(scene.view,'transfer-draft')
  f.storage.fail=false
  scene.updateTransferDraft('C')
  assert.match(scene.message,/已調動/)
  assert.equal(scene.transferDraft,null)
  assert.equal(store.state.cities[source].officerCount,1)
  assert.equal(store.state.cities[f.target].officerCount,1)
})

test('a proven zero-soldier officer can transfer again from a positive city without guessing other allocations',()=>{
  const f=setup(),{store,source,target}=f
  // Give the receiving city a second stationed officer so the return
  // command can preserve its garrison. Its personal balance stays unknown.
  Object.assign(store.state.cities[target],{officers:[{name:'測試武將',role:'officer'}],officerCount:1})
  const initial=structuredClone(store.state.cities)
  commitInspectionTransfer(store,review(f))
  const projected=cityTroopBreakdown(store,target)
  assert.equal(projected.status,'partial-known-zero')
  assert.equal(projected.officers.find(r=>r.name==='關羽').troops,0)
  assert.equal(projected.officers.find(r=>r.name==='測試武將').troops,null)
  const loaded=new GameStore(f.storage,f.options)
  assert.equal(loaded.load(),true)
  assert.equal(cityTroopBreakdown(loaded,target).status,'partial-known-zero')
  const back=newInspectionTransferDraft(loaded,target)
  const draft={...back,phase:'review',officerIndex:back.candidates.findIndex(r=>r.name==='關羽'),
    destinationIndex:back.destinations.findIndex(r=>r.id===source)}
  commitInspectionTransfer(loaded,draft)
  for(const id of [source,target])assert.equal(loaded.state.cities[id].troops,initial[id].troops)
  assert.equal(cityTroopBreakdown(loaded,target).officers[0].troops,null)
  assert.equal(cityTroopBreakdown(loaded,source).assigned,0)
})

test('march dispatch invalidates persisted allocation and restores it on failed save',()=>{
  const f=setup(),{store,target}=f
  Object.assign(store.state.cities[target],{officers:[{name:'測試武將',role:'officer'}],officerCount:1})
  commitInspectionTransfer(store,review(f))
  store.finishCurrentTurn()
  const start=cityWorldPoint(store.mapProfile.cityById[target])
  const order={from:target,route:[start,{x:start.x+1,y:start.y}],troops:100,food:10,gold:0,officerNames:['關羽']}
  const city=store.state.cities[target],before=structuredClone(store.state),raw=f.storage.raw
  f.storage.fail=true
  assert.throws(()=>queueMarch(store,order),/storage failure/)
  assert.deepEqual(store.state,before)
  assert.deepEqual(city.knownZeroTroopOfficers,['關羽'])
  assert.equal(f.storage.raw,raw)
  f.storage.fail=false
  queueMarch(store,order)
  assert.equal(Object.hasOwn(city,'knownZeroTroopOfficers'),false)
  assert.equal(cityTroopBreakdown(store,target).assigned,null)
})

function allocatedSetup(){
  const f=setup()
  Object.assign(f.store.state.cities[f.source],{troops:300,officerTroopAllocations:[
    {name:'關羽',troops:123},{name:'張飛',troops:77}]})
  return f
}
test('assigned soldiers accompany a reviewed officer while both city reserves remain unchanged',()=>{
  const f=allocatedSetup(),{store,source,target}=f
  const before=structuredClone(store.state.cities),draft=review(f)
  assert.equal(draft.reviewedTroops,123)
  const result=commitInspectionTransfer(store,draft)
  assert.equal(result.transferredTroops,123)
  assert.equal(store.state.cities[source].troops,177)
  assert.equal(store.state.cities[target].troops,before[target].troops+123)
  assert.equal(cityTroopBreakdown(store,source).unassigned,100)
  assert.equal(cityTroopBreakdown(store,target).unassigned,before[target].troops)
  assert.deepEqual(cityTroopBreakdown(store,source).officers,[{name:'張飛',troops:77}])
  assert.deepEqual(cityTroopBreakdown(store,target).officers,[{name:'關羽',troops:123}])
  for(const id of [source,target])for(const key of ['gold','food'])assert.equal(store.state.cities[id][key],before[id][key])
  const loaded=new GameStore(f.storage,f.options)
  assert.equal(loaded.load(),true)
  assert.deepEqual(loaded.state.cities,store.state.cities)
})
test('positive transfer rejects stale soldier counts, unknown destination splits, active armies and overflow',()=>{
  for(const kind of ['stale','unknown','active','overflow']){
    const f=allocatedSetup(),draft=review(f),{store,source,target}=f
    if(kind==='stale')store.state.cities[source].officerTroopAllocations[0].troops=124
    if(kind==='unknown')Object.assign(store.state.cities[target],{officers:[{name:'測試武將',role:'officer'}],officerCount:1})
    if(kind==='active')store.state.armies=[{from:target,faction:'liu',officerNames:[]}]
    if(kind==='overflow')store.state.cities[target].troops=Number.MAX_SAFE_INTEGER
    const before=structuredClone(store.state),raw=f.storage.raw
    assert.throws(()=>commitInspectionTransfer(store,draft),undefined,kind)
    assert.deepEqual(store.state,before)
    assert.equal(f.storage.raw,raw)
  }
})
test('positive transfer rolls back on storage failure and zero transfer preserves explicit balances',()=>{
  const f=allocatedSetup(),{store,source,target}=f,draft=review(f)
  const before=structuredClone(store.state),cities=store.state.cities,raw=f.storage.raw
  f.storage.fail=true
  assert.throws(()=>commitInspectionTransfer(store,draft),/storage failure/)
  assert.deepEqual(store.state,before)
  assert.equal(store.state.cities,cities)
  assert.equal(f.storage.raw,raw)
  f.storage.fail=false
  commitInspectionTransfer(store,draft)
  assert.throws(()=>commitInspectionTransfer(store,draft))
  const z=allocatedSetup()
  z.store.state.cities[z.source].officerTroopAllocations[0].troops=0
  commitInspectionTransfer(z.store,review(z))
  assert.equal(cityTroopBreakdown(z.store,z.source).officers[0].troops,77)
  assert.equal(cityTroopBreakdown(z.store,z.target).officers[0].troops,0)
})
