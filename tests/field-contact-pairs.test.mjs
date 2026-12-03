import test from 'node:test'
import assert from 'node:assert/strict'
import { tacticalPreviewContactPairs,tacticalPreviewContacts,advanceTacticalPreview } from '../src/game/field-tactical-preview.js'

const conflict={kind:'field',attackerOfficers:['A'],defenderOfficers:['B','C']}
const preview={status:'engineering-preview',units:[
  {side:'attacker',officerName:'A',position:{x:80,y:96},target:{x:96,y:96}},
  {side:'defender',officerName:'B',position:{x:88,y:96},target:null},
  {side:'defender',officerName:'C',position:{x:88,y:104},target:null},
]}

test('contact projection preserves every opposing identity for one attacker',()=>{
  assert.deepEqual(tacticalPreviewContactPairs(preview),[
    {attackerName:'A',defenderName:'B'},
    {attackerName:'A',defenderName:'C'},
  ])
  assert.deepEqual(tacticalPreviewContacts(preview),['A'])
})

test('contact projection is empty for absent or malformed previews',()=>{
  assert.deepEqual(tacticalPreviewContactPairs(null),[])
  assert.deepEqual(tacticalPreviewContactPairs({units:[{side:'attacker'}]}),[])
  assert.deepEqual(tacticalPreviewContactPairs({status:'engineering-preview',units:[...preview.units,null]}),[])
  assert.deepEqual(tacticalPreviewContactPairs({status:'engineering-preview',units:[...preview.units,{...preview.units[1]}]}),[])
  assert.deepEqual(tacticalPreviewContactPairs({status:'engineering-preview',units:preview.units.map((u,i)=>i?u:{...u,position:{x:81,y:96}})}),[])
})

test('contacting attacker remains stopped while pair identities remain queryable',()=>{
  const moved=advanceTacticalPreview(conflict,preview)
  assert.deepEqual(moved.units[0].position,{x:80,y:96})
  assert.deepEqual(tacticalPreviewContactPairs(moved),[
    {attackerName:'A',defenderName:'B'},
    {attackerName:'A',defenderName:'C'},
  ])
})
