import { FIELD_MOVE_GRID as g, validFieldMovePoint } from './field-battle-move.js'

// Isolated logical-canvas preview, not original tactical coordinates or speed.
const status='engineering-preview'
const validName=n=>typeof n==='string'&&n.length>0&&n.trim()===n
const point=p=>({x:p.x,y:p.y})
const slots=(g.maxY-g.minY)/g.step+1
function roster(c){
  const a=c?.attackerOfficers,b=c?.defenderOfficers
  if(c?.kind!=='field'||![a,b].every(ns=>Array.isArray(ns)&&ns.length>0&&ns.length<=slots&&ns.every(validName))||
    new Set([...a,...b]).size!==a.length+b.length)return null
  return [...a.map(officerName=>({side:'attacker',officerName})),...b.map(officerName=>({side:'defender',officerName}))]
}
export function normalizeTacticalPreview(c,p){
  const names=roster(c)
  if(!names||p?.status!==status||!Array.isArray(p.units)||p.units.length!==names.length)return null
  const units=[]
  for(let i=0;i<names.length;i++){
    const row=p.units[i],id=names[i]
    if(!row||row.side!==id.side||row.officerName!==id.officerName||!validFieldMovePoint(row.position)||
      (row.target!==null&&(row.side!=='attacker'||!validFieldMovePoint(row.target))))return null
    units.push({...id,position:point(row.position),target:row.target===null?null:point(row.target)})
  }
  return {status,units}
}
function initial(c){
  const names=roster(c)
  if(!names)return null
  const units=[]
  for(const side of ['attacker','defender']){
    const rows=names.filter(row=>row.side===side)
    const stride=rows.length<=Math.ceil(slots/2)?2:1
    const first=Math.floor((slots-1-(rows.length-1)*stride)/2)
    rows.forEach((row,i)=>units.push({...row,position:{
      x:side==='attacker'?g.startX:g.maxX-(g.startX-g.minX),
      y:g.minY+(first+i*stride)*g.step},target:null}))
  }
  return {status,units}
}
export function orderTacticalMove(c,p,move){
  const next=normalizeTacticalPreview(c,p)??initial(c)
  if(!next||!validFieldMovePoint(move?.target))return next
  const unit=next.units.find(row=>row.side==='attacker'&&row.officerName===move.officerName)
  if(unit)unit.target=point(move.target)
  return next
}
export function holdTacticalPreview(c,p){
  const next=normalizeTacticalPreview(c,p)
  if(next)for(const unit of next.units)if(unit.side==='attacker')unit.target=null
  return next
}
const contact=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))<=g.step
// Preserve both identities even when one attacker contacts several defenders.
export function tacticalPreviewContactPairs(p){
  const units=p?.units
  if(p?.status!==status||!Array.isArray(units)||units.length>slots*2||
    !units.every(u=>u&&['attacker','defender'].includes(u.side)&&validName(u.officerName)&&validFieldMovePoint(u.position))||
    new Set(units.map(u=>u.officerName)).size!==units.length)return []
  const pairs=[]
  for(const a of units){
    if(a.side!=='attacker')continue
    for(const b of units){
      if(b.side==='defender'&&contact(a.position,b.position))
        pairs.push({attackerName:a.officerName,defenderName:b.officerName})
    }
  }
  return pairs
}
export function tacticalPreviewContacts(p){
  return [...new Set(tacticalPreviewContactPairs(p).map(pair=>pair.attackerName))]
}
export function advanceTacticalPreview(c,p){
  const next=normalizeTacticalPreview(c,p)
  if(!next)return null
  const blocked=new Set(tacticalPreviewContacts(next))
  for(const unit of next.units){
    if(unit.side!=='attacker'||!unit.target||blocked.has(unit.officerName))continue
    const p=unit.position,t=unit.target
    if(p.x!==t.x)p.x+=Math.sign(t.x-p.x)*g.step
    else if(p.y!==t.y)p.y+=Math.sign(t.y-p.y)*g.step
  }
  return next
}
