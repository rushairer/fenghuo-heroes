import test from 'node:test'
import assert from 'node:assert/strict'
import { FieldBattleScene } from '../src/scenes/field-battle.js'

function fixture(speed='normal',ordersClosed=false){
  const conflict={kind:'field',attackerOfficers:['A'],defenderOfficers:['B','C'],
    attackerTroops:100,defenderTroops:200,runtime:{phase:'battle',speed,day:4,ordersClosed,
      tacticalPreview:{status:'engineering-preview',units:[
        {side:'attacker',officerName:'A',position:{x:80,y:96},target:null},
        {side:'defender',officerName:'B',position:{x:88,y:96},target:null},
        {side:'defender',officerName:'C',position:{x:88,y:104},target:null},
      ]}}}
  let saves=0
  const store={pendingConflict:conflict,save(){saves++}}
  const app={store,audio:{confirm(){},move(){},cancel(){},alert(){}},go(){throw Error('unexpected scene change')}}
  const scene=new FieldBattleScene(app)
  return {scene,conflict,saveCount:()=>saves,press:key=>duelInput(scene,[key])}
}

test('normal contact selects named pair and formation without mutating campaign',()=>{
  const {scene,conflict,press,saveCount}=fixture()
  const before=structuredClone(conflict)
  press('Enter')
  assert.equal(scene.window,'contact')
  assert.equal(scene.contactPairs().length,2)
  press('ArrowDown');press('c')
  assert.deepEqual(scene.contactPair,{attackerName:'A',defenderName:'C'})
  assert.equal(scene.contactFormation.phase,'formation')
  press('ArrowRight');press('c')
  assert.equal(scene.contactFormation.selected,2)
  assert.equal(scene.contactFormation.applied,false)
  press('x')
  assert.equal(scene.contactFormation.phase,'formation')
  press('x');press('x')
  assert.equal(scene.window,null)
  assert.deepEqual(conflict,before)
  assert.equal(saveCount(),0)
})

test('fast speed blocks formation selection and closed orders retain day control',()=>{
  const {scene,conflict,press,saveCount}=fixture('fast')
  const before=structuredClone(conflict)
  press('Enter');press('c');press('ArrowRight');press('c')
  assert.equal(scene.contactFormation.phase,'blocked')
  assert.equal(scene.contactFormation.selected,null)
  press('x');press('x')
  assert.equal(scene.window,null)
  assert.deepEqual(conflict,before)
  assert.equal(saveCount(),0)
  assert.equal(fixture('normal',true).scene.openContactPreview(),false)
})

test('no valid contact or stale selected pair cannot proceed',()=>{
  const {scene,press,conflict}=fixture()
  press('Enter');press('c')
  assert.equal(scene.contactFormation.phase,'formation')
  scene.runtime.tacticalPreview.units[1].position={x:160,y:96}
  press('c')
  assert.equal(scene.contactFormation,null)
  scene.runtime.tacticalPreview.units[2].position={x:160,y:104}
  press('c')
  assert.equal(scene.window,null)
  assert.equal(scene.openContactPreview(),false)
  assert.equal(conflict.runtime.day,4)
})

test('confirmed contact opens independent squad commands from the selected officer plan',()=>{
  const {scene,conflict,press,saveCount}=fixture()
  conflict.runtime.formationPlan={rows:[{officerName:'A',infantry:2,cavalry:1,archers:1}]}
  scene.runtime=conflict.runtime
  const before=structuredClone(conflict)
  press('Enter');press('c');press('c');press('c')
  assert.equal(scene.closeSquads.actors.length,5)
  assert.deepEqual(scene.closeSquads.actors.map(a=>a.type),['officer','infantry','infantry','cavalry','archers'])
  const initial=structuredClone(scene.closeSquads.actors)
  press('ArrowDown');press('ArrowRight');press('ArrowRight');press('c')
  press('Enter')
  assert.equal(scene.closeSquads.actors[1].x,initial[1].x+1)
  assert.equal(scene.closeSquads.actors[0].x,initial[0].x)
  assert.deepEqual(scene.closeSquads.actors[2],initial[2])
  press('x');press('x');press('x');press('x')
  assert.equal(scene.window,null)
  assert.deepEqual(conflict,before)
  assert.equal(saveCount(),0)
})

test('no confirmed squad plan blocks rehearsal without advancing the campaign',()=>{
  const {scene,conflict,press,saveCount}=fixture()
  const before=structuredClone(conflict)
  press('Enter');press('c');press('c');press('c')
  assert.equal(scene.closeSquads,null)
  assert.match(scene.message,/缺少已確認/)
  assert.deepEqual(conflict,before)
  assert.equal(saveCount(),0)
})


test('commander contact pauses local rehearsal without strategic effects or save',()=>{
  const {scene,conflict,press,saveCount}=fixture()
  conflict.runtime.formationPlan={rows:[{officerName:'A',infantry:1,cavalry:0,archers:0}]}
  scene.runtime=conflict.runtime
  const before=structuredClone(conflict)
  press('Enter');press('ArrowDown');press('c');press('c');press('c')
  assert.equal(scene.closeSquads.enemy.officerName,'C')
  press('ArrowLeft');press('c')
  for(let i=0;i<15;i++)press('Enter')
  assert.deepEqual(scene.closeSquads.duelContact,{attackerName:'A',defenderName:'C'})
  const stopped=scene.closeSquads
  press('Enter');press('ArrowRight');press('c')
  assert.equal(scene.closeSquads,stopped)
  assert.equal(scene.duelPrep.review.attacker.weapons,null)
  assert.equal(scene.duelPrep.review.defender.weapons,null)
  press('c')
  assert.equal(scene.duelPrep.selected,null)
  press('x');press('x');press('x');press('x');press('x')
  assert.equal(scene.window,null)
  assert.deepEqual(conflict,before)
  assert.equal(saveCount(),0)
})

test('named duel preparation reviews explicit deployed inventory without changing the save',()=>{
  const {scene,conflict,press,saveCount}=fixture()
  Object.assign(conflict,{attacker:'cao',defender:'liu',from:'home',attackerArmyId:'a',defenderArmyId:'b'})
  const state={scenarioYear:189,scenarioOwnershipStatus:'source-backed-189',scenarioEconomyStatus:'source-backed-189',
    scenarioOfficerPlacementStatus:'source-backed-189',
    armies:[{id:'a',faction:'cao',from:'home',status:'engaged',officerNames:['A']},
      {id:'b',faction:'liu',from:'enemy',status:'engaged',officerNames:['B','C']}],
    cities:{home:{owner:'cao',officerCount:1,officers:[{name:'A',role:'officer',duelWeaponInventory:['測試甲','測試乙']}]},
      enemy:{owner:'liu',officerCount:2,officers:[{name:'B',role:'officer'},{name:'C',role:'officer',duelWeaponInventory:[]}]}}}
  Object.assign(scene.app.store,{state,mapProfile:{canonical:true,cityById:{home:{},enemy:{}}}})
  conflict.runtime.formationPlan={rows:[{officerName:'A',infantry:1,cavalry:0,archers:0}]}
  scene.runtime=conflict.runtime
  const before=structuredClone({state,conflict})
  press('Enter');press('ArrowDown');press('c');press('c');press('c')
  press('ArrowLeft');press('c')
  for(let i=0;i<15;i++)press('Enter')
  press('c');press('ArrowDown');press('c')
  assert.equal(scene.duelPrep.selected,'測試乙')
  assert.deepEqual(scene.duelPrep.review.defender.weapons,[])
  assert.equal(scene.duelPrep.review.applied,false)
  assert.equal(scene.duelPrep.phase,'mode')
  press('ArrowDown');press('c')
  assert.equal(scene.duelPrep.phase,'ready')
  assert.equal(scene.duelPrep.mode,'auto')
  press('Enter');press('c')
  assert.equal(scene.duelPrep.phase,'ready')
  press('x');press('x')
  assert.equal(scene.duelPrep.phase,'weapon')
  assert.equal(scene.duelPrep.selected,null)
  press('c');press('c')
  assert.equal(scene.duelPrep.mode,'manual')
  assert.deepEqual({state,conflict},before)
  assert.equal(saveCount(),0)
  state.cities.home.officers[0].duelWeaponInventory=['測試甲']
  press('c')
  assert.equal(scene.duelPrep,null)
  assert.match(scene.message,/已變更/)
  assert.equal(saveCount(),0)
})

test('A enables opponent approach only in the local rehearsal; contact freezes it without saving',()=>{
  const {scene,conflict,press,saveCount}=fixture()
  conflict.runtime.formationPlan={rows:[{officerName:'A',infantry:1,cavalry:0,archers:0}]}
  scene.runtime=conflict.runtime
  const before=structuredClone(conflict)
  press('Enter');press('c');press('c');press('c')
  assert.equal(scene.closeSquads.enemyOrder,'hold')
  press('z');press('Enter')
  assert.equal(scene.closeSquads.enemy.x,16)
  press('z');press('Enter')
  assert.equal(scene.closeSquads.enemy.x,16)
  press('z')
  for(let i=0;i<14;i++)press('Enter')
  assert.deepEqual(scene.closeSquads.duelContact,{attackerName:'A',defenderName:'B'})
  const stopped=scene.closeSquads
  press('Enter')
  assert.equal(scene.closeSquads,stopped)
  press('z');press('Enter')
  assert.deepEqual(scene.closeSquads,{...stopped,withdrawalDraft:true,withdrawalSide:'attacker'})
  press('ArrowRight');press('Enter')
  assert.deepEqual(scene.closeSquads,{...stopped,withdrawalDraft:true,withdrawalSide:'defender'})
  press('x')
  assert.deepEqual(scene.closeSquads,{...stopped,withdrawalDraft:false,withdrawalSide:null})
  assert.deepEqual(conflict,before)
  assert.equal(saveCount(),0)
})

test('explicit opposing squad rehearsal is optional, bounded and never writes the campaign',()=>{
  const {scene,conflict,press,saveCount}=fixture()
  conflict.runtime.formationPlan={rows:[{officerName:'A',infantry:1,cavalry:0,archers:0}]}
  scene.runtime=conflict.runtime
  const before=structuredClone(conflict)
  press('Enter');press('c');press('c');press('z')
  assert.equal(scene.closeDefenseDraft.row.officerName,'B')
  press('ArrowRight');press('x')
  assert.equal(scene.closeDefenseDraft,null)
  press('c')
  assert.equal(scene.closeSquads.enemySquads,null)
  press('x');press('z')
  for(let i=0;i<16;i++)press('ArrowRight')
  assert.equal(scene.closeDefenseDraft.row.infantry,15)
  press('ArrowDown');press('ArrowRight')
  assert.equal(scene.closeDefenseDraft.row.cavalry,0)
  press('c')
  assert.equal(scene.closeSquads.enemySquads.length,15)
  press('z');press('Enter')
  assert.equal(scene.closeSquads.enemySquads[0].x,15)
  press('x');press('x');press('x');press('x')
  assert.equal(scene.window,null)
  assert.deepEqual(conflict,before)
  assert.equal(saveCount(),0)
})

test('explicit target picker cancels and commits without advancing the rehearsal or campaign',()=>{
  const {scene,conflict,press,saveCount}=fixture()
  conflict.runtime.formationPlan={rows:[{officerName:'A',infantry:1,cavalry:0,archers:0}]}
  scene.runtime=conflict.runtime
  const before=structuredClone(conflict)
  press('Enter');press('c');press('c');press('z');press('ArrowRight');press('c')
  press('ArrowDown')
  press('ArrowLeft');press('ArrowLeft');press('c')
  assert.equal(scene.closeTargetDraft.actorId,'infantry-1')
  press('ArrowDown');press('x')
  assert.equal(scene.closeTargetDraft,null)
  assert.equal(scene.closeSquads.actors[1].order,'hold')
  press('c');press('ArrowDown');press('c')
  assert.equal(scene.closeSquads.actors[1].targetId,'enemy-infantry-1')
  assert.equal(scene.closeSquads.ticks,0)
  press('Enter')
  assert.equal(scene.closeSquads.actors[1].x,5)
  assert.equal(scene.closeSquads.actors[0].x,2)
  assert.deepEqual(conflict,before)
  assert.equal(saveCount(),0)
})

test('pre-combat challenge refusal enters the existing formation flow without a save',()=>{
  const {scene,conflict,press,saveCount}=fixture()
  const before=structuredClone(conflict)
  press('Enter');press('ArrowDown');press('z')
  assert.equal(scene.duelChallenge.challenger,'attacker')
  press('ArrowRight');press('c')
  assert.equal(scene.duelChallenge.challenger,'defender')
  assert.equal(scene.duelChallenge.phase,'response')
  assert.equal(scene.duelChallenge.accept,false)
  press('c')
  assert.equal(scene.duelChallenge,null)
  assert.deepEqual(scene.contactPair,{attackerName:'A',defenderName:'C'})
  assert.equal(scene.contactFormation.phase,'formation')
  assert.deepEqual(conflict,before)
  assert.equal(saveCount(),0)
})

test('accepted challenge opens named weapons before squad rehearsal at either speed; cancellation is reversible',()=>{
  for(const speed of ['normal','fast']){
    const {scene,conflict,press,saveCount}=fixture(speed)
    const before=structuredClone(conflict)
    press('Enter');press('z');press('c');press('ArrowRight');press('c')
    assert.equal(scene.closeSquads,null)
    assert.equal(scene.duelPrep.review.attacker.name,'A')
    assert.equal(scene.duelPrep.review.defender.name,'B')
    assert.equal(scene.duelPrep.review.attacker.weapons,null)
    press('c')
    assert.equal(scene.duelPrep.phase,'weapon')
    press('x')
    assert.equal(scene.duelPrep,null)
    assert.equal(scene.duelChallenge.phase,'response')
    press('x')
    assert.equal(scene.duelChallenge.phase,'challenger')
    press('x');press('x')
    assert.equal(scene.window,null)
    assert.deepEqual(conflict,before)
    assert.equal(saveCount(),0)
  }
})

test('challenge fails closed when selected contact disappears and fast refusal remains blocked',()=>{
  const {scene,press,saveCount}=fixture('fast')
  press('Enter');press('z');press('c');press('c')
  assert.equal(scene.contactFormation.phase,'blocked')
  press('x');press('z');press('c');press('ArrowRight')
  scene.runtime.tacticalPreview.units[1].position={x:160,y:96}
  press('c')
  assert.equal(scene.duelChallenge,null)
  assert.equal(scene.duelPrep,null)
  assert.equal(saveCount(),0)
})


test('close retreat command gates initial selection and returns from commander exit without settlement',()=>{
  const {scene,conflict,press,saveCount}=fixture()
  conflict.runtime.formationPlan={rows:[{officerName:'A',infantry:1,cavalry:0,archers:0}]}
  scene.runtime=conflict.runtime
  const before=structuredClone(conflict)
  press('Enter');press('c');press('c');press('c')
  for(let i=0;i<3;i++)press('ArrowLeft')
  press('c')
  assert.equal(scene.closeSquads.actors[0].order,'hold')
  press('Enter');press('c')
  assert.equal(scene.closeSquads.actors[0].order,'retreat')
  for(let i=0;i<7;i++)press('Enter')
  assert.equal(scene.closeSquads.retreatComplete,true)
  const stopped=scene.closeSquads
  press('Enter');press('z');press('c')
  assert.equal(scene.closeSquads,stopped)
  press('x')
  assert.equal(scene.closeSquads,null)
  assert.equal(scene.contactFormation.phase,'confirmed')
  assert.deepEqual(conflict,before)
  assert.equal(saveCount(),0)
})


test('named commander contact supports reversible hypothetical withdrawal and returns to local unit combat',()=>{
  const {scene,conflict,press,saveCount}=fixture()
  conflict.runtime.formationPlan={rows:[{officerName:'A',infantry:1,cavalry:0,archers:0}]}
  scene.runtime=conflict.runtime
  const before=structuredClone(conflict)
  press('Enter');press('ArrowDown');press('c');press('c');press('c')
  press('ArrowLeft');press('c')
  for(let i=0;i<15;i++)press('Enter')
  assert.deepEqual(scene.closeSquads.duelContact,{attackerName:'A',defenderName:'C'})
  const ticks=scene.closeSquads.ticks
  press('z');assert.equal(scene.closeSquads.withdrawalDraft,true)
  press('x');assert.equal(scene.closeSquads.withdrawalDraft,false)
  assert.equal(scene.closeSquads.ticks,ticks)
  assert.equal(scene.closeSquads.duelWithdrawal,undefined)
  press('z');press('c')
  assert.equal(scene.closeSquads.duelContact,null)
  assert.equal(scene.closeSquads.duelWithdrawal.applied,false)
  assert.equal(scene.duelPrep,null)
  const retreat=scene.closeSquads
  press('z');press('c');press('ArrowLeft')
  assert.equal(scene.closeSquads,retreat)
  for(let i=0;i<7;i++)press('Enter')
  assert.equal(scene.closeSquads.retreatComplete,true)
  assert.equal(scene.closeSquads.duelContact,null)
  press('x')
  assert.equal(scene.closeSquads,null)
  assert.equal(scene.contactFormation.phase,'confirmed')
  assert.deepEqual(conflict,before)
  assert.equal(saveCount(),0)
})


test('opposing hypothetical duel withdrawal is selectable and retains the frozen field encounter',()=>{
  const {scene,conflict,press,saveCount}=fixture()
  conflict.runtime.formationPlan={rows:[{officerName:'A',infantry:1,cavalry:0,archers:0}]}
  scene.runtime=conflict.runtime
  const before=structuredClone(conflict)
  press('Enter');press('ArrowDown');press('c');press('c');press('c')
  press('ArrowLeft');press('c')
  for(let i=0;i<15;i++)press('Enter')
  assert.deepEqual(scene.closeSquads.duelContact,{attackerName:'A',defenderName:'C'})
  press('z');press('ArrowRight')
  assert.equal(scene.closeSquads.withdrawalSide,'defender')
  press('x')
  assert.equal(scene.closeSquads.withdrawalDraft,false)
  assert.equal(scene.closeSquads.withdrawalSide,null)
  press('z');press('ArrowRight');press('c')
  assert.equal(scene.closeSquads.duelWithdrawal.side,'defender')
  const held=structuredClone(scene.closeSquads.actors)
  for(let i=0;i<7;i++)press('Enter')
  assert.equal(scene.closeSquads.retreatComplete,true)
  assert.equal(scene.closeSquads.enemy.exited,true)
  assert.deepEqual(scene.closeSquads.actors,held)
  assert.equal(scene.closeSquads.enemySquads,null)
  press('x')
  assert.equal(scene.closeSquads,null)
  assert.deepEqual(conflict,before)
  assert.equal(saveCount(),0)
})


test('contact loss discards the local target picker instead of carrying it into another engagement',()=>{
  const {scene,conflict,press,saveCount}=fixture()
  conflict.runtime.formationPlan={rows:[{officerName:'A',infantry:1,cavalry:0,archers:0}]}
  scene.runtime=conflict.runtime
  press('Enter');press('c');press('c');press('c')
  assert.equal(scene.contactPair.defenderName,'B')
  press('ArrowDown');press('ArrowLeft');press('ArrowLeft');press('c')
  assert.equal(scene.closeTargetDraft.actorId,'infantry-1')
  scene.runtime.tacticalPreview.units[1].position={x:160,y:96}
  const before=structuredClone(conflict)
  press('c')
  assert.equal(scene.closeTargetDraft,null)
  assert.equal(scene.closeSquads,null)
  assert.equal(scene.contactPair,null)
  assert.equal(scene.contactFormation,null)
  assert.equal(scene.window,'contact')
  press('c');press('c');press('c')
  assert.equal(scene.contactPair.defenderName,'C')
  assert.equal(scene.closeTargetDraft,null)
  assert.equal(scene.closeSquads.actors[1].order,'hold')
  assert.deepEqual(conflict,before)
  assert.equal(saveCount(),0)
})

test('withdrawal confirmation cannot survive loss of the selected field contact',()=>{
  const {scene,conflict,press,saveCount}=fixture()
  conflict.runtime.formationPlan={rows:[{officerName:'A',infantry:1,cavalry:0,archers:0}]}
  scene.runtime=conflict.runtime
  press('Enter');press('ArrowDown');press('c');press('c');press('c')
  press('ArrowLeft');press('c')
  for(let i=0;i<15;i++)press('Enter')
  assert.deepEqual(scene.closeSquads.duelContact,{attackerName:'A',defenderName:'C'})
  press('z');press('ArrowRight')
  assert.equal(scene.closeSquads.withdrawalSide,'defender')
  scene.runtime.tacticalPreview.units[2].position={x:160,y:104}
  const before=structuredClone(conflict)
  press('c')
  assert.equal(scene.closeSquads,null)
  assert.equal(scene.contactPair,null)
  assert.equal(scene.contactFormation,null)
  assert.equal(scene.duelPrep,null)
  assert.equal(scene.closeTargetDraft,null)
  assert.deepEqual(conflict,before)
  assert.equal(saveCount(),0)
})

test('named outcome review stays frozen, uses hypothetical commander roles and closes without saving',()=>{
  const {scene,conflict,press,saveCount}=fixture()
  conflict.runtime.formationPlan={rows:[{officerName:'A',infantry:1,cavalry:0,archers:0}]}
  conflict.runtime.commanderPreview={attackerName:'A',defenderName:'C',status:'uncalibrated-preview',applied:false}
  scene.runtime=conflict.runtime
  const before=structuredClone(conflict)
  press('Enter');press('ArrowDown');press('c');press('c');press('c')
  press('ArrowLeft');press('c')
  for(let i=0;i<15;i++)press('Enter')
  const stopped=structuredClone(scene.closeSquads)
  press('ArrowDown')
  assert.equal(scene.closeSquads.outcomeReviewIndex,0)
  press('ArrowDown')
  assert.equal(scene.closeSquads.outcomeReviewIndex,1)
  const labels=[]
  scene.app.r={panel(){},text(label){labels.push(label)}}
  scene.drawCloseSquads()
  assert.ok(labels.includes('敵方 C・總大將'))
  assert.ok(labels.includes('全軍：戰敗'))
  press('c');press('Enter')
  assert.equal(scene.closeSquads.ticks,stopped.ticks)
  press('x')
  assert.deepEqual(scene.closeSquads,stopped)
  assert.deepEqual(conflict,before)
  assert.equal(saveCount(),0)
  press('ArrowDown')
  scene.runtime.tacticalPreview.units[2].position={x:160,y:104}
  press('c')
  assert.equal(scene.closeSquads,null)
  assert.equal(scene.contactPair,null)
  assert.equal(saveCount(),0)
})

function frozenQaDuel(){
  const h=fixture()
  h.scene.app.qa='field-battle-duel'
  h.conflict.qaFixture=true
  h.conflict.runtime.formationPlan={rows:[{officerName:'A',infantry:1,cavalry:0,archers:0}]}
  h.scene.runtime=h.conflict.runtime
  h.press('Enter');h.press('ArrowDown');h.press('c');h.press('c');h.press('c')
  h.press('ArrowLeft');h.press('c')
  for(let i=0;i<15;i++)h.press('Enter')
  return h
}
function duelInput(scene,keys=[],dt=0){
  // Match Input.consume(): each key is delivered once, then null.
  const queued=[...keys]
  scene.update(dt,{consume:()=>queued.shift()??null,isDown:()=>false})
}
test('dedicated QA duel cancellation and real simulated withdrawal return to the same close combat',()=>{
  const {scene,conflict,press,saveCount}=frozenQaDuel()
  const before=structuredClone(conflict),frozen=scene.closeSquads
  press('Enter')
  assert.ok(scene.localDuel)
  assert.notEqual(scene.localDuel.scene.c,conflict)
  press('x')
  assert.equal(scene.localDuel,null)
  assert.equal(scene.closeSquads,frozen)
  press('Enter');press('c');press('c')
  assert.equal(scene.localDuel.scene.weaponSelect,false)
  assert.equal(scene.localDuel.scene.modeSelect,false)
  press('z');press('ArrowUp');press('c')
  assert.equal(scene.localDuel.scene.resultReason,'retreat')
  duelInput(scene,[],1000)
  assert.equal(scene.localDuel,null)
  assert.equal(scene.closeSquads.duelWithdrawal.side,'attacker')
  assert.equal(scene.closeSquads.qaDuelReason,'retreat')
  assert.equal(scene.closeSquads.ticks,frozen.ticks)
  for(let i=0;i<7;i++)press('Enter')
  assert.equal(scene.closeSquads.retreatComplete,true)
  assert.deepEqual(conflict,before)
  assert.equal(saveCount(),0)
})
test('QA opponent retreat and surrender use the actual simulated reason, not a selected hypothesis',()=>{
  for(const reason of ['enemy-retreat','surrender']){
    const {scene,conflict,press,saveCount}=frozenQaDuel()
    const before=structuredClone(conflict)
    press('Enter');press('c');press('ArrowDown');press('c')
    assert.equal(scene.localDuel.scene.autoMode,true)
    if(reason==='enemy-retreat')duelInput(scene,['r'])
    else{press('z');press('ArrowUp');press('ArrowUp');press('c')}
    assert.equal(scene.localDuel.scene.resultReason,reason)
    duelInput(scene,[],1000)
    assert.equal(scene.localDuel,null)
    assert.equal(scene.closeSquads.qaDuelReason,reason)
    if(reason==='enemy-retreat')assert.equal(scene.closeSquads.duelWithdrawal.side,'defender')
    else{
      const result=scene.closeSquads
      press('ArrowDown');press('Enter');assert.equal(scene.closeSquads,result)
      press('x');assert.equal(scene.closeSquads.qaDuelReason,undefined)
      assert.equal(scene.closeSquads.qaDuelTerminal.officerFate,'captured')
      assert.equal(scene.closeSquads.actors[0].unavailable,'captured')
      assert.equal(scene.closeSquads.duelContact,null)
      const ended=scene.closeSquads
      press('Enter');press('c');press('z');assert.equal(scene.closeSquads,ended)
      press('x');assert.equal(scene.closeSquads,null)
    }
    assert.deepEqual(conflict,before)
    assert.equal(saveCount(),0)
  }
})
test('QA duel launch is gated by both fixture and route; stale field contact drops the nested session',()=>{
  const {scene,conflict,press,saveCount}=frozenQaDuel()
  scene.app.qa=null;press('Enter');assert.equal(scene.localDuel,null)
  scene.app.qa='field-battle-duel';delete conflict.qaFixture
  press('Enter');assert.equal(scene.localDuel,null)
  conflict.qaFixture=true
  press('Enter');assert.ok(scene.localDuel)
  conflict.runtime.tacticalPreview.units[2].position={x:160,y:104}
  press('c')
  assert.equal(scene.localDuel,null)
  assert.equal(scene.closeSquads,null)
  assert.equal(saveCount(),0)
})

test('QA lethal strike ends the named local unit without changing other actors or campaign',()=>{
  const {scene,conflict,press,saveCount}=frozenQaDuel()
  conflict.runtime.commanderPreview={attackerName:'A',defenderName:'C',status:'uncalibrated-preview',applied:false}
  const before=structuredClone(conflict),frozen=scene.closeSquads
  press('Enter');press('c');press('c')
  const duel=scene.localDuel.scene
  duel.px=duel.ex-30;duel.ehp=1
  duelInput(scene,['x'])
  assert.equal(duel.resultReason,'enemy-defeated')
  duelInput(scene,[],1000)
  assert.equal(scene.closeSquads.qaDuelReason,'enemy-defeated')
  press('x')
  const ended=scene.closeSquads
  assert.equal(ended.qaDuelTerminal.officerFate,'death')
  assert.equal(ended.qaDuelTerminal.unitOutcome,'defeated')
  assert.equal(ended.qaDuelTerminal.armyOutcome,'defeated')
  assert.equal(ended.enemy.unavailable,'death')
  assert.deepEqual(ended.actors,frozen.actors)
  assert.equal(ended.ticks,frozen.ticks)
  press('Enter');press('z');press('c');assert.equal(scene.closeSquads,ended)
  press('x');assert.equal(scene.closeSquads,null)
  assert.deepEqual(conflict,before)
  assert.equal(saveCount(),0)
})

test('QA terminal ledger removes only the defeated officer and permits a different contact',()=>{
  const {scene,conflict,press,saveCount}=frozenQaDuel()
  conflict.runtime.commanderPreview={attackerName:'A',defenderName:'B',status:'uncalibrated-preview',applied:false}
  const before=structuredClone(conflict)
  press('Enter');press('c');press('c')
  const duel=scene.localDuel.scene
  duel.px=duel.ex-30;duel.ehp=1
  duelInput(scene,['x']);duelInput(scene,[],1000)
  press('x')
  assert.equal(scene.qaContactResults.length,0)
  press('x')
  assert.equal(scene.qaContactResults.length,1)
  assert.equal(scene.qaContactResults[0].officerName,'C')
  assert.equal(scene.qaContactResults[0].armyOutcome,null)
  assert.equal(scene.qaUnitAvailable('defender','C'),false)
  assert.equal(scene.qaUnitAvailable('defender','B'),true)
  assert.deepEqual(scene.contactPairs(),[{attackerName:'A',defenderName:'B'}])
  press('c');press('p')
  assert.equal(scene.window,null)
  assert.equal(scene.pauseConfirm,false)
  press('Enter');press('c')
  assert.equal(scene.contactPair.defenderName,'B')
  assert.deepEqual(conflict,before)
  assert.equal(saveCount(),0)
})

test('QA army defeat suppresses every opposing contact without inventing other officer deaths',()=>{
  const {scene,conflict,press,saveCount}=frozenQaDuel()
  conflict.runtime.commanderPreview={attackerName:'A',defenderName:'C',status:'uncalibrated-preview',applied:false}
  const before=structuredClone(conflict)
  press('Enter');press('c');press('c')
  const duel=scene.localDuel.scene
  duel.px=duel.ex-30;duel.ehp=1
  duelInput(scene,['x']);duelInput(scene,[],1000)
  press('x');press('x')
  assert.equal(scene.qaContactResults.length,1)
  assert.equal(scene.qaContactResults[0].armyOutcome,'defeated')
  assert.equal(scene.qaContactResults[0].officerName,'C')
  assert.equal(scene.qaUnitAvailable('defender','B'),false)
  assert.equal(scene.qaUnitAvailable('attacker','A'),true)
  assert.deepEqual(scene.contactPairs(),[])
  press('Enter');press('c');press('p')
  assert.equal(scene.window,null)
  assert.equal(scene.pauseConfirm,false)
  assert.deepEqual(conflict,before)
  assert.equal(saveCount(),0)
})

test('actual QA withdrawal removes a unit only after its exit, not on an early return or hypothetical exit',()=>{
  for(const mode of ['actual','early','hypothetical']){
    const {scene,conflict,press,saveCount}=frozenQaDuel()
    const before=structuredClone(conflict)
    if(mode==='hypothetical'){press('z');press('ArrowRight');press('c')}
    else{press('Enter');press('c');press('c');duelInput(scene,['r']);duelInput(scene,[],1000)}
    if(mode!=='early')for(let i=0;i<7;i++)press('Enter')
    press('x')
    assert.equal(scene.qaContactResults.length,mode==='actual'?1:0)
    assert.equal(scene.contactPairs().length,mode==='actual'?1:2)
    assert.equal(scene.qaUnitAvailable('defender','C'),mode!=='actual')
    assert.deepEqual(conflict,before)
    assert.equal(saveCount(),0)
  }
})


test('QA field summary distinguishes commander termination from temporary absence of contacts',()=>{
  const {scene,conflict,press,saveCount}=frozenQaDuel()
  conflict.runtime.commanderPreview={attackerName:'A',defenderName:'B',status:'uncalibrated-preview',applied:false}
  const before=structuredClone(conflict)
  press('Enter');press('c');press('c')
  const duel=scene.localDuel.scene
  duel.px=duel.ex-30;duel.ehp=1
  duelInput(scene,['x']);duelInput(scene,[],1000);press('x');press('x')
  assert.deepEqual(scene.qaBattleSummary(),{sides:{
    attacker:{total:1,remaining:1,armyOutcome:null},
    defender:{total:2,remaining:1,armyOutcome:null}},ended:[],contacts:1,status:'contacts-available'})
  press('z');assert.equal(scene.window,'qa-results')
  press('ArrowDown');assert.equal(scene.qaResultIndex,0)
  press('Enter');press('c');press('p');assert.equal(scene.window,'qa-results')
  const labels=[]
  scene.app.r={panel(){},text(label){labels.push(label)}}
  scene.drawQaResults()
  assert.ok(labels.includes('仍可接戰：1'))
  press('x');assert.equal(scene.window,null)
  assert.deepEqual(conflict,before)
  scene.runtime.tacticalPreview.units[1].position={x:160,y:96}
  assert.equal(scene.qaBattleSummary().status,'no-contact')
  assert.deepEqual(scene.qaBattleSummary().ended,[])
  assert.equal(saveCount(),0)
})

test('QA field summary detects complete roster exhaustion without inferring army commander or new fates',()=>{
  const {scene,conflict,press,saveCount}=frozenQaDuel()
  const before=structuredClone(conflict)
  press('Enter');press('c');press('c')
  press('z');press('ArrowUp');press('ArrowUp');press('c')
  duelInput(scene,[],1000);press('x');press('x')
  assert.equal(scene.qaContactResults.length,1)
  assert.equal(scene.qaContactResults[0].officerFate,'captured')
  const summary=scene.qaBattleSummary()
  assert.equal(summary.status,'ended')
  assert.deepEqual(summary.ended,['attacker'])
  assert.deepEqual(summary.sides.attacker,{total:1,remaining:0,armyOutcome:null})
  assert.equal(summary.sides.defender.remaining,2)
  press('Enter');assert.equal(scene.window,null)
  press('z');assert.equal(scene.window,'qa-results')
  press('x');assert.equal(scene.window,null)
  assert.deepEqual(conflict,before)
  assert.equal(saveCount(),0)
})

test('QA summary rejects stale roster, and commander defeat retains only recorded individual fate',()=>{
  const {scene,conflict,press,saveCount}=frozenQaDuel()
  conflict.runtime.commanderPreview={attackerName:'A',defenderName:'C',status:'uncalibrated-preview',applied:false}
  press('Enter');press('c');press('c')
  const duel=scene.localDuel.scene
  duel.px=duel.ex-30;duel.ehp=1
  duelInput(scene,['x']);duelInput(scene,[],1000);press('x');press('x')
  const summary=scene.qaBattleSummary()
  assert.deepEqual(summary.ended,['defender'])
  assert.deepEqual(summary.sides.defender,{total:2,remaining:0,armyOutcome:'defeated'})
  assert.equal(scene.qaContactResults.length,1)
  press('z')
  conflict.defenderOfficers.push('D')
  assert.equal(scene.qaBattleSummary(),null)
  press('ArrowDown');assert.equal(scene.window,null)
  assert.equal(saveCount(),0)
})

test('QA no-contact continuation approaches a surviving enemy and completes another duel without moving campaign units',()=>{
  const {scene,conflict,press,saveCount}=frozenQaDuel()
  conflict.runtime.tacticalPreview.units[1].position={x:112,y:96}
  const before=structuredClone(conflict)
  press('Enter');press('c');press('c')
  let duel=scene.localDuel.scene
  duel.px=duel.ex-30;duel.ehp=1
  duelInput(scene,['x']);duelInput(scene,[],1000);press('x');press('x')
  assert.equal(scene.qaBattleSummary().status,'no-contact')
  for(let i=0;i<3;i++)press('Enter')
  assert.equal(scene.qaBattleSummary().status,'contacts-available')
  assert.deepEqual(scene.contactPairs(),[{attackerName:'A',defenderName:'B'}])
  assert.equal(scene.contactConflict().runtime.tacticalPreview.units[0].position.x,104)
  assert.deepEqual(conflict,before)
  press('Enter');press('c');press('c');press('c')
  press('ArrowLeft');press('c')
  for(let i=0;i<15;i++)press('Enter')
  assert.deepEqual(scene.closeSquads.duelContact,{attackerName:'A',defenderName:'B'})
  press('Enter');press('c');press('c')
  duel=scene.localDuel.scene
  duel.px=duel.ex-30;duel.ehp=1
  duelInput(scene,['x']);duelInput(scene,[],1000);press('x');press('x')
  assert.equal(scene.qaContactResults.length,2)
  assert.deepEqual(scene.qaBattleSummary().ended,['defender'])
  const ended=scene.qaMovement
  press('Enter')
  assert.equal(scene.qaMovement,ended)
  assert.deepEqual(conflict,before)
  assert.equal(saveCount(),0)
})
test('QA approach overlay fails closed when the underlying positions change',()=>{
  const {scene,conflict,press,saveCount}=frozenQaDuel()
  conflict.runtime.tacticalPreview.units[1].position={x:112,y:96}
  press('Enter');press('c');press('c')
  const duel=scene.localDuel.scene
  duel.px=duel.ex-30;duel.ehp=1
  duelInput(scene,['x']);duelInput(scene,[],1000);press('x');press('x')
  press('Enter')
  const movement=scene.qaMovement
  assert.ok(movement)
  conflict.runtime.tacticalPreview.units[1].position={x:120,y:96}
  const before=structuredClone(conflict)
  assert.equal(scene.qaBattleSummary(),null)
  assert.deepEqual(scene.contactPairs(),[])
  press('Enter')
  assert.equal(scene.qaMovement,movement)
  assert.deepEqual(conflict,before)
  assert.equal(saveCount(),0)
})


test('QA opposing surrender delivers the captured enemy to the field result ledger in both modes',()=>{
  for(const auto of [false,true]){
    const {scene,conflict,press,saveCount}=frozenQaDuel()
    conflict.runtime.commanderPreview={attackerName:'A',defenderName:'C',status:'uncalibrated-preview',applied:false}
    const before=structuredClone(conflict)
    press('Enter');press('c');if(auto)press('ArrowDown');press('c')
    const duel=scene.localDuel.scene
    assert.equal(duel.autoMode,auto)
    // Opening the player's menu takes precedence over a queued QA request.
    duelInput(scene,['s','z'],16)
    assert.equal(duel.commandOpen,true)
    assert.equal(duel.result,null)
    assert.equal(duel.requestEnemySurrender(),false)
    press('x')
    duelInput(scene,['S','r'],16)
    assert.equal(duel.resultReason,'enemy-surrender')
    assert.equal(duel.outcomeProjection.officerFate,'captured')
    assert.equal(duel.requestEnemySurrender(),false)
    duelInput(scene,[],1000);press('x')
    assert.equal(scene.closeSquads.enemy.unavailable,'captured')
    assert.equal(scene.closeSquads.qaDuelTerminal.armyOutcome,'officers-captured')
    press('x')
    assert.equal(scene.qaContactResults.length,1)
    assert.equal(scene.qaContactResults[0].officerName,'C')
    assert.equal(scene.qaContactResults[0].officerFate,'captured')
    assert.deepEqual(scene.qaBattleSummary().ended,['defender'])
    assert.deepEqual(conflict,before)
    assert.equal(saveCount(),0)
  }
})

test('QA opposing surrender is rejected outside an active isolated duel',()=>{
  const {scene,press,saveCount}=frozenQaDuel()
  press('Enter')
  const duel=scene.localDuel.scene
  assert.equal(duel.requestEnemySurrender(),false)
  press('c')
  assert.equal(duel.requestEnemySurrender(),false)
  press('c')
  duel.c.qaFixture=false
  assert.equal(duel.requestEnemySurrender(),false)
  duelInput(scene,['s'],0)
  assert.equal(duel.result,null)
  assert.equal(saveCount(),0)
})

test('closing field orders while a nested QA duel is running rejects its subsequent result',()=>{
  const {scene,conflict,press,saveCount}=frozenQaDuel()
  press('Enter');press('c');press('c')
  conflict.runtime.ordersClosed=true
  const before=structuredClone(conflict)
  duelInput(scene,['s'],16)
  assert.equal(scene.localDuel,null)
  assert.equal(scene.closeSquads,null)
  assert.equal(scene.qaContactResults.length,0)
  assert.deepEqual(conflict,before)
  assert.equal(saveCount(),0)
})


test('successful actual QA persuasion stops only the named opponent without deciding allegiance',()=>{
  for(const auto of [false,true]){
    const {scene,conflict,press,saveCount}=frozenQaDuel()
    conflict.runtime.commanderPreview={attackerName:'A',defenderName:'C',status:'uncalibrated-preview',applied:false}
    const before=structuredClone(conflict)
    press('Enter');press('c');if(auto)press('ArrowDown');press('c')
    const duel=scene.localDuel.scene
    assert.equal(duel.autoMode,auto)
    press('z');press('c')
    assert.equal(duel.result,null)
    duel.ehp=35
    press('z');press('c')
    assert.equal(duel.resultReason,'persuaded')
    duelInput(scene,[],1000)
    assert.equal(scene.closeSquads.qaDuelReason,'persuaded')
    press('ArrowDown')
    assert.equal(scene.closeSquads.qaDuelReason,'persuaded')
    press('x')
    assert.equal(scene.closeSquads.enemy.unavailable,'edition-dependent')
    assert.equal(scene.closeSquads.qaDuelTerminal.armyOutcome,null)
    assert.equal(scene.closeSquads.qaDuelTerminal.officerFate,'edition-dependent')
    press('x')
    assert.equal(scene.qaContactResults.length,1)
    assert.equal(scene.qaContactResults[0].officerName,'C')
    assert.equal(scene.qaContactResults[0].officerFate,'edition-dependent')
    assert.equal(scene.qaContactResults[0].armyOutcome,null)
    assert.equal(scene.qaUnitAvailable('defender','B'),true)
    assert.equal(scene.qaUnitAvailable('defender','C'),false)
    assert.deepEqual(scene.qaBattleSummary().ended,[])
    assert.deepEqual(scene.contactPairs(),[{attackerName:'A',defenderName:'B'}])
    press('z')
    const labels=[]
    scene.app.r={panel(){},text(label){labels.push(label)}}
    scene.drawQaResults()
    assert.ok(labels.some(label=>label.includes('說得・歸屬未知')))
    assert.deepEqual(conflict,before)
    assert.equal(saveCount(),0)
  }
})

test('hypothetical persuasion cannot mark an officer unavailable or enter the QA ledger',()=>{
  const {scene,conflict,press,saveCount}=frozenQaDuel()
  const before=structuredClone(conflict)
  press('ArrowUp')
  assert.equal(scene.closeSquads.outcomeReviewIndex,6)
  press('x')
  assert.equal(scene.closeSquads.qaDuelTerminal,undefined)
  assert.equal(scene.closeSquads.enemy.unavailable,undefined)
  assert.equal(scene.qaContactResults.length,0)
  assert.deepEqual(conflict,before)
  assert.equal(saveCount(),0)
})


function preBattleQaChallenge(speed='normal'){
  const h=fixture(speed)
  h.scene.app.qa='field-battle-duel'
  h.conflict.qaFixture=true
  h.conflict.runtime.formationPlan={rows:[{officerName:'A',infantry:1,cavalry:0,archers:0}]}
  h.scene.runtime=h.conflict.runtime
  h.press('Enter');h.press('z');h.press('c')
  return h
}

test('pre-battle QA challenge refusal and weapon cancellation retain the correct branch at both speeds',()=>{
  for(const speed of ['normal','fast']){
    const {scene,conflict,press,saveCount}=preBattleQaChallenge(speed)
    const before=structuredClone(conflict)
    press('ArrowRight');press('c')
    assert.ok(scene.localDuel)
    assert.equal(scene.closeSquads,null)
    assert.equal(scene.contactFormation,null)
    press('x')
    assert.equal(scene.localDuel,null)
    assert.equal(scene.duelChallenge.accept,true)
    press('ArrowRight');press('c')
    assert.equal(scene.duelChallenge,null)
    assert.equal(scene.contactFormation.phase,speed==='normal'?'formation':'blocked')
    assert.deepEqual(conflict,before)
    assert.equal(saveCount(),0)
  }
})

test('actual pre-battle QA surrender records one named outcome and keeps the other contact',()=>{
  for(const speed of ['normal','fast']){
    const {scene,conflict,press,saveCount}=preBattleQaChallenge(speed)
    const before=structuredClone(conflict)
    press('ArrowRight');press('c');press('c');press('c')
    press('s');duelInput(scene,[],1000)
    assert.equal(scene.duelChallenge.qaOutcome.reason,'enemy-surrender')
    assert.equal(scene.qaContactResults.length,0)
    press('ArrowDown');press('c')
    assert.equal(scene.duelChallenge.qaOutcome.reason,'enemy-surrender')
    press('x')
    assert.equal(scene.qaContactResults.length,1)
    assert.equal(scene.qaContactResults[0].officerName,'B')
    assert.deepEqual(scene.contactPairs(),[{attackerName:'A',defenderName:'C'}])
    press('x')
    assert.equal(scene.qaContactResults.length,1)
    assert.deepEqual(conflict,before)
    assert.equal(saveCount(),0)
  }
})

test('pre-battle QA withdrawal needs completed local exit and never writes campaign data',()=>{
  for(const side of ['attacker','defender']){
    const {scene,conflict,press,saveCount}=preBattleQaChallenge('fast')
    const before=structuredClone(conflict)
    press('ArrowRight');press('c');press('c');press('c')
    if(side==='attacker'){press('z');press('ArrowUp');press('c')}
    else press('r')
    duelInput(scene,[],1000)
    assert.equal(scene.duelChallenge.qaExit.duelWithdrawal.side,side)
    assert.equal(scene.duelChallenge.qaExit.ticks,0)
    for(let i=0;i<7;i++)press('Enter')
    assert.equal(scene.duelChallenge.qaExit.retreatComplete,true)
    press('x')
    assert.equal(scene.qaContactResults.length,1)
    assert.equal(scene.qaContactResults[0].side,side)
    assert.deepEqual(conflict,before)
    assert.equal(saveCount(),0)
  }
})

test('pre-battle QA early withdrawal cancellation and stale challenge cannot record results',()=>{
  for(const stale of [false,true]){
    const {scene,conflict,press,saveCount}=preBattleQaChallenge()
    press('ArrowRight');press('c');press('c');press('c')
    press('r');duelInput(scene,[],1000)
    if(stale)scene.runtime.tacticalPreview.units[1].position={x:160,y:96}
    const before=structuredClone(conflict)
    press('x')
    assert.equal(scene.duelChallenge,null)
    assert.equal(scene.qaContactResults.length,0)
    assert.deepEqual(conflict,before)
    assert.equal(saveCount(),0)
  }
})
