import { COLORS, SERIF } from '../game/constants.js'
import { CATEGORY_LABELS, FACTION_BY_ID } from '../game/data.js'
import { mdButton } from '../game/input.js'
import { monthlyCommandPrompt } from '../game/chinese-copy-parity.js'
import { CHINESE_COPY_GAPS } from '../game/chinese-copy-gaps.js'
import { TARGET_INSPECTION_PALETTE, drawTargetHillCluster, drawTargetInspectionFort, drawTargetMapCursor, drawTargetMountainRange } from '../game/map-art.js'
import { inspectionCommandItems, inspectionCommandPath, isInspectionConfirmButton } from '../game/inspection-command-parity.js'
import { inspectionActionDraftStatus, inspectionActionDraftSummary, inspectionDraftCommand, newInspectionActionDraft, transitionInspectionActionDraft } from '../game/inspection-action-draft.js'
import { canonicalInspectionTransferStatus, commitInspectionTransfer, inspectionTransferDraftSummary, newInspectionTransferDraft, transitionInspectionTransferDraft } from '../game/inspection-transfer-draft.js'
import { cityTroopBreakdown } from '../game/city-troop-breakdown.js'
import { newTroopAllocationDraft, commitTroopAllocation } from '../game/troop-allocation.js'
import { trainingPreview } from '../game/training-preview.js'
import { newRecruitmentDraft, recruitmentDraftStatus, transitionRecruitmentDraft } from '../game/recruitment-draft.js'
import { adjustTaxRate } from '../game/tax-parity.js'
import { domesticPlanForCity, isDomesticPlanCommand } from '../game/domestic-plan.js'
import { PRESENTATION_HILL_CLUSTERS, PRESENTATION_MOUNTAIN_RANGES } from '../game/strategy-map-presentation.js'
import { drawStrategyPanel, drawStrategyTextWindow } from '../game/ui-art.js'
import { dispatchTransport, transportRuntimeReady } from '../game/transport-runtime.js'
import { TRANSPORT_LOAD_OPTIONS, transportEligibleDestinations, transportLoadStatus, transportSourceStatus, transportTargetStatus } from '../game/transport-parity.js'
import { MAP_VIEW_H, MAP_VIEW_W, cameraFor, cityWorldPoint, isVisible, toScreen } from '../game/world.js'
import { drawWorldRiver } from '../game/world-art.js'

const CATEGORIES=['domestic','diplomacy','military']
const cursorStep=8
const PRESENTATION_SPEEDS=[['slow','慢'],['normal','普通'],['fast','快']]
const MESSAGE_CHARS_PER_SECOND={slow:16,normal:32,fast:64} // provisional display cadence
export class StrategyScene{
  constructor(app){this.app=app;if(!app.store.hasGame()&&!app.store.load()){app.go('title');return}this.view='map';this.stage=app.store.mode==='inspection'?'survey':'march';this.menuIndex=0;this.category=app.store.inspectionCategoryForActive()??'domestic';this.message='';this.targetCity=null;this.infoTab=0;this.marchFrom=null;this.saveIndex=0;this.commandSubmenu=[];this.infoReturnView='map';this.infoCommandCity=null;this.infoCommandBrowse=false;this.taxRateDraft=0;this.taxRateOriginal=null;this.transportSource=null;this.transportDestination=null;this.transportHint='';this.transportLoadIndex=0;this.actionDraft=null;this.transferDraft=null;this.messageReturnView='map';this.snapCursorToOwnedCity()}
  update(_dt,input){if(!this.app.store.hasGame())return;this.advanceMessageReveal(_dt);const key=input.consume();if(!key)return;const b=mdButton(key);if(b==='HD')return this.app.toggleHd();if(this.view==='message')return this.updateMessage(b);if(this.view==='category')return this.updateCategory(b);if(this.view==='presentation-settings')return this.updatePresentationSettings(b);if(this.view==='target')return this.updateTarget(b);if(this.view==='commands')return this.updateCommands(b);if(this.view==='recruit-draft')return this.updateRecruitmentDraft(b);if(this.view==='training-preview')return this.updateTrainingPreview(b);if(this.view==='action-draft')return this.updateActionDraft(b);if(this.view==='transfer-draft')return this.updateTransferDraft(b);if(this.view==='tax-rate')return this.updateTaxRate(b);if(this.view==='transport-target')return this.updateTransportTarget(b);if(this.view==='transport-load')return this.updateTransportLoad(b);if(this.view==='info')return this.updateInfo(b);if(this.view==='city-status')return this.updateCityStatus(b);if(this.view==='end-confirm')return this.updateEndConfirmation(b);if(this.view==='save')return this.updateSave(b);this.updateMap(b)}
  mapCities(){return this.app.store.mapProfile.cities}
  cityById(id){return this.app.store.mapProfile?.cityById?.[id]??null}
  moveCursor(dx,dy){const s=this.app.store.state;this.app.store.setCursor(s.cursor.x+dx*cursorStep,s.cursor.y+dy*cursorStep);this.app.audio.move()}
  updateMap(b){const store=this.app.store,s=store.state;if(b==='LEFT')this.moveCursor(-1,0);if(b==='RIGHT')this.moveCursor(1,0);if(b==='UP')this.moveCursor(0,-1);if(b==='DOWN')this.moveCursor(0,1);if(b==='B'){this.app.audio.cancel();return}if(this.stage==='survey'){if(b==='A'){this.infoTab=0;this.infoReturnView='map';this.infoCommandCity=null;this.infoCommandBrowse=false;this.view='info';this.app.audio.confirm();return}if(b==='START'){this.infoTab=1;this.infoReturnView='map';this.infoCommandCity=null;this.infoCommandBrowse=false;this.view='info';this.app.audio.confirm();return}if(b==='C'){const city=store.cityAt(s.cursor.x,s.cursor.y,12);if(city){this.targetCity=city.id;this.view='city-status';this.app.audio.confirm()}else{this.stage='command';this.openCategory()}}return}if(this.stage==='command'){if(b==='A'){this.infoTab=0;this.infoReturnView='map';this.infoCommandCity=null;this.infoCommandBrowse=false;this.view='info';this.app.audio.confirm();return}if(b==='START'){this.requestFinishTurn();return}if(b==='C'){const city=store.cityAt(s.cursor.x,s.cursor.y,12),locked=store.inspectionCategoryForActive();if(!city){this.openCategory()}else if(!locked){this.message=CHINESE_COPY_GAPS.commandEntryHint.text();this.view='message';this.app.audio.alert()}else if(s.cities[city.id].owner!==store.humanFaction){this.message=CHINESE_COPY_GAPS.foreignCityCommandRejected.text();this.view='message';this.app.audio.alert()}else{this.category=locked;this.targetCity=city.id;this.view='commands';this.menuIndex=0;this.app.audio.confirm()}}return}if(this.stage==='march'){if(b==='A'){this.infoTab=1;this.infoReturnView='map';this.infoCommandCity=null;this.infoCommandBrowse=false;this.view='info';this.app.audio.confirm();return}if(b==='START'){this.requestFinishTurn();return}if(b==='C'){this.message=CHINESE_COPY_GAPS.retiredAdjacentMarchHint.text();this.view='message';this.app.audio.alert();return}}}
  openCategory(){const locked=this.app.store.inspectionCategoryForActive();this.menuIndex=Math.max(0,CATEGORIES.indexOf(locked??this.category));this.view='category';this.app.audio.confirm()}
  updateMessage(b){if(['A','B','C','START'].includes(b)){this.view=this.messageReturnView??'map';this.messageReturnView='map';this.messageRevealSource=null;this.messageRevealElapsed=0;this.app.audio.confirm()}}
  advanceMessageReveal(dt){
    if(this.view!=='message'){
      this.messageRevealSource=null
      this.messageRevealElapsed=0
      return
    }
    if(this.messageRevealSource!==this.message){
      this.messageRevealSource=this.message
      this.messageRevealElapsed=0
    }
    if(Number.isFinite(dt)&&dt>0)this.messageRevealElapsed+=dt
  }
  visibleMessage(){
    const chars=Array.from(this.message??'')
    const rate=Object.hasOwn(MESSAGE_CHARS_PER_SECOND,this.app.store.state.textSpeed)
      ?MESSAGE_CHARS_PER_SECOND[this.app.store.state.textSpeed]:MESSAGE_CHARS_PER_SECOND.normal
    const elapsed=this.messageRevealSource===this.message?this.messageRevealElapsed??0:0
    return chars.slice(0,Math.floor(elapsed*rate/1000)).join('')
  }
  openPresentationSettings(){
    const state=this.app.store.state
    this.presentationDraft={
      animation:typeof state.animation==='boolean'?state.animation:true,
      textSpeed:PRESENTATION_SPEEDS.some(([id])=>id===state.textSpeed)?state.textSpeed:'normal',
    }
    this.presentationFocus=0
    this.presentationError=''
    this.view='presentation-settings'
    this.app.audio.confirm()
  }
  updatePresentationSettings(b){
    if(b==='B'){
      this.presentationDraft=null
      this.view='category'
      this.app.audio.cancel()
      return
    }
    if(b==='LEFT'||b==='RIGHT'){
      this.presentationFocus=1-this.presentationFocus
      this.app.audio.move()
      return
    }
    if(b==='UP'||b==='DOWN'){
      const draft=this.presentationDraft
      if(this.presentationFocus===0)draft.animation=!draft.animation
      else{
        const index=PRESENTATION_SPEEDS.findIndex(([id])=>id===draft.textSpeed)
        draft.textSpeed=PRESENTATION_SPEEDS[(index+(b==='UP'?2:1))%3][0]
      }
      this.presentationError=''
      this.app.audio.move()
      return
    }
    if(b!=='C')return
    try{this.app.store.setPresentationSettings(this.presentationDraft)}
    catch{
      this.presentationError='設定儲存失敗，請再試。'
      this.app.audio.alert()
      return
    }
    this.presentationDraft=null
    this.view='category'
    this.app.audio.confirm()
  }
  updateCategory(b){if(b==='A'&&this.stage==='command'&&this.app.store.mode==='inspection')return this.openPresentationSettings();if(b==='UP'){this.menuIndex=(this.menuIndex+2)%3;this.app.audio.move()}if(b==='DOWN'){this.menuIndex=(this.menuIndex+1)%3;this.app.audio.move()}if(b==='B'){this.view='map';this.app.audio.cancel();return}if(isInspectionConfirmButton(b)){const next=CATEGORIES[this.menuIndex];if(!this.app.store.lockInspectionCategory(next)){const locked=this.app.store.inspectionCategoryForActive();this.message=CHINESE_COPY_GAPS.commandCategoryLocked.text(CATEGORY_LABELS[locked]);this.view='message';this.app.audio.alert();return}this.category=next;this.view='target';this.app.audio.confirm()}}
  updateTarget(b){if(b==='LEFT')this.moveCursor(-1,0);if(b==='RIGHT')this.moveCursor(1,0);if(b==='UP')this.moveCursor(0,-1);if(b==='DOWN')this.moveCursor(0,1);if(b==='B'){this.view='map';this.app.audio.cancel();return}if(isInspectionConfirmButton(b)){const s=this.app.store.state,city=this.app.store.cityAt(s.cursor.x,s.cursor.y,12);if(!city||s.cities[city.id].owner!==this.app.store.humanFaction){this.message=CHINESE_COPY_GAPS.ownCityRequired.text();this.view='message';this.app.audio.alert();return}this.targetCity=city.id;this.view='city-status';this.message=CHINESE_COPY_GAPS.confirmCategoryAtCity.text(city.name,CATEGORY_LABELS[this.category]);this.app.audio.confirm()}}
  updateCityStatus(b){if(b==='B'){this.view=this.stage==='survey'?'map':'target';this.app.audio.cancel();return}if(isInspectionConfirmButton(b)&&this.stage==='command'&&this.targetCity){this.commandSubmenu=[];this.view='commands';this.menuIndex=0;this.app.audio.confirm()}}
  updateCommands(b){
    const items=inspectionCommandItems(this.category,this.commandSubmenu)
    if(!items.length){this.commandSubmenu=[];this.view='target';this.menuIndex=0;return}
    if(b==='UP'){this.menuIndex=(this.menuIndex-1+items.length)%items.length;this.app.audio.move();return}
    if(b==='DOWN'){this.menuIndex=(this.menuIndex+1)%items.length;this.app.audio.move();return}
    if(b==='B'){
      if(this.commandSubmenu.length){
        const submenuId=this.commandSubmenu[this.commandSubmenu.length-1]
        const parentPath=this.commandSubmenu.slice(0,-1)
        const parent=inspectionCommandItems(this.category,parentPath)
        this.commandSubmenu=parentPath
        this.menuIndex=Math.max(0,parent.findIndex((item)=>item.id===submenuId))
      }else{
        this.view='target'
        this.menuIndex=0
      }
      this.app.audio.cancel()
      return
    }
    if(!isInspectionConfirmButton(b))return
    const item=items[this.menuIndex]
    if(!item)return
    if(item.kind==='submenu'){
      this.commandSubmenu=[...this.commandSubmenu,item.id]
      this.menuIndex=0
      this.app.audio.confirm()
      return
    }
    if(item.kind==='end'){
      this.endConfirmIndex=1
      this.view='end-confirm'
      this.app.audio.confirm()
      return
    }
    if(item.kind==='browser'){
      this.commandSubmenu=[]
      this.infoTab=0
      this.infoReturnView='commands'
      this.infoCommandCity=this.targetCity
      this.infoCommandBrowse=true
      this.syncCountryOverviewCursorToMap?.()
      this.view='info'
      this.app.audio.confirm()
      return
    }
    if(item.kind==='configuration'&&item.id==='tax'){
      this.commandSubmenu=[]
      this.beginTaxRateConfiguration()
      return
    }
    if(item.kind==='workflow'&&item.id==='transport'){
      this.commandSubmenu=[]
      this.beginTransportTargeting()
      return
    }
    if(item.id==='recruit')return this.beginRecruitmentDraft()
    if(item.id==='train')return this.beginTrainingPreview()
    if(item.id==='transfer')return this.beginInspectionTransferDraft()
    if(item.kind==='action'&&inspectionDraftCommand(item.id))return this.beginInspectionActionDraft(item.id)
    this.messageReturnView='map'
    this.message=this.app.store.executeInspection(item.id,this.targetCity)
    this.commandSubmenu=[]
    this.view='message'
    this.app.audio.confirm()
  }
  beginTrainingPreview(){
    const preview=trainingPreview(this.app.store,this.targetCity)
    if(!preview.ok){
      this.message=preview.reason;this.messageReturnView='commands';this.view='message'
      this.app.audio.alert();return
    }
    this.trainingCity=this.targetCity
    this.trainingOfficer=preview.rows[0].name
    this.trainingError=''
    this.view='training-preview'
    this.app.audio.confirm()
  }
  updateTrainingPreview(button){
    if(button==='B'){
      this.trainingCity=null;this.trainingOfficer=null;this.trainingError=''
      this.view='commands';this.app.audio.cancel();return
    }
    const preview=trainingPreview(this.app.store,this.trainingCity)
    if(!preview.ok){this.trainingError=preview.reason;this.app.audio.alert();return}
    const index=preview.rows.findIndex(row=>row.name===this.trainingOfficer)
    if(button==='UP'||button==='DOWN'){
      const next=index<0?0:(index+(button==='UP'?-1:1)+preview.rows.length)%preview.rows.length
      this.trainingOfficer=preview.rows[next].name
      this.trainingError='';this.app.audio.move();return
    }
    if(button==='C'){
      this.trainingError=index<0?'武將已變更，請重新選擇。':'費用與士氣增幅待校準，未執行訓練。'
      this.app.audio.alert()
    }
  }
  drawTrainingPreview(){
    const r=this.app.r,preview=trainingPreview(this.app.store,this.trainingCity)
    const row=preview.rows.find(item=>item.name===this.trainingOfficer)
    drawStrategyPanel(r,42,25,236,174,'#000','#9b6514')
    r.text('軍備 · 訓練（預覽）',160,37,10,'#efd27d','center')
    r.text('金：'+(preview.gold??'—')+'　費用：待校準',160,55,8,'#e5d4ac','center')
    r.text(row?.name??'—',160,78,12,COLORS.cyan,'center')
    r.text('所屬兵：'+(row?.troops??'—')+'　士氣：'+(row?.morale??'—'),160,104,9,'#e5d4ac','center')
    r.text('訓練後士氣：—',160,123,8,'#e5d4ac','center')
    r.text(preview.cityAssignmentVerified?'城內配屬已校準':'暫定名冊／未校準',160,141,7,'#bfa681','center')
    r.text(this.trainingError||preview.reason||'僅預覽，不扣金、不改士氣',160,165,7,'#bfa681','center')
    r.text('↑↓ 選武將　C 查看限制　B 返回',160,185,7,'#a69b86','center')
  }
  beginRecruitmentDraft(){
    try{
      this.troopAllocationDraft=null
      this.recruitmentDraft=newRecruitmentDraft(this.app.store,this.targetCity)
      this.recruitmentError=''
      this.view='recruit-draft'
      this.app.audio.confirm()
    }catch(error){
      this.recruitmentDraft=null
      this.message=error.message
      this.messageReturnView='commands'
      this.view='message'
      this.app.audio.alert()
    }
  }
  updateRecruitmentDraft(button){
    if(!this.recruitmentDraft){this.view='commands';return}
    if(this.troopAllocationDraft){
      const d=this.troopAllocationDraft
      if(button==='B'){this.troopAllocationDraft=null;this.recruitmentError='';this.app.audio.cancel();return}
      if(button==='UP'||button==='DOWN'){
        this.troopAllocationIndex=(this.troopAllocationIndex+(button==='UP'?-1:1)+d.officers.length)%d.officers.length
        this.troopAllocationAmount=d.officers[this.troopAllocationIndex].troops
      }else if(button==='A'){this.troopAllocationStep=this.troopAllocationStep===1?100:1}
      else if(button==='LEFT'||button==='RIGHT'){
        const max=d.officers[this.troopAllocationIndex].troops+d.unassigned
        this.troopAllocationAmount=Math.max(0,Math.min(max,this.troopAllocationAmount+(button==='LEFT'?-1:1)*this.troopAllocationStep))
      }else if(button==='C'){
        try{
          commitTroopAllocation(this.app.store,d,d.officers[this.troopAllocationIndex].name,this.troopAllocationAmount)
          this.troopAllocationDraft=null;this.recruitmentDraft=null;this.recruitmentError=''
          this.message='所屬兵分配已保存（暫定）；不增加兵力，不扣金。'
          this.messageReturnView='commands';this.view='message';this.app.audio.confirm()
        }catch(error){this.recruitmentError=error.message;this.app.audio.alert()}
        return
      }else return
      this.recruitmentError='';this.app.audio.move();return
    }
    if(button==='A'&&this.recruitmentDraft.phase==='amount'){
      try{
        this.troopAllocationDraft=newTroopAllocationDraft(this.app.store,this.recruitmentDraft.cityId)
        this.troopAllocationIndex=0;this.troopAllocationAmount=this.troopAllocationDraft.officers[0].troops
        this.troopAllocationStep=100;this.recruitmentError='';this.app.audio.confirm()
      }catch(error){this.recruitmentError=error.message;this.app.audio.alert()}
      return
    }
    const result=transitionRecruitmentDraft(this.app.store,this.recruitmentDraft,button)
    this.recruitmentDraft=result.draft
    this.recruitmentError=result.reason??''
    if(result.status==='cancelled'){
      this.recruitmentDraft=null
      this.view='commands'
      this.app.audio.cancel()
    }else if(result.status==='invalid')this.app.audio.alert()
    else if(result.status==='updated')this.app.audio.move()
    else if(result.status==='preview-only'){
      this.message='徵兵預覽：'+result.draft.amount+'人；調整對象：'+result.draft.officerName+'。費用及兵力分配尚未校準，不扣金、不增兵。'
      this.recruitmentDraft=null
      this.messageReturnView='commands'
      this.view='message'
      this.app.audio.confirm()
    }
  }
  beginInspectionActionDraft(commandId,{editExisting=false}={}){
    try{
      const previous=domesticPlanForCity(this.app.store,this.targetCity,commandId)
      this.actionDraft=previous&&!editExisting
        ?Object.freeze({cityId:this.targetCity,commandId,phase:'manage',previous})
        :newInspectionActionDraft(this.app.store,this.targetCity,commandId)
      this.view='action-draft'
      this.app.audio.confirm()
    }catch(error){
      this.actionDraft=null
      this.message=error instanceof Error?error.message:'命令準備失敗。'
      this.messageReturnView='commands'
      this.view='message'
      this.app.audio.alert()
    }
  }
  updateActionDraft(button){
    if(!this.actionDraft){this.view='commands';return}
    const d=this.actionDraft
    if(d.phase==='manage'||d.phase==='cancel-plan'){
      if(button==='B'){
        if(d.phase==='cancel-plan')this.actionDraft=Object.freeze({...d,phase:'manage'})
        else{this.actionDraft=null;this.view='commands'}
        this.app.audio.cancel()
      }else if(d.phase==='manage'&&button==='A'){
        this.actionDraft=Object.freeze({...d,phase:'cancel-plan'})
        this.app.audio.confirm()
      }else if(d.phase==='manage'&&button==='C'){
        this.beginInspectionActionDraft(d.commandId,{editExisting:true})
      }else if(d.phase==='cancel-plan'&&button==='C'){
        try{
          this.app.store.clearDomesticPlan(d.cityId,d.commandId,d.previous)
          this.actionDraft=null
          this.message='已解除每月委任。未扣金、未套用效果。'
          this.messageReturnView='commands'
          this.view='message'
          this.app.audio.confirm()
        }catch(error){
          this.message=error instanceof Error?error.message:'解除委任失敗。'
          this.messageReturnView='commands'
          this.actionDraft=null
          this.view='message'
          this.app.audio.alert()
        }
      }
      return
    }
    const gold=this.app.store.state.cities[this.actionDraft.cityId]?.gold
    let result
    try{
      const check=button==='C'?inspectionActionDraftStatus(this.app.store,this.actionDraft):null
      result=check&&!check.ok
        ?{status:'invalid',reason:check.reason,draft:this.actionDraft}
        :transitionInspectionActionDraft(this.actionDraft,button,gold)
    }
    catch(error){
      this.message=error instanceof Error?error.message:'命令準備資料無效。'
      this.messageReturnView='commands'
      this.actionDraft=null
      this.view='message'
      this.app.audio.alert()
      return
    }
    if(result.status==='cancelled'){
      this.actionDraft=null
      this.view='commands'
      this.app.audio.cancel()
    }else if(result.status==='updated'){
      this.actionDraft=result.draft
      this.app.audio.move()
    }else if(result.status==='invalid'){
      this.message=result.reason
      this.messageReturnView='action-draft'
      this.view='message'
      this.app.audio.alert()
    }else if(result.status==='preview-only'){
      const item=inspectionActionDraftSummary(this.actionDraft)
      if(isDomesticPlanCommand(item.commandId)){
        try{
          this.app.store.setDomesticPlan(this.actionDraft)
        }catch(error){
          this.message=error instanceof Error?error.message:'委任儲存失敗。'
          this.messageReturnView='action-draft'
          this.view='message'
          this.app.audio.alert()
          return
        }
        this.message=item.commandLabel+'：已儲存每月委任 '+item.officerName+'，預算金'+item.gold+'。結算未校準，尚不扣金、不執行。'
      }else{
        this.message=item.commandLabel+'：'+item.officerRole+' '+item.officerName+'，預備投入金'+item.gold+'。效果公式尚未校準：本次僅預覽，不扣金、不執行。'
      }
      this.messageReturnView='commands'
      this.actionDraft=null
      this.view='message'
      this.app.audio.confirm()
    }
  }
  beginInspectionTransferDraft(){
    try{
      this.transferDraft=newInspectionTransferDraft(this.app.store,this.targetCity)
      this.view='transfer-draft'
      this.app.audio.confirm()
    }catch(error){
      this.transferDraft=null
      this.message=error instanceof Error?error.message:'武將調動準備失敗。'
      this.messageReturnView='commands'
      this.view='message'
      this.app.audio.alert()
    }
  }
  updateTransferDraft(button){
    if(!this.transferDraft){this.view='commands';return}
    const result=transitionInspectionTransferDraft(this.app.store,this.transferDraft,button)
    if(result.status==='cancelled'){
      this.transferDraft=null
      this.view='commands'
      this.app.audio.cancel()
    }else if(result.status==='updated'){
      this.transferDraft=result.draft
      this.app.audio.move()
    }else if(result.status==='invalid'){
      this.message=result.reason
      this.messageReturnView='transfer-draft'
      this.view='message'
      this.app.audio.alert()
    }else if(result.status==='ready-to-commit'){
      try{
        const summary=commitInspectionTransfer(this.app.store,this.transferDraft)
        this.message=summary.officerName+' 已調動至 '+summary.destinationName+
          (summary.transferredTroops>0?'，所屬兵 '+summary.transferredTroops:'')+'（暫定結算）。'
        this.messageReturnView='commands'
        this.transferDraft=null
        this.view='message'
        this.app.audio.confirm()
      }catch(error){
        this.message=error instanceof Error?error.message:'調動儲存失敗。'
        this.messageReturnView='transfer-draft'
        this.view='message'
        this.app.audio.alert()
      }
    }else if(result.status==='preview-only'){
      const summary=inspectionTransferDraftSummary(this.transferDraft)
      this.message='調動：'+summary.officerName+' → '+summary.destinationName+
        '。城市配屬與到達時間未校準，本次只預覽，不更動武將位置。'
      this.messageReturnView='commands'
      this.transferDraft=null
      this.view='message'
      this.app.audio.confirm()
    }
  }
  beginTaxRateConfiguration(){
    const city=this.app.store.state.cities[this.targetCity]
    this.taxRateOriginal=Number.isInteger(city?.taxRate)?city.taxRate:null
    this.taxRateDraft=this.taxRateOriginal??0
    this.view='tax-rate'
    this.app.audio.confirm()
  }
  updateTaxRate(b){
    if(b==='B'){
      this.view='commands'
      this.taxRateDraft=this.taxRateOriginal??0
      this.app.audio.cancel()
      return
    }
    if(b==='LEFT'||b==='RIGHT'){
      this.taxRateDraft=adjustTaxRate(this.taxRateDraft,b==='RIGHT'?1:-1)
      this.app.audio.move()
      return
    }
    if(!isInspectionConfirmButton(b))return
    try{
      this.app.store.setTaxRate(this.targetCity,this.taxRateDraft)
      this.taxRateOriginal=this.taxRateDraft
      this.view='commands'
      this.app.audio.confirm()
    }catch(error){
      this.message=error instanceof Error?error.message:'稅率設定失敗。'
      this.view='message'
      this.app.audio.alert()
    }
  }
  // A stale command source cannot be recovered by choosing a new destination.
  // Return to owned-city targeting instead of retaining an invalid draft.
  validateTransportSource(sourceId){
    const status=transportSourceStatus(this.app.store,sourceId)
    if(status.ok)return true
    this.transportSource=null
    this.transportDestination=null
    this.transportLoadIndex=0
    this.transportHint=''
    this.targetCity=null
    this.commandSubmenu=[]
    this.menuIndex=0
    this.message=status.reason
    this.messageReturnView='target'
    this.view='message'
    this.app.audio.alert()
    return false
  }
  beginTransportTargeting(){
    this.transportSource=null
    this.transportDestination=null
    this.transportHint=''
    this.transportLoadIndex=0
    if(!this.validateTransportSource(this.targetCity))return
    const destinations=transportEligibleDestinations(this.app.store,this.targetCity)
    if(!destinations.length){
      this.message='運輸至少需要另一座本國城市；目前沒有可選目的地。'
      this.messageReturnView='commands'
      this.view='message'
      this.app.audio.alert()
      return
    }
    this.transportSource=this.targetCity
    this.transportDestination=null
    this.transportLoadIndex=0
    this.transportHint='選擇另一座本國城市。'
    const source=this.cityById(this.transportSource)
    if(source){
      const point=cityWorldPoint(source)
      this.app.store.setCursor(point.x,point.y)
    }
    this.view='transport-target'
    this.app.audio.confirm()
  }
  updateTransportTarget(b){
    if(!this.validateTransportSource(this.transportSource))return
    if(b==='LEFT')this.moveCursor(-1,0)
    if(b==='RIGHT')this.moveCursor(1,0)
    if(b==='UP')this.moveCursor(0,-1)
    if(b==='DOWN')this.moveCursor(0,1)
    if(b==='B'){
      this.view='commands'
      this.transportSource=null
      this.transportDestination=null
      this.transportLoadIndex=0
      this.transportHint=''
      this.app.audio.cancel()
      return
    }
    if(!isInspectionConfirmButton(b))return
    const state=this.app.store.state
    const city=this.app.store.cityAt(state.cursor.x,state.cursor.y,12)
    const status=transportTargetStatus(this.app.store,this.transportSource,city?.id)
    if(!status.ok){
      this.transportHint=status.reason
      this.app.audio.alert()
      return
    }
    this.transportDestination=city.id
    this.transportLoadIndex=0
    this.transportHint=''
    this.view='transport-load'
    this.app.audio.confirm()
  }
  updateTransportLoad(b){
    if(!this.validateTransportSource(this.transportSource))return
    const options=TRANSPORT_LOAD_OPTIONS
    if(b==='UP'||b==='LEFT'){
      this.transportLoadIndex=(this.transportLoadIndex-1+options.length)%options.length
      this.transportHint=''
      this.app.audio.move()
      return
    }
    if(b==='DOWN'||b==='RIGHT'){
      this.transportLoadIndex=(this.transportLoadIndex+1)%options.length
      this.transportHint=''
      this.app.audio.move()
      return
    }
    if(b==='B'){
      this.view='transport-target'
      this.transportDestination=null
      this.transportLoadIndex=0
      this.transportHint='選擇另一座本國城市。'
      this.app.audio.cancel()
      return
    }
    if(!isInspectionConfirmButton(b))return
    const targetStatus=transportTargetStatus(this.app.store,this.transportSource,this.transportDestination)
    if(!targetStatus.ok){
      this.transportDestination=null
      this.transportLoadIndex=0
      this.transportHint=targetStatus.reason
      this.view='transport-target'
      this.app.audio.alert()
      return
    }
    const option=options[this.transportLoadIndex]
    const status=transportLoadStatus(this.app.store,this.transportSource,option?.id)
    if(!status.ok){
      this.transportHint=status.reason
      this.app.audio.alert()
      return
    }
    const from=this.cityById(this.transportSource)?.name??this.transportSource
    const to=this.cityById(this.transportDestination)?.name??this.transportDestination
    if(transportRuntimeReady(this.app.store,this.transportSource,this.transportDestination)){
      try{
        dispatchTransport(this.app.store,{from:this.transportSource,to:this.transportDestination,loadId:option.id})
        this.message=`運輸已出發：${from} → ${to}，${option.label}。（暫定行軍投影）`
      }catch(error){
        this.transportHint=error.message
        this.app.audio.alert()
        return
      }
    }else this.message=`運輸預覽：${from} → ${to}，${option.label}。運輸尚未執行，不扣除資源。`
    this.messageReturnView='commands'
    this.transportSource=null
    this.transportDestination=null
    this.transportLoadIndex=0
    this.transportHint=''
    this.view='message'
    this.app.audio.confirm()
  }
  closeInfo(){
    const returnView=this.infoReturnView??'map'
    if(returnView==='commands'){
      const source=this.infoCommandCity
      if(source&&this.app.store.state.cities[source]?.owner===this.app.store.humanFaction){
        this.targetCity=source
        this.view='commands'
      }else{
        this.targetCity=null
        this.commandSubmenu=[]
        this.menuIndex=0
        this.view='target'
      }
    }else this.view='map'
    this.infoCommandCity=null
    this.infoReturnView='map'
    this.infoCommandBrowse=false
    this.app.audio.cancel()
  }
  updateInfo(b){if(b==='LEFT'){this.infoTab=(this.infoTab+2)%3;this.app.audio.move()}if(b==='RIGHT'){this.infoTab=(this.infoTab+1)%3;this.app.audio.move()}if(b==='B'||b==='A'||b==='C')this.closeInfo()}
  updateEndConfirmation(b){
    if(['LEFT','RIGHT','UP','DOWN'].includes(b)){
      this.endConfirmIndex=1-this.endConfirmIndex
      this.app.audio.move()
      return
    }
    if(b==='B'||(b==='C'&&this.endConfirmIndex!==0)){
      this.view='commands'
      this.app.audio.cancel()
      return
    }
    if(b==='C'&&this.endConfirmIndex===0)this.requestFinishTurn('commands')
  }
  requestFinishTurn(returnView='map'){if(this.app.store.mode==='inspection'&&this.app.store.isLastHumanTurn){this.saveIndex=0;this.saveReturnView=returnView;this.view='save';this.app.audio.confirm();return}this.finishTurn()}
  updateSave(b){if(['LEFT','RIGHT','UP','DOWN'].includes(b)){this.saveIndex=1-this.saveIndex;this.app.audio.move()}if(b==='B'){this.view=this.saveReturnView??'map';this.saveReturnView='map';this.app.audio.cancel();return}if(b==='A'||b==='C'||b==='START'){if(this.saveIndex===0)this.app.store.save();this.saveReturnView='map';this.finishTurn()}}
  finishTurn(){
    try{this.app.store.finishCurrentTurn()}
    catch(error){
      this.message=error.message??'本月結束失敗，請重試。'
      this.messageReturnView='map'
      this.view='message'
      this.app.audio.alert()
      return false
    }
    this.app.audio.confirm()
    if(this.app.store.pendingConflict){this.app.go('strategy');return true}
    this.resetForActiveTurn()
    return true
  }
  resetForActiveTurn(){this.trainingCity=null;this.trainingOfficer=null;this.trainingError='';this.troopAllocationDraft=null;this.recruitmentDraft=null;this.recruitmentError='';this.view='map';this.stage=this.app.store.mode==='inspection'?'survey':'march';this.category=this.app.store.inspectionCategoryForActive()??'domestic';this.menuIndex=0;this.commandSubmenu=[];this.infoReturnView='map';this.infoCommandCity=null;this.infoCommandBrowse=false;this.taxRateDraft=0;this.taxRateOriginal=null;this.transportSource=null;this.transportDestination=null;this.transportHint='';this.transportLoadIndex=0;this.actionDraft=null;this.transferDraft=null;this.messageReturnView='map';this.targetCity=null;this.marchFrom=null;this.snapCursorToOwnedCity()}
  snapCursorToOwnedCity(){const store=this.app.store,city=this.mapCities().find((c)=>store.state.cities[c.id].owner===store.humanFaction);if(city){const p=cityWorldPoint(city);store.setCursor(p.x,p.y)}}
  draw(){if(!this.app.store.hasGame())return;const r=this.app.r;r.clear('#8f6f43');this.drawWorld();this.drawDialog();if(this.view==='category')this.drawCategory();if(this.view==='presentation-settings')this.drawPresentationSettings();if(this.view==='target')this.drawTargetHint();if(this.view==='commands')this.drawCommands();if(this.view==='recruit-draft')this.drawRecruitmentDraft();if(this.view==='training-preview')this.drawTrainingPreview();if(this.view==='action-draft')this.drawActionDraft();if(this.view==='transfer-draft')this.drawTransferDraft();if(this.view==='tax-rate')this.drawTaxRate();if(this.view==='transport-target')this.drawTransportTargetHint();if(this.view==='transport-load')this.drawTransportLoad();if(this.view==='message')this.drawMessage();if(this.view==='info')this.drawInfo();if(this.view==='city-status')this.drawCityStatus();if(this.view==='end-confirm')this.drawEndConfirmation();if(this.view==='save')this.drawSave();r.scanlines(.018)}
  drawWorld(){const r=this.app.r,state=this.app.store.state,camera=cameraFor(state.cursor);r.fillRect(0,0,MAP_VIEW_W,MAP_VIEW_H,'#aa8050');for(const feature of PRESENTATION_MOUNTAIN_RANGES){if(!isVisible(feature,camera,34))continue;const p=toScreen(feature,camera);this.drawMountain(p.x,p.y,feature.variant,feature.scale)}for(const feature of PRESENTATION_HILL_CLUSTERS){if(!isVisible(feature,camera,22))continue;const p=toScreen(feature,camera);this.drawForest(p.x,p.y,feature.variant,feature.scale)}drawWorldRiver(r,{camera,widthScale:1.34});for(const city of this.mapCities()){const wp=cityWorldPoint(city);if(!isVisible(wp,camera,20))continue;const sp=toScreen(wp,camera);this.drawCity(city,sp.x,sp.y)}const cursor=toScreen(state.cursor,camera);drawTargetMapCursor(r,cursor.x,cursor.y,{width:16,height:16,scale:.92})}
  drawMountain(x,y,index=0,scale=1){drawTargetMountainRange(this.app.r,x,y,index,1.02*scale)}
  drawForest(x,y,index=0,scale=1){drawTargetHillCluster(this.app.r,x,y,index,.9*scale)}
  drawCity(city,x,y){const rt=this.app.store.state.cities[city.id],f=FACTION_BY_ID[rt.owner]??FACTION_BY_ID.neutral;drawTargetInspectionFort(this.app.r,x,y,f.color,.88)}
  drawDialog(){const r=this.app.r,s=this.app.store.state,p=s.cursor,city=this.app.store.cityAt(p.x,p.y,12),ruler=FACTION_BY_ID[this.app.store.humanFaction]?.ruler??'';let line1='',line2='';if(this.stage==='survey'){line1=city?`${city.name}的情況。按 C 查看國力。`:'狀況視察：移動方框查看各地。';line2='A 統治國一覽　START 全體地圖　空白處 C 進入本月命令'}else if(this.stage==='command'){const locked=this.app.store.inspectionCategoryForActive();line1=locked?`${ruler}，本月執行「${CATEGORY_LABELS[locked]}」。`:monthlyCommandPrompt(ruler);line2=locked?'把方框移到本國城池按 C　START 結束本月':'把方框移到空白處按 C 決定 內政／外交／軍備'}else{line1=city?`行軍：${city.name}`:'行軍：選擇出發城。';line2='本國城池按 C 編成行軍　START 結束本月'}const box=drawStrategyTextWindow(r,0,MAP_VIEW_H,MAP_VIEW_W,224-MAP_VIEW_H);r.text(line1,box.textX,box.primaryTextY,9,'#171717','left','top',SERIF,'600');r.text(line2,box.textX,box.secondaryTextY,6.5,'#423d37')}
  drawCategory(){const r=this.app.r,ruler=FACTION_BY_ID[this.app.store.humanFaction]?.ruler??'';drawStrategyPanel(r,78,54,164,91,'#000','#a86d14');r.text(monthlyCommandPrompt(ruler),160,64,9,'#f0e2bd','center','top',SERIF,'600');CATEGORIES.forEach((k,i)=>r.text(`${i===this.menuIndex?'▶':'　'}${CATEGORY_LABELS[k]}`,122,88+i*16,10,i===this.menuIndex?COLORS.cyan:'#e9e0c8'));r.text('A 動畫／表示速度',160,136,6,'#887f6d','center')}
  drawTargetHint(){const r=this.app.r;drawStrategyPanel(r,72,184,176,31,'#000','#9b6514');r.text(`${CATEGORY_LABELS[this.category]}：選擇本國城池`,160,192,8,COLORS.cyan,'center');r.text('C 決定　B 返回',160,205,6,'#9c927f','center')}
  drawCityStatus(){const r=this.app.r,city=this.cityById(this.targetCity),rt=this.app.store.state.cities[this.targetCity],f=FACTION_BY_ID[rt?.owner]??FACTION_BY_ID.neutral;drawStrategyPanel(r,54,38,212,126,'#020202','#b07118');r.text(city?.name??'',160,48,15,'#f0d477','center','top',SERIF,'700');r.text(f?.label??'',160,70,8,f?.color??'#fff','center');const rows=[['兵力',rt?.troops],['金',rt?.gold],['米',rt?.food],['產值',rt?.development],['統治',rt?.rule],['防衛',rt?.defense],['訓練',rt?.training]];rows.forEach(([label,value],i)=>{const col=i<4?0:1,row=col===0?i:i-4;r.text(label,75+col*101,91+row*15,7,'#9e947e');r.text(value??'—',139+col*101,91+row*15,7,'#eee2c3','right')});r.text(this.stage==='command'?'C 繼續選命令　B 返回':'B/C 返回',160,148,6,'#847b69','center')}
  drawCommands(){
    const r=this.app.r
    const items=inspectionCommandItems(this.category,this.commandSubmenu)
    const path=inspectionCommandPath(this.category,this.commandSubmenu).join(' · ')
    const h=35+items.length*14
    const y=Math.max(22,105-h/2)
    drawStrategyPanel(r,88,y,144,h,'#000','#9b6514')
    r.text(`${this.cityById(this.targetCity)?.name??''} · ${path}`,160,y+8,7.5,'#e8cc73','center')
    items.forEach((item,i)=>{
      const active=i===this.menuIndex
      const rowY=y+24+i*14
      if(active)r.text('▶',102,rowY,7,COLORS.cyan)
      r.text(item.label,119,rowY,8,active?COLORS.cyan:'#e8dfc8')
      if(item.kind==='submenu')r.text('›',213,rowY,8,active?COLORS.cyan:'#9c927f','right')
    })
  }
  drawRecruitmentDraft(){
    const d=this.recruitmentDraft
    if(!d)return
    const r=this.app.r,store=this.app.store
    const status=recruitmentDraftStatus(store,d)
    const city=this.cityById(d.cityId)
    if(this.troopAllocationDraft){
      const a=this.troopAllocationDraft,row=a.officers[this.troopAllocationIndex]
      drawStrategyPanel(r,42,25,236,174,'#000','#9b6514')
      r.text('軍備 · 所屬兵分配（暫定）',160,37,10,'#efd27d','center')
      r.text(row.name+'　↑↓ 選武將',160,62,9,'#e5d4ac','center')
      r.text('原有 '+row.troops+'　城內總兵 '+a.total,160,83,8,'#e5d4ac','center')
      r.text('分配：'+this.troopAllocationAmount,160,103,12,COLORS.cyan,'center')
      r.text('剩餘未分配：'+(a.unassigned+row.troops-this.troopAllocationAmount),160,123,8,'#e5d4ac','center')
      r.text('←→ ±'+this.troopAllocationStep+'　A 切換步長',160,145,7,'#bfa681','center')
      r.text(this.recruitmentError||'不徵新兵、不扣金；上限待校準',160,165,7,this.recruitmentError?'#ed9a83':'#bfa681','center')
      r.text('C 保存　B 取消',160,185,7,'#a69b86','center')
      return
    }
    drawStrategyPanel(r,42,25,236,174,'#000','#9b6514')
    r.text('軍備 · 徵兵　'+(city?.name??'—'),160,37,10,'#efd27d','center')
    r.text('金：'+(status.ok?store.state.cities[d.cityId].gold:'—')+'　費用：待校準',160,55,8,'#e5d4ac','center')
    r.text('徵兵數：'+d.amount,160,74,12,COLORS.cyan,'center')
    if(d.phase==='amount'){
      r.text('←→ ±100　↑↓ ±1000',160,99,8,'#e5d4ac','center')
      r.text('每次以100人為單位',160,117,7,'#bfa681','center')
      if(store.mapProfile?.canonical)r.text('A 調整已有兵力（暫定）',160,140,7,'#bfa681','center')
    }else{
      r.text('現役兵：—　後備兵：—',160,95,8,'#e5d4ac','center')
      r.text('調整對象：'+d.officerName,160,114,9,COLORS.cyan,'center')
      const breakdown=cityTroopBreakdown(store,d.cityId)
      const current=breakdown.officers.find(row=>row.name===d.officerName)?.troops??'—'
      r.text('目前兵力：'+current+'　↑↓ 選武將',160,133,6.5,'#bfa681','center')
      r.text(d.cityAssignmentVerified?'城內配屬已校準':'暫定勢力名冊',160,148,6,'#bfa681','center')
    }
    r.text(this.recruitmentError||'僅準備預覽，不會執行徵兵',160,165,7,this.recruitmentError?'#ed9a83':'#bfa681','center')
    r.text('C 下一步／確認　B 返回／取消',160,185,7,'#a69b86','center')
  }
  drawActionDraft(){
    const d=this.actionDraft
    if(!d)return
    const r=this.app.r,cmd=inspectionDraftCommand(d.commandId)
    if(d.phase==='manage'||d.phase==='cancel-plan'){
      drawStrategyPanel(r,47,25,226,175,'#000','#9b6514')
      r.text((this.cityById(d.cityId)?.name??'')+' · '+cmd.label,160,36,11,'#efd27d','center','top',SERIF,'700')
      r.text(d.phase==='cancel-plan'?'確認解除每月委任？':'現有每月委任',160,70,10,COLORS.cyan,'center')
      r.text('執行武將：'+d.previous.officerName,160,96,8,'#e5d4ac','center')
      r.text('每月預算：'+d.previous.gold,160,115,8,'#e5d4ac','center')
      r.text('尚未執行，不涉及資源結算',160,143,7,'#bfa681','center')
      r.text(d.phase==='cancel-plan'?'C 確認解除　B 返回':'C 修改　A 解除　B 返回',160,185,7,'#a69b86','center')
      return
    }
    const actor=d.candidates[d.officerIndex]
    const role=cmd.officerRole==='target-non-ruler'?'教育對象':'執行武將'
    drawStrategyPanel(r,47,25,226,175,'#000','#9b6514')
    r.text((this.cityById(d.cityId)?.name??'')+' · '+cmd.label,160,36,11,'#efd27d','center','top',SERIF,'700')
    r.text(d.cityAssignmentVerified?'城內武將已校準':'臨時勢力名冊，城市配屬未校準',160,55,6,'#bfa681','center')
    if(d.phase==='officer'){
      r.text(role+'：↑↓ 選擇',160,70,8,COLORS.cyan,'center')
      const start=Math.max(0,Math.min(d.candidates.length-7,d.officerIndex-3))
      d.candidates.slice(start,start+7).forEach((item,i)=>{
        const selected=i+start===d.officerIndex
        r.text((selected?'▶ ':'　 ')+item.name,105,88+i*13,8,selected?COLORS.cyan:'#ddd0ad')
      })
    }else if(d.phase==='gold'){
      r.text(role+'：'+actor.name,160,79,8,'#e5d4ac','center')
      r.text(isDomesticPlanCommand(d.commandId)?'每月預算':'投入金',160,98,8,'#b7aa89','center')
      r.text(String(d.gold),160,116,17,COLORS.cyan,'center','top',SERIF,'700')
      r.text('←→ ±1　↑↓ ±100',160,145,7,'#e5d4ac','center')
    }else{
      r.text(isDomesticPlanCommand(d.commandId)?'每月委任核對':'準備命令預覽',160,81,9,COLORS.cyan,'center')
      r.text(role+'：'+actor.name,160,105,8,'#e5d4ac','center')
      r.text((isDomesticPlanCommand(d.commandId)?'每月預算：':'投入金：')+d.gold,160,124,8,'#e5d4ac','center')
      r.text(d.commandId==='defense'?'暫定委任流程，原版輸入未校準':isDomesticPlanCommand(d.commandId)?'確認儲存委任，暫不結算':'尚無效果公式，確認也不會執行',160,147,6.5,'#bf9a72','center')
    }
    r.text('C 下一步／確認　B 返回／取消',160,185,6,'#a69b86','center')
  }
  drawTransferDraft(){
    const draft=this.transferDraft
    if(!draft)return
    const r=this.app.r
    const actor=draft.candidates[draft.officerIndex]
    const destination=draft.destinations[draft.destinationIndex]
    drawStrategyPanel(r,48,27,224,173,'#000','#9b6514')
    r.text('內政 · 調動',160,37,11,'#efd27d','center','top',SERIF,'700')
    const source=this.cityById(draft.sourceId)?.name??draft.sourceId
    r.text('出發：'+source,160,56,8,'#e5d4ac','center')
    if(draft.phase==='officer'){
      r.text('選擇武將',160,73,8,COLORS.cyan,'center')
      const start=Math.max(0,Math.min(draft.candidates.length-7,draft.officerIndex-3))
      draft.candidates.slice(start,start+7).forEach((entry,i)=>{
        const active=i+start===draft.officerIndex
        r.text((active?'▶ ':'　 ')+entry.name,99,90+i*13,8,active?COLORS.cyan:'#ddd0ad')
      })
    }else if(draft.phase==='destination'){
      r.text('武將：'+actor.name,160,75,8,'#e5d4ac','center')
      r.text('選擇另一座本國城',160,91,7,COLORS.cyan,'center')
      const start=Math.max(0,Math.min(draft.destinations.length-5,draft.destinationIndex-2))
      draft.destinations.slice(start,start+5).forEach((entry,i)=>{
        const active=i+start===draft.destinationIndex
        r.text((active?'▶ ':'　 ')+entry.name,106,109+i*13,8,active?COLORS.cyan:'#ddd0ad')
      })
    }else{
      const settlement=canonicalInspectionTransferStatus(this.app.store,draft)
      r.text(settlement?.ok?'調動核對（暫定）':'準備命令預覽',160,83,9,COLORS.cyan,'center')
      r.text(actor.name+' → '+destination.name,160,112,9,'#e5d4ac','center')
      if(draft.reviewedTroops!=null)r.text('所屬兵：'+draft.reviewedTroops,160,130,8,'#e5d4ac','center')
      r.text(settlement?.ok?'確認後調動；原版時序未校準':settlement?'條件未滿足，確認將顯示原因':'原版移動時序未校準，確認不會調動',160,146,6.5,'#bf9a72','center')
    }
    r.text(draft.cityAssignmentVerified?'城內配屬已校準':'勢力名冊代替城內配屬（暫定）',
      160,179,6,'#a69b86','center')
    r.text('C 下一步／確認　B 返回／取消',160,192,6,'#a69b86','center')
  }
  drawTaxRate(){
    const r=this.app.r
    const city=this.cityById(this.targetCity)
    drawStrategyPanel(r,84,66,152,91,'#000','#9b6514')
    r.text(`${city?.name??'—'} · 稅率`,160,77,10,'#efd27d','center','top',SERIF,'700')
    r.text(`${this.taxRateDraft}%`,160,103,20,COLORS.cyan,'center','top',SERIF,'700')
    const previous=this.taxRateOriginal==null?'未設定':`${this.taxRateOriginal}%`
    r.text(`目前：${previous}`,160,130,6,'#9c927f','center')
    r.text('← → 調整　C 決定　B 取消',160,143,6,'#b9ad91','center')
  }
  drawTransportTargetHint(){
    const r=this.app.r
    const source=this.cityById(this.transportSource)
    drawStrategyPanel(r,52,181,216,37,'#000','#9b6514')
    r.text(`運輸：${source?.name??'—'} → 選擇本國城`,160,189,7.5,COLORS.cyan,'center')
    r.text(this.transportHint||'C 決定　B 返回',160,203,6,'#b5a88b','center')
  }
  drawTransportLoad(){
    const r=this.app.r
    const source=this.cityById(this.transportSource)
    const destination=this.cityById(this.transportDestination)
    const runtime=this.app.store.state.cities[this.transportSource]
    drawStrategyPanel(r,75,47,170,128,'#000','#9b6514')
    r.text(`${source?.name??'—'} → ${destination?.name??'—'}`,160,58,9,'#efd27d','center','top',SERIF,'700')
    r.text(`所持　金${runtime?.gold??0}　米${runtime?.food??0}`,160,75,6.5,'#a99d82','center')
    TRANSPORT_LOAD_OPTIONS.forEach((option,index)=>{
      const active=index===this.transportLoadIndex
      const available=transportLoadStatus(this.app.store,this.transportSource,option.id).ok
      const color=active?COLORS.cyan:available?'#e8dfc8':'#625d54'
      r.text(`${active?'▶':'　'}${option.label}`,105,94+index*19,8,color)
      if(!available)r.text('不足',218,94+index*19,6,'#7b6155','right')
    })
    r.text(this.transportHint||'↑↓ 選擇　C 決定　B 返回',160,157,6,'#b5a88b','center')
  }
  drawPresentationSettings(){
    const r=this.app.r,draft=this.presentationDraft
    if(!draft)return
    drawStrategyPanel(r,56,53,208,118,'#000','#b07118')
    r.text('設定',160,62,11,'#f0d477','center','top',SERIF,'700')
    r.text('動畫',108,82,10,this.presentationFocus===0?COLORS.cyan:'#e9e0c8','center')
    r.text('表示速度',211,82,10,this.presentationFocus===1?COLORS.cyan:'#e9e0c8','center')
    r.text(draft.animation?'看':'不看',108,104,12,this.presentationFocus===0?COLORS.cyan:'#e9e0c8','center')
    r.text(PRESENTATION_SPEEDS.find(([id])=>id===draft.textSpeed)?.[1]??'普通',211,104,12,this.presentationFocus===1?COLORS.cyan:'#e9e0c8','center')
    r.text(this.presentationError||'←→ 選項　↑↓ 變更　C 決定　B 取消',160,149,7,this.presentationError?'#ed9a83':'#9e947e','center')
  }
  drawMessage(){const r=this.app.r;drawStrategyPanel(r,40,77,240,65,'#000','#b07118');r.wrapText(this.visibleMessage(),160,90,208,11,8,'#f0e4c5','center');r.text('A / B / C 關閉',160,126,6,'#8a806e','center')}
  drawInfo(){
    const r=this.app.r,s=this.app.store.state
    drawStrategyPanel(r,18,20,284,170,'#020202','#b07118')
    const tabs=['統治國一覽','全體地圖','武將狀態']
    tabs.forEach((title,index)=>r.text(title,66+index*94,30,8,index===this.infoTab?COLORS.cyan:'#777','center'))
    r.line(28,45,292,45,'#7b4e12',1)
    if(this.infoTab===0){
      const list=this.mapCities().filter((city)=>s.cities[city.id].owner===this.app.store.humanFaction).slice(0,15)
      list.forEach((city,index)=>{
        const runtime=s.cities[city.id],col=index>=8?1:0,row=index%8
        r.text(`${city.name} 兵${runtime.troops}`,34+col*133,56+row*14,7,'#e8dfc8')
      })
    }else{
      r.text('此頁由專用 parity renderer 提供',160,96,7,'#9e9582','center')
    }
    r.text('← → 切換　A/B/C 返回',160,176,6,'#887f6d','center')
  }
  drawEndConfirmation(){
    const r=this.app.r
    drawStrategyPanel(r,79,73,162,76,'#000','#b07118')
    r.text('結束本月的命令？',160,84,10,'#eee2c3','center','top',SERIF,'600')
    ;['是','否'].forEach((label,index)=>r.text((index===this.endConfirmIndex?'▶':'　')+label,160,106+index*15,8,index===this.endConfirmIndex?COLORS.cyan:'#d4c8a9','center'))
  }
  drawSave(){const r=this.app.r;drawStrategyPanel(r,79,73,162,76,'#000','#b07118');r.text('是否保存遊戲？',160,84,10,'#eee2c3','center','top',SERIF,'600');['是','否'].forEach((v,i)=>r.text(`${i===this.saveIndex?'▶':'　'}${v}`,160,106+i*15,8,i===this.saveIndex?COLORS.cyan:'#d4c8a9','center'))}
}
