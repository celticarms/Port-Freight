import {canOrder, destination, validate} from './flights.js'
import {key as capacity, level, flightLimit, roomFor, prices} from './capacity.js'

export const albatross='local.freight:albatross'
export const cost={cr:900,supply:225}

// An explicit zero is an owned, unmodified airframe. Older campaigns without
// this key still have the ordinary hire option and any current booking.
export function ownsAlbatross(c) {
  const rank=c?.[capacity]?.[albatross]
  return Number.isInteger(rank) && rank>=0 && rank<=prices.length
}

// Charter aircraft live here. Register definitions at mod setup, never
// inside the campaign generator. Save only the agreed terms of a flight.
export function charters(api) {
  const key = api.registerCampaignField('charters', () => ({}))
  const types = new Map()
  function add(def) {
    const {id, label, cargo, seconds, fee} = def || {}
    if (typeof id !== 'string' || !/^[a-z0-9_-]+(?:\.[a-z0-9_-]+)+:[\w-]+$/.test(id) ||
        typeof label !== 'string' || !label.trim() || label.length > 48 ||
        ![cargo, seconds, fee].every(Number.isSafeInteger) ||
        cargo < 1 || cargo > Number.MAX_SAFE_INTEGER / 2 || seconds < 1 || fee < 0 || types.has(id)) {
      api.warn('Rejected invalid or duplicate freight aircraft', id)
      return
    }
    types.set(id, {id, label, cargo, seconds, fee, cap:2*cargo})
  }
  add({id:albatross, label:'Albatross', cargo:300, seconds:150, fee:25})
  api.on('local.freight:register', add)

  function aircraft(c,id) {
    const type=types.get(id)
    if (!type) return
    const owned=id===albatross && ownsAlbatross(c)
    const rank=owned ? level(c,id) : 0
    const blocked=c?.[key]?.[id] ? 'In flight' :
      id===albatross ? service.landingBusy?.() || service.remoteBusy?.() || null : null
    return {...type,owned,rank,blocked,why:blocked,
      fee:owned ? 0 : type.fee, cap:owned ? flightLimit(type.cargo,rank) : type.cap}
  }
  function buyBlock(c) {
    if (!c?.ship || !c[key] || !c[capacity]) return 'Fleet unavailable.'
    if (ownsAlbatross(c)) return 'Albatross already owned.'
    if (aircraft(c,albatross).blocked) return 'Wait for the Albatross to return.'
    if (!(c.ship.credits>=cost.cr)) return 'Insufficient credits.'
    if (!(c.ship.supply>=cost.supply)) return 'Insufficient supply aboard.'
    return null
  }
  function buy(game,engine) {
    if (!canOrder(engine)) return 'Only the host can buy aircraft.'
    const c=game?.campaign, why=buyBlock(c)
    if (why) return why
    c[capacity][albatross]=0
    c.ship.credits-=cost.cr
    c.ship.supply-=cost.supply
    return null
  }
  function choices(c) {
    return [...types.keys()].map(id=>aircraft(c,id))
  }
  function launch(g, engine, systems, id, site, side, good, n) {
    const c = g.campaign, plane = aircraft(c,id), dest = destination(g, systems)
    if (!plane || !c[key] || c[key][id] || plane.blocked) return 'Flight unavailable.'
    const why = validate(g, engine, dest, site, side, good, n, plane.cap)
    if (why) return why
    const price = side === 'buy' ? dest.market.price(good).buy : 0
    if (!(c.ship.credits >= plane.fee + price)) return 'Insufficient credits for this flight.'
    c[key][id] = {site, system:dest.system.id, planet:c.ship.planet, side, good, n,
      due:c.time+plane.seconds, fee:plane.fee, label:plane.label}
    return null
  }
  function cancel(c, id) {
    if (!Object.hasOwn(c[key] || {}, id)) return 'No such flight.'
    delete c[key][id]
    return null
  }
  // Contract terms: the port trades on delivery. No escrow, goods or new
  // craft IDs in the game's fleet or air queue if this mod is disabled.
  function update(c, g, engine, systems) {
    if (!c?.[key] || g?.campaign !== c || !canOrder(engine)) return
    for (const [id, job] of Object.entries(c[key])) {
      const plane = aircraft(c,id)
      const left = job.planet !== c.ship?.planet || job.system !== c.ship?.system ||
        c.ship?.state !== 'orbit' || !plane
      if (!left && c.time < job.due) continue
      delete c[key][id]
      const dest = destination(g, systems)
      const why = left ? 'Flight cancelled.' :
        validate(g, engine, dest, job.site, job.side, job.good, job.n, plane.cap)
      const warn = msg => g.alert(job.label+' · '+msg,'warn',5)
      if (why) { warn(why); continue }
      if (!Number.isSafeInteger(job.fee) || job.fee < 0 || !(c.ship.credits >= job.fee) ||
          (id===albatross && job.fee!==plane.fee)) {
        warn('Insufficient charter funds.')
        continue
      }
      // Use the game's real market for pricing, depth, inventory and logs.
      // Reserve the fee only for this synchronous transaction.
      const n = job.side === 'buy' ? Math.min(job.n,roomFor(c,job.good)) : job.n
      if (n < 1) { warn('No space for delivery.'); continue }
      c.ship.credits -= job.fee
      let receipt
      try {
        receipt = dest.market[job.side](job.good,n)
      } finally {
        if (!receipt?.n) c.ship.credits += job.fee
      }
      if (!receipt?.n) warn(receipt || 'Trade declined.')
      else g.alert(job.label+' · '+(job.side === 'buy' ? 'Bought ' : 'Sold ')+
        receipt.n+' '+job.good+' for '+receipt.cr+' CR'+(job.fee?' · '+job.fee+' CR charter':''),'info',6)
    }
  }
  const service={key,types,aircraft,buyBlock,buy,choices,launch,cancel,update}
  return service
}
