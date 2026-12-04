import { DUEL_MODES, cycleDuelMode } from './duel-parity.js'

// Transient preparation only. The choice never starts the QA duel or settles a campaign.
export function initialDuelPreparationPreview(review){
  return Object.freeze({review,index:0,selected:null,phase:'weapon',modeIndex:0,mode:null,enemyIndex:0,enemySelected:null})
}

export function transitionDuelPreparationPreview(state,review,button){
  if(!review||JSON.stringify(review)!==JSON.stringify(state.review))
    return {status:'stale',state:null}
  const options=review.attacker.weapons??[]
  const enemyOptions=review.defender.weapons??[]
  const next=patch=>({status:'updated',state:Object.freeze({...state,...patch})})
  if(button==='B'){
    if(state.phase==='enemy-weapon')return next({phase:'ready',enemyIndex:Math.max(0,enemyOptions.indexOf(state.enemySelected))})
    if(state.phase==='ready')return next({phase:'mode',mode:null,enemyIndex:0,enemySelected:null})
    if(state.phase==='mode')return next({phase:'weapon',selected:null,mode:null})
    return {status:'cancelled',state:null}
  }
  if(state.phase==='weapon'){
    if(button==='C'){
      if(!options.length)return {status:'blocked',state}
      return next({phase:'mode',selected:options[state.index],modeIndex:0,mode:null})
    }
    if(options.length&&['UP','DOWN'].includes(button))
      return next({index:(state.index+options.length+(button==='UP'?-1:1))%options.length})
  }else if(state.phase==='mode'){
    if(['UP','LEFT','DOWN','RIGHT'].includes(button))
      return next({modeIndex:cycleDuelMode(state.modeIndex,['UP','LEFT'].includes(button)?-1:1)})
    if(button==='C')return next({phase:'ready',mode:DUEL_MODES[state.modeIndex].id})
  }else if(state.phase==='ready'){
    if(button==='A'){
      if(!enemyOptions.length)return {status:'blocked',state}
      return next({phase:'enemy-weapon',enemyIndex:Math.max(0,enemyOptions.indexOf(state.enemySelected))})
    }
    if(button==='C'||button==='START')return {status:'blocked',state}
  }else if(state.phase==='enemy-weapon'){
    if(!enemyOptions.length)return {status:'blocked',state}
    if(['UP','DOWN'].includes(button))return next({enemyIndex:(state.enemyIndex+enemyOptions.length+(button==='UP'?-1:1))%enemyOptions.length})
    if(button==='C')return next({phase:'ready',enemySelected:enemyOptions[state.enemyIndex]})
  }
  return {status:'ignored',state}
}

// No launch is enabled until the original weapon/stamina/effect contract is calibrated.
export function duelPreparationBlockers(review){
  const inventory=review?.defender?.weapons
  return Object.freeze([
    inventory===null||inventory===undefined?'enemy-inventory-unknown':
      inventory.length===0?'enemy-inventory-empty':'enemy-weapon-selection-unverified',
    'weapon-strength-weight-unverified',
    'officer-stamina-unverified',
    'duel-effects-unverified',
  ])
}
