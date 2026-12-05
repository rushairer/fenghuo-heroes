import { ensureMarchState } from './march.js'
import { CLOSE_FORMATION_QA } from './close-battle-formation.js'
import { initialFormationDraft, normalizeFormationPlan } from './battle-formation.js'
import { OBSERVED_BATTLE_SEGMENT_DAYS } from './battle-time-parity.js'
import { initialFieldMoveDraft, transitionFieldMoveDraft } from './field-battle-move.js'
import { officerStatusProjection } from './officer-roster.js'
import {
  BATTLE_VISUAL_QA_STATES,
  INSPECTION_VISUAL_QA_STATES,
  MARCH_VISUAL_QA_STATES,
  qaOwnedCity,
} from './qa-fixtures.js'

// Visual QA runs with throwaway game state. Loading a preview must never
// replace a real player's browser save.
export function storageForVisualQa(qaState,storage){
  return qaState?null:storage
}

export const VISUAL_QA_STATES = Object.freeze([
  'title-splash',
  'title-menu',
  'player-count',
  'setup',
  'strategy-map',
  'city-status',
  'country-overview',
  'full-map',
  'officer-list',
  'officer-status',
  ...INSPECTION_VISUAL_QA_STATES,
  ...MARCH_VISUAL_QA_STATES,
  ...BATTLE_VISUAL_QA_STATES,
  CLOSE_FORMATION_QA,
])

const STRATEGY_QA_STATES=new Set([
  'strategy-map',
  'city-status',
  'country-overview',
  'full-map',
  'officer-list',
  'officer-status',
  ...INSPECTION_VISUAL_QA_STATES,
  ...MARCH_VISUAL_QA_STATES,
])

export function initialSceneForVisualQa(qaState) {
  if(typeof qaState!=='string')return 'title'
  if(qaState===CLOSE_FORMATION_QA)return 'close-battle-qa'
  if(qaState==='player-count')return 'players'
  if(qaState==='setup')return 'setup'
  if(qaState.startsWith('field-battle-'))return 'field-battle'
  if(qaState.startsWith('siege-'))return 'siege'
  if(qaState==='duel-weapon'||qaState==='duel-mode'||qaState==='duel-manual')return 'duel'
  if(STRATEGY_QA_STATES.has(qaState))return 'strategy'
  return 'title'
}

function firstOwnedCityId(app) {
  return qaOwnedCity(app?.store)?.id??null
}

function applyMarchVisualQaState(app,qaState){
  const scene=app?.scene
  const cityId=firstOwnedCityId(app)
  if(!scene||!cityId)return false

  if(qaState==='army-menu'){
    const army=ensureMarchState(app.store).find((item)=>item.qaFixture)||ensureMarchState(app.store)[0]
    if(!army)return false
    scene.stage='march'
    scene.marchArmyId=army.id
    scene.armyMenuIndex=0
    scene.view='army-menu'
    app.store.setCursor(army.x,army.y)
    return true
  }

  if(typeof scene.beginMarchCompose!=='function')return false
  scene.stage='march'
  scene.beginMarchCompose(cityId)

  if(qaState==='march-compose')return true
  if(qaState==='march-officers'){
    scene.officerCursor=0
    scene.view='march-officers'
    return true
  }
  if(qaState==='march-route-prompt'){
    if(typeof scene.beginNewMarchRoute!=='function')return false
    scene.beginNewMarchRoute()
    scene.view='march-route-prompt'
    return true
  }
  return false
}

export function applyVisualQaState(app, qaState) {
  if (!VISUAL_QA_STATES.includes(qaState)) return false
  const scene=app?.scene
  if (!scene) return false
  if(qaState===CLOSE_FORMATION_QA){
    if(typeof scene.resetPreview!=='function')return false
    scene.resetPreview()
    return true
  }

  if (qaState==='title-splash'||qaState==='title-menu') {
    if (!('phase' in scene)) return false
    scene.phase=qaState==='title-menu'?'menu':'splash'
    scene.selection=0
    scene.blink=0
    scene.hasSave=qaState==='title-menu'
    return true
  }

  if (qaState==='player-count') {
    if(!('index' in scene))return false
    scene.index=0
    return true
  }

  if (qaState==='setup') {
    if(!('focus' in scene)||!('scenario' in scene))return false
    scene.focus=0
    scene.scenario=0
    scene.difficulty=0
    scene.animation=0
    scene.speed=1
    scene.rulerCursor=0
    scene.rulers?.clear?.()
    return true
  }

  if(qaState.startsWith('field-battle-')){
    if(!('phase' in scene)||!scene.conflict||!scene.runtime)return false
    const phase=qaState==='field-battle-speed'?'speed':
      qaState.startsWith('field-battle-formation')?'formation':'battle'
    scene.phase=phase
    scene.runtime.phase=phase
    scene.runtime.speed=phase==='speed'?null:'normal'
    scene.speedIndex=0
    scene.message=''
    if(qaState.startsWith('field-battle-formation')){
      const draft=initialFormationDraft(scene.conflict)
      scene.runtime.formationDraft=qaState==='field-battle-formation-review'
        ?{...draft,phase:'review'}:draft
      scene.window=null
    }else if(qaState==='field-battle-duel'){
      const a=scene.conflict.attackerOfficers[0],b=scene.conflict.defenderOfficers[0],c=scene.conflict.defenderOfficers[1]
      if(!a||!b||!c)return false
      scene.runtime.formationPlan=normalizeFormationPlan(scene.conflict,{rows:[{officerName:a,infantry:1,cavalry:0,archers:0}]})
      scene.runtime.tacticalPreview={status:'engineering-preview',units:[
        {side:'attacker',officerName:a,position:{x:80,y:96},target:null},
        {side:'defender',officerName:b,position:{x:88,y:96},target:null},
        {side:'defender',officerName:c,position:{x:112,y:96},target:null},
      ]}
      scene.window=null
      if(!scene.openContactPreview())return false
      for(let i=0;i<3;i++)scene.updateContactPreview('C')
      if(!scene.closeSquads)return false
      scene.updateCloseSquads('LEFT');scene.updateCloseSquads('C')
      for(let i=0;i<15;i++)scene.updateCloseSquads('START')
      return !!scene.closeSquads.duelContact
    }else if(qaState==='field-battle-move'){
      try{
        const draft=initialFieldMoveDraft(scene.conflict)
        scene.runtime.moveDraft=transitionFieldMoveDraft(scene.conflict,draft,'C').draft
        scene.window='move-destination'
      }catch{return false}
    }else{
      scene.runtime.moveDraft=null
      scene.window=null
    }
    return true
  }

  if(qaState.startsWith('siege-')){
    if(!('phase' in scene)||!scene.conflict)return false
    const phase=qaState==='siege-month-boundary'?'siege':qaState.startsWith('siege-formation')?'formation':'speed'
    scene.phase=phase
    scene.speedIndex=0
    scene.message=''
    if(scene.runtime){
      scene.runtime.phase=phase
      if(phase==='formation'){
        const draft=initialFormationDraft(scene.conflict)
        scene.runtime.formationDraft=qaState==='siege-formation-review'
          ?{...draft,phase:'review'}:draft
      }else scene.runtime.formationDraft=null
      if(qaState==='siege-month-boundary'){
        scene.runtime.day=OBSERVED_BATTLE_SEGMENT_DAYS-1
        scene.runtime.carryoverPending=false
        scene.runtime.usedOfficerNames=[]
        scene.runtime.speed='normal'
        scene.orderMenu=false
        scene.inspection=null
      }
    }
    return true
  }

  if(qaState==='duel-weapon'||qaState==='duel-mode'||qaState==='duel-manual'){
    if(!('modeSelect' in scene)||!scene.c)return false
    scene.weaponSelect=qaState==='duel-weapon'
    scene.weaponIndex=0
    scene.selectedWeapon=scene.weaponSelect?null:scene.weaponOptions?.[0]??null
    scene.modeSelect=qaState==='duel-mode'
    scene.modeIndex=0
    scene.autoMode=false
    scene.commandOpen=false
    scene.result=null
    scene.message=''
    scene.php=100
    scene.ehp=100
    return true
  }

  if (!app?.store?.hasGame?.()) return false
  if(INSPECTION_VISUAL_QA_STATES.includes(qaState)){
    const cityId=firstOwnedCityId(app)
    if(!cityId||typeof scene.beginInspectionActionDraft!=='function')return false
    scene.stage='command'
    scene.category=qaState==='inspection-defense'?'military':'domestic'
    scene.targetCity=cityId
    app.store.lockInspectionCategory(scene.category)
    if(qaState==='inspection-transfer'){
      if(typeof scene.beginInspectionTransferDraft!=='function')return false
      scene.beginInspectionTransferDraft()
      return scene.view==='transfer-draft'
    }
    scene.beginInspectionActionDraft(qaState.slice('inspection-'.length))
    return scene.view==='action-draft'
  }
  if(MARCH_VISUAL_QA_STATES.includes(qaState))return applyMarchVisualQaState(app,qaState)
  if (!STRATEGY_QA_STATES.has(qaState)) return false

  if(qaState==='strategy-map'){
    scene.view='map'
    return true
  }

  const cityId=firstOwnedCityId(app)
  if(!cityId)return false

  if(qaState==='city-status'){
    scene.targetCity=cityId
    scene.cityStatusReturnView='map'
    scene.view='city-status'
    return true
  }

  if(qaState==='country-overview'||qaState==='full-map'){
    if(!('infoTab' in scene))return false
    scene.view='info'
    scene.infoReturnView='map'
    scene.infoCommandBrowse=false
    scene.infoTab=qaState==='country-overview'?0:1
    scene.syncCountryOverviewCursorToMap?.()
    return true
  }

  if(qaState==='officer-list'||qaState==='officer-status'){
    if(!('officerListCity' in scene))return false
    scene.officerListCity=cityId
    scene.officerListCursor=0
    scene.officerStatusRow=null
    if(qaState==='officer-list'){
      scene.view='officer-list'
      return true
    }
    const row=scene.officerListProjection?.()?.rows?.[0]
    scene.officerStatusRow=row?officerStatusProjection(row):null
    scene.view='officer-status'
    return true
  }

  return false
}
