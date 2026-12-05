import { BATTLE_SQUAD_TYPES, normalizeFormationPlan } from './battle-formation.js'
import { duelOutcomeProjection } from './duel-parity.js'

// Explicit isolated command rehearsal, not measured MD geometry or time.
// One actor represents each planned squad; its actual soldier count is unknown.
export const CLOSE_SQUAD_ORDERS=Object.freeze([
  {id:'hold',label:'待機'}, {id:'left',label:'←'}, {id:'right',label:'→'},
  {id:'up',label:'↑'}, {id:'down',label:'↓'}, {id:'retreat',label:'退卻'}, {id:'target',label:'指定敵隊'}, {id:'approach',label:'向敵將'},
].map(Object.freeze))
// JP manual p.33 documents delayed retreat and commander exit as the unit
// retreat boundary. One rehearsal step and the lower edge are provisional,
// not original clock or deployment measurements.
export const CLOSE_RETREAT_PREVIEW_DELAY=1
const limits={x:20,y:12}
export function closeRetreatAvailable(state){
  return !!state&&!state.qaDuelTerminal&&!state.duelContact&&!state.retreatComplete&&state.ticks>=CLOSE_RETREAT_PREVIEW_DELAY
}
const enemy={x:17,y:6}
const clamp=(value,max)=>Math.max(0,Math.min(max,value))

// Explicit rehearsal counts only; absence is unknown, not zero defenders.
export function initialCloseSquadPreview(conflict,plan,pair,defenderPlan=null){
  if(!pair||!Array.isArray(conflict?.defenderOfficers)||
    !conflict.defenderOfficers.includes(pair.defenderName))return null
  const row=normalizeFormationPlan(conflict,plan)?.rows.find(r=>r.officerName===pair.attackerName)
  if(!row)return null
  const actors=[{id:'officer',label:row.officerName,type:'officer',x:2,y:6,order:'hold'}]
  for(const type of BATTLE_SQUAD_TYPES){
    for(let i=0;i<row[type.id];i++){
      const index=actors.length-1
      actors.push({id:type.id+'-'+(i+1),label:type.label+' '+(i+1),type:type.id,
        x:4+Math.floor(index/5),y:2+2*(index%5),order:'hold'})
    }
  }
  let enemySquads=null
  if(defenderPlan!==null){
    const defense=normalizeFormationPlan({attackerOfficers:[pair.defenderName]},{rows:[defenderPlan]})?.rows[0]
    if(!defense)return null
    enemySquads=[]
    for(const type of BATTLE_SQUAD_TYPES){
      for(let i=0;i<defense[type.id];i++){
        const index=enemySquads.length
        enemySquads.push({id:'enemy-'+type.id+'-'+(i+1),label:type.label+' '+(i+1),type:type.id,
          x:16-Math.floor(index/5),y:2+2*(index%5)})
      }
    }
  }
  return {status:'engineering-preview',actors,enemy:{...enemy,officerName:pair.defenderName},
    enemySquads,squadContacts:[],ticks:0,duelContact:null,enemyOrder:'hold'}
}

export function closeSquadTargets(state){
  if(!state?.enemy||state.qaDuelTerminal)return []
  return [{...state.enemy,id:'enemy-officer',label:state.enemy.officerName,type:'officer'},...(state.enemySquads??[])]
}

export function orderCloseSquadPreview(state,actorId,order,targetId=null){
  if(!state||state.qaDuelTerminal||state.duelContact||state.duelWithdrawal||state.retreatComplete||!CLOSE_SQUAD_ORDERS.some(row=>row.id===order)||
    !state.actors.some(actor=>actor.id===actorId&&!actor.exited))return state
  if(order==='retreat'&&!closeRetreatAvailable(state))return state
  if(order==='target'&&!closeSquadTargets(state).some(target=>target.id===targetId))return state
  return {...state,actors:state.actors.map(actor=>{
    if(actor.id!==actorId)return actor
    const {targetId:previousTarget,...rest}=actor
    return order==='target'?{...rest,order,targetId}:{...rest,order}
  })}
}

// Optional deterministic opponent behavior for rehearsal only. It is not
// a claim about original enemy AI; only explicitly configured squads move.
export function setCloseEnemyOrder(state,order){
  if(!state||state.qaDuelTerminal||state.duelContact||state.duelWithdrawal||state.retreatComplete||!['hold','approach'].includes(order)||
    (state.enemyOrder??'hold')===order)return state
  return {...state,enemyOrder:order}
}

// Explicit hypothetical withdrawal of either side after a named commander contact.
 // The manual-backed qualitative result returns to retreating unit combat.
 // No duel is simulated here, no morale number is inferred, and the other side
 // holds during this local exit rehearsal (not a claim about original AI).
export function resumeCloseSquadAfterDuelWithdrawal(state,pair,side='attacker',preBattleQa=false){
  if(!state||!pair||!['attacker','defender'].includes(side)||state.qaDuelTerminal||
    state.retreatComplete||state.duelWithdrawal)return state
  const contact=state.duelContact
  // A completed pre-battle QA duel can withdraw before the first local
  // movement step. Ordinary contact and manual retreat keep their delay.
  if(preBattleQa){
    if(state.status!=='engineering-preview'||state.ticks!==0||contact)return state
  }else if(!contact||contact.attackerName!==pair.attackerName||contact.defenderName!==pair.defenderName||
    !closeRetreatAvailable({...state,duelContact:null}))return state
  const commander=state.actors.find(actor=>actor.type==='officer'&&!actor.exited)
  if(!commander||commander.label!==pair.attackerName||
    state.enemy?.officerName!==pair.defenderName)return state
  const outcome=duelOutcomeProjection(side==='attacker'?'retreat':'enemy-retreat')
  return {...state,duelContact:null,duelWithdrawal:outcome,withdrawalDraft:false,
    enemyOrder:'hold',squadContacts:[],actors:state.actors.map(actor=>{
      if(actor.exited)return actor
      const {targetId,...rest}=actor
      return {...rest,order:side==='attacker'?'retreat':'hold'}
    })}
}

function approach(position,target){
  const {x,y}=position
  return x!==target.x?{x:x+Math.sign(target.x-x),y}:
    {x,y:y+Math.sign(target.y-y)}
}
const sameCell=(a,b)=>a.x===b.x&&a.y===b.y
const touches=(a,b,priorA,priorB)=>sameCell(a,b)||
  (sameCell(a,priorB)&&sameCell(b,priorA))

function squadContacts(before,actors,enemy,enemySquads){
  const previousEnemies=[{...before.enemy,id:'enemy-officer',type:'officer'},...(before.enemySquads??[])]
  const enemies=[{...enemy,id:'enemy-officer',type:'officer'},...(enemySquads??[])]
  const contacts=[]
  for(let i=0;i<actors.length;i++){
    for(let j=0;j<enemies.length;j++){
      const a=actors[i],b=enemies[j]
      if(a.exited||(a.type==='officer'&&b.type==='officer'))continue
      if(touches(a,b,before.actors[i],previousEnemies[j]))
        contacts.push({attackerId:a.id,defenderId:b.id})
    }
  }
  return contacts
}

export function advanceCloseSquadPreview(state){
  if(!state||state.qaDuelTerminal||state.duelContact||state.retreatComplete)return state
  const actors=state.actors.map(actor=>{
    if(actor.exited)return actor
    let {x,y}=actor
    if(actor.order==='retreat'){
      if(!state.duelWithdrawal&&!closeRetreatAvailable(state))return actor
      return y>=limits.y?{...actor,exited:true}:{...actor,y:y+1}
    }
    if(actor.order==='left')x--
    if(actor.order==='right')x++
    if(actor.order==='up')y--
    if(actor.order==='down')y++
    if(actor.order==='approach'||actor.order==='target'){
      const target=actor.order==='approach'?state.enemy:closeSquadTargets(state).find(row=>row.id===actor.targetId)
      // Missing explicit target stays still, never silently attacks the commander.
      if(target){const next=approach(actor,target);x=next.x;y=next.y}
    }
    return {...actor,x:clamp(x,limits.x),y:clamp(y,limits.y)}
  })
  const priorCommander=state.actors.find(actor=>actor.type==='officer')
  const commander=actors.find(actor=>actor.type==='officer')
  // Both moves use the pre-step snapshot, not whichever side updates first.
  const opposingWithdrawal=state.duelWithdrawal?.side==='defender'
  const leave=actor=>actor.exited?actor:actor.y>=limits.y?{...actor,exited:true}:{...actor,y:actor.y+1}
  const enemy=opposingWithdrawal?leave(state.enemy):state.enemyOrder==='approach'&&priorCommander
    ?{...state.enemy,...approach(state.enemy,priorCommander)}:state.enemy
  // An overlap OR exchanged adjacent cells is contact in this discrete
  // rehearsal. The latter prevents simultaneous movement tunneling.
  const retreatComplete=opposingWithdrawal?enemy.exited===true:commander?.exited===true
  const exchanged=commander&&priorCommander&&sameCell(commander,state.enemy)&&sameCell(enemy,priorCommander)
  const duelContact=!state.duelWithdrawal&&commander&&!retreatComplete&&(sameCell(commander,enemy)||exchanged)
    ?{attackerName:commander.label,defenderName:enemy.officerName}:null
  const enemySquads=state.enemySquads?.map(squad=>opposingWithdrawal?leave(squad):state.enemyOrder==='approach'&&priorCommander
    ?{...squad,...approach(squad,priorCommander)}:squad)??null
  return {...state,ticks:state.ticks+1,actors,enemy,enemySquads,duelContact,retreatComplete,
    squadContacts:state.duelWithdrawal?[]:squadContacts(state,actors,enemy,enemySquads)}
}

// Local QA terminal state only. Keep every other actor and all troop counts
// unchanged: capture/defeat disposition of the remaining squads is unknown.
// Persuasion stops only the named QA opponent; its ownership stays unresolved.
export function acknowledgeCloseDuelQaTerminal(state,pair,reason,role=null){
  const contact=state?.duelContact
  if(!contact||!pair||state.qaDuelTerminal||state.retreatComplete||state.duelWithdrawal||
    contact.attackerName!==pair.attackerName||contact.defenderName!==pair.defenderName||
    state.qaDuelReason!==reason)return state
  const outcome=duelOutcomeProjection(reason,role)
  if(!outcome||!['death','captured','edition-dependent'].includes(outcome.officerFate))return state
  const commander=state.actors.find(actor=>actor.type==='officer'&&!actor.exited)
  if(!commander||commander.label!==pair.attackerName||state.enemy?.officerName!==pair.defenderName)return state
  const {outcomeReviewIndex,qaDuelReason,...rest}=state
  return {...rest,duelContact:null,squadContacts:[],enemyOrder:'hold',
    qaDuelTerminal:Object.freeze({...outcome,officerName:pair[outcome.side+'Name']}),
    actors:outcome.side==='attacker'?state.actors.map(actor=>actor===commander
      ?{...actor,unavailable:outcome.officerFate}:actor):state.actors,
    enemy:outcome.side==='defender'?{...state.enemy,unavailable:outcome.officerFate}:state.enemy}
}
