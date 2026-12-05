import { drawDuelArena, drawDuelFighter, drawDuelHitSpark, drawDuelMotionCue } from '../game/battle-art.js'
import { drawDuelWeaponContact } from '../game/duel-contact-art.js'
import { COLORS, SERIF } from '../game/constants.js'
import { drawDuelSpacingCue } from '../game/duel-spacing-art.js'
import { FACTION_BY_ID } from '../game/data.js'
import { DUEL_COMMANDS, DUEL_MODES, DUEL_VIEWPORT, duelWeaponOptions, autoDuelIntent, cycleDuelMode, duelCameraX, duelStartingPositions, duelDirectionalStance, duelGuardMatches, duelQaEnemyStance, duelOutcomeProjection } from '../game/duel-parity.js'
import { mdButton } from '../game/input.js'

export class DuelScene{
  constructor(app){
    this.app=app
    this.c=app.store.pendingConflict
    if(!this.c){app.go('strategy');return}
    const start=duelStartingPositions()
    this.px=start.playerX;this.ex=start.enemyX;this.php=100;this.ehp=100
    this.attackCd=0;this.enemyCd=0;this.guard=false;this.guardStance=null;this.enemyAttackIndex=0
    this.result=null;this.resultReason=null;this.outcomeProjection=null;this.timer=0;this.returnIssued=false;this.commandOpen=false;this.commandIndex=0
    this.message='';this.enemyRage=0;this.enemyRetreatLock=0;this.hitFlash=0;this.hitSide=null
    this.weaponOptions=duelWeaponOptions(this.c)
    this.weaponSelect=true;this.weaponIndex=0;this.selectedWeapon=null
    this.modeSelect=false;this.modeIndex=0;this.autoMode=false;this.autoElapsed=0
  }

  update(dt,input){
    if(this.weaponSelect){this.updateWeaponSelect(input);return}
    if(this.modeSelect){this.updateModeSelect(input);return}
    if(this.result){if(!this.returnIssued){this.timer+=dt;if(this.timer>950){this.returnIssued=true;this.app.go('siege')}}return}
    // Both control modes accept the player's A command. The existing QA
    // simulation stays stopped while the command window is open.
    if(this.commandOpen){this.updateCommandMenu(input);return}
    if(this.autoMode&&this.updateAutoInput(input))return
    const manualKeys=this.autoMode?null:this.readManualInput(input)
    if(!this.autoMode&&manualKeys===null)return
    const opponentRequest=manualKeys?.find(key=>key==='QA_ENEMY_RETREAT'||key==='QA_ENEMY_SURRENDER')
    if(opponentRequest){this.executeQaOpponentRequest(opponentRequest);return}
    this.attackCd=Math.max(0,this.attackCd-dt)
    this.enemyCd=Math.max(0,this.enemyCd-dt)
    this.enemyRage=Math.max(0,this.enemyRage-dt)
    this.enemyRetreatLock=Math.max(0,this.enemyRetreatLock-dt)
    this.hitFlash=Math.max(0,this.hitFlash-dt)
    if(this.hitFlash===0)this.hitSide=null

    if(this.autoMode)this.updateAutoPlayer(dt)
    else this.updateManualPlayer(dt,input,manualKeys)
    if(this.commandOpen)return

    // The isolated QA duel ends before a defeated opponent can act again.
    if(this.ehp<=0){this.finish(true);return}
    this.updateEnemy(dt)
    if(this.php<=0)this.finish(false)
  }

  updateWeaponSelect(input){
    const key=input.consume();if(!key)return
    const b=mdButton(key)
    if(b==='HD'){this.app.toggleHd();return}
    if(b==='B'){this.app.audio.cancel();this.app.go('siege');return}
    const count=this.weaponOptions.length
    if(!count){
      if(b==='A'||b==='C'||b==='START')this.app.audio.alert()
      return
    }
    if(b==='UP'||b==='LEFT'||b==='DOWN'||b==='RIGHT'){
      const delta=b==='UP'||b==='LEFT'?-1:1
      this.weaponIndex=(this.weaponIndex+delta+count)%count
      this.app.audio.move()
      return
    }
    if(b==='A'||b==='C'||b==='START'){
      this.selectedWeapon=this.weaponOptions[this.weaponIndex]
      this.weaponSelect=false
      this.modeSelect=true
      this.app.audio.confirm()
    }
  }

  updateModeSelect(input){
    const key=input.consume();if(!key)return
    const b=mdButton(key)
    if(b==='HD'){this.app.toggleHd();return}
    if(b==='UP'||b==='LEFT'){this.modeIndex=cycleDuelMode(this.modeIndex,-1);this.app.audio.move();return}
    if(b==='DOWN'||b==='RIGHT'){this.modeIndex=cycleDuelMode(this.modeIndex,1);this.app.audio.move();return}
    if(b==='B'){this.modeSelect=false;this.weaponSelect=true;this.app.audio.cancel();return}
    if(b==='A'||b==='C'||b==='START'){
      this.autoMode=DUEL_MODES[this.modeIndex].id==='auto'
      this.modeSelect=false
      this.autoElapsed=0
      this.message=this.autoMode?'自動一騎討ち':'手動一騎討ち'
      this.app.audio.confirm()
    }
  }

  openCommandMenu(){
    this.commandOpen=true
    this.commandIndex=0
    this.message=''
    this.app.audio.confirm()
  }

  updateAutoInput(input){
    // Preflight the queued input just like manual mode. Ignore combat keys
    // before A, preserve menu keys after A, and do not advance combat this frame.
    let opponentRequest=null
    let key=input.consume()
    while(key){
      const b=mdButton(key)
      if(b==='HD')this.app.toggleHd()
      else if(b==='A'){this.openCommandMenu();return true}
      else if(this.c?.qaFixture===true&&!opponentRequest)opponentRequest=this.qaOpponentRequest(key)
      key=input.consume()
    }
    if(opponentRequest){this.executeQaOpponentRequest(opponentRequest);return true}
    return false
  }

  updateCommandMenu(input){
    const key=input.consume();if(!key)return
    const b=mdButton(key)
    if(b==='HD')return this.app.toggleHd()
    if(b==='UP'){this.commandIndex=(this.commandIndex+DUEL_COMMANDS.length-1)%DUEL_COMMANDS.length;this.app.audio.move()}
    if(b==='DOWN'){this.commandIndex=(this.commandIndex+1)%DUEL_COMMANDS.length;this.app.audio.move()}
    if(b==='B'){this.commandOpen=false;this.message='';this.app.audio.cancel()}
    if(b==='C')this.executeCommand()
  }

  readManualInput(input){
    const keys=[]
    let key=input.consume()
    while(key){
      const b=mdButton(key)
      if(b==='HD')this.app.toggleHd()
      else if(b==='A'){
        // Like auto mode, opening a command window consumes no combat time.
        // Earlier queued combat keys in this frame are discarded; later
        // keys stay queued for the menu. This is a QA input convention.
        this.openCommandMenu()
        return null
      }else keys.push(this.c?.qaFixture===true?(this.qaOpponentRequest(key)??b):b)
      key=input.consume()
    }
    return keys
  }

  updateManualPlayer(dt,input,keys=this.readManualInput(input)){
    if(keys===null)return
    if(input.isDown('ArrowLeft'))this.px=Math.max(DUEL_VIEWPORT.edgePadding,this.px-.06*dt)
    if(input.isDown('ArrowRight'))this.px=Math.min(this.ex-22,this.px+.06*dt)
    this.guard=input.isDown('c')||input.isDown('C')
    this.guardStance=this.guard?duelDirectionalStance(input.isDown('ArrowUp'),input.isDown('ArrowDown')):null
    for(const b of keys){
      if(this.ehp<=0)break
      if(b==='B'&&this.attackCd<=0){
        const stance=duelDirectionalStance(input.isDown('ArrowUp'),input.isDown('ArrowDown'))
        this.attack(stance)
      }
      if((b==='UP'||b==='DOWN')&&(input.isDown('x')||input.isDown('X'))&&this.attackCd<=0)this.attack(b==='UP'?'high':'low')
    }
  }

  updateAutoPlayer(dt){
    this.autoElapsed+=dt
    const distance=this.ex-this.px
    const intent=autoDuelIntent(this.autoElapsed,distance)
    this.guard=intent.guard
    this.guardStance=this.guard?'middle':null
    if(intent.move>0)this.px=Math.min(this.ex-22,this.px+.045*dt)
    else if(intent.move<0)this.px=Math.max(DUEL_VIEWPORT.edgePadding,this.px-.04*dt)
    if(intent.attack&&this.attackCd<=0)this.attack(intent.attack,false)
  }

  updateEnemy(dt){
    const d=this.ex-this.px,rage=this.enemyRage>0?1.65:1
    if(d>40)this.ex-=.024*rage*dt
    else if(d<27)this.ex+=.034*dt
    this.ex=Math.max(this.px+22,Math.min(DUEL_VIEWPORT.worldWidth-DUEL_VIEWPORT.edgePadding,this.ex))
    if(d<43&&this.enemyCd<=0){
      this.enemyCd=this.enemyRage>0?430:720
      const stance=duelQaEnemyStance(this.enemyAttackIndex++)
      const blocked=this.c?.qaFixture===true?duelGuardMatches(this.guardStance,stance):this.guard
      const dmg=blocked?2:this.enemyRage>0?12:8
      this.php=Math.max(0,this.php-dmg)
      this.hitFlash=130
      this.hitSide='player'
      this.app.audio.alert()
    }
  }

  attack(stance,withSound=true){
    this.attackCd=330
    const d=this.ex-this.px,reach=stance==='middle'?47:43,damage=stance==='middle'?11:14
    this.message=stance==='high'?'上段！':stance==='low'?'下段！':'中段！'
    if(withSound)this.app.audio.confirm()
    if(d<reach){this.ehp=Math.max(0,this.ehp-damage);this.hitFlash=120;this.hitSide='enemy'}
  }

  // Explicit test controls, not inferred enemy AI decisions or original keys.
  qaOpponentRequest(key){
    if(key==='r'||key==='R')return 'QA_ENEMY_RETREAT'
    if(key==='s'||key==='S')return 'QA_ENEMY_SURRENDER'
    return null
  }

  executeQaOpponentRequest(request){
    if(request==='QA_ENEMY_RETREAT')return this.requestEnemyRetreat()
    if(request==='QA_ENEMY_SURRENDER')return this.requestEnemySurrender()
    return false
  }

  requestEnemySurrender(){
    if(this.c?.qaFixture!==true||this.result||this.weaponSelect||this.modeSelect||this.commandOpen)return false
    this.finish(true,'enemy-surrender');return true
  }

  requestEnemyRetreat(){
    if(this.c?.qaFixture!==true||this.result||this.weaponSelect||this.modeSelect||this.commandOpen)return false
    if(this.enemyRetreatLock>0){this.message='敵將暫不能退卻（罵聲）';this.app.audio.alert();return false}
    this.finish(true,'enemy-retreat');return true
  }

  executeCommand(){
    const command=DUEL_COMMANDS[this.commandIndex]
    this.commandOpen=false;this.app.audio.confirm()
    if(command==='說得'){
      if(this.ehp<=35){this.finish(true,'persuaded')}
      else{this.message='說得失敗！敵將被激怒。';this.enemyRage=2200}
      return
    }
    if(command==='罵聲'){
      this.message='敵將大怒！動作加快。';this.enemyRage=2600
      // HK pp.36–37 / JP p.36: taunt temporarily prevents opponent retreat.
      // Reuse the provisional QA rage duration; not an original timing value.
      this.enemyRetreatLock=2600;return
    }
    if(command==='投降'){this.finish(false,'surrender');return}
    this.finish(false,'retreat')
  }

  finish(win,reason=win?'enemy-defeated':'player-defeated'){
    if(this.result)return
    this.result=win?'勝':'敗'
    this.resultReason=reason
    // QA has no verified commander role; never infer a campaign-wide result.
    this.outcomeProjection=duelOutcomeProjection(reason)
    this.message={
      'enemy-defeated':'敵將體力耗盡。',
      'player-defeated':'我將體力耗盡。',
      persuaded:'說得成功！敵將停止戰鬥。',
      surrender:'我方投降。',
      retreat:'我方退卻。',
      'enemy-retreat':'敵將退卻。',
      'enemy-surrender':'敵將投降。',
    }[reason]??''
  }

  draw(){
    const r=this.app.r,c=r.ctx
    const smallPanel=this.app.assets?.getNineSlice('ui.panels.small',{sourceSlice:32,destEdge:6})
    r.clear('#221510')
    const cameraX=duelCameraX(this.px,this.ex)
    const playerX=this.px-cameraX,enemyX=this.ex-cameraX
    drawDuelArena(r,{x:-cameraX,y:38,width:DUEL_VIEWPORT.worldWidth,height:152})
    r.panel(6,5,308,31,'#050505','#7c5014',smallPanel)
    r.text((this.c?.qaFieldPair?this.c.qaFieldPair.attackerName+' ／ '+this.c.qaFieldPair.defenderName+'・QA':`${this.app.store.mapProfile?.cityById?.[this.c?.target]?.name??''} · 一騎討ち`),160,9,10,'#f1d477','center','top',SERIF,'700')
    const heights={high:'上',middle:'中',low:'下'}
    r.text(`我方 ${String(this.php).padStart(3)}　敵方 ${String(this.ehp).padStart(3)}`+(this.c?.qaFixture===true?`　防 ${heights[this.guardStance]??'—'}　敵預備 ${heights[duelQaEnemyStance(this.enemyAttackIndex)]}　R敵退${this.enemyRetreatLock>0?'鎖':''} S敵降`:''),160,24,6.5,'#e8dec4','center')
    const af=FACTION_BY_ID[this.c?.attacker],df=FACTION_BY_ID[this.c?.defender]
    drawDuelSpacingCue(r,{leftX:playerX,rightX:enemyX,y:171})
    drawDuelFighter(r,{
      x:playerX,y:160,color:af?.color??'#587cc7',flip:false,
      guard:this.guard,attacking:this.attackCd>160,
    })
    drawDuelFighter(r,{
      x:enemyX,y:160,color:df?.color??'#b75f52',flip:true,
      guard:false,attacking:this.enemyCd>500,
    })
    drawDuelMotionCue(r,{
      x:playerX,
      y:160,
      flip:false,
      attacking:this.attackCd>160,
      guard:this.guard,
      color:af?.color??'#f0d28a',
    })
    drawDuelMotionCue(r,{
      x:enemyX,
      y:160,
      flip:true,
      attacking:this.enemyCd>500,
      guard:false,
      color:df?.color??'#f0d28a',
    })
    drawDuelWeaponContact(r,{
      leftX:playerX,
      rightX:enemyX,
      y:141,
      playerAttacking:this.attackCd>160,
      enemyAttacking:this.enemyCd>500,
    })
    if(this.hitFlash>0){c.save();c.globalAlpha=Math.min(.35,this.hitFlash/300);c.fillStyle='#fff2bf';c.fillRect(0,0,320*r.S,224*r.S);c.restore()}
    if(this.hitFlash>0&&this.hitSide){
      drawDuelHitSpark(r,{
        x:this.hitSide==='player'?playerX:enemyX,
        y:126,
        intensity:Math.min(1,this.hitFlash/120),
        color:this.hitSide==='player'?'#ffe2a6':'#fff0bd',
      })
    }
    r.fillRect(0,190,320,34,'rgba(10,8,6,.82)')
    r.text(this.autoMode&&!this.modeSelect?'自動一騎討ち中　A 命令':'←→ 移動　B 攻擊／C 防禦＋↑↓ 段位　A 命令',160,197,6.2,'#eadbb9','center')
    if(this.message)r.text(this.message,160,211,6.5,this.enemyRage>0?'#ff9d72':'#cfc19f','center')
    else if(this.c?.qaFieldPair)r.text('QA 模擬・非原版數值',160,211,6.5,'#cfc19f','center')
    if(this.commandOpen){r.panel(108,61,104,88,'#000','#a96e16',smallPanel);r.text('命令',160,69,9,'#f0d57f','center');DUEL_COMMANDS.forEach((cmd,i)=>r.text(`${i===this.commandIndex?'▶':'　'}${cmd}`,126,88+i*14,8,i===this.commandIndex?COLORS.cyan:'#ddd0ad'))}
    if(this.weaponSelect)this.drawWeaponSelect()
    else if(this.modeSelect)this.drawModeSelect()
    if(this.result){
      const resultLabel=this.resultReason==='enemy-retreat'?'敵退卻':this.resultReason==='retreat'?'退卻':this.resultReason==='surrender'?'投降':this.resultReason==='enemy-surrender'?'敵投降':this.result
      r.shadowText(resultLabel,160,102,34,this.result==='勝'?'#ffe36a':'#da6558','center','middle')
      r.panel(56,126,208,28,'#050505','#7c5014',smallPanel)
      if(this.outcomeProjection)r.text('原版規則：'+this.outcomeProjection.label,160,134,6.5,'#e8dec4','center','middle')
      r.text('測試結果 · 不變更戰略狀態',160,146,6.5,'#e8dec4','center','middle')
    }
    r.scanlines(.018)
  }

  drawWeaponSelect(){
    const r=this.app.r
    const smallPanel=this.app.assets?.getNineSlice('ui.panels.small',{sourceSlice:32,destEdge:6})
    r.panel(76,56,168,110,'#000','#a96e16',smallPanel)
    r.text('選擇武器',160,65,10,'#f0d57f','center','top',SERIF,'700')
    if(!this.weaponOptions.length){
      r.text('武將武器資料尚未校準',160,102,8,'#ddd0ad','center')
      r.text('B 返回',160,150,6,'#918775','center')
      return
    }
    this.weaponOptions.forEach((weapon,i)=>r.text(`${i===this.weaponIndex?'▶':'　'}${weapon.label}`,112,85+i*16,9,i===this.weaponIndex?COLORS.cyan:'#ddd0ad'))
    r.text('測試武器類型 · 未套用數值',160,137,6,'#918775','center')
    r.text('C / A 決定　B 返回',160,150,6,'#918775','center')
  }

  drawModeSelect(){
    const r=this.app.r
    const smallPanel=this.app.assets?.getNineSlice('ui.panels.small',{sourceSlice:32,destEdge:6})
    r.panel(94,66,132,85,'#000','#a96e16',smallPanel)
    r.text('一騎討ち',160,75,10,'#f0d57f','center','top',SERIF,'700')
    DUEL_MODES.forEach((mode,i)=>r.text(`${i===this.modeIndex?'▶':'　'}${mode.label}`,126,98+i*19,9,i===this.modeIndex?COLORS.cyan:'#ddd0ad'))
    r.text('C / A 決定　B 返回',160,139,6,'#918775','center')
  }

}
