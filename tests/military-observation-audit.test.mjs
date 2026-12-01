import test from 'node:test'
import assert from 'node:assert/strict'
import { auditMilitaryObservations } from '../src/game/military-observation-audit.js'

const sample={
  "version": 1,
  "sources": [
    {
      "id": "s",
      "ref": "local test video",
      "edition": "zh-hk",
      "kind": "local-video",
      "buildId": "test-only"
    }
  ],
  "observations": []
}
const b={
  "gold": 1000,
  "food": 1000,
  "cityTroops": 200,
  "officerTroops": 0,
  "morale": 10,
  "civilExperience": 0,
  "militaryExperience": 0,
  "cityTraining": 0
}
const o={...{
  "id": "a",
  "sourceId": "s",
  "verified": true,
  "beforeFrame": "0",
  "afterFrame": "1",
  "command": "train",
  "context": {
    "scenarioYear": 189,
    "difficulty": "easy",
    "year": 189,
    "month": 1,
    "city": "代縣",
    "officer": "關羽",
    "faction": "liu",
    "saveRef": "save-a"
  },
  "completed": true,
  "isolated": true,
  "before": {
    "gold": 1000,
    "food": 1000,
    "cityTroops": 200,
    "officerTroops": 0,
    "morale": 10,
    "civilExperience": 0,
    "militaryExperience": 0,
    "cityTraining": 0
  },
  "after": {
    "gold": 999,
    "food": 1000,
    "cityTroops": 200,
    "officerTroops": 0,
    "morale": 15,
    "civilExperience": 0,
    "militaryExperience": 0,
    "cityTraining": 0
  }
},before:b}

function runCases(audit){
 let n=0;const check=(condition,label)=>{if(!condition)throw Error(label);n++}
 const report=(rows,sources=sample.sources)=>audit({...sample,sources,observations:rows})
 check(audit(sample).ok,'empty valid');check(!audit(sample).formulaReady,'empty blocked')
 check(!audit(null).ok,'null invalid')
 const r=report([o,{...o,id:'b',afterFrame:'2'}]);check(r.ok,'repeat valid');check(r.groups[0].status==='repeated','repeat');check(r.coverage.training[0]===0,'zero covered');check(r.observations[0].delta.gold===-1,'gold delta');check(!r.formulaReady,'never infer formula')
 check(!report([o,{...o,id:'b'}]).ok,'duplicate frame')
 check(!report([o,{...o,id:'b',afterFrame:'2',after:{...o.after,morale:16}}]).ok,'conflict')
 check(!report([{...o,verified:false}]).ok,'unverified')
 check(!report([{...o,before:{...b,officerTroops:201}}]).ok,'bad allocation')
 check(!report([{...o,context:{...o.context,month:2}}]).ok,'wrong phase')
 check(!report([{...o,after:{...o.after,militaryExperience:null}}]).ok,'unknown numeric')
 check(!report([o],[{...sample.sources[0],edition:'jp'}]).ok,'wrong edition')
 check(!report([{...o,command:'recruit',requestedTroops:101}]).ok,'amount')
 const recruit={...o,command:'recruit',requestedTroops:100,after:{...b,cityTroops:300,gold:900}}
 check(report([recruit,{...recruit,id:'b',afterFrame:'2'}]).coverage.recruitment[0]===100,'recruit repeated')
 check(report([o,{...o,id:'b',afterFrame:'2',context:{...o.context,saveRef:'save-b'}}]).groups.length===2,'context separation')
 return n
}

test('military observations distinguish repeatable measurements, malformed evidence and conflicting outcomes',()=>{
  assert.equal(runCases(auditMilitaryObservations),18)
})
