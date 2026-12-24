import {level, flightLimit, extendLoad, roomFor} from './capacity.js'

// Private dispatch functions in Steam build 27638004. Read CRAFT and
// MARKET_GOODS through the API. Cross-check both live tables before using
// any aliases, since another build may reuse them for unrelated functions.
export const bundle = 'boot-CrqmEBoS.js'
export function bindings(core, craft, goods) {
  const {Dt: stats, xV: pick, xW: isMule, xX: request, xU: check,
    kE: session, t$: caller, X1: dialog, z5: stepper, yP: bindStepper, e$: escape,
    a2r:hubStats, t:text} = core
  const hooks = {stats, pick, isMule, request, check, session, caller, hubStats, text,
    dialog, stepper, bindStepper, escape}
  if (!craft?.heavyLander || core.yK !== craft || core.$i !== goods || !goods?.supply?.depth || !goods.food?.depth ||
      !Object.values(hooks).every(fn => typeof fn === 'function') ||
      !isMule('heavyLander2') || isMule('kestrel')) {
    throw Error('Port Freight needs a compatibility update for this game build.')
  }
  return {...hooks, craft, goods}
}

export function canOrder(engine) {
  const net = engine.session()
  // A remote caller has a different live ship and pilot roster.
  return !net?.active || (net.role === 'host' && engine.caller() === net.pid)
}

export function destination(game, systems) {
  const c = game?.campaign, ship = c?.ship
  const runs = systems.get('marketruns'), market = systems.get('market')
  if (!ship || runs?.game !== game || market?.game !== game || runs.disabled || market.disabled)
    return {why: 'Market services unavailable.'}
  if (ship.courseQ) return {why: 'Flights held while a course is set.'}
  const port = runs.port()
  if (typeof port === 'string') return {why: port}
  // The market system returns a label, not a site ID. Never guess between
  // two sites with the same name or let an order choose its own destination.
  const system = c.systems.find(s => s.id === ship.system)
  const planet = system?.planets.find(p => p.id === ship.planet)
  const sites = planet?.sites.filter(s => s.name === port?.site)
  if (ship.state !== 'orbit' || !port?.site || sites?.length !== 1)
    return {why: 'Cannot identify a unique port in orbit.'}
  return {site: sites[0], system, planet, port, market}
}

export function fleet(game, engine, systems, dest) {
  const c = game.campaign, air = systems.get('airops')
  if (air?.game !== game || air.disabled) return []
  // Market runs now skip the Mule Pad check natively. Keep the real port
  // and the real aircraft ID so crew, reservations and weather still apply.
  return air.pick('market', dest.site?.id, game).options.map(row => {
    const {id, label, busy, q} = row
    const fit = engine.stats(c, id)
    const cargo = fit?.cargo
    const slot = c.ship.craft.fleet[id]
    const blocked = busy || (q && 'Queued for another flight') ||
      (!slot?.owned || slot.wreck ? 'Aircraft unavailable' : null) ||
      (game.visit?.ksm?.craft === id && 'Flying live') ||
      (!Number.isFinite(cargo) || cargo < 30 ? 'Insufficient cargo space' : null)
    const why = blocked || row.why || row.wait
    const rank = level(c,id)
    return {id, label, why, blocked, cargo, rank, cap:flightLimit(cargo,rank)}
  })
}

export function validate(game, engine, dest, site, side, good, n, cap) {
  if (!canOrder(engine)) return 'The host dispatches freight.'
  if (dest.why) return dest.why
  if (dest.site.id !== site) return 'The selected port changed.'
  if (!['buy','sell'].includes(side) || !['food','supply'].includes(good) ||
      !Number.isSafeInteger(n) || n < 1 || !Number.isSafeInteger(cap) || n > cap)
    return 'Check the goods and aircraft capacity.'
  return engine.check(game, 'market', dest.site, {side, good, n, sys:dest.system.id, port:dest.port.kind})
}

export function dispatch(game, engine, systems, id, site, side, good, n) {
  const dest = destination(game, systems)
  if (dest.why) return dest.why
  const plane = fleet(game, engine, systems, dest).find(p => p.id === id)
  if (!plane || plane.why) return plane?.why || 'Aircraft unavailable.'
  const why = validate(game, engine, dest, site, side, good, n, plane.cap)
  if (why) return why
  const c = game.campaign, air = c.air
  if (side === 'buy') {
    n = Math.min(n,roomFor(c,good))
    if (n < 1) return 'No free space for this delivery.'
  }
  const quote = side === 'buy' ? dest.market.price(good) : null
  const first = air.tasks.length
  const args = {side, good, n, sys:dest.system.id, port:dest.port.kind, craft:id}
  const queued = air.queue.length
  const sent = engine.request(game,'market',dest.site,args)
  if (sent !== 'abstract') {
    // A delayed native request would lose our upgrade and hold checks.
    // Withdraw only this newly queued market order, before escrow starts.
    const held = air.queue[queued]
    if (sent === 'queued' && held?.craft === id && held.kind === 'market' && held.site === site)
      air.queue.splice(queued,1)
    return 'Flight could not launch. Try again when ready.'
  }
  extendLoad(c,air.tasks[first],plane,quote,engine.goods[good].depth)
  return null
}
