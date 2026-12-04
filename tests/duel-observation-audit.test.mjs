import test from 'node:test'
import assert from 'node:assert/strict'
import {auditDuelObservations} from '../src/game/duel-observation-audit.js'

const source={id:'s',ref:'local-recording',buildId:'test-build',edition:'zh-hk',kind:'local-video'}
const row={id:'o1',sourceId:'s',verified:true,isolated:true,beforeFrame:'10',afterFrame:'20',
  context:{saveRef:'same-save',mode:'manual',entry:'challenge'},action:'high-attack',
  actor:'attacker',opponentGuard:'high',elapsedFrames:10,
  participants:{attacker:{name:'A',weapon:'X',strength:2,weight:3},defender:{name:'B',weapon:'Y',strength:4,weight:5}},
  before:{attacker:{stamina:70},defender:{stamina:60}},after:{attacker:{stamina:70},defender:{stamina:58}},outcome:'ongoing'}
const bundle=(observations,sources=[source])=>({version:1,sources,observations})
test('duel audit reports signed stamina changes and repeat variation without authorizing a formula',()=>{
  const r=auditDuelObservations(bundle([row,{...row,id:'o2',afterFrame:'30'},{...row,id:'o3',afterFrame:'40',after:{attacker:{stamina:69},defender:{stamina:57}}}]))
  assert.equal(r.ok,true)
  assert.deepEqual(r.observations[0].delta,{attacker:0,defender:-2})
  assert.equal(r.groups.length,1)
  assert.equal(r.groups[0].status,'variable')
  assert.equal(r.formulaReady,false)
  assert.equal(auditDuelObservations(bundle([row,{...row,id:'o2',afterFrame:'30'}])).groups[0].status,'repeated')
})
test('duel audit separates different control, weapon, guard and duration contexts',()=>{
  const variants=[{...row,id:'o2',afterFrame:'30',opponentGuard:'low'},
    {...row,id:'o3',afterFrame:'40',elapsedFrames:20},
    {...row,id:'o4',afterFrame:'50',participants:{...row.participants,attacker:{...row.participants.attacker,weight:4}}},
    {...row,id:'o5',afterFrame:'60',context:{...row.context,mode:'auto'}}]
  assert.equal(auditDuelObservations(bundle([row,...variants])).groups.length,5)
})
test('duel audit rejects unknown numeric values, duplicate frames, wrong edition and nonisolated observations',()=>{
  const a=auditDuelObservations(bundle([row,{...row,id:'o2'},
    {...row,id:'o3',afterFrame:'30',after:{attacker:{stamina:null},defender:{stamina:0}}},
    {...row,id:'o4',afterFrame:'40',isolated:false},
    {...row,id:'o5',afterFrame:'50',action:'auto-interval'}]))
  assert.equal(a.ok,false)
  assert.deepEqual(a.observations.slice(1).map(o=>o.errors),[['duplicate-after-frame'],['invalid-after-stamina'],['not-isolated'],['auto-mode-required']])
  assert.equal(auditDuelObservations(bundle([row],[{...source,edition:'ja'}])).ok,false)
  assert.equal(auditDuelObservations(bundle([row,{...row,id:'o2',sourceId:'s2'}],[source,{...source,id:'s2'}])).ok,false)
  assert.equal(auditDuelObservations(bundle([])).formulaReady,false)
  assert.equal(auditDuelObservations(null).ok,false)
})
