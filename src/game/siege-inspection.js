import { battleOfficerInspectionRows } from './battle-officer-inspection.js'

export function siegeInspectionRows(conflict,store=null){
  return conflict?.kind==='siege'?battleOfficerInspectionRows(conflict,store):Object.freeze([])
}

export function siegeStrengthRows(conflict){
  if(conflict?.kind!=='siege')return Object.freeze([])
  const value=(key)=>Number.isFinite(conflict[key])?conflict[key]:null
  return Object.freeze(['attacker','defender'].map(side=>Object.freeze({
    side,troops:value(side+'Troops'),attack:value(side+'Attack'),morale:value(side+'Morale'),
  })))
}
