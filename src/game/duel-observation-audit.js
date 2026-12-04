// Transcription audit only. This does not establish or activate duel rules.
export function auditDuelObservations(bundle){
  const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)
  const str=x=>typeof x==='string'&&x.length>0&&x.trim()===x
  const count=x=>Number.isSafeInteger(x)&&x>=0
  const sides=['attacker','defender']
  const outcomes=['ongoing','attacker-defeated','defender-defeated','persuaded','surrender','retreat','other']
  const actions=['high-attack','middle-attack','low-attack','persuade','taunt','surrender','retreat','auto-interval']
  const guards=['none','high','middle','low']
  const errors=[],observations=[],groups=new Map(),sources=new Map(),ids=new Set(),frames=new Set()
  const invalid=()=>({ok:false,errors:['invalid-bundle'],observations:[],groups:[],formulaReady:false})
  if(!object(bundle)||bundle.version!==1||!Array.isArray(bundle.sources)||!Array.isArray(bundle.observations))return invalid()
  for(const s of bundle.sources){
    if(!object(s)||!str(s.id)||!str(s.ref)||!str(s.buildId)||s.edition!=='zh-hk'||!['local-video','local-screenshots'].includes(s.kind)){
      errors.push('invalid-target-source');continue
    }
    if(sources.has(s.id)){errors.push('duplicate-source:'+s.id);continue}
    sources.set(s.id,s)
  }
  for(const [index,o] of bundle.observations.entries()){
    const issues=[]
    if(!object(o)){observations.push({index,errors:['invalid-record']});continue}
    if(!str(o.id)||ids.has(o.id))issues.push('invalid-or-duplicate-id')
    ids.add(o.id)
    const source=sources.get(o.sourceId)
    if(!source||o.verified!==true)issues.push('not-verified-target-source')
    if(!str(o.beforeFrame)||!str(o.afterFrame)||o.beforeFrame===o.afterFrame)issues.push('invalid-frame-pair')
    const frame=JSON.stringify([source?.ref,o.afterFrame])
    if(frames.has(frame))issues.push('duplicate-after-frame')
    frames.add(frame)
    const c=o.context
    if(!object(c)||!str(c.saveRef)||!['manual','auto'].includes(c.mode)||!['challenge','commander-contact'].includes(c.entry))issues.push('invalid-context')
    if(!actions.includes(o.action)||!sides.includes(o.actor)||!guards.includes(o.opponentGuard)||!count(o.elapsedFrames)||o.elapsedFrames===0)issues.push('invalid-action')
    if(o.action==='auto-interval'&&c?.mode!=='auto')issues.push('auto-mode-required')
    if(o.isolated!==true)issues.push('not-isolated')
    const p=o.participants
    if(!object(p)||!sides.every(side=>object(p[side])&&str(p[side].name)&&str(p[side].weapon)&&count(p[side].strength)&&count(p[side].weight))||p.attacker?.name===p.defender?.name)
      issues.push('invalid-participants')
    for(const phase of ['before','after']){
      const v=o[phase]
      if(!object(v)||!sides.every(side=>count(v[side]?.stamina)))issues.push('invalid-'+phase+'-stamina')
    }
    if(!outcomes.includes(o.outcome))issues.push('invalid-outcome')
    if(issues.length){observations.push({index,id:o.id,errors:issues});continue}
    const delta=Object.fromEntries(sides.map(side=>[side,o.after[side].stamina-o.before[side].stamina]))
    const key=JSON.stringify([source.buildId,c.saveRef,c.mode,c.entry,o.action,o.actor,o.opponentGuard,o.elapsedFrames,
      ...sides.flatMap(side=>[p[side].name,p[side].weapon,p[side].strength,p[side].weight,o.before[side].stamina])])
    const g=groups.get(key)??{mode:c.mode,entry:c.entry,action:o.action,actor:o.actor,opponentGuard:o.opponentGuard,elapsedFrames:o.elapsedFrames,ids:[],results:[]}
    g.ids.push(o.id);g.results.push({delta,outcome:o.outcome});groups.set(key,g)
    observations.push({index,id:o.id,errors:[],delta,outcome:o.outcome})
  }
  const summaries=[...groups.values()].map(g=>({...g,status:new Set(g.results.map(r=>JSON.stringify(r))).size>1?'variable':g.ids.length>1?'repeated':'single'}))
  // Different repeated outcomes may reflect randomness. Never average them into a rule.
  return {ok:errors.length===0&&observations.every(o=>o.errors.length===0),errors,observations,groups:summaries,formulaReady:false}
}
