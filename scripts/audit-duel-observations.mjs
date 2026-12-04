import {readFileSync} from 'node:fs'
import {auditDuelObservations} from '../src/game/duel-observation-audit.js'
const path=process.argv[2]
if(!path){console.error('usage: node scripts/audit-duel-observations.mjs <capture.json>');process.exitCode=2}
else{
  try{
    const report=auditDuelObservations(JSON.parse(readFileSync(path,'utf8')))
    console.log(JSON.stringify(report,null,2))
    if(!report.ok)process.exitCode=1
  }catch(error){console.error(error.message);process.exitCode=2}
}
