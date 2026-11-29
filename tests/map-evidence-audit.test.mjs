import test from 'node:test'
import assert from 'node:assert/strict'
import { auditCanonicalEvidenceBundle } from '../src/game/map-evidence-audit.js'
import { buildCanonicalRuntimeMap } from '../src/game/canonical-map-profile.js'
import { createCanonicalEvidenceTemplate } from '../src/game/map-evidence-template.js'
import { completeCanonicalMapEvidence } from './fixtures/canonical-map-evidence.mjs'

test('empty capture template reports all canonical map blockers without inventing data',()=>{
  const audit=auditCanonicalEvidenceBundle(createCanonicalEvidenceTemplate())
  assert.equal(audit.ready,false)
  assert.equal(audit.geometryReady,false)
  assert.equal(audit.sourceLedgerValid,true)
  assert.equal(audit.missingCityCoordinates.length,40)
  assert.equal(audit.invalidCityCoordinates.length,0)
  assert.ok(audit.blockers.includes('city-coordinates-incomplete'))
  assert.ok(audit.blockers.includes('route-network-unverified'))
  assert.ok(audit.blockers.includes('village-coverage-unverified'))
})

test('complete source-backed fixture produces an empty blocker list',()=>{
  const audit=auditCanonicalEvidenceBundle(completeCanonicalMapEvidence())
  assert.equal(audit.ready,true)
  assert.equal(audit.geometryReady,true)
  assert.equal(audit.sourceLedgerValid,true)
  assert.deepEqual(audit.blockers,[])
  assert.equal(audit.missingCityCoordinates.length,0)
  assert.equal(audit.verified.cityCoordinates,40)
})

test('invalid entered coordinate is reported with its original slot index',()=>{
  const bundle=createCanonicalEvidenceTemplate()
  bundle.sources=[{id:'capture-1',kind:'direct-capture',ref:'frame.png'}]
  bundle.cityCoordinates[0]={
    ...bundle.cityCoordinates[0],
    x:999,y:20,
    sourceId:'capture-1',
    frameRef:'capture-1#city-1',
    verified:true,
  }
  const audit=auditCanonicalEvidenceBundle(bundle)
  assert.equal(audit.invalidCityCoordinates.length,1)
  const entered=audit.invalidCityCoordinates.find((item)=>item.index===0)
  assert.ok(entered.errors.includes('coordinate-out-of-range'))
})


test('duplicate source IDs block canonical map geometry readiness',()=>{
  const bundle=completeCanonicalMapEvidence()
  bundle.sources.push({...bundle.sources[0],ref:'duplicate-source.png'})
  const audit=auditCanonicalEvidenceBundle(bundle)
  assert.equal(audit.sourceLedgerValid,false)
  assert.equal(audit.geometryReady,false)
  assert.equal(audit.ready,false)
  assert.deepEqual(audit.duplicateSourceIds,['capture-full'])
  assert.ok(audit.blockers.includes('duplicate-source-ids'))
})


test('legacy ownership records remain visible as compatibility diagnostics but never block geometry readiness',()=>{
  const bundle=completeCanonicalMapEvidence()
  bundle.ownership189=[]
  const audit=auditCanonicalEvidenceBundle(bundle)
  assert.equal(audit.geometryReady,true)
  assert.equal(audit.ready,true)
  assert.equal(audit.legacyOwnership189.evidenceCount,0)
  assert.equal(audit.legacyOwnership189.missingCities.length,40)
  assert.match(audit.legacyOwnership189.note,/scenario ownership comes from scenario evidence/)
})

test('distinct cities collapsing onto one integer world point block migration',()=>{
  const bundle=completeCanonicalMapEvidence()
  bundle.cityCoordinates[1]={...bundle.cityCoordinates[1],x:0.4,y:0.4,space:'world-640x448'}
  const audit=auditCanonicalEvidenceBundle(bundle)
  assert.equal(audit.verified.cityCoordinates,40)
  assert.equal(audit.geometryReady,false)
  assert.deepEqual(audit.duplicateProjectedCityKeys,['0:0'])
  assert.ok(audit.blockers.includes('duplicate-projected-city-points'))
})

test('mixed-space village duplicates cannot certify coverage',()=>{
  const bundle=completeCanonicalMapEvidence()
  bundle.villages.push({...bundle.villages[0],x:24,y:28,space:'world-640x448',frameRef:'frame#same-village'})
  bundle.villageCoverage.itemCount=2
  const audit=auditCanonicalEvidenceBundle(bundle)
  assert.equal(audit.geometryReady,false)
  assert.deepEqual(audit.duplicateVillageKeys,['24:28'])
  assert.ok(audit.blockers.includes('duplicate-villages'))
})

test('fractional evidence that rounds beyond the world canvas cannot activate',()=>{
  const bundle=completeCanonicalMapEvidence()
  bundle.cityCoordinates[0]={...bundle.cityCoordinates[0],x:319.9,y:223.9}
  const audit=auditCanonicalEvidenceBundle(bundle)
  assert.equal(audit.geometryReady,false)
  assert.ok(audit.invalidCityCoordinates[0].errors.includes('projected-coordinate-out-of-range'))
  const villages=completeCanonicalMapEvidence()
  villages.villages[0]={...villages.villages[0],x:639.9,y:447.9,space:'world-640x448'}
  assert.equal(auditCanonicalEvidenceBundle(villages).coverage.villages,false)
})

test('distinct adjacent integer world points remain independently admissible',()=>{
  const bundle=completeCanonicalMapEvidence()
  bundle.cityCoordinates[1]={...bundle.cityCoordinates[1],x:0.6,y:0,space:'world-640x448'}
  const audit=auditCanonicalEvidenceBundle(bundle)
  assert.equal(audit.geometryReady,true)
  assert.deepEqual(audit.duplicateProjectedCityKeys,[])
})


test('city and village projecting to the same endpoint cannot activate',()=>{
  const bundle=completeCanonicalMapEvidence()
  bundle.villages[0]={...bundle.villages[0],x:0.4,y:0.4,space:'world-640x448'}
  const audit=auditCanonicalEvidenceBundle(bundle)
  assert.equal(audit.verified.cityCoordinates,40)
  assert.equal(audit.verified.villages,1)
  assert.equal(audit.coverage.villages,false)
  assert.equal(audit.geometryReady,false)
  assert.deepEqual(audit.overlappingCityVillageKeys,['0:0'])
  assert.ok(audit.blockers.includes('overlapping-city-village-points'))
  assert.throws(()=>buildCanonicalRuntimeMap(bundle),/geometry evidence is incomplete/)
})

test('adjacent city and village endpoints remain independently reachable',()=>{
  const bundle=completeCanonicalMapEvidence()
  bundle.villages[0]={...bundle.villages[0],x:0.6,y:0,space:'world-640x448'}
  const audit=auditCanonicalEvidenceBundle(bundle)
  assert.equal(audit.geometryReady,true)
  assert.deepEqual(audit.overlappingCityVillageKeys,[])
  const profile=buildCanonicalRuntimeMap(bundle)
  assert.deepEqual([profile.cities[0].x,profile.cities[0].y],[0,0])
  assert.deepEqual([profile.villages[0].x,profile.villages[0].y],[1,0])
})

test('unverified overlapping village is not promoted to a verified conflict',()=>{
  const bundle=completeCanonicalMapEvidence()
  bundle.villages.push({...bundle.villages[0],x:0,y:0,verified:false})
  const audit=auditCanonicalEvidenceBundle(bundle)
  assert.deepEqual(audit.overlappingCityVillageKeys,[])
  assert.equal(audit.geometryReady,true)
})
