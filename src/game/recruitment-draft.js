import { stationedOfficerListForCity } from './officer-roster.js'

// HK manual p.23: recruitment is in hundreds, followed by assigning soldiers
// to officers. The price and active/reserve accounting are not calibrated.
// This upper bound and the input shortcuts are engineering UI limits only.
export const RECRUITMENT_STEP=100
export const RECRUITMENT_DRAFT_MAX=999900

function sourceStatus(store,cityId){
  if(!store?.state||store.mode!=='inspection'||store.inspectionCategoryForActive()!=='military'||store.pendingConflict){
    return {ok:false,reason:'只可在軍備視察月準備徵兵。'}
  }
  const city=store.state.cities?.[cityId]
  if(!Object.hasOwn(store.mapProfile.cityById,cityId)||!city||city.owner!==store.humanFaction){
    return {ok:false,reason:'只能在本國城池準備徵兵。'}
  }
  if(!Number.isSafeInteger(city.gold)||city.gold<=0)return {ok:false,reason:'城內無有效可用金。'}
  return {ok:true}
}

function eligible(store,cityId){
  const roster=stationedOfficerListForCity(store,cityId)
  const deployed=new Set((store.state.armies??[]).filter(a=>a.faction===store.humanFaction).flatMap(a=>a.officerNames??[]))
  return {names:[...new Set(roster.rows.map(row=>row.name).filter(name=>!deployed.has(name)))],verified:roster.cityAssignmentVerified}
}

export function newRecruitmentDraft(store,cityId){
  const status=sourceStatus(store,cityId)
  if(!status.ok)throw Error(status.reason)
  return Object.freeze({cityId,phase:'amount',amount:0,officerName:null,cityAssignmentVerified:false})
}

export function recruitmentDraftStatus(store,draft){
  const source=sourceStatus(store,draft?.cityId)
  if(!source.ok)return source
  if(!['amount','officer'].includes(draft.phase)||!Number.isSafeInteger(draft.amount)||draft.amount<0||draft.amount>RECRUITMENT_DRAFT_MAX||draft.amount%RECRUITMENT_STEP!==0){
    return {ok:false,reason:'徵兵數資料無效。'}
  }
  return {ok:true}
}

export function transitionRecruitmentDraft(store,draft,button){
  const result=(status,next=draft,reason)=>({status,draft:Object.freeze(next),reason})
  if(button==='B')return draft.phase==='officer'
    ?result('updated',{...draft,phase:'amount',officerName:null})
    :result('cancelled')
  const check=recruitmentDraftStatus(store,draft)
  if(!check.ok)return result('invalid',draft,check.reason)
  if(draft.phase==='amount'){
    const delta={LEFT:-100,RIGHT:100,UP:1000,DOWN:-1000}[button]
    if(typeof delta==='number')return result('updated',{...draft,amount:Math.max(0,Math.min(RECRUITMENT_DRAFT_MAX,draft.amount+delta))})
    if(button==='C'){
      if(draft.amount===0)return result('invalid',draft,'請選擇正數徵兵人數。')
      const roster=eligible(store,draft.cityId)
      if(!roster.names.length)return result('invalid',draft,'沒有可選擇的武將。')
      return result('updated',{...draft,phase:'officer',officerName:roster.names[0],cityAssignmentVerified:roster.verified})
    }
  }else{
    const roster=eligible(store,draft.cityId)
    if(button==='UP'||button==='DOWN'){
      if(!roster.names.length)return result('invalid',draft,'沒有可選擇的武將。')
      const i=roster.names.indexOf(draft.officerName)
      const next=i<0?0:(i+(button==='UP'?-1:1)+roster.names.length)%roster.names.length
      return result('updated',{...draft,officerName:roster.names[next],cityAssignmentVerified:roster.verified})
    }
    if(button==='C'){
      if(draft.amount===0||!roster.names.includes(draft.officerName))return result('invalid',draft,'選擇的武將已不可調整。')
      return result('preview-only')
    }
  }
  return result('ignored')
}
