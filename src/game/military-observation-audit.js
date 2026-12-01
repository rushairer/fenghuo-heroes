// Audit measured Chinese-edition command outcomes, not a numerical game rule.
// No report can activate a settlement formula automatically.
export function auditMilitaryObservations(bundle){
  const isObject=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)
  const str=x=>typeof x==='string'&&x.length>0&&x.trim()===x
  const count=x=>Number.isSafeInteger(x)&&x>=0
  const errors=[],reports=[],groups=new Map(),sourceIds=new Map(),seenFrames=new Set(),seenIds=new Set()
  const fields=['gold','food','cityTroops','officerTroops','morale','civilExperience','militaryExperience','cityTraining']
  if(!isObject(bundle)||bundle.version!==1||!Array.isArray(bundle.sources)||!Array.isArray(bundle.observations)){
    return {ok:false,errors:['invalid-bundle'],observations:[],groups:[],coverage:{training:[],recruitment:[]},formulaReady:false}
  }
  for(const s of bundle.sources){
    if(!isObject(s)||!str(s.id)||!str(s.ref)||s.edition!=='zh-hk'||!['local-video','local-screenshots'].includes(s.kind)||!str(s.buildId)){
      errors.push('invalid-target-source');continue
    }
    if(sourceIds.has(s.id))errors.push('duplicate-source:'+s.id)
    sourceIds.set(s.id,s)
  }
  for(const [index,o] of bundle.observations.entries()){
    const issues=[]
    if(!isObject(o)){reports.push({index,errors:['invalid-record']});continue}
    if(!str(o.id)||seenIds.has(o.id))issues.push('invalid-or-duplicate-id')
    seenIds.add(o.id)
    const source=sourceIds.get(o.sourceId)
    if(!source||o.verified!==true)issues.push('not-verified-target-source')
    if(!str(o.beforeFrame)||!str(o.afterFrame)||o.beforeFrame===o.afterFrame)issues.push('invalid-frame-pair')
    // Reusing a before frame is legitimate when restoring the same starting save.
    // A single after frame cannot be counted as multiple independent executions.
    const frame=JSON.stringify([source?.ref,o.afterFrame])
    if(seenFrames.has(frame))issues.push('duplicate-after-frame')
    seenFrames.add(frame)
    if(!['train','recruit'].includes(o.command))issues.push('invalid-command')
    const c=o.context
    if(!isObject(c)||![189,200,215].includes(c.scenarioYear)||!['easy','normal','hard'].includes(c.difficulty)||
      !Number.isSafeInteger(c.year)||c.year<c.scenarioYear||![1,3,5,7,9,11].includes(c.month)||
      !str(c.city)||!str(c.officer)||!str(c.faction)||!str(c.saveRef))issues.push('invalid-context')
    if(o.command==='train'&&o.requestedTroops!==undefined)issues.push('unexpected-recruit-amount')
    if(o.command==='recruit'&&(!count(o.requestedTroops)||o.requestedTroops===0||o.requestedTroops%100!==0))issues.push('invalid-recruit-amount')
    if(o.completed!==true||o.isolated!==true)issues.push('not-isolated-completed-command')
    for(const phase of ['before','after']){
      const p=o[phase]
      if(!isObject(p)||fields.some(k=>!count(p[k]))||p.officerTroops>p.cityTroops)
        issues.push('invalid-'+phase+'-balances')
    }
    if(issues.length){reports.push({index,id:o.id,errors:issues});continue}
    const delta=Object.fromEntries(fields.map(k=>[k,o.after[k]-o.before[k]]))
    const key=JSON.stringify([source.buildId,o.command,c.scenarioYear,c.difficulty,c.year,c.month,c.city,c.officer,c.faction,c.saveRef,o.requestedTroops??null,...fields.map(k=>o.before[k])])
    const group=groups.get(key)??{command:o.command,officer:c.officer,startingTroops:o.before.officerTroops,requestedTroops:o.requestedTroops??null,ids:[],deltas:[]}
    group.ids.push(o.id);group.deltas.push(delta);groups.set(key,group)
    reports.push({index,id:o.id,errors:[],delta})
  }
  const summaries=[...groups.values()].map(g=>{
    const distinct=new Set(g.deltas.map(d=>JSON.stringify(d))).size
    return {...g,status:distinct>1?'conflicting':g.ids.length>1?'repeated':'single'}
  })
  const ok=errors.length===0&&reports.every(r=>r.errors.length===0)&&summaries.every(g=>g.status!=='conflicting')
  const unique=arr=>[...new Set(arr)].sort((a,b)=>a-b)
  return {ok,errors,observations:reports,groups:summaries,coverage:{
    training:unique(summaries.filter(g=>g.command==='train'&&g.status==='repeated').map(g=>g.startingTroops)),
    recruitment:unique(summaries.filter(g=>g.command==='recruit'&&g.status==='repeated').map(g=>g.requestedTroops))
  },formulaReady:false}
}
