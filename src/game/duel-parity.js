export const DUEL_MODES = Object.freeze([
  Object.freeze({ id:'manual', label:'手動' }),
  Object.freeze({ id:'auto', label:'自動' }),
])

export const DUEL_COMMANDS = Object.freeze(['說得','罵聲','投降','退卻'])

export function cycleDuelMode(index, delta) {
  const count = DUEL_MODES.length
  return (index + delta + count) % count
}

export function autoDuelIntent(elapsedMs, distance) {
  const phase = Math.floor(elapsedMs / 620) % 6
  if (distance > 46) return Object.freeze({ move:1, guard:false, attack:null })
  if (distance < 26) return Object.freeze({ move:-1, guard:phase === 0 || phase === 1, attack:null })
  if (phase === 0) return Object.freeze({ move:0, guard:true, attack:null })
  if (phase === 2) return Object.freeze({ move:0, guard:false, attack:'high' })
  if (phase === 4) return Object.freeze({ move:0, guard:false, attack:'low' })
  return Object.freeze({ move:0, guard:false, attack:'middle' })
}

// Original play material confirms horizontal scrolling, not the arena width
// or camera rule. Keep these preview values isolated from original statistics.
export const DUEL_VIEWPORT = Object.freeze({
  width:320,
  worldWidth:640,
  edgePadding:28,
  evidence:'horizontal-scroll-confirmed; geometry-and-camera-provisional',
})

export function duelCameraX(playerX,enemyX){
  return Math.max(0,Math.min(DUEL_VIEWPORT.worldWidth-DUEL_VIEWPORT.width,
    (playerX+enemyX)/2-DUEL_VIEWPORT.width/2))
}

export function duelStartingPositions(){
  const center=DUEL_VIEWPORT.worldWidth/2
  return Object.freeze({playerX:center-82,enemyX:center+82})
}

// JP manual p.35 describes weapon selection before control-mode selection.
 // The target-edition inventory and weapon effects are not calibrated. Only
 // isolated visual QA receives synthetic category choices, not real equipment.
export const DUEL_QA_WEAPONS=Object.freeze([
  Object.freeze({id:'qa-sword',label:'劍'}),
  Object.freeze({id:'qa-spear',label:'槍'}),
  Object.freeze({id:'qa-blade',label:'大刀'}),
])

export function duelWeaponOptions(conflict){
  return conflict?.qaFixture===true?DUEL_QA_WEAPONS:Object.freeze([])
}

// HK manual pp. 34–35: B plus direction selects attack height; C plus
// direction selects defence height. Matching and enemy cycle below are QA
// rules, not measured original damage or opponent decision formulas.
export function duelDirectionalStance(up,down){
  return up&&!down?'high':down&&!up?'low':'middle'
}
export function duelGuardMatches(guardStance,attackStance){
  return ['high','middle','low'].includes(attackStance)&&guardStance===attackStance
}
export function duelQaEnemyStance(index){
  return ['middle','high','low'][index%3]
}


// HK manual pp.36–37 / JP manual p.36 describe qualitative outcomes.
// The role is the losing/withdrawing officer's verified battle role, not
// inferred from roster order, faction ruler status or a QA fixture.
// This projection never performs a transfer, death, capture or morale write.
export function duelOutcomeProjection(reason,role=null){
  if(role!==null&&role!=='unit-commander'&&role!=='army-commander')return null
  const base={reason,role,applied:false,officerFate:null,unitOutcome:null,armyOutcome:null,
    moraleEffect:null,returnToUnitCombat:false}
  switch(reason){
    case 'enemy-defeated':
    case 'player-defeated':
      return Object.freeze({...base,side:reason==='enemy-defeated'?'defender':'attacker',
        officerFate:'death',unitOutcome:'defeated',armyOutcome:role==='army-commander'?'defeated':null,
        label:'體力耗盡・武將死亡'})
    case 'surrender':
    case 'enemy-surrender':
      return Object.freeze({...base,side:reason==='surrender'?'attacker':'defender',officerFate:'captured',
        armyOutcome:role==='army-commander'?'officers-captured':null,label:'投降・武將成為俘虜'})
    case 'retreat':
    case 'enemy-retreat':
      return Object.freeze({...base,side:reason==='retreat'?'attacker':'defender',unitOutcome:'retreating',
        moraleEffect:'decrease',returnToUnitCombat:true,label:'退卻・返回部隊戰・士氣下降'})
    case 'persuaded':
      // HK describes joining the other side, JP describes capture. Keep
      // the terminal duel reason but do not infer the ownership transaction.
      return Object.freeze({...base,side:'defender',officerFate:'edition-dependent',
        label:'說得成功・歸屬待校準'})
    default:return null
  }
}
