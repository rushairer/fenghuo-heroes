// Shared identity boundary for battle entry, save recovery and safe exit.
// No winner, officer fate, or casualty rule is inferred here.
const identity=value=>typeof value==='string'&&value.length>0&&value.trim()===value

export function uniqueBattleArmy(state,id){
  if(!identity(id)||!Array.isArray(state?.armies))return null
  const matches=state.armies.filter(army=>army?.id===id)
  return matches.length===1&&identity(matches[0].faction)?matches[0]:null
}

export function battleParticipants(state,conflict){
  if(!conflict||!identity(conflict.attacker)||!identity(conflict.defender)||
    conflict.attacker===conflict.defender)return null
  if(conflict.kind==='field'){
    const attacker=uniqueBattleArmy(state,conflict.attackerArmyId)
    const defender=uniqueBattleArmy(state,conflict.defenderArmyId)
    if(!attacker||!defender||attacker===defender||
      attacker.faction!==conflict.attacker||defender.faction!==conflict.defender)return null
    return {attacker,defender}
  }
  if(conflict.kind==='siege'){
    const attacker=uniqueBattleArmy(state,conflict.armyId)
    const target=identity(conflict.target)&&Object.hasOwn(state?.cities??{},conflict.target)
      ?state.cities[conflict.target]:null
    if(!attacker||!target||attacker.faction!==conflict.attacker||target.owner!==conflict.defender)return null
    return {attacker,target}
  }
  return null
}
