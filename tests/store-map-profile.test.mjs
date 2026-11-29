import test from 'node:test'
import assert from 'node:assert/strict'
import { buildCanonicalRuntimeMap } from '../src/game/canonical-map-profile.js'
import { GameStore } from '../src/game/store.js'
import { completeCanonicalMapEvidence } from './fixtures/canonical-map-evidence.mjs'
import { canonical189TestScenarioFactory, completeCanonicalScenarioEvidence } from './fixtures/canonical-scenario-state.mjs'
import { buildCanonicalScenarioStartState } from '../src/game/scenario-start-state.js'

class MemoryStorage{
  constructor(){this.m=new Map()}
  getItem(k){return this.m.get(k)??null}
  setItem(k,v){this.m.set(k,v)}
  removeItem(k){this.m.delete(k)}
}

test('GameStore can initialize directly against an injected canonical profile',()=>{
  const evidence=completeCanonicalMapEvidence()
  const profile=buildCanonicalRuntimeMap(evidence)
  const store=new GameStore(new MemoryStorage(),{mapProfile:profile,scenarioStartStateFactory:canonical189TestScenarioFactory()})
  store.newGame({scenarioYear:189,humanFactions:['liu']})
  assert.equal(store.state.mapProfileId,'zh-rom-canonical')
  assert.equal(Object.keys(store.state.cities).length,40)
  assert.ok(profile.cityById[store.state.activeCity])
  assert.equal(store.state.cities[store.state.activeCity].owner,'liu')
  assert.equal(store.cityAt(store.state.cursor.x,store.state.cursor.y)?.id,store.state.activeCity)
})

test('canonical-profile saves reload only through a store using the same profile',()=>{
  const evidence=completeCanonicalMapEvidence()
  const profile=buildCanonicalRuntimeMap(evidence)
  const storage=new MemoryStorage()
  const original=new GameStore(storage,{mapProfile:profile,scenarioStartStateFactory:canonical189TestScenarioFactory()})
  original.newGame({scenarioYear:189,humanFactions:['liu']})

  const sameProfile=new GameStore(storage,{mapProfile:profile,scenarioStartStateFactory:canonical189TestScenarioFactory()})
  assert.equal(sameProfile.load(),true)
  assert.equal(sameProfile.state.mapProfileId,'zh-rom-canonical')

  const scaffoldStore=new GameStore(storage)
  assert.equal(scaffoldStore.load(),false)
})


test('GameStore rejects structurally invalid injected map profiles at construction time',()=>{
  assert.throws(
    ()=>new GameStore(new MemoryStorage(),{
      mapProfile:{id:'broken',canonical:false,cities:[],cityById:{},villages:[]},
    }),
    /Invalid runtime map profile/,
  )
})


test('GameStore refuses to start canonical geometry with the default provisional scenario factory',()=>{
  const evidence=completeCanonicalMapEvidence()
  const profile=buildCanonicalRuntimeMap(evidence)
  const store=new GameStore(new MemoryStorage(),{mapProfile:profile})
  assert.throws(
    ()=>store.newGame({scenarioYear:189,humanFactions:['liu']}),
    /evidence is incomplete/,
  )
})

test('new games record scenario-state provenance separately from map profile provenance',()=>{
  const evidence=completeCanonicalMapEvidence()
  const profile=buildCanonicalRuntimeMap(evidence)
  const store=new GameStore(new MemoryStorage(),{
    mapProfile:profile,
    scenarioStartStateFactory:canonical189TestScenarioFactory(),
  })
  store.newGame({scenarioYear:189,humanFactions:['liu']})
  assert.equal(store.state.mapProfileId,'zh-rom-canonical')
  assert.equal(store.state.scenarioStateId,'zh-rom-canonical:189')
  assert.equal(store.state.scenarioOwnershipStatus,'source-backed-189')
  assert.equal(store.state.scenarioEconomyStatus,'source-backed-189')
  assert.equal(store.state.scenarioOfficerPlacementStatus,'source-backed-189')
})

test('synthetic independently verified canonical 200/215 games round-trip through save and load',()=>{
  const profile=buildCanonicalRuntimeMap(completeCanonicalMapEvidence())
  for(const year of [200,215]){
    const storage=new MemoryStorage()
    const factory=({mapProfile,scenarioYear})=>buildCanonicalScenarioStartState({
      mapProfile,scenarioYear,
      scenarioEvidence:completeCanonicalScenarioEvidence({year:scenarioYear}),
    })
    const store=new GameStore(storage,{mapProfile:profile,scenarioStartStateFactory:factory})
    store.newGame({scenarioYear:year,humanFactions:['cao']})
    assert.equal(store.state.scenarioYear,year)
    assert.equal(store.state.scenarioStateId,'zh-rom-canonical:'+year)
    assert.equal(store.state.scenarioOfficerPlacementStatus,'source-backed-'+year)
    assert.ok(store.state.cities['zh-02'].officers.some((row)=>row.name==='曹操'))
    const restored=new GameStore(storage,{mapProfile:profile,scenarioStartStateFactory:factory})
    assert.equal(restored.load(),true)
    assert.equal(restored.state.scenarioYear,year)
    assert.equal(restored.humanFaction,'cao')
  }
})

test('an injected scenario factory cannot accidentally deliver the 189 ledger for year 200',()=>{
  const profile=buildCanonicalRuntimeMap(completeCanonicalMapEvidence())
  const storage=new MemoryStorage()
  const store=new GameStore(storage,{
    mapProfile:profile,
    scenarioStartStateFactory:({mapProfile})=>buildCanonicalScenarioStartState({
      mapProfile,scenarioYear:189,
      scenarioEvidence:completeCanonicalScenarioEvidence({year:189}),
    }),
  })
  assert.throws(()=>store.newGame({scenarioYear:200,humanFactions:['cao']}),/does not match/)
  assert.equal(store.hasGame(),false)
})

test('canonical cursor reaches world-edge markers while scaffold keeps its legacy margin',()=>{
  const evidence=completeCanonicalMapEvidence()
  evidence.cityCoordinates[1]={...evidence.cityCoordinates[1],x:3,y:2,space:'world-640x448'}
  const profile=buildCanonicalRuntimeMap(evidence)
  const store=new GameStore(null,{mapProfile:profile,scenarioStartStateFactory:canonical189TestScenarioFactory()})
  store.newGame({scenarioYear:189,humanFactions:['liu']})
  store.setCursor(0,0)
  assert.deepEqual(store.state.cursor,{x:0,y:0})
  store.setCursor(3,2)
  assert.equal(store.cityAt(3,2)?.id,'zh-02')
  store.setCursor(-1,999)
  assert.deepEqual(store.state.cursor,{x:0,y:448})
  const scaffold=new GameStore(null)
  scaffold.newGame({humanFactions:['liu']})
  scaffold.setCursor(0,0)
  assert.deepEqual(scaffold.state.cursor,{x:8,y:8})
})
