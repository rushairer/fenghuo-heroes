import { readFileSync } from 'node:fs'
import { auditMilitaryObservations } from '../src/game/military-observation-audit.js'

const input=process.argv[2]
if(!input){
  console.error('usage: npm run military:evidence:audit -- <capture.json>')
  process.exitCode=2
}else{
  try{
    const report=auditMilitaryObservations(JSON.parse(readFileSync(input,'utf8')))
    console.log(JSON.stringify(report,null,2))
    if(!report.ok)process.exitCode=1
  }catch(error){
    console.error(error.message)
    process.exitCode=2
  }
}
