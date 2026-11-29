import {
  ZH_ROM_CANONICAL_CITY_SET,
  normalizeZhRomCityName,
} from './original-data.js'

import { WORLD_SCALE, WORLD_W, WORLD_H } from './world.js'

export const MAP_COORDINATE_SPACES=Object.freeze({
  logical:Object.freeze({id:'logical-320x224',width:320,height:224}),
  world:Object.freeze({id:'world-640x448',width:640,height:448}),
})

// Share the integer projection between evidence admission and runtime construction.
export function mapEvidenceWorldPoint(record){
  if(record.space===MAP_COORDINATE_SPACES.world.id){
    return Object.freeze({x:Math.round(record.x),y:Math.round(record.y)})
  }
  if(record.space===MAP_COORDINATE_SPACES.logical.id){
    return Object.freeze({x:Math.round(record.x*WORLD_SCALE),y:Math.round(record.y*WORLD_SCALE)})
  }
  throw new Error(`Unsupported canonical coordinate space: ${record.space}`)
}

function projectedPointInRange(record){
  const point=mapEvidenceWorldPoint(record)
  return point.x>=0&&point.x<WORLD_W&&point.y>=0&&point.y<WORLD_H
}

function projectedKey(record){
  const {x,y}=mapEvidenceWorldPoint(record)
  return `${x}:${y}`
}

export function mapEvidenceSourceValid(source){
  return Boolean(
    source&&
    typeof source.id==='string'&&source.id.trim()&&
    typeof source.kind==='string'&&source.kind.trim()&&
    typeof source.ref==='string'&&source.ref.trim()
  )
}

export function validateCityCoordinateRecord(record,{sources=[]}={}){
  const errors=[]
  const canonical=new Set(ZH_ROM_CANONICAL_CITY_SET)
  const normalized=normalizeZhRomCityName(record?.name)
  const sourceIds=new Set(sources.filter(mapEvidenceSourceValid).map((source)=>source.id))
  const space=Object.values(MAP_COORDINATE_SPACES).find((item)=>item.id===record?.space)

  if(!canonical.has(normalized))errors.push('unknown-city')
  if(!Number.isFinite(record?.x)||!Number.isFinite(record?.y))errors.push('invalid-coordinate')
  if(!space)errors.push('unknown-coordinate-space')
  if(space&&Number.isFinite(record?.x)&&Number.isFinite(record?.y)){
    if(record.x<0||record.x>=space.width||record.y<0||record.y>=space.height)errors.push('coordinate-out-of-range')
    else if(!projectedPointInRange(record))errors.push('projected-coordinate-out-of-range')
  }
  if(typeof record?.sourceId!=='string'||!sourceIds.has(record.sourceId))errors.push('missing-source')
  if(record?.verified!==true)errors.push('not-verified')
  if(typeof record?.frameRef!=='string'||!record.frameRef.trim())errors.push('missing-frame-ref')

  return Object.freeze({
    ok:errors.length===0,
    normalizedName:normalized,
    errors:Object.freeze(errors),
  })
}

function pointRecordInRange(record){
  const space=Object.values(MAP_COORDINATE_SPACES).find((item)=>item.id===record?.space)
  return Boolean(
    space&&
    Number.isFinite(record?.x)&&
    Number.isFinite(record?.y)&&
    record.x>=0&&record.x<space.width&&
    record.y>=0&&record.y<space.height&&
    projectedPointInRange(record)
  )
}

function sourceBackedVerification(record,sources){
  return Boolean(
    record?.verified===true&&
    typeof record?.sourceId==='string'&&
    typeof record?.frameRef==='string'&&record.frameRef.trim()&&
    sources.some((source)=>source.id===record.sourceId&&mapEvidenceSourceValid(source))
  )
}

export function validateCanonicalMapEvidence(evidence={}){
  const sources=Array.isArray(evidence.sources)?evidence.sources:[]
  const cityCoordinates=Array.isArray(evidence.cityCoordinates)?evidence.cityCoordinates:[]
  const villages=Array.isArray(evidence.villages)?evidence.villages:[]
  const ownership189=Array.isArray(evidence.ownership189)?evidence.ownership189:[]
  const nameResolutions=Array.isArray(evidence.nameResolutions)?evidence.nameResolutions:[]
  const routes=Array.isArray(evidence.routes)?evidence.routes:[]

  const invalidSources=sources.filter((source)=>!mapEvidenceSourceValid(source))
  const validSourceIds=sources.filter(mapEvidenceSourceValid).map((source)=>source.id)
  const duplicateSourceIds=[...new Set(validSourceIds)]
    .filter((id)=>validSourceIds.filter((candidate)=>candidate===id).length>1)
  const coordinateReports=cityCoordinates.map((record)=>validateCityCoordinateRecord(record,{sources}))
  const validCoordinates=cityCoordinates.filter((_,index)=>coordinateReports[index].ok)
  const uniqueCoordinateNames=new Set(validCoordinates.map((record)=>normalizeZhRomCityName(record.name)))

  const duplicateCoordinateNames=[...uniqueCoordinateNames].filter((name)=>
    validCoordinates.filter((record)=>normalizeZhRomCityName(record.name)===name).length>1
  )

  const canonical=new Set(ZH_ROM_CANONICAL_CITY_SET)
  const verifiedVillages=villages.filter((record)=>
    sourceBackedVerification(record,sources)&&pointRecordInRange(record)
  )

  const verifiedOwnership=ownership189.filter((record)=>
    sourceBackedVerification(record,sources)&&
    canonical.has(normalizeZhRomCityName(record?.city))&&
    typeof record?.factionId==='string'&&record.factionId.trim()
  )

  const verifiedRoutes=routes.filter((record)=>
    sourceBackedVerification(record,sources)&&
    canonical.has(normalizeZhRomCityName(record?.from))&&
    canonical.has(normalizeZhRomCityName(record?.to))&&
    normalizeZhRomCityName(record?.from)!==normalizeZhRomCityName(record?.to)
  )

  const verifiedNameResolutions=nameResolutions.filter((record)=>
    sourceBackedVerification(record,sources)&&
    typeof record?.ram==='string'&&
    typeof record?.numberedGuide==='string'&&
    typeof record?.chosen==='string'&&
    (record.chosen===record.ram||record.chosen===record.numberedGuide)
  )

  // Mixed spaces and fractional observations can collapse to one runtime node.
  const projectedCities=new Map()
  for(const record of validCoordinates){
    const key=projectedKey(record)
    const names=projectedCities.get(key)??new Set()
    names.add(normalizeZhRomCityName(record.name))
    projectedCities.set(key,names)
  }
  const duplicateProjectedCityKeys=[...projectedCities]
    .filter(([,names])=>names.size>1).map(([key])=>key)
  const villageKeys=verifiedVillages.map(projectedKey)
  // Routes store a point, not a landmark type. An overlapping village could
  // otherwise satisfy both a city arrival and a supply-location check.
  const overlappingCityVillageKeys=[...new Set(villageKeys)].filter((key)=>projectedCities.has(key))
  const duplicateVillageKeys=[...new Set(villageKeys)]
    .filter((key)=>villageKeys.filter((item)=>item===key).length>1)
  const duplicateOwnershipCities=[...new Set(verifiedOwnership.map((record)=>normalizeZhRomCityName(record.city)))]
    .filter((name)=>verifiedOwnership.filter((record)=>normalizeZhRomCityName(record.city)===name).length>1)
  const routeKeys=verifiedRoutes.map((record)=>[
    normalizeZhRomCityName(record.from),
    normalizeZhRomCityName(record.to),
  ].sort().join('|'))
  const duplicateRouteKeys=[...new Set(routeKeys)]
    .filter((key)=>routeKeys.filter((item)=>item===key).length>1)
  const nameResolutionKeys=verifiedNameResolutions.map((record)=>`${record.ram}|${record.numberedGuide}`)
  const duplicateNameResolutionKeys=[...new Set(nameResolutionKeys)]
    .filter((key)=>nameResolutionKeys.filter((item)=>item===key).length>1)

  const villageCoverageVerified=Boolean(
    sourceBackedVerification(evidence.villageCoverage,sources)&&
    Number.isInteger(evidence.villageCoverage?.itemCount)&&
    evidence.villageCoverage.itemCount>0&&
    evidence.villageCoverage.itemCount===verifiedVillages.length&&
    duplicateVillageKeys.length===0&&
    overlappingCityVillageKeys.length===0
  )
  const routeNetworkVerified=Boolean(
    sourceBackedVerification(evidence.routeNetworkCoverage,sources)&&
    Number.isInteger(evidence.routeNetworkCoverage?.itemCount)&&
    evidence.routeNetworkCoverage.itemCount>0&&
    evidence.routeNetworkCoverage.itemCount===verifiedRoutes.length&&
    duplicateRouteKeys.length===0
  )

  return Object.freeze({
    sourceCount:sources.length,
    invalidSourceCount:invalidSources.length,
    duplicateSourceIds:Object.freeze(duplicateSourceIds),
    coordinateReports:Object.freeze(coordinateReports),
    verifiedCityCoordinates:Object.freeze([...validCoordinates]),
    validCityCoordinateCount:uniqueCoordinateNames.size,
    duplicateCoordinateNames:Object.freeze(duplicateCoordinateNames),
    duplicateProjectedCityKeys:Object.freeze(duplicateProjectedCityKeys),
    duplicateVillageKeys:Object.freeze(duplicateVillageKeys),
    overlappingCityVillageKeys:Object.freeze(overlappingCityVillageKeys),
    duplicateOwnershipCities:Object.freeze(duplicateOwnershipCities),
    duplicateRouteKeys:Object.freeze(duplicateRouteKeys),
    duplicateNameResolutionKeys:Object.freeze(duplicateNameResolutionKeys),
    villageEvidenceCount:verifiedVillages.length,
    ownership189EvidenceCount:new Set(verifiedOwnership.map((record)=>normalizeZhRomCityName(record.city))).size,
    routeEvidenceCount:verifiedRoutes.length,
    nameResolutionCount:verifiedNameResolutions.length,
    verifiedVillages:Object.freeze([...verifiedVillages]),
    verifiedOwnership:Object.freeze([...verifiedOwnership]),
    verifiedRoutes:Object.freeze([...verifiedRoutes]),
    verifiedNameResolutions:Object.freeze([...verifiedNameResolutions]),
    villageCoverageVerified,
    routeNetworkVerified,
  })
}
