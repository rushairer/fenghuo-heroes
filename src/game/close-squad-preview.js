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
  return {status:'engineering-preview',actors,enemy:{...enemy,officerName:pair.defenderName},ticks:0,duelContact:null}
}

export function orderCloseSquadPreview(state,actorId,order){
  if(!state||state.duelContact||!CLOSE_SQUAD_ORDERS.some(row=>row.id===order)||
    !state.actors.some(actor=>actor.id===actorId))return state
  return {...state,actors:state.actors.map(actor=>actor.id===actorId?{...actor,order}:actor)}
}

export function advanceCloseSquadPreview(state){
  if(!state||state.duelContact)return state
  const actors=state.actors.map(actor=>{
    let {x,y}=actor
    if(actor.order==='left')x--
    if(actor.order==='right')x++
    if(actor.order==='up')y--
    if(actor.order==='down')y++
    if(actor.order==='approach'){
      if(x!==state.enemy.x)x+=Math.sign(state.enemy.x-x)
      else if(y!==state.enemy.y)y+=Math.sign(state.enemy.y-y)
    }
    return {...actor,x:clamp(x,limits.x),y:clamp(y,limits.y)}
  })
  const commander=actors.find(actor=>actor.type==='officer')
  // JP manual p.35: opposing officers touching triggers a duel. Exact
  // overlap on this local grid is provisional, and never applies a result.
  const duelContact=commander&&commander.x===state.enemy.x&&commander.y===state.enemy.y
    ?{attackerName:commander.label,defenderName:state.enemy.officerName}:null
  return {...state,ticks:state.ticks+1,actors,duelContact}
}
