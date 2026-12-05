import test from 'node:test'
import assert from 'node:assert/strict'
import { GameStore } from '../src/game/store.js'
import { prepareVisualQaStore } from '../src/game/qa-fixtures.js'
import { FieldBattleScene } from '../src/scenes/field-battle.js'
import {
  VISUAL_QA_STATES,
  applyVisualQaState,
  initialSceneForVisualQa,
  storageForVisualQa,
} from '../src/game/qa-state.js'

test('visual QA state catalog covers setup, strategy, march, siege and duel screens',()=>{
  assert.deepEqual(VISUAL_QA_STATES,[
    'title-splash',
    'title-menu',
    'player-count',
    'setup',
    'strategy-map',
    'city-status',
    'country-overview',
    'full-map',
    'officer-list',
    'officer-status',
    'inspection-develop',
    'inspection-welfare',
    'inspection-defense',
    'inspection-educate',
    'inspection-transfer',
    'march-compose',
    'march-officers',
    'march-route-prompt',
    'army-menu',
    'field-battle-speed',
    'field-battle-formation',
    'field-battle-formation-review',
    'field-battle-active',
    'field-battle-move',
    'field-battle-duel',
    'siege-speed',
    'siege-formation',
    'siege-formation-review',
    'siege-month-boundary',
    'duel-weapon',
    'duel-mode',
    'duel-manual',
    'close-battle-formation',
  ])
})

test('QA states resolve to deterministic initial scenes',()=>{
  assert.equal(initialSceneForVisualQa('title-menu'),'title')
  assert.equal(initialSceneForVisualQa('player-count'),'players')
  assert.equal(initialSceneForVisualQa('setup'),'setup')
  assert.equal(initialSceneForVisualQa('strategy-map'),'strategy')
  assert.equal(initialSceneForVisualQa('march-compose'),'strategy')
  assert.equal(initialSceneForVisualQa('inspection-develop'),'strategy')
  assert.equal(initialSceneForVisualQa('field-battle-active'),'field-battle')
  assert.equal(initialSceneForVisualQa('field-battle-duel'),'field-battle')
  assert.equal(initialSceneForVisualQa('siege-speed'),'siege')
  assert.equal(initialSceneForVisualQa('duel-weapon'),'duel')
  assert.equal(initialSceneForVisualQa('duel-mode'),'duel')
  assert.equal(initialSceneForVisualQa('unknown'),'title')
  assert.equal(initialSceneForVisualQa(null),'title')
  assert.equal(initialSceneForVisualQa('close-battle-formation'),'close-battle-qa')
})

test('title QA states fix phase, selection and blink state',()=>{
  const menu={scene:{phase:'splash',selection:1,blink:913}}
  assert.equal(applyVisualQaState(menu,'title-menu'),true)
  assert.equal(menu.scene.phase,'menu')
  assert.equal(menu.scene.selection,0)
  assert.equal(menu.scene.blink,0)
  assert.equal(menu.scene.hasSave,true)

  const splash={scene:{phase:'menu',selection:1,blink:500}}
  assert.equal(applyVisualQaState(splash,'title-splash'),true)
  assert.equal(splash.scene.phase,'splash')
  assert.equal(splash.scene.blink,0)
})

test('player-count and setup QA states reset deterministic controls',()=>{
  const players={scene:{index:2}}
  assert.equal(applyVisualQaState(players,'player-count'),true)
  assert.equal(players.scene.index,0)

  const setup={
    scene:{
      focus:4,scenario:2,difficulty:2,animation:1,speed:2,rulerCursor:5,rulers:new Set([1,2]),
    },
  }
  assert.equal(applyVisualQaState(setup,'setup'),true)
  assert.equal(setup.scene.focus,0)
  assert.equal(setup.scene.scenario,0)
  assert.equal(setup.scene.speed,1)
  assert.equal(setup.scene.rulers.size,0)
})

function strategyApp() {
  const mapCities=[
    {id:'chengdu',name:'成都',x:20,y:20,neighbors:[]},
    {id:'xiangping',name:'襄平',x:60,y:20,neighbors:[]},
  ]
  const store={
    humanFaction:'liu',
    hasGame:()=>true,
    mapProfile:{
      cities:mapCities,
      cityById:Object.fromEntries(mapCities.map((city)=>[city.id,city])),
      villages:[],
    },
    state:{
      cities:{chengdu:{owner:'liu',troops:5000,food:3000,gold:900},xiangping:{owner:'yuan',troops:4200}},
      armies:[],
      openingRosters:{liu:{ruler:'劉備',officers:['關羽','張飛']}},
      cursor:{x:20,y:20},
    },
    assertState(){},
    setCursor(x,y){this.state.cursor={x,y}},
    lockInspectionCategory(category){this.state.inspectionCategory=category;return true},
  }
  return {
    store,
    audio:{confirm(){},move(){},cancel(){},alert(){}},
    scene:{
      app:null,
      view:'map',
      stage:'march',
      infoTab:0,
      infoReturnView:'map',
      infoCommandBrowse:true,
      targetCity:null,
      cityStatusReturnView:'map',
      countryOverviewCursor:0,
      officerListCity:null,
      officerListCursor:4,
      officerStatusRow:null,
      marchArmyId:null,
      armyMenuIndex:4,
      officerCursor:3,
      selectedOfficerNames:[],
      composeFocus:4,
      marchTroops:1000,
      marchFood:300,
      marchGold:100,
      marchFoodDays:30,
      syncCountryOverviewCursorToMap(){this.countryOverviewCursor=2},
      officerListProjection(){return {rows:[{name:'關羽',role:'將'}]}},
      beginInspectionActionDraft(commandId){
        this.actionDraft={commandId}
        this.view='action-draft'
      },
      beginInspectionTransferDraft(){
        this.transferDraft={sourceId:this.targetCity}
        this.view='transfer-draft'
      },
      beginMarchCompose(cityId){
        this.marchFrom=cityId
        this.composeFocus=0
        this.selectedOfficerNames=['劉備']
        this.view='march-compose'
      },
      beginNewMarchRoute(){
        this.marchRoute=[{x:20,y:20}]
        this.view='march-route-prompt'
      },
    },
  }
}

test('strategy QA states select map, city and info views from the first owned city',()=>{
  const map=strategyApp()
  assert.equal(applyVisualQaState(map,'strategy-map'),true)
  assert.equal(map.scene.view,'map')

  const city=strategyApp()
  assert.equal(applyVisualQaState(city,'city-status'),true)
  assert.equal(city.scene.view,'city-status')
  assert.equal(city.scene.targetCity,'chengdu')

  const overview=strategyApp()
  assert.equal(applyVisualQaState(overview,'country-overview'),true)
  assert.equal(overview.scene.view,'info')
  assert.equal(overview.scene.infoTab,0)
  assert.equal(overview.scene.countryOverviewCursor,2)

  const fullMap=strategyApp()
  assert.equal(applyVisualQaState(fullMap,'full-map'),true)
  assert.equal(fullMap.scene.infoTab,1)
})

test('officer QA states derive display rows without inventing new officer data',()=>{
  const list=strategyApp()
  assert.equal(applyVisualQaState(list,'officer-list'),true)
  assert.equal(list.scene.view,'officer-list')
  assert.equal(list.scene.officerListCity,'chengdu')
  assert.equal(list.scene.officerListCursor,0)

  const status=strategyApp()
  assert.equal(applyVisualQaState(status,'officer-status'),true)
  assert.equal(status.scene.view,'officer-status')
  assert.equal(status.scene.officerStatusRow.name,'關羽')
  assert.equal(status.scene.officerStatusRow.role,'將')
})

test('march QA states deterministically open compose, officers, route prompt and army menu',()=>{
  for(const qaState of ['march-compose','march-officers','march-route-prompt']){
    const app=strategyApp()
    assert.equal(applyVisualQaState(app,qaState),true)
    assert.equal(app.scene.stage,'march')
    assert.equal(app.scene.marchFrom,'chengdu')
    if(qaState==='march-compose')assert.equal(app.scene.view,'march-compose')
    if(qaState==='march-officers')assert.equal(app.scene.view,'march-officers')
    if(qaState==='march-route-prompt')assert.equal(app.scene.view,'march-route-prompt')
  }

  const armyMenu=strategyApp()
  armyMenu.store.state.armies=[{
    id:'qa-army',faction:'liu',x:40,y:50,qaFixture:true,
  }]
  assert.equal(applyVisualQaState(armyMenu,'army-menu'),true)
  assert.equal(armyMenu.scene.view,'army-menu')
  assert.equal(armyMenu.scene.marchArmyId,'qa-army')
  assert.deepEqual(armyMenu.store.state.cursor,{x:40,y:50})
})

test('siege QA states reset phase and overlays deterministically',()=>{
  for(const [qaState,phase] of [['siege-speed','speed'],['siege-formation','formation']]){
    const app={scene:{phase:'formation',speedIndex:2,message:'old',conflict:{target:'x'}}}
    assert.equal(applyVisualQaState(app,qaState),true)
    assert.equal(app.scene.phase,phase)
    assert.equal(app.scene.speedIndex,0)
    assert.equal(app.scene.message,'')
  }
})

test('duel QA states reset mode, health and transient command state',()=>{
  for(const [qaState,modeSelect] of [['duel-mode',true],['duel-manual',false]]){
    const app={scene:{
      c:{target:'x'},modeSelect:false,modeIndex:2,autoMode:true,commandOpen:true,
      result:'勝',message:'old',php:12,ehp:5,
    }}
    assert.equal(applyVisualQaState(app,qaState),true)
    assert.equal(app.scene.modeSelect,modeSelect)
    assert.equal(app.scene.modeIndex,0)
    assert.equal(app.scene.autoMode,false)
    assert.equal(app.scene.commandOpen,false)
    assert.equal(app.scene.result,null)
    assert.equal(app.scene.php,100)
    assert.equal(app.scene.ehp,100)
  }
})

test('unknown QA states and missing required scene shapes are inert',()=>{
  assert.equal(applyVisualQaState({scene:{}},'invented-screen'),false)
  assert.equal(applyVisualQaState({scene:{}},'setup'),false)
})

test('visual QA always uses ephemeral storage and never overwrites player saves',()=>{
  const persistent={getItem(){return'old-save'},setItem(){throw Error('unexpected write')}}
  assert.equal(storageForVisualQa(null,persistent),persistent)
  assert.equal(storageForVisualQa('strategy-map',persistent),null)
  assert.equal(storageForVisualQa('title-menu',persistent),null)
  assert.equal(storageForVisualQa('unknown-preview',persistent),null)
})

test('inspection command QA opens reproducible actor-selection previews',()=>{
  const app=strategyApp()
  assert.equal(applyVisualQaState(app,'inspection-develop'),true)
  assert.equal(app.scene.view,'action-draft')
  assert.equal(app.scene.stage,'command')
  assert.equal(app.scene.targetCity,'chengdu')
  assert.equal(app.scene.actionDraft.commandId,'develop')
  assert.equal(app.store.state.inspectionCategory,'domestic')
})

test('field battle QA sets explicit phases without inventing results',()=>{
  for(const [qa,phase] of [
    ['field-battle-speed','speed'],
    ['field-battle-formation','formation'],
    ['field-battle-active','battle'],
  ]){
    const app={
      scene:{phase:'speed',runtime:{phase:'speed'},conflict:{kind:'field'},message:'stale'},
    }
    assert.equal(applyVisualQaState(app,qa),true)
    assert.equal(app.scene.phase,phase)
    assert.equal(app.scene.runtime.phase,phase)
    assert.equal(app.scene.message,'')
    assert.equal('winner' in app.scene.runtime,false)
  }
})

test('transfer QA opens a draft using the selected source city',()=>{
  const app=strategyApp()
  const before=structuredClone(app.store.state.cities)
  assert.equal(applyVisualQaState(app,'inspection-transfer'),true)
  assert.equal(app.scene.view,'transfer-draft')
  assert.equal(app.scene.transferDraft.sourceId,'chengdu')
  assert.deepEqual(app.store.state.cities,before)
})

test('field move QA starts with a real known officer and a temporary cursor',()=>{
  const app={scene:{
    phase:'speed',runtime:{phase:'speed'},
    conflict:{kind:'field',attackerOfficers:['曹操','曹仁']},
    message:'old',window:null,
  }}
  assert.equal(initialSceneForVisualQa('field-battle-move'),'field-battle')
  assert.equal(applyVisualQaState(app,'field-battle-move'),true)
  assert.equal(app.scene.phase,'battle')
  assert.equal(app.scene.window,'move-destination')
  assert.equal(app.scene.runtime.moveDraft.officerName,'曹操')
  assert.deepEqual(app.scene.runtime.moveDraft.target,{x:56,y:104})
})

test('formation QA fixes a real draft and review screen for both battle types',()=>{
  for(const [qa,kind,phase] of [
    ['field-battle-formation','field','edit'],
    ['field-battle-formation-review','field','review'],
    ['siege-formation','siege','edit'],
    ['siege-formation-review','siege','review'],
  ]){
    const app={
      scene:{
        phase:'speed',
        conflict:{kind,attackerOfficers:['曹操','曹仁']},
        runtime:{phase:'speed'},message:'stale',
      },
    }
    assert.equal(applyVisualQaState(app,qa),true)
    assert.equal(app.scene.phase,'formation')
    assert.equal(app.scene.runtime.phase,'formation')
    assert.equal(app.scene.runtime.formationDraft.phase,phase)
    assert.equal(app.scene.runtime.formationDraft.rows.length,2)
    assert.equal(app.scene.runtime.formationDraft.rows[0].officerName,'曹操')
    assert.equal(initialSceneForVisualQa(qa),kind==='field'?'field-battle':'siege')
  }
})

test('duel weapon QA starts before mode choice and never preselects a weapon',()=>{
  const app={scene:{c:{qaFixture:true},modeSelect:true,weaponOptions:[{id:'qa-sword'}],selectedWeapon:{id:'qa-sword'}}}
  assert.equal(applyVisualQaState(app,'duel-weapon'),true)
  assert.equal(app.scene.weaponSelect,true)
  assert.equal(app.scene.modeSelect,false)
  assert.equal(app.scene.selectedWeapon,null)
})

test('siege month-boundary QA opens one day before the engineering stop',()=>{
  const app={scene:{phase:'speed',conflict:{kind:'siege'},runtime:{phase:'speed'}}}
  assert.equal(initialSceneForVisualQa('siege-month-boundary'),'siege')
  assert.equal(applyVisualQaState(app,'siege-month-boundary'),true)
  assert.equal(app.scene.phase,'siege')
  assert.equal(app.scene.runtime.day,29)
  assert.equal(app.scene.runtime.carryoverPending,false)
  assert.equal(storageForVisualQa('siege-month-boundary',{}),null)
})

test('defense QA opens the recurring draft in the military category',()=>{
  const app=strategyApp()
  assert.equal(initialSceneForVisualQa('inspection-defense'),'strategy')
  assert.equal(applyVisualQaState(app,'inspection-defense'),true)
  assert.equal(app.scene.view,'action-draft')
  assert.equal(app.scene.category,'military')
  assert.equal(app.scene.actionDraft.commandId,'defense')
  assert.equal(app.store.state.inspectionCategory,'military')
})

test('field duel visual QA bootstraps an actual frozen named contact with isolated storage',()=>{
  const qa='field-battle-duel'
  const store=new GameStore(storageForVisualQa(qa,{setItem(){throw Error('unexpected write')}}))
  store.newGame({scenarioYear:189,humanFactions:['liu']})
  assert.equal(prepareVisualQaStore(store,qa),true)
  const app={qa,store,audio:{confirm(){},move(){},cancel(){},alert(){}},go(){throw Error('unexpected transition')}}
  app.scene=new FieldBattleScene(app)
  const before=structuredClone(store.state.cities)
  assert.equal(applyVisualQaState(app,qa),true)
  assert.deepEqual(app.scene.closeSquads.duelContact,{attackerName:'測試我將',defenderName:'測試敵將'})
  assert.deepEqual(store.pendingConflict.defenderOfficers,['測試敵將','測試敵將二'])
  assert.equal(app.scene.contactPairs().length,1)
  assert.equal(app.scene.beginLocalDuel(),true)
  assert.deepEqual(store.state.cities,before)
})
