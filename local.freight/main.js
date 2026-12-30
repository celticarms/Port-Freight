import {bindings, bundle, canOrder, dispatch} from './flights.js'
import {charters} from './charters.js'
import {openFreight} from './panel.js'
import {key, refreshHold} from './capacity.js'
import {purchase} from './upgrades.js'
import {loadAlbatross} from './airframe.js'
import {landing} from './landing.js'
import {shipDock,changePad} from './docking.js'
import {vehicleDeck} from './vehicle-deck.js'
import {colonyRuns} from './routes.js'
import {storageSystem} from './warehouse.js'

// The Albatross predates CRAFT additions. Keep the charter ID and the
// saved ownership record together. Adding the same aircraft to the native
// fleet as well would allow a second purchase and two simultaneous flights.
//
//   charters.js       defines the aircraft and records ownership and bookings
//   panel.js          combines both lists in one aircraft picker
//   install() below   sends the selected ID to the right flight system
//   routes.js         assigns colony runs, with landing.js for a live site
//   airframe.js       loads the model used on the ground and at the megaship
//   docking.js        connects the flight to a berth on the megaship
//   vehicle-deck.js   exposes status and parking controls to the player
//
// For a market-only charter, start with the example in charters.js.
// The other files show what we added specifically for the Albatross.

export default async function setup(api) {
  // Dropnauts supplies api. The extra functions we import as core are private
  // to this Steam build. Recheck these exports and flights.js bindings after
  // a game update, even if the documented mod API version stays the same.
  const url = new URL('./assets/'+bundle, document.baseURI).href
  const loaded = performance.getEntriesByName(url).length ||
    performance.getEntriesByType?.('resource')?.some(entry => entry.name === url) ||
    [...document.querySelectorAll('link[rel="modulepreload"],script[src]')].some(el => (el.src || el.href) === url)
  if (!loaded) {
    api.warn('Port Freight requires Steam build 27749666. Flight controls disabled.')
    return
  }
  let core,engine,ops,model
  try {
    const game = await import(url)
    engine = bindings(game, api.getTable('CRAFT'), api.getTable('MARKET_GOODS'))
    // Group private exports here so each caller uses a descriptive name.
    core = {pads:game.a17, layout:game.a0r, storageCaps:game.Xx, economy:game.yO,
      pantry:game.XA, preload:game.o, prop:game.u}
    ops = {capacity:game.Xy, deposit:game.nq, spot:game.abz?.podSpotOk,
      over:game.abz?.shipOver, mainPad:game.z1,
      loadUp:game.abw?.loadUp, loadDown:game.abw?.loadDown}
    if (![core.pads,core.layout,core.preload,core.prop,...Object.values(ops)].every(fn=>typeof fn==='function'))
      throw Error('Unsupported dock or surface controls.')
  } catch (err) {
    api.warn('Port Freight controls disabled',String(err))
    return
  }
  try {
    model = await loadAlbatross(api,core)
  } catch (err) {
    api.warn('Albatross ground calls unavailable',String(err))
  }
  install(api,engine,globalThis.__sys,model,ops,core)
}

export function install(api, engine, systems, model, ops,core) {
  if (typeof systems?.get !== 'function') throw Error('Port Freight needs the game system registry.')
  const hires = charters(api)
  const storage=core&&storageSystem(api,core,engine)
  if (model) landing(api,engine,hires,model,ops)
  const routes=model&&colonyRuns(api,engine,hires,ops,systems)
  if (api.registerCampaignField('capacity', () => ({})) !== key)
    throw Error('Unsupported campaign field namespace.')
  let game, panel,deck
  const upgrade = api.registerOrder('upgrade', (...args) => purchase(game,engine,systems,hires,...args))
  const buy = api.registerOrder('buyAlbatross', () => hires.buy(game,engine))
  // The panel sends an ID and the requested trade. Each handler looks up
  // current availability and capacity again when the host processes it.
  const order = api.registerOrder('dispatch', (id, site, side, good, n) => {
    if (!game?.campaign || !canOrder(engine)) return 'The host dispatches freight.'
    if (typeof id !== 'string') return 'Invalid aircraft.'
    if (side === 'cancel') return hires.cancel(game.campaign, id)
    // Buying an Albatross changes its fee and upgrades. Its ID still belongs
    // to hires.types, so even an owned one uses the charter flight clock.
    const launch = hires.types.has(id) ? hires.launch : dispatch
    return launch(game, engine, systems, id, site, side, good, n)
  })
  function freight(){
    if (!panel?.open) panel=openFreight(game,engine,systems,hires,order,upgrade,api.getTable('TECH'),model,buy)
    return panel
  }
  if(model){
    hires.parking=api.registerCampaignField('parking',()=>({}))
    const move=api.registerOrder('berth',target=>changePad(game?.campaign,core,engine,hires,target))
    deck=vehicleDeck(hires,engine,model,move,freight)
  }
  api.registerSystem({
    name:'freight',
    init(g) {
      panel?.close()
      game = g
      routes?.init(g)
      refreshHold(g.campaign,engine,g)
    },
    campaignLoaded(c) {
      // A campaign can keep our field for months while scripts are off.
      // Do not execute an overdue contract when code is allowed again.
      refreshHold(c,engine,game?.campaign === c ? game : null)
      if (!canOrder(engine)) return
      for (const [id,job] of Object.entries(c[hires.key] || {})) {
        if (!job || job.due <= c.time) hires.cancel(c, id)
      }
    },
    campaignUpdate(c, dt, g) {
      if (dt > 0 && g === game) {
        storage?.(g,c,dt)
        hires.update(c,g,engine,systems)
        routes?.tick(c,dt)
      }
    },
    shipView(view) {
      if(model)return shipDock(view,core,model,hires,engine,deck)
    },
    shipTabs(g) {
      if (!g?.campaign?.ship || g !== game) return []
      const tabs=[{key:api.id+':dispatch',label:'Freight',group:'trade',order:1,icon:'lander',modal:freight}]
      if(routes)tabs.push({key:api.id+':colony',label:'Colony runs',group:'trade',order:1.1,icon:'lander',modal:()=>routes.open()})
      if(deck)tabs.push(deck.tab)
      return tabs
    }
  })
  api.log('Port Freight ready · Trade > Freight · 27749666')
}
