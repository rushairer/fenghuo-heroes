import { COLORS, SERIF } from '../game/constants.js'
import { FACTION_BY_ID } from '../game/data.js'
import { mdButton } from '../game/input.js'
import { openingOfficerListForCity } from '../game/officer-roster.js'
import { cityTroopBreakdown } from '../game/city-troop-breakdown.js'
import { drawStrategyPanel } from '../game/ui-art.js'
import { dailyFoodFor, deployedOfficerNames, marchOfficerLimit, queueMarch, rerouteArmy } from '../game/march.js'
import { foodForDays, maxFoodDaysForStock } from '../game/parity.js'
import { cityWorldPoint } from '../game/world.js'
import { MARCH_RUNTIME_PROJECTION } from '../game/march-runtime-projection.js'
import { StrategyScene as MarchStrategyScene } from './strategy-march.js'

const ROUTE_STEP = MARCH_RUNTIME_PROJECTION.routeStepWorld
const GOLD_STEPS = [1, 10, 100, 1000]
const TROOP_STEPS = [100, 10, 1]
const FOOD_DAY_STEPS = [1, 10, 100]

export class StrategyScene extends MarchStrategyScene {
  constructor(app) {
    super(app)
    this.marchFoodDays = 0
    this.routePromptReturnView = 'march-compose'
    this.officerCursor = 0
    this.selectedOfficerNames = []
  }

  update(dt, input) {
    if (this.view === 'march-officers') return this.updateMarchOfficers(input)
    if (this.view !== 'march-route-prompt') return super.update(dt, input)
    const key = input.consume()
    if (!key) return
    const b = mdButton(key)
    if (b === 'HD') return this.app.toggleHd()
    if (b === 'B') {
      this.view = this.routePromptReturnView
      this.app.audio.cancel()
      return
    }
    if (b === 'A' || b === 'C' || b === 'START') {
      this.view = 'march-route'
      this.app.audio.confirm()
    }
  }

  // B is a cancel/back button only. On the root strategy map it must never
  // abandon the current game or jump back to the title screen.
  updateMap(b) {
    if (b === 'B') {
      this.app.audio.cancel()
      return
    }
    return super.updateMap(b)
  }

  availableOfficerNames() {
    const store=this.app.store
    const projection=openingOfficerListForCity(store,this.marchFrom)
    const deployed=deployedOfficerNames(store,store.humanFaction)
    const names=projection.rows.map((row)=>row.name).filter((name)=>name&&!deployed.has(name))
    if(names.length)return names
    if(projection.cityAssignmentVerified||projection.rows.length)return []
    const fallbackRuler=FACTION_BY_ID[store.humanFaction]?.ruler
    return fallbackRuler&&!deployed.has(fallbackRuler)?[fallbackRuler]:[]
  }

  officerCount() {
    return Math.max(1, this.selectedOfficerNames.length)
  }

  reconcileMarchOfficers(available) {
    const allowed=new Set(available)
    this.selectedOfficerNames=this.selectedOfficerNames.filter((name)=>allowed.has(name))
    this.officerCursor=available.length
      ?Math.max(0,Math.min(this.officerCursor,available.length-1))
      :0
    const city=this.app.store.state.cities[this.marchFrom]
    const count=this.officerCount()
    this.marchFoodDays=Math.min(this.marchFoodDays,maxFoodDaysForStock(this.marchTroops,count,city?.food??0))
    this.marchFood=foodForDays(this.marchTroops,count,this.marchFoodDays)
  }

  // Read the exact personal balances, not a guessed division of the city total.
  // Positive dispatch still respects the existing provisional garrison guard.
  exactMarchAllocation() {
    const store=this.app.store, city=store.state.cities[this.marchFrom]
    const breakdown=cityTroopBreakdown(store,this.marchFrom)
    const names=this.selectedOfficerNames
    if(breakdown.status!=='explicit-allocation'||!names.length||
      new Set(names).size!==names.length||city?.owner!==store.humanFaction)return null
    const rows=names.map(name=>({name,troops:breakdown.officers.find(row=>row.name===name)?.troops}))
    if(!rows.every(row=>Number.isSafeInteger(row.troops)&&row.troops>=0))return null
    const total=rows.reduce((sum,row)=>sum+row.troops,0)
    if(!Number.isSafeInteger(total)||total<=0||total>city.troops-100)return null
    return {rows,total}
  }

  beginMarchCompose(cityId) {
    const city = this.app.store.state.cities[cityId]
    if(!city||!Number.isSafeInteger(city.troops)||city.troops<0){
      this.message='城內兵力資料無效。'
      this.view='message'
      this.app.audio.alert()
      return
    }
    super.beginMarchCompose(cityId)
    this.reviewedMarchAllocation = null
    this.marchGoldStep = 1
    this.marchTroopStep = 100
    this.marchFoodDayStep = 1
    const available = this.availableOfficerNames()
    this.officerCursor = 0
    this.selectedOfficerNames = available.length && marchOfficerLimit(this.app.store,cityId)!==0 ? [available[0]] : []
    const count = this.officerCount()
    const daily = dailyFoodFor(this.marchTroops, count)
    this.marchFoodDays = Math.min(
      maxFoodDaysForStock(this.marchTroops, count, city?.food ?? 0),
      Math.max(0, Math.floor((this.marchFood ?? 0) / Math.max(1, daily))),
    )
    this.marchFood = foodForDays(this.marchTroops, count, this.marchFoodDays)
  }

  updateMarchCompose(b) {
    const city = this.app.store.state.cities[this.marchFrom]
    if (!city) {
      this.view = 'map'
      return
    }
    if (b === 'UP') {
      this.composeFocus = (this.composeFocus + 4) % 5
      this.app.audio.move()
    }
    if (b === 'DOWN') {
      this.composeFocus = (this.composeFocus + 1) % 5
      this.app.audio.move()
    }
    if ((b === 'A' || b === 'C' || b === 'START') && this.composeFocus === 0) {
      this.view = 'march-officers'
      this.officerCursor = 0
      this.app.audio.confirm()
      return
    }
    if (b === 'LEFT' || b === 'RIGHT') {
      const delta = b === 'RIGHT' ? 1 : -1
      const count = this.officerCount()
      if (this.composeFocus === 1) {
        if (!Number.isSafeInteger(city.troops) || city.troops < 0) {
          this.app.audio.alert()
          return
        }
        this.reviewedMarchAllocation = null
        const step = this.marchTroopStep ?? 100
        this.marchTroops = Math.max(0, Math.min(city.troops - 100, this.marchTroops + delta * step))
        const maxDays = maxFoodDaysForStock(this.marchTroops, count, city.food)
        this.marchFoodDays = Math.min(this.marchFoodDays, maxDays)
      }
      if (this.composeFocus === 2) {
        const step = this.marchGoldStep ?? 1
        if (!Number.isSafeInteger(city.gold) || city.gold < 0) {
          this.app.audio.alert()
          return
        }
        this.marchGold = Math.max(0, Math.min(city.gold, this.marchGold + delta * step))
      }
      if (this.composeFocus === 3) {
        const maxDays = maxFoodDaysForStock(this.marchTroops, count, city.food)
        if (!Number.isSafeInteger(city.food) || city.food < 0) {
          this.app.audio.alert()
          return
        }
        this.marchFoodDays = Math.max(0, Math.min(maxDays, this.marchFoodDays + delta * (this.marchFoodDayStep ?? 1)))
      }
      this.marchFood = foodForDays(this.marchTroops, count, this.marchFoodDays)
      this.app.audio.move()
    }
    if (b === 'START' && this.composeFocus === 1) {
      const allocation=this.exactMarchAllocation()
      if(!allocation){
        this.app.audio.alert()
        return
      }
      this.reviewedMarchAllocation=allocation
      this.marchTroops=allocation.total
      this.reconcileMarchOfficers(this.availableOfficerNames())
      this.app.audio.confirm()
      return
    }
    if ((b === 'A' || b === 'C') && this.composeFocus === 1) {
      const index = TROOP_STEPS.indexOf(this.marchTroopStep ?? 100)
      this.marchTroopStep = TROOP_STEPS[(index + 1) % TROOP_STEPS.length]
      this.app.audio.move()
      return
    }
    if ((b === 'A' || b === 'C') && this.composeFocus === 2) {
      const index = GOLD_STEPS.indexOf(this.marchGoldStep ?? 1)
      this.marchGoldStep = GOLD_STEPS[(index + 1) % GOLD_STEPS.length]
      this.app.audio.move()
      return
    }
    if ((b === 'A' || b === 'C') && this.composeFocus === 3) {
      const index = FOOD_DAY_STEPS.indexOf(this.marchFoodDayStep ?? 1)
      this.marchFoodDayStep = FOOD_DAY_STEPS[(index + 1) % FOOD_DAY_STEPS.length]
      this.app.audio.move()
      return
    }
    if (b === 'B') {
      this.view = 'map'
      this.app.audio.cancel()
      return
    }
    if ((b === 'C' || b === 'A' || b === 'START') && this.composeFocus === 4) {
      this.reconcileMarchOfficers(this.availableOfficerNames())
      if(!this.selectedOfficerNames.length){
        this.message='沒有可出陣的武將。已隨其他部隊出陣的武將不能重複編入。'
        this.view='message'
        this.app.audio.alert()
        return
      }
      const limit=marchOfficerLimit(this.app.store,this.marchFrom)
      if(limit!==null&&this.selectedOfficerNames.length>limit){
        this.message='出陣須留一名武將；請重新選擇。'
        this.view='message'
        this.app.audio.alert()
        return
      }
      this.beginNewMarchRoute()
    }
  }

  updateMarchOfficers(input) {
    const key = input.consume()
    if (!key) return
    const b = mdButton(key)
    if (b === 'HD') return this.app.toggleHd()
    const available = this.availableOfficerNames()
    this.reconcileMarchOfficers(available)
    if (!available.length) {
      this.view = 'march-compose'
      return
    }
    if (b === 'UP') {
      this.officerCursor = (this.officerCursor - 1 + available.length) % available.length
      this.app.audio.move()
    }
    if (b === 'DOWN') {
      this.officerCursor = (this.officerCursor + 1) % available.length
      this.app.audio.move()
    }
    if (b === 'B' || b === 'START') {
      this.view = 'march-compose'
      this.app.audio.cancel()
      return
    }
    if (b !== 'A' && b !== 'C') return

    const name = available[this.officerCursor]
    const index = this.selectedOfficerNames.indexOf(name)
    if (index >= 0) {
      if (this.selectedOfficerNames.length === 1) {
        this.app.audio.alert()
        return
      }
      this.selectedOfficerNames.splice(index, 1)
    } else {
      const limit=marchOfficerLimit(this.app.store,this.marchFrom)
      if(limit===1&&this.selectedOfficerNames.length===1){
        // A two-officer garrison still permits selecting either officer.
        this.selectedOfficerNames=[name]
      }else if(limit!==null&&this.selectedOfficerNames.length>=limit){
        this.app.audio.alert()
        return
      }else this.selectedOfficerNames.push(name)
    }

    this.reviewedMarchAllocation = null
    const city = this.app.store.state.cities[this.marchFrom]
    const count = this.officerCount()
    const maxDays = maxFoodDaysForStock(this.marchTroops, count, city?.food ?? 0)
    this.marchFoodDays = Math.min(this.marchFoodDays, maxDays)
    this.marchFood = foodForDays(this.marchTroops, count, this.marchFoodDays)
    this.app.audio.confirm()
  }

  beginNewMarchRoute() {
    this.marchRouteReason='move'
    const point = cityWorldPoint(this.app.store.mapProfile?.cityById?.[this.marchFrom])
    this.marchRoute = [{ ...point }]
    this.app.store.setCursor(point.x, point.y)
    this.routePromptReturnView = 'march-compose'
    this.view = 'march-route-prompt'
    this.app.audio.confirm()
  }

  beginArmyRoute(army, reason='move') {
    this.marchArmyId = army.id
    this.marchRouteReason = reason
    this.marchFrom = army.from
    this.marchRoute = [{ x: army.x, y: army.y }]
    this.app.store.setCursor(army.x, army.y)
    this.routePromptReturnView = 'army-menu'
    this.view = 'march-route-prompt'
    this.app.audio.confirm()
  }

  // Exact city/village arrival is required by the narrow canonical
  // settlement rules, but arbitrary evidence coordinates need not be on
  // the route's 8-unit lattice. A explicitly appends one bounded endpoint
  // step to a unique nearest marker; it never moves the army or auto-settles.
  // This shortcut is an engineering input convention, not original parity.
  appendCanonicalRouteMarker() {
    const store=this.app.store,profile=store.mapProfile
    const last=this.marchRoute.at(-1)
    if(!profile?.canonical||!last)return false
    let nearest=null,distance=Infinity,ambiguous=false
    const points=[...profile.cities.map(cityWorldPoint),...profile.villages]
    for(const point of points){
      const d=Math.max(Math.abs(point.x-last.x),Math.abs(point.y-last.y))
      if(!Number.isSafeInteger(point.x)||!Number.isSafeInteger(point.y)||d>ROUTE_STEP)continue
      if(d<distance){nearest=point;distance=d;ambiguous=false}
      else if(d===distance)ambiguous=true
    }
    if(!nearest||distance===0||ambiguous)return false
    store.setCursor(nearest.x,nearest.y)
    const cursor=store.state.cursor
    if(cursor.x!==nearest.x||cursor.y!==nearest.y)return false
    this.marchRoute.push({x:cursor.x,y:cursor.y})
    return true
  }

  updateMarchRoute(b) {
    if(b==='A'&&this.app.store.mapProfile?.canonical){
      if(this.appendCanonicalRouteMarker())this.app.audio.move()
      else this.app.audio.alert()
      return
    }
    if (['LEFT', 'RIGHT', 'UP', 'DOWN'].includes(b)) {
      const dx = b === 'LEFT' ? -1 : b === 'RIGHT' ? 1 : 0
      const dy = b === 'UP' ? -1 : b === 'DOWN' ? 1 : 0
      const state = this.app.store.state
      this.app.store.setCursor(state.cursor.x + dx * ROUTE_STEP, state.cursor.y + dy * ROUTE_STEP)
      const point = this.app.store.state.cursor
      const last = this.marchRoute[this.marchRoute.length - 1]
      if (!last || last.x !== point.x || last.y !== point.y) this.marchRoute.push({ x:point.x, y:point.y })
      this.app.audio.move()
      return
    }
    if (b === 'B') {
      if (this.marchRoute.length > 1) {
        this.marchRoute.pop()
        const point = this.marchRoute[this.marchRoute.length - 1]
        this.app.store.setCursor(point.x, point.y)
      } else {
        this.view = this.marchArmyId ? 'army-menu' : 'march-compose'
      }
      this.app.audio.cancel()
      return
    }
    if (b !== 'C' && b !== 'START') return
    if (this.marchRoute.length < 2) {
      this.app.audio.alert()
      return
    }
    try {
      if (this.marchArmyId) {
        rerouteArmy(this.app.store, this.marchArmyId, this.marchRoute, {reason:this.marchRouteReason})
      } else {
        // A confirmed route must not silently submit a smaller officer group
        // or reduced provision load than the reviewed composition.
        const available=new Set(this.availableOfficerNames())
        if(!this.selectedOfficerNames.length||!this.selectedOfficerNames.every(name=>available.has(name)))throw new Error('出陣武將已變更，請重新編成。')
        const city=this.app.store.state.cities[this.marchFrom]
        if(this.reviewedMarchAllocation){
          const live=this.exactMarchAllocation()
          if(!live||live.total!==this.marchTroops||
            JSON.stringify(live)!==JSON.stringify(this.reviewedMarchAllocation)){
            throw new Error('所屬兵分配已變更，請重新編成。')
          }
        }
        const required=foodForDays(this.marchTroops,this.officerCount(),this.marchFoodDays)
        if(required!==this.marchFood||!Number.isSafeInteger(city?.food)||city.food<required)throw new Error('兵糧已變更，請重新編成。')
        queueMarch(this.app.store, {
          from:this.marchFrom,
          route:this.marchRoute,
          troops:this.marchTroops,
          food:this.marchFood,
          gold:this.marchGold,
          officerCount:this.officerCount(),
          officerNames:[...this.selectedOfficerNames],
        })
      }
      this.message = '行軍路線已決定。部隊將在本月命令結束後移動。'
      this.marchArmyId = null
      this.marchRoute = []
      this.view = 'message'
      this.app.audio.confirm()
    } catch (error) {
      this.message = error instanceof Error ? error.message : '行軍命令失敗。'
      this.view = 'message'
      this.app.audio.alert()
    }
  }

  draw() {
    super.draw()
    if (this.view === 'march-route-prompt') this.drawMarchRoutePrompt()
    if (this.view === 'march-officers') this.drawMarchOfficers()
  }

  drawMarchCompose() {
    const r = this.app.r
    const city = this.app.store.mapProfile?.cityById?.[this.marchFrom]
    const count = this.officerCount()
    const daily = dailyFoodFor(this.marchTroops, count)
    const food = foodForDays(this.marchTroops, count, this.marchFoodDays)
    const officerLabel = this.selectedOfficerNames.length
      ? this.selectedOfficerNames.join('、')
      : '未選擇'
    drawStrategyPanel(r,62, 27, 196, 151, '#000', '#9b6514')
    r.text(`${city?.name ?? ''} 出陣`, 160, 36, 11, '#efd27d', 'center', 'top', SERIF, '700')
    const rows = [
      { label:'武將', value:`${this.selectedOfficerNames.length}人` },
      { label:'兵力', value:this.composeFocus===1?`${this.marchTroops}（±${this.marchTroopStep??100}）`:this.marchTroops },
      { label:'軍資金', value:this.composeFocus===2?`${this.marchGold}（±${this.marchGoldStep??1}）`:this.marchGold },
      { label:'兵糧日數', value:this.composeFocus===3?`${this.marchFoodDays}日（±${this.marchFoodDayStep??1}）`:`${this.marchFoodDays}日` },
      { label:'路線', value:'指定' },
    ]
    rows.forEach(({ label, value }, i) => {
      const y = 57 + i * 18
      const focused = i === this.composeFocus
      const color = focused ? COLORS.cyan : '#ddd0ad'
      r.text(focused ? '▶' : '　', 78, y, 8, color)
      r.text(label, 91, y, 8, color)
      r.text(value, 234, y, 8, focused ? COLORS.cyan : '#eee0bd', 'right')
    })
    const exactHint=this.exactMarchAllocation()?'←→ 兵力 A/C 步進 START 所屬兵':'←→ 兵力　A/C 切換步進'
    r.text(this.composeFocus===1?exactHint:this.composeFocus===2?'←→ 金額　A/C 切換步進':this.composeFocus===3?'←→ 日數　A/C 切換步進':officerLabel, 160, 149, 6, '#b8aa8c', 'center')
    r.text(`1日 ${daily}米 × ${this.marchFoodDays}日 = ${food}米`, 160, 162, 6, '#a99d82', 'center')
  }

  drawMarchOfficers() {
    const r = this.app.r
    const available = this.availableOfficerNames()
    const balances=new Map(cityTroopBreakdown(this.app.store,this.marchFrom).officers.map(row=>[row.name,row.troops]))
    const visibleCount = Math.min(8, available.length)
    const maxStart = Math.max(0, available.length - visibleCount)
    const start = Math.max(0, Math.min(maxStart, this.officerCursor - 3))
    drawStrategyPanel(r,68, 26, 184, 153, '#000', '#9b6514')
    r.text('出陣武將', 160, 35, 11, '#efd27d', 'center', 'top', SERIF, '700')
    const limit=marchOfficerLimit(this.app.store,this.marchFrom)
    r.text(`已選 ${this.selectedOfficerNames.length} 人`+(limit===null?'':` / 上限 ${limit}`), 160, 49, 6, '#9f947b', 'center')
    available.slice(start, start + visibleCount).forEach((name, row) => {
      const index = start + row
      const focused = index === this.officerCursor
      const selected = this.selectedOfficerNames.includes(name)
      r.text(`${focused ? '▶' : '　'}${selected ? '●' : '○'} ${name}`, 91, 62 + row * 13, 8, focused ? COLORS.cyan : selected ? '#eee0bd' : '#807766')
      const troops=balances.get(name)
      if(Number.isSafeInteger(troops))r.text(String(troops),231,62+row*13,7,'#b8aa8c','right')
    })
    r.text('A/C 選擇　B/START 返回', 160, 164, 6, '#8e846f', 'center')
  }

  drawMarchRoutePrompt() {
    const r = this.app.r
    drawStrategyPanel(r,54, 73, 212, 77, '#000', '#b07118')
    r.text('請決定到目的地的', 160, 86, 10, '#f0dfad', 'center', 'top', SERIF, '700')
    r.text('行軍路線', 160, 104, 12, COLORS.cyan, 'center', 'top', SERIF, '700')
    r.text('C / A：開始指定　B：取消', 160, 132, 6.5, '#9c927f', 'center')
  }
}
