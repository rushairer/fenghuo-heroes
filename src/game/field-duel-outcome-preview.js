import { duelOutcomeProjection } from './duel-parity.js'
import { fieldDuelRolePreview } from './field-battle-runtime.js'
import { normalizeTacticalPreview, tacticalPreviewContactPairs } from './field-tactical-preview.js'

export const FIELD_DUEL_OUTCOME_REASONS=Object.freeze([
  'player-defeated','enemy-defeated','surrender','enemy-surrender','retreat','enemy-retreat','persuaded',
])

// Read-only hypothetical consequences for a current named field contact.
export function fieldDuelOutcomePreview(conflict,pair,reason){
  const runtime=conflict?.runtime
  if(conflict?.kind!=='field'||runtime?.phase!=='battle'||runtime.ordersClosed||
    runtime.carryoverPending||!['normal','fast'].includes(runtime.speed)||
    !pair||!FIELD_DUEL_OUTCOME_REASONS.includes(reason))return null
  const pairs=tacticalPreviewContactPairs(normalizeTacticalPreview(conflict,runtime.tacticalPreview))
  if(!pairs.some(p=>p.attackerName===pair.attackerName&&p.defenderName===pair.defenderName))return null
  const preliminary=duelOutcomeProjection(reason)
  const name=pair[preliminary.side+'Name']
  const role=fieldDuelRolePreview(conflict,preliminary.side,name)
  return Object.freeze({...duelOutcomeProjection(reason,role),officerName:name,
    status:'uncalibrated-preview',applied:false})
}
