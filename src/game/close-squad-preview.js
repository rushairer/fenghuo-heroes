import { BATTLE_SQUAD_TYPES, normalizeFormationPlan } from './battle-formation.js'

// Explicit isolated command rehearsal, not measured MD geometry or time.
// One actor represents each planned squad; its actual soldier count is unknown.
export const CLOSE_SQUAD_ORDERS=Object.freeze([
  {id:'hold',label:'待機'}, {id:'left',label:'←'}, {id:'right',label:'→'},
  {id:'up',label:'↑'}, {id:'down',label:'↓'}, {id:'approach',label:'向敵將'},
].map(Object.freeze))
const limits={x:20,y:12}
const enemy={x:17,y:6}
const clamp=(value,max)=>Math.max(0,Math.min(max,value))

export function initialCloseSquadPreview(conflict,plan,pair){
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
  return {status:'engineering-preview',actors,enemy:{...enemy,officerName:pair.defenderName},ticks:0,duelContact:null,enemyOrder:'hold'}
}

export function orderCloseSquadPreview(state,actorId,order){
  if(!state||state.duelContact||!CLOSE_SQUAD_ORDERS.some(row=>row.id===order)||
    !state.actors.some(actor=>actor.id===actorId))return state
  return {...state,actors:state.actors.map(actor=>actor.id===actorId?{...actor,order}:actor)}
}

// Optional deterministic opponent behavior for rehearsal only. It is not
// a claim about original enemy AI and never invents defending squad counts.
export function setCloseEnemyOrder(state,order){
  if(!state||state.duelContact||!['hold','approach'].includes(order)||
    (state.enemyOrder??'hold')===order)return state
  return {...state,enemyOrder:order}
}

function approach(position,target){
  const {x,y}=position
  return x!==target.x?{x:x+Math.sign(target.x-x),y}:
    {x,y:y+Math.sign(target.y-y)}
}
const sameCell=(a,b)=>a.x===b.x&&a.y===b.y

export function advanceCloseSquadPreview(state){
  if(!state||state.duelContact)return state
  const actors=state.actors.map(actor=>{
    let {x,y}=actor
    if(actor.order==='left')x--
    if(actor.order==='right')x++
    if(actor.order==='up')y--
    if(actor.order==='down')y++
    if(actor.order==='approach'){
      const next=approach(actor,state.enemy)
      x=next.x;y=next.y
    }
    return {...actor,x:clamp(x,limits.x),y:clamp(y,limits.y)}
  })
  const priorCommander=state.actors.find(actor=>actor.type==='officer')
  const commander=actors.find(actor=>actor.type==='officer')
  // Both moves use the pre-step snapshot, not whichever side updates first.
  const enemy=state.enemyOrder==='approach'&&priorCommander
    ?{...state.enemy,...approach(state.enemy,priorCommander)}:state.enemy
  // An overlap OR exchanged adjacent cells is contact in this discrete
  // rehearsal. The latter prevents simultaneous movement tunneling.
  const exchanged=commander&&priorCommander&&sameCell(commander,state.enemy)&&sameCell(enemy,priorCommander)
  const duelContact=commander&&(sameCell(commander,enemy)||exchanged)
    ?{attackerName:commander.label,defenderName:enemy.officerName}:null
  return {...state,ticks:state.ticks+1,actors,enemy,duelContact}
}
