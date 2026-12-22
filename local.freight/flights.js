import {level, flightLimit, extendLoad, roomFor} from './capacity.js'

// Private exports of Steam build 27560714. Never insert a row in CRAFT.
// Only use the module the game is already running.
export const bundle = 'boot-edMHXMsK.js'
export function bindings(core, craft) {
  const {Cb: stats, wJ: pick, wK: isMule, wL: request, wI: check, SW: live, Ye: times,
    kk: session, sR: caller, Vp: dialog, xV: stepper, xD: bindStepper, eX: escape,
    a0B:hubStats, t:text, Zz:goods} = core
  const hooks = {stats, pick, isMule, request, check, live, times, session, caller, hubStats, text,
    dialog, stepper, bindStepper, escape}
  if (!craft?.heavyLander || core.xy !== craft || !goods?.supply?.depth || !goods.food?.depth ||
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
  // Use real string IDs for availability, including crew, patrols, live
  // flights, co-op reservations and queued orders. For the Mule only, ask
  // for the aircraft checks without a ground site. The order still has to
  // pass the native market and range checks against the actual port.
  return air.pick('market', dest.site?.id, game).options.map(row => {
    const {id, label, busy, q} = row
    const fit = engine.stats(c, id)
    const cargo = fit?.cargo, mule = engine.isMule(id)
    const result = mule ? engine.pick(game, c.air, 'market', null, {craft:id}) : row
    const slot = c.ship.craft.fleet[id]
    const blocked = busy || (q && 'Queued for another flight') ||
      (!slot?.owned || slot.wreck ? 'Aircraft unavailable' : null) ||
      (game.visit?.ksm?.craft === id && 'Flying live') ||
      (!Number.isFinite(cargo) || cargo < 30 ? 'Insufficient cargo space' : null)
    const why = blocked || result.why || result.wait || (mule && result.id !== id && 'Unavailable')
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
  const complete = sent => {
    if (sent !== 'abstract') return 'Flight could not launch. Try again when ready.'
    extendLoad(c,air.tasks[first],plane,quote,engine.goods[good].depth)
    return null
  }
  const args = {side, good, n, sys:dest.system.id, port:dest.port.kind, craft:id}
  if (!engine.isMule(id)) {
    return complete(engine.request(game,'market',dest.site,args))
  }

  // Unsupported build-specific adapter. The stats reader accepts an
  // airframe {kind, loadout}. The landing check only classifies string
  // IDs. Supply the real fleet key for lookups and use the actual fit.
  // This form is strictly synchronous and only for off-screen market runs.
  const craft = {kind:id, loadout:c.ship.craft.fleet[id].loadout, toString:() => id}
  // A sling bay compares IDs by identity. Retain its transit discount.
  const timing = engine.times(c, dest, id)
  const discount = timing?.sling ? engine.times(c, dest, craft).transit - timing.transit : 0
  let sent
  try {
    sent = engine.request(game, 'market', dest.site, {...args, craft})
  } finally {
    // Restore ordinary native flight records before any subsequent tick,
    // save, co-op sync or recall. A queued Mule would hit the pad check
    // again, so discard only our own unlaunched request (no escrow yet).
    for (const task of air.tasks) {
      if (task.craft !== craft) continue
      task.craft = id
      if (discount) {
        task.t -= discount
        task.eta0 -= discount
        task.home -= discount
      }
      if (engine.live(c) === id) air.task = task
    }
    const index = air.queue.findIndex(task => task.craft === craft)
    if (index !== -1) air.queue.splice(index, 1)
  }
  return complete(sent)
}
