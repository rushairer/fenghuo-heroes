import { openingOfficerListForCity } from './officer-roster.js'
import { cityTroopBreakdown, stationedOfficerTroops, withoutKnownZeroTroops } from './city-troop-breakdown.js'

// The Chinese original exposes 調動. The draft remains read-only; a narrow
// canonical zero-garrison settlement is an explicit engineering projection.
// Original timing, costs and individual soldier allocation remain uncalibrated.
function availableOfficerRows(store,sourceId){
  const source=store.state.cities[sourceId]
  const deployed=new Set((store.state.armies??[])
    .filter((army)=>army.faction===source.owner)
    .flatMap((army)=>army.officerNames??[]))
  const projection=openingOfficerListForCity(store,sourceId)
  return {
    cityAssignmentVerified:projection.cityAssignmentVerified,
    rows:projection.rows.filter((row)=>!deployed.has(row.name)),
  }
}

export function newInspectionTransferDraft(store,sourceId){
  if(!store?.state||store.mode!=='inspection')throw new Error('只有視察月才能準備調動。')
  const source=store.state.cities[sourceId]
  if(!source||source.owner!==store.humanFaction)throw new Error('只能從本國城池調動武將。')
  const destinations=store.mapProfile.cities
    .filter((city)=>city.id!==sourceId&&store.state.cities[city.id]?.owner===store.humanFaction)
    .map((city)=>Object.freeze({id:city.id,name:city.name}))
  if(!destinations.length)throw new Error('目前沒有另一座本國城市可供調動。')
  const candidates=availableOfficerRows(store,sourceId)
  if(!candidates.rows.length)throw new Error('目前沒有可調動的駐城武將。')
  return Object.freeze({
    sourceId,
    phase:'officer',
    officerIndex:0,
    destinationIndex:0,
    candidates:Object.freeze(candidates.rows.map((row)=>Object.freeze({
      name:row.name,role:row.role,
    }))),
    destinations:Object.freeze(destinations),
    cityAssignmentVerified:candidates.cityAssignmentVerified,
  })
}

export function inspectionTransferDraftStatus(store,draft){
  if(!draft||!store?.state)return Object.freeze({ok:false,reason:'調動準備資料不存在。'})
  if(store.mode!=='inspection')return Object.freeze({ok:false,reason:'只有視察月才能準備調動。'})
  const from=store.state.cities[draft.sourceId]
  if(!from||from.owner!==store.humanFaction){
    return Object.freeze({ok:false,reason:'調動出發城已不是本國城市。'})
  }
  const candidate=draft.candidates?.[draft.officerIndex]
  const live=availableOfficerRows(store,draft.sourceId)
  if(!candidate||!live.rows.some((row)=>row.name===candidate.name)){
    return Object.freeze({ok:false,reason:'武將已不可從此城調動。'})
  }
  const isEligibleDestination=(destination)=>destination&&destination.id!==draft.sourceId&&
    store.state.cities[destination.id]?.owner===store.humanFaction
  // The officer step does not commit a destination. Do not let a stale
  // default selection prevent access to another still-eligible city.
  const destinationValid=draft.phase==='officer'
    ?draft.destinations?.some(isEligibleDestination)
    :isEligibleDestination(draft.destinations?.[draft.destinationIndex])
  if(!destinationValid){
    return Object.freeze({ok:false,reason:'調動目的地必須是另一座本國城市。'})
  }
  return Object.freeze({ok:true,reason:''})
}

export function transitionInspectionTransferDraft(store,draft,button){
  if(!draft||!['officer','destination','review'].includes(draft.phase)){
    throw new Error('調動準備階段無效。')
  }
  if(button==='B'){
    if(draft.phase==='officer')return Object.freeze({status:'cancelled',draft})
    return Object.freeze({status:'updated',draft:Object.freeze({
      ...draft,phase:draft.phase==='review'?'destination':'officer',
    })})
  }
  const selection=draft.phase==='officer'?'officerIndex':
    draft.phase==='destination'?'destinationIndex':null
  const rows=draft.phase==='officer'?draft.candidates:draft.destinations
  if(selection&&(button==='UP'||button==='DOWN')){
    const delta=button==='UP'?-1:1
    return Object.freeze({status:'updated',draft:Object.freeze({
      ...draft,[selection]:(draft[selection]+delta+rows.length)%rows.length,
    })})
  }
  if(button!=='C')return Object.freeze({status:'ignored',draft})
  const check=inspectionTransferDraftStatus(store,draft)
  if(!check.ok)return Object.freeze({status:'invalid',reason:check.reason,draft})
  if(draft.phase==='officer'){
    const eligible=(destination)=>destination&&destination.id!==draft.sourceId&&
      store.state.cities[destination.id]?.owner===store.humanFaction
    const destinationIndex=eligible(draft.destinations[draft.destinationIndex])
      ?draft.destinationIndex:draft.destinations.findIndex(eligible)
    return Object.freeze({
      status:'updated',draft:Object.freeze({...draft,phase:'destination',destinationIndex}),
    })
  }
  if(draft.phase==='destination')return Object.freeze({
    status:'updated',draft:Object.freeze({...draft,phase:'review',
      reviewedTroops:stationedOfficerTroops(store,draft.sourceId,draft.candidates[draft.officerIndex].name)}),
  })
  const settlement=canonicalInspectionTransferStatus(store,draft)
  if(settlement===null)return Object.freeze({status:'preview-only',draft})
  if(!settlement.ok)return Object.freeze({status:'invalid',reason:settlement.reason,draft})
  return Object.freeze({status:'ready-to-commit',draft})
}

export function inspectionTransferDraftSummary(draft){
  const officer=draft?.candidates?.[draft.officerIndex]
  const destination=draft?.destinations?.[draft.destinationIndex]
  if(!officer||!destination)throw new Error('調動命令缺少武將或目的地。')
  return Object.freeze({
    commandId:'transfer',
    sourceId:draft.sourceId,
    destinationId:destination.id,
    destinationName:destination.name,
    officerName:officer.name,
    evidence:draft.cityAssignmentVerified?'source-backed-city-officers':'provisional-faction-roster',
    effectApplied:false,
  })
}


// Null denotes an unsupported scenario, not permission to move a faction
// roster entry. A known personal balance is required; positive transfers
// additionally require complete stationary accounting at both cities. HK manual
// pp.16–19 describes city troops as assigned plus unassigned soldiers.
export function canonicalInspectionTransferStatus(store,draft){
  const state=store?.state
  if(!store?.mapProfile?.canonical||!state||
    !['scenarioOwnershipStatus','scenarioEconomyStatus','scenarioOfficerPlacementStatus']
      .every(key=>String(state[key]??'').startsWith('source-backed-')))return null
  const fail=reason=>Object.freeze({ok:false,reason})
  if(!draft||draft.phase!=='review')return fail('請先完成調動核對。')
  if(store.pendingConflict||store.mode!=='inspection'||store.inspectionCategoryForActive()!=='domestic'){
    return fail('只有內政視察月且無戰鬥時才能調動。')
  }
  const check=inspectionTransferDraftStatus(store,draft)
  if(!check.ok)return check
  const sourceId=draft.sourceId,destinationId=draft.destinations[draft.destinationIndex].id
  if(!Object.hasOwn(store.mapProfile.cityById,sourceId)||
    !Object.hasOwn(store.mapProfile.cityById,destinationId))return fail('調動城市資料無效。')
  const source=state.cities[sourceId],target=state.cities[destinationId]
  const name=draft.candidates[draft.officerIndex].name
  const validRoster=city=>Array.isArray(city.officers)&&city.officerCount===city.officers.length&&
    city.officers.every(row=>typeof row?.name==='string'&&row.name.trim()===row.name&&row.name.length>0&&
      ['officer','ruler'].includes(row.role))&&
    new Set(city.officers.map(row=>row.name)).size===city.officers.length
  if(!validRoster(source)||!validRoster(target))return fail('駐城武將資料無效。')
  const person=source.officers.find(row=>row.name===name&&row.role==='officer')
  if(!person||openingOfficerListForCity(store,sourceId).rows.some(row=>row.name===name&&row.role==='君主')){
    return fail('暫只支援非君主武將調動。')
  }
  const sourceSplit=cityTroopBreakdown(store,sourceId),targetSplit=cityTroopBreakdown(store,destinationId)
  const troops=sourceSplit.officers.find(row=>row.name===name)?.troops
  if(!Number.isSafeInteger(troops)||troops<0)return fail('武將個別兵力未確認，暫不能調動。')
  if((troops>0||Object.hasOwn(draft,'reviewedTroops'))&&draft.reviewedTroops!==troops)
    return fail('武將兵力已變更，請返回重新核對。')
  const complete=(city,split,id)=>split.unassigned!==null&&split.officers.length===city.officers.length&&
    !(state.armies??[]).some(army=>army?.from===id||
      army?.officerNames?.some?.(n=>city.officers.some(row=>row.name===String(n).trim())))
  const sourceComplete=complete(source,sourceSplit,sourceId)
  const targetComplete=complete(target,targetSplit,destinationId)
  if((source.officerTroopAllocations&&!sourceComplete)||(target.officerTroopAllocations&&!targetComplete))
    return fail('既有兵力帳目未能安全保留。')
  if(!Number.isSafeInteger(target.troops)||target.troops<0)return fail('目的城兵力資料無效。')
  if(troops>0&&(!sourceComplete||!targetComplete||source.troops<troops||
    !Number.isSafeInteger(target.troops+troops)))return fail('兩城兵力帳目須完整且不超出有效範圍。')
  const allRows=Object.values(state.cities).flatMap(city=>Array.isArray(city.officers)?city.officers:[])
  if(allRows.filter(row=>(typeof row==='string'?row:row?.name)===name).length!==1){
    return fail('武將歸屬不唯一。')
  }
  const deployed=new Set((state.armies??[]).flatMap(army=>Array.isArray(army.officerNames)?army.officerNames:[]))
  if(deployed.has(name))return fail('武將已出陣。')
  if(!source.officers.some(row=>row!==person&&!deployed.has(row.name))){
    return fail('須保留至少一名駐城武將。')
  }
  if(Object.values(state.cities).some(city=>city.owner===store.humanFaction&&
    Object.values(city.domesticPlans??{}).some(plan=>plan?.owner===store.humanFaction&&plan.officerName===name))){
    return fail('請先解除武將的每月委任。')
  }
  return Object.freeze({ok:true,reason:'',troops})
}

export function commitInspectionTransfer(store,draft){
  const check=canonicalInspectionTransferStatus(store,draft)
  if(!check?.ok)throw new Error(check?.reason??'此劇情的調動仍為預覽。')
  const state=store.state,summary=inspectionTransferDraftSummary(draft)
  const source=state.cities[summary.sourceId],target=state.cities[summary.destinationId]
  const person=source.officers.find(row=>row.name===summary.officerName)
  const remaining=source.officers.filter(row=>row!==person)
  const arrived=[...target.officers,person]
  const previousCities=state.cities,previousLog=Array.isArray(state.log)?[...state.log]:state.log
  // Transfer only the known personal balance. Preserve complete explicit
  // allocations on either side, or the existing partial zero projection.
  // No original timing, fee, soldier capacity or reserve rule is inferred.
  const troops=check.troops
  const sourceSplit=cityTroopBreakdown(store,summary.sourceId)
  const targetSplit=cityTroopBreakdown(store,summary.destinationId)
  const zeros=id=>cityTroopBreakdown(store,id).officers.filter(row=>row.troops===0).map(row=>row.name)
  const sourceZeros=zeros(summary.sourceId).filter(name=>name!==person.name)
  const targetZeros=[...zeros(summary.destinationId),person.name]
  const withZeros=(city,id,names)=>{
    const next=withoutKnownZeroTroops(city)
    const active=(state.armies??[]).some(army=>army?.from===id||
      army?.officerNames?.some?.(name=>city.officers.some(row=>row.name===name)))
    if(Number.isSafeInteger(city.troops)&&city.troops>0&&!active&&names.length)
      next.knownZeroTroopOfficers=names
    return next
  }
  const nextSource=withZeros({...source,troops:source.troops-troops,officers:remaining,officerCount:remaining.length},summary.sourceId,sourceZeros)
  const nextTarget=withZeros({...target,troops:target.troops+troops,officers:arrived,officerCount:arrived.length},summary.destinationId,targetZeros)
  const explicit=(city,rows)=>{
    delete city.knownZeroTroopOfficers
    city.officerTroopAllocations=rows.map(row=>({...row}))
  }
  if(troops>0||source.officerTroopAllocations)explicit(nextSource,sourceSplit.officers.filter(row=>row.name!==person.name))
  if(troops>0||target.officerTroopAllocations)explicit(nextTarget,[...targetSplit.officers,{name:person.name,troops}])
  try{
    state.cities={...previousCities,[summary.sourceId]:nextSource,[summary.destinationId]:nextTarget}
    store.addLog(summary.officerName+' 調動至 '+summary.destinationName+(troops>0?'，所屬兵 '+troops:'')+'（暫定結算）。')
    store.save()
  }catch(error){
    state.cities=previousCities
    state.log=previousLog
    throw error
  }
  return Object.freeze({...summary,effectApplied:true,transferredTroops:troops,effectEvidence:troops>0?'provisional-assigned-soldier-relocation':'provisional-zero-soldier-officer-relocation'})
}
