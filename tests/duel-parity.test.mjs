import test from 'node:test'
import assert from 'node:assert/strict'
import { DUEL_COMMANDS, DUEL_MODES, DUEL_VIEWPORT, autoDuelIntent, cycleDuelMode, duelCameraX, duelStartingPositions, duelDirectionalStance, duelGuardMatches, duelQaEnemyStance, duelOutcomeProjection } from '../src/game/duel-parity.js'

test('duel exposes original manual / auto choice',()=>{
  assert.deepEqual(DUEL_MODES.map((mode)=>mode.id),['manual','auto'])
  assert.equal(cycleDuelMode(0,-1),1)
  assert.equal(cycleDuelMode(1,1),0)
})

test('A-command menu keeps the four documented duel commands',()=>{
  assert.deepEqual(DUEL_COMMANDS,['說得','罵聲','投降','退卻'])
})

test('auto duel intent approaches at range and can attack at fighting distance',()=>{
  assert.equal(autoDuelIntent(0,80).move,1)
  const intents=[0,620,1240,1860,2480,3100].map((t)=>autoDuelIntent(t,36))
  assert.ok(intents.some((intent)=>intent.attack))
  assert.ok(intents.some((intent)=>intent.guard))
})

test('duel camera preserves opening screen positions and tracks fighters across the world',()=>{
  const {playerX,enemyX}=duelStartingPositions()
  const camera=duelCameraX(playerX,enemyX)
  assert.equal(playerX-camera,78)
  assert.equal(enemyX-camera,242)
  assert.equal(duelCameraX(28,50),0)
  assert.equal(duelCameraX(590,612),DUEL_VIEWPORT.worldWidth-DUEL_VIEWPORT.width)
  const shifted=duelCameraX(playerX+60,enemyX+60)
  assert.equal(shifted-camera,60)
  assert.equal((enemyX-shifted)-(playerX-shifted),enemyX-playerX)
})

test('manual duel movement and enemy retreat can leave the original fixed viewport',async()=>{
  const {DuelScene}=await import('../src/scenes/duel.js')
  const conflict={kind:'siege'}
  const scene=new DuelScene({store:{pendingConflict:conflict},audio:{alert(){},confirm(){}}})
  const input={isDown:key=>key==='ArrowLeft',consume:()=>null}
  scene.updateManualPlayer(4000,input)
  assert.equal(scene.px,DUEL_VIEWPORT.edgePadding)
  scene.px=DUEL_VIEWPORT.worldWidth-DUEL_VIEWPORT.edgePadding-24
  scene.ex=scene.px+22
  scene.enemyCd=100
  scene.updateEnemy(1000)
  assert.equal(scene.ex,DUEL_VIEWPORT.worldWidth-DUEL_VIEWPORT.edgePadding)
  assert.ok(scene.ex-scene.px>=22)
  assert.equal(scene.c,conflict)
  assert.deepEqual(conflict,{kind:'siege'})
})

test('QA duel selects a weapon before manual/auto and returns to the weapon picker',async()=>{
  const {DuelScene}=await import('../src/scenes/duel.js')
  const conflict={kind:'siege',qaFixture:true}
  const scene=new DuelScene({store:{pendingConflict:conflict},audio:{move(){},confirm(){},cancel(){},alert(){}}})
  const press=(key)=>scene.update(16,{consume:()=>key,isDown:()=>false})
  assert.equal(scene.weaponSelect,true)
  assert.equal(scene.modeSelect,false)
  press('ArrowDown')
  press('c')
  assert.equal(scene.selectedWeapon.id,'qa-spear')
  assert.equal(scene.modeSelect,true)
  assert.equal(scene.php,100)
  assert.equal(scene.ehp,100)
  press('x')
  assert.equal(scene.weaponSelect,true)
  assert.equal(scene.modeSelect,false)
  assert.equal(scene.weaponIndex,1)
  press('c')
  press('ArrowDown')
  press('c')
  assert.equal(scene.autoMode,true)
  assert.equal(scene.modeSelect,false)
  assert.deepEqual(conflict,{kind:'siege',qaFixture:true})
})

test('duel with no calibrated inventory cannot borrow QA weapons or start fighting',async()=>{
  const {DuelScene}=await import('../src/scenes/duel.js')
  const conflict={kind:'siege'}
  const signals=[]
  const scene=new DuelScene({store:{pendingConflict:conflict},go:target=>signals.push(target),audio:{alert(){signals.push('alert')},cancel(){}}})
  scene.update(1000,{consume:()=> 'c'})
  assert.equal(scene.weaponOptions.length,0)
  assert.equal(scene.weaponSelect,true)
  assert.equal(scene.modeSelect,false)
  assert.equal(scene.php,100)
  scene.update(16,{consume:()=> 'x'})
  assert.deepEqual(signals,['alert','siege'])
  assert.deepEqual(conflict,{kind:'siege'})
})

test('automatic duel accepts player A commands without running either fighter during the menu',async()=>{
  const {DuelScene}=await import('../src/scenes/duel.js')
  const conflict={kind:'siege',qaFixture:true}
  const signals=[]
  const scene=new DuelScene({
    store:{pendingConflict:conflict},
    audio:{move(){},confirm(){},cancel(){},alert(){}},
    toggleHd(){signals.push('HD')},
  })
  const press=(key,dt=16)=>{const queue=key?[key]:[];scene.update(dt,{consume:()=>queue.shift()??null,isDown:()=>false})}
  press('c');press('ArrowDown');press('c')
  assert.equal(scene.autoMode,true)
  const snapshot=()=>[scene.px,scene.ex,scene.php,scene.ehp,scene.autoElapsed,scene.attackCd,scene.enemyCd,scene.enemyRage,scene.hitFlash]
  const before=snapshot()
  press('z',500)
  assert.equal(scene.commandOpen,true)
  assert.deepEqual(snapshot(),before)
  press('ArrowDown',500)
  assert.equal(scene.commandIndex,1)
  press('z',500)
  assert.equal(scene.commandOpen,true)
  assert.deepEqual(snapshot(),before)
  press('c',500)
  assert.equal(scene.commandOpen,false)
  assert.ok(scene.enemyRage>0)
  assert.equal(scene.autoElapsed,before[4])
  press(null,16)
  assert.equal(scene.autoElapsed,before[4]+16)
  press('h')
  assert.deepEqual(signals,['HD'])
  assert.deepEqual(conflict,{kind:'siege',qaFixture:true})
})

test('opening manual duel command menu prevents an enemy attack on the same update',async()=>{
  const {DuelScene}=await import('../src/scenes/duel.js')
  const scene=new DuelScene({store:{pendingConflict:{kind:'siege',qaFixture:true}},audio:{move(){},confirm(){},cancel(){},alert(){}}})
  scene.weaponSelect=false;scene.modeSelect=false
  scene.ex=scene.px+30
  scene.enemyCd=0
  scene.update(16,{consume:()=> 'z',isDown:()=>false})
  assert.equal(scene.commandOpen,true)
  assert.equal(scene.php,100)
  scene.update(500,{consume:()=>null,isDown:()=>false})
  assert.equal(scene.php,100)
})


test('directional guard and attack input resolve high, middle, low and conflicting keys',()=>{
  assert.equal(duelDirectionalStance(true,false),'high')
  assert.equal(duelDirectionalStance(false,true),'low')
  assert.equal(duelDirectionalStance(false,false),'middle')
  assert.equal(duelDirectionalStance(true,true),'middle')
  assert.equal(duelGuardMatches('high','high'),true)
  assert.equal(duelGuardMatches('high','low'),false)
  assert.equal(duelGuardMatches(null,'middle'),false)
  assert.equal(duelGuardMatches(null,null),false)
  assert.deepEqual([0,1,2,3].map(duelQaEnemyStance),['middle','high','low','middle'])
})

test('QA manual guard height affects only matching attack and releases without C',async()=>{
  const {DuelScene}=await import('../src/scenes/duel.js')
  const conflict={kind:'siege',qaFixture:true}
  const scene=new DuelScene({store:{pendingConflict:conflict},audio:{alert(){},confirm(){}}})
  const guard=(...keys)=>scene.updateManualPlayer(0,{isDown:key=>keys.includes(key),consume:()=>null})
  const hit=()=>{scene.ex=scene.px+35;scene.enemyCd=0;scene.updateEnemy(0)}
  guard('c');hit();assert.equal(scene.php,98)
  guard('c','ArrowUp');hit();assert.equal(scene.php,96)
  guard('C','ArrowUp');hit();assert.equal(scene.php,88)
  guard('ArrowDown');assert.equal(scene.guardStance,null);hit();assert.equal(scene.php,80)
  guard('c','ArrowUp');hit();assert.equal(scene.php,78)
  guard('c','ArrowDown');hit();assert.equal(scene.php,76)
  assert.deepEqual(conflict,{kind:'siege',qaFixture:true})
})


test('manual command opening freezes the entire QA combat frame and preserves later menu keys',async()=>{
  const {DuelScene}=await import('../src/scenes/duel.js')
  const conflict={kind:'siege',qaFixture:true}
  const scene=new DuelScene({store:{pendingConflict:conflict},audio:{move(){},confirm(){},cancel(){},alert(){}}})
  scene.weaponSelect=false;scene.modeSelect=false
  scene.ex=scene.px+35
  scene.enemyCd=40;scene.enemyRage=300;scene.hitFlash=100;scene.hitSide='enemy'
  const snapshot=()=>[scene.px,scene.ex,scene.php,scene.ehp,scene.attackCd,scene.enemyCd,scene.enemyRage,scene.hitFlash,scene.hitSide,scene.guard,scene.guardStance,scene.enemyAttackIndex]
  const before=snapshot()
  const queue=['x','z','ArrowDown','x']
  const tick=()=>scene.update(100,{consume:()=>queue.shift()??null,isDown:k=>['ArrowRight','c','ArrowUp'].includes(k)})
  tick()
  assert.equal(scene.commandOpen,true)
  assert.deepEqual(snapshot(),before)
  assert.deepEqual(queue,['ArrowDown','x'])
  tick()
  assert.equal(scene.commandIndex,1)
  assert.deepEqual(snapshot(),before)
  tick()
  assert.equal(scene.commandOpen,false)
  assert.deepEqual(snapshot(),before)
  tick()
  assert.ok(scene.px>before[0])
  assert.equal(scene.enemyRage,200)
  assert.deepEqual(conflict,{kind:'siege',qaFixture:true})
})

test('a lethal manual QA strike ends combat before enemy movement or retaliation',async()=>{
  const {DuelScene}=await import('../src/scenes/duel.js')
  const conflict={kind:'siege',qaFixture:true}
  const signals=[]
  const scene=new DuelScene({store:{pendingConflict:conflict},go:target=>signals.push(target),audio:{confirm(){},alert(){signals.push('enemy-hit')}}})
  scene.weaponSelect=false;scene.modeSelect=false
  scene.ex=scene.px+35;scene.ehp=11;scene.php=8
  const enemyX=scene.ex
  const queue=['x']
  scene.update(16,{consume:()=>queue.shift()??null,isDown:()=>false})
  assert.equal(scene.result,'勝')
  assert.equal(scene.ehp,0)
  assert.equal(scene.php,8)
  assert.equal(scene.ex,enemyX)
  assert.equal(scene.enemyAttackIndex,0)
  assert.equal(scene.hitSide,'enemy')
  assert.deepEqual(signals,[])
  scene.update(951,{consume:()=>null,isDown:()=>false})
  assert.deepEqual(signals,['siege'])
  assert.deepEqual(conflict,{kind:'siege',qaFixture:true})
})

test('a lethal automatic QA strike also prevents the defeated enemy from retaliating',async()=>{
  const {DuelScene}=await import('../src/scenes/duel.js')
  const conflict={kind:'siege',qaFixture:true}
  const scene=new DuelScene({store:{pendingConflict:conflict},audio:{alert(){throw Error('unexpected retaliation')}}})
  scene.weaponSelect=false;scene.modeSelect=false;scene.autoMode=true
  scene.ex=scene.px+35;scene.ehp=14;scene.php=8;scene.autoElapsed=1240
  scene.update(16,{consume:()=>null,isDown:()=>false})
  assert.equal(scene.result,'勝')
  assert.equal(scene.ehp,0)
  assert.equal(scene.php,8)
  assert.equal(scene.enemyAttackIndex,0)
  assert.deepEqual(conflict,{kind:'siege',qaFixture:true})
})


test('automatic A preflight ignores earlier keys, pauses the frame, and preserves later menu input',async()=>{
  const {DuelScene}=await import('../src/scenes/duel.js')
  const signals=[]
  const scene=new DuelScene({
    store:{pendingConflict:{kind:'siege',qaFixture:true}},
    audio:{confirm(){},alert(){signals.push('hit')},move(){}},
    toggleHd(){signals.push('HD')},
  })
  scene.weaponSelect=false;scene.modeSelect=false;scene.autoMode=true
  scene.ex=scene.px+35;scene.php=1;scene.enemyCd=0
  const queue=['x','h','ArrowRight','z','ArrowDown','c']
  const tick=()=>scene.update(16,{consume:()=>queue.shift()??null,isDown:()=>false})
  tick()
  assert.equal(scene.commandOpen,true)
  assert.equal(scene.result,null)
  assert.equal(scene.php,1)
  assert.equal(scene.autoElapsed,0)
  assert.deepEqual(signals,['HD'])
  assert.deepEqual(queue,['ArrowDown','c'])
  tick();tick()
  assert.equal(scene.commandOpen,false)
  assert.equal(scene.enemyRage,2600)
  assert.equal(scene.autoElapsed,0)
})

test('terminal duel commands retain distinct outcomes and never mutate the conflict',async()=>{
  const {DuelScene}=await import('../src/scenes/duel.js')
  for(const [index,reason,result,message] of [
    [0,'persuaded','勝','說得成功！敵將停止戰鬥。'],
    [2,'surrender','敗','我方投降。'],
    [3,'retreat','敗','我方退卻。'],
  ]){
    const conflict={kind:'siege',qaFixture:true}
    const calls=[]
    const scene=new DuelScene({store:{pendingConflict:conflict},go:target=>calls.push(target),audio:{confirm(){}}})
    scene.weaponSelect=false;scene.modeSelect=false
    scene.ehp=30;scene.php=42;scene.commandOpen=true;scene.commandIndex=index
    const tick=(dt,key=null)=>scene.update(dt,{consume:()=>key,isDown:()=>false})
    tick(16,'c')
    assert.equal(scene.result,result)
    assert.equal(scene.resultReason,reason)
    assert.equal(scene.message,message)
    assert.deepEqual([scene.php,scene.ehp],[42,30])
    scene.finish(result!=='勝')
    assert.equal(scene.resultReason,reason)
    tick(950);assert.deepEqual(calls,[])
    tick(1);tick(1000);assert.deepEqual(calls,['siege'])
    assert.deepEqual(conflict,{kind:'siege',qaFixture:true})
  }
})

test('failed persuasion and taunt remain nonterminal',async()=>{
  const {DuelScene}=await import('../src/scenes/duel.js')
  const scene=new DuelScene({store:{pendingConflict:{kind:'siege',qaFixture:true}},audio:{confirm(){}}})
  for(const [index,rage] of [[0,2200],[1,2600]]){
    scene.commandOpen=true;scene.commandIndex=index
    scene.executeCommand()
    assert.equal(scene.commandOpen,false)
    assert.equal(scene.result,null)
    assert.equal(scene.resultReason,null)
    assert.equal(scene.enemyRage,rage)
    assert.deepEqual([scene.php,scene.ehp],[100,100])
  }
})

test('ordinary duel defeat and victory keep explicit terminal reasons',async()=>{
  const {DuelScene}=await import('../src/scenes/duel.js')
  const lost=new DuelScene({store:{pendingConflict:{kind:'siege',qaFixture:true}},audio:{alert(){},confirm(){}}})
  lost.weaponSelect=false;lost.modeSelect=false
  lost.php=1;lost.ex=lost.px+35
  lost.update(16,{consume:()=>null,isDown:()=>false})
  assert.equal(lost.result,'敗')
  assert.equal(lost.resultReason,'player-defeated')
  assert.equal(lost.message,'我將體力耗盡。')

  const won=new DuelScene({store:{pendingConflict:{kind:'siege',qaFixture:true}},audio:{alert(){},confirm(){}}})
  won.weaponSelect=false;won.modeSelect=false
  won.ehp=11;won.ex=won.px+35
  const queue=['x']
  won.update(16,{consume:()=>queue.shift()??null,isDown:()=>false})
  assert.equal(won.result,'勝')
  assert.equal(won.resultReason,'enemy-defeated')
  assert.equal(won.message,'敵將體力耗盡。')
})


test('documented duel outcomes distinguish unit defeat, army commander loss and capture without settlement',()=>{
  for(const [reason,side] of [['enemy-defeated','defender'],['player-defeated','attacker']]){
    const unknown=duelOutcomeProjection(reason)
    assert.equal(unknown.side,side)
    assert.equal(unknown.officerFate,'death')
    assert.equal(unknown.unitOutcome,'defeated')
    assert.equal(unknown.armyOutcome,null)
    assert.equal(duelOutcomeProjection(reason,'unit-commander').armyOutcome,null)
    assert.equal(duelOutcomeProjection(reason,'army-commander').armyOutcome,'defeated')
    assert.equal(unknown.applied,false)
    assert.ok(Object.isFrozen(unknown))
  }
  const surrendered=duelOutcomeProjection('surrender','army-commander')
  assert.equal(surrendered.officerFate,'captured')
  assert.equal(surrendered.armyOutcome,'officers-captured')
  assert.equal(duelOutcomeProjection('surrender').armyOutcome,null)
  assert.equal(duelOutcomeProjection('enemy-defeated','ruler'),null)
  assert.equal(duelOutcomeProjection('taunt'),null)
})

test('duel withdrawal is a return to retreating unit combat rather than inferred army defeat',()=>{
  const withdrawal=duelOutcomeProjection('retreat','army-commander')
  assert.equal(withdrawal.returnToUnitCombat,true)
  assert.equal(withdrawal.unitOutcome,'retreating')
  assert.equal(withdrawal.moraleEffect,'decrease')
  assert.equal(withdrawal.armyOutcome,null)
  assert.equal(withdrawal.officerFate,null)
  assert.equal(withdrawal.applied,false)
  const persuaded=duelOutcomeProjection('persuaded')
  assert.equal(persuaded.officerFate,'edition-dependent')
  assert.equal(persuaded.armyOutcome,null)
})

test('QA duel records qualitative outcomes locally without inferring a commander or changing the encounter',async()=>{
  const {DuelScene}=await import('../src/scenes/duel.js')
  const conflict=Object.freeze({kind:'siege',qaFixture:true})
  const scene=new DuelScene({store:{pendingConflict:conflict},audio:{confirm(){}}})
  scene.weaponSelect=false;scene.modeSelect=false
  scene.commandOpen=true;scene.commandIndex=3
  scene.executeCommand()
  assert.equal(scene.resultReason,'retreat')
  assert.equal(scene.outcomeProjection.returnToUnitCombat,true)
  assert.equal(scene.outcomeProjection.applied,false)
  assert.equal(scene.outcomeProjection.role,null)
  assert.equal(scene.outcomeProjection.armyOutcome,null)
  const outcome=scene.outcomeProjection
  scene.finish(true,'enemy-defeated')
  assert.equal(scene.outcomeProjection,outcome)
  assert.deepEqual(conflict,{kind:'siege',qaFixture:true})
})


test('taunt prevents explicit opposing retreat until active combat time expires in both QA modes',async()=>{
  const {DuelScene}=await import('../src/scenes/duel.js')
  for(const autoMode of [false,true]){
    const conflict=Object.freeze({kind:'siege',qaFixture:true})
    const calls=[]
    const scene=new DuelScene({store:{pendingConflict:conflict},go:name=>calls.push(name),
      audio:{confirm(){},cancel(){},alert(){},move(){}}})
    scene.weaponSelect=false;scene.modeSelect=false;scene.autoMode=autoMode
    const tick=(dt,...keys)=>scene.update(dt,{consume:()=>keys.shift()??null,isDown:()=>false})
    tick(16,'z');tick(16,'ArrowDown');tick(16,'c')
    assert.equal(scene.enemyRetreatLock,2600)
    assert.equal(scene.enemyRage,2600)
    tick(500,'r')
    assert.equal(scene.result,null)
    assert.equal(scene.enemyRetreatLock,2600)
    assert.match(scene.message,/不能退卻/)
    tick(500,'r','z')
    assert.equal(scene.commandOpen,true)
    tick(3000)
    assert.equal(scene.enemyRetreatLock,2600)
    tick(16,'x')
    // Keep the fighters apart during this deterministic clock check.
    tick(2599)
    assert.equal(scene.enemyRetreatLock,1)
    tick(1)
    assert.equal(scene.enemyRetreatLock,0)
    const health=[scene.php,scene.ehp]
    tick(16,'R')
    assert.equal(scene.resultReason,'enemy-retreat')
    assert.equal(scene.outcomeProjection.side,'defender')
    assert.equal(scene.outcomeProjection.unitOutcome,'retreating')
    assert.equal(scene.outcomeProjection.moraleEffect,'decrease')
    assert.equal(scene.outcomeProjection.armyOutcome,null)
    assert.equal(scene.outcomeProjection.applied,false)
    assert.deepEqual([scene.php,scene.ehp],health)
    tick(951);tick(1000)
    assert.deepEqual(calls,['siege'])
    assert.deepEqual(conflict,{kind:'siege',qaFixture:true})
  }
})

test('failed persuasion is not a taunt retreat lock and opposing retreat remains QA-only',async()=>{
  const {DuelScene}=await import('../src/scenes/duel.js')
  const conflict={kind:'siege',qaFixture:true}
  const scene=new DuelScene({store:{pendingConflict:conflict},audio:{confirm(){}}})
  assert.equal(scene.requestEnemyRetreat(),false)
  scene.weaponSelect=false;scene.modeSelect=false
  scene.commandOpen=true;scene.commandIndex=0
  assert.equal(scene.requestEnemyRetreat(),false)
  scene.executeCommand()
  assert.equal(scene.enemyRage,2200)
  assert.equal(scene.enemyRetreatLock,0)
  assert.equal(scene.requestEnemyRetreat(),true)
  assert.equal(scene.resultReason,'enemy-retreat')
  assert.equal(scene.requestEnemyRetreat(),false)
  const nonqa=new DuelScene({store:{pendingConflict:{kind:'siege'}},audio:{}})
  nonqa.weaponSelect=false;nonqa.modeSelect=false
  assert.equal(nonqa.requestEnemyRetreat(),false)
  assert.equal(nonqa.result,null)
  const outcome=duelOutcomeProjection('enemy-retreat','army-commander')
  assert.equal(outcome.side,'defender')
  assert.equal(outcome.armyOutcome,null)
  assert.equal(outcome.returnToUnitCombat,true)
})
