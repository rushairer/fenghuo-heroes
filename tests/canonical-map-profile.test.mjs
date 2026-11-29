import test from 'node:test'
import assert from 'node:assert/strict'
import { buildCanonicalRuntimeMap, canonicalCityId } from '../src/game/canonical-map-profile.js'
import { cityWorldPoint, WORLD_W, WORLD_H } from '../src/game/world.js'
import { RUNTIME_SCAFFOLD_CITIES } from '../src/game/runtime-map-scaffold.js'
import {
  ZH_ROM_CANONICAL_CITY_SET,
  ZH_ROM_CITY_NAME_VARIANTS,
} from '../src/game/original-data.js'

function completeEvidence(){
  const source={id:'capture-full',kind:'direct-capture',ref:'capture-full.png'}
  return {
    status:'test-fixture-complete',
    sources:[source],
    cityCoordinates:ZH_ROM_CANONICAL_CITY_SET.map((name,index)=>({
      name,
      x:(index*7)%320,
      y:(index*11)%224,
      space:'logical-320x224',
      sourceId:source.id,
      frameRef:`frame#city-${index}`,
      verified:true,
    })),
    villages:[
      {
        x:12,y:14,space:'logical-320x224',
        sourceId:source.id,frameRef:'frame#village-1',verified:true,
      },
    ],
    villageCoverage:{sourceId:source.id,frameRef:'frame#villages',itemCount:1,verified:true},
    ownership189:ZH_ROM_CANONICAL_CITY_SET.map((city,index)=>({
      city,
      factionId:index===0?'liu':'neutral',
      sourceId:source.id,
      frameRef:`frame#owner-${index}`,
      verified:true,
    })),
    routes:[
      {
        from:ZH_ROM_CANONICAL_CITY_SET[0],
        to:ZH_ROM_CANONICAL_CITY_SET[1],
        sourceId:source.id,
        frameRef:'frame#route-1',
        verified:true,
      },
    ],
    routeNetworkCoverage:{sourceId:source.id,frameRef:'frame#routes',itemCount:1,verified:true},
    nameResolutions:ZH_ROM_CITY_NAME_VARIANTS
      .filter((item)=>item.status==='unresolved')
      .map((item,index)=>({
        ram:item.ram,
        numberedGuide:item.numberedGuide,
        chosen:item.ram,
        sourceId:source.id,
        frameRef:`frame#name-${index}`,
        verified:true,
      })),
  }
}

test('canonical runtime builder refuses an incomplete evidence ledger',()=>{
  assert.throws(()=>buildCanonicalRuntimeMap({
    status:'blocked',
    sources:[],
    cityCoordinates:[],
    villages:[],
    ownership189:[],
    routes:[],
    nameResolutions:[],
  }),/migration remains blocked/)
})

test('canonical runtime builder creates stable 40-city IDs only after every gate opens',()=>{
  const profile=buildCanonicalRuntimeMap(completeEvidence())
  assert.equal(profile.canonical,true)
  assert.equal(profile.cities.length,40)
  assert.equal(profile.cities[0].id,'zh-01')
  assert.equal(profile.cities[39].id,'zh-40')
  assert.equal(canonicalCityId(ZH_ROM_CANONICAL_CITY_SET[0]),'zh-01')
  assert.equal('owner' in profile.cities[0],false)
  assert.equal(profile.geometryOnly,true)
  assert.equal(profile.villages.length,1)
})

test('logical evidence coordinates are converted into 640x448 world coordinates',()=>{
  const evidence=completeEvidence()
  evidence.cityCoordinates[1]={...evidence.cityCoordinates[1],x:25,y:40}
  const profile=buildCanonicalRuntimeMap(evidence)
  assert.equal(profile.cities[1].x,50)
  assert.equal(profile.cities[1].y,80)
})

test('canonical routes generate a symmetric runtime neighbor graph',()=>{
  const profile=buildCanonicalRuntimeMap(completeEvidence())
  assert.deepEqual(profile.cities[0].neighbors,['zh-02'])
  assert.deepEqual(profile.cities[1].neighbors,['zh-01'])
})


test('evidence-resolved display names are preserved without changing canonical identity',()=>{
  const evidence=completeEvidence()
  const variant=ZH_ROM_CITY_NAME_VARIANTS.find((item)=>item.status==='unresolved')
  evidence.nameResolutions=evidence.nameResolutions.map((item)=>
    item.ram===variant.ram?{...item,chosen:variant.numberedGuide}:item
  )
  const profile=buildCanonicalRuntimeMap(evidence)
  const city=profile.cities.find((item)=>item.canonicalName===variant.ram)
  assert.equal(city.name,variant.numberedGuide)
  assert.equal(city.canonicalName,variant.ram)
})


test('canonical geometry can be built before 189 ownership is complete',()=>{
  const evidence=completeEvidence()
  evidence.ownership189=[]
  const profile=buildCanonicalRuntimeMap(evidence)
  assert.equal(profile.canonical,true)
  assert.equal(profile.geometryOnly,true)
  assert.equal(profile.cities.length,40)
  assert.equal('owner' in profile.cities[0],false)
})


test('canonical city world positions are not scaled a second time',()=>{
  const evidence=completeEvidence()
  evidence.cityCoordinates[0]={...evidence.cityCoordinates[0],x:310,y:210}
  evidence.cityCoordinates[1]={...evidence.cityCoordinates[1],x:630,y:430,space:'world-640x448'}
  const profile=buildCanonicalRuntimeMap(evidence)
  assert.deepEqual(cityWorldPoint(profile.cities[0]),{x:620,y:420})
  assert.deepEqual(cityWorldPoint(profile.cities[1]),{x:630,y:430})
  for(const city of profile.cities){
    const point=cityWorldPoint(city)
    assert.ok(point.x>=0&&point.x<WORLD_W&&point.y>=0&&point.y<WORLD_H)
  }
  const scaffold=RUNTIME_SCAFFOLD_CITIES[0]
  assert.deepEqual(cityWorldPoint(scaffold),{x:scaffold.x*2,y:scaffold.y*2})
})
