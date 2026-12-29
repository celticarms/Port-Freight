// The campaign owns ranks. A fleet slot keeps its upgrades when refitted.
export const key = 'mod:local.freight:capacity'
export const prices = [
  {cr:250, rp:25},
  {cr:500, rp:50},
  {cr:750, rp:75}
]
export const holdStep = 200
export function level(c, id) {
  const rank = c?.[key]?.[id]
  return Number.isInteger(rank) && rank > 0 && rank <= prices.length ? rank : 0
}
// Market flights use twice the selected aircraft's cargo, plus 25% of
// that base limit per tier. The Albatross also uses this for colony runs.
// 300 cargo gives 600, 750, 900 or 1050. Native colony flights apply
// the same percentage to one fitted load, rounded down to whole units.
export const flightLimit = (cargo, rank) => Math.round(2 * cargo * (1 + rank / 4))
export const colonyLimit = (cargo, rank) => Math.floor(Math.floor(cargo) * (1 + rank / 4))

export function holdLimit(c) {
  return c.ship.hub?.stats?.cargo ?? c.ship.demand ?? Infinity
}

// Reserve room for incoming market buys and native cargo lifts. A lift
// recalled before loading has no cargo, but a loaded one still docks.
export function roomFor(c, good) {
  const limit = good === 'food' ? c.ship.foodCap ?? 300 : holdLimit(c)
  let room = limit - (c.ship[good] || 0)
  for (const job of c.air?.tasks || []) {
    if (job.kind === 'lift' && (!job.recalled || job.xDone))
      room -= job.manifest?.[good] || 0
    if (job.kind !== 'market' || job.side !== 'buy' || job.good !== good || job.recalled) continue
    room -= (job.phase === 'out' ? job.want : job.got) || 0
  }
  return Math.max(0, Math.floor(room))
}

// Private 27744807 hub calculator. The game writes a fresh stats object
// and immediately uses that same object to cap supply. Adjust this hub only.
// Recreate the accessor after reload. Saved stats remain plain data.
const attached = new WeakMap()
export function refreshHold(c, engine, game, expected) {
  const hub = c?.ship?.hub
  if (!hub || !level(c,'hold') || engine.session()?.role === 'guest') return false
  const initial = Object.getOwnPropertyDescriptor(hub,'stats')
  const before = hub.stats
  const existing = attached.get(hub)
  if (!attached.has(hub)) {
    if (!initial?.configurable || !initial.writable) throw Error('Unsupported ship hold.')
    let current = hub.stats
    Object.defineProperty(hub,'stats',{
      configurable:true, enumerable:true, get:()=>current,
      set(next) {
        if (next !== current && Number.isFinite(next?.cargo) && Array.isArray(next.deficits)) {
          const cap = next.cargo
          next.cargo += holdStep * level(c,'hold')
          const i = next.deficits.indexOf(engine.text('p.hub.def_hold_full',{cap}))
          if (i >= 0) next.deficits.splice(i,1)
          if (c.ship.supply >= next.cargo - .5)
            next.deficits.push(engine.text('p.hub.def_hold_full',{cap:next.cargo}))
        }
        current = next
      }
    })
    attached.set(hub, value => { current = value })
  }
  try {
    const stats = engine.hubStats(hub,c,game)
    if (stats !== hub.stats || !Number.isFinite(stats?.cargo) ||
        (expected !== undefined && stats.cargo !== expected)) throw Error('Hold changed.')
    c.ship.demand = stats.cargo
    return true
  } catch (error) {
    if (existing) existing(before)
    else {
      Object.defineProperty(hub,'stats',initial)
      attached.delete(hub)
    }
    throw error
  }
}

// Extra cargo uses the same native off-screen task and the same settlement
// and recall handlers. Never create a second flight or change CRAFT rows.
export function extendLoad(c, task, plane, quote, depth) {
  if (!task || task.kind !== 'market' || task.phase !== 'out' || task.craft !== plane.id) return
  const base = flightLimit(plane.cargo,0)
  const n = Math.min(task.n,plane.cap)
  if (n <= base) return
  const ship = c.ship, good = task.good
  if (task.side === 'sell' && task.load === base) {
    const extra = Math.min(n-base, Math.max(0, Math.floor(ship[good])))
    ship[good] -= extra
    task.load += extra
  } else if (task.side === 'buy' && task.want === base && quote?.venue?.kind !== 'smuggler') {
    // Match the game's integrated price curve. The port still re-quotes
    // against its actual depth when we arrive and refunds unspent escrow.
    const scale = depth * (quote.venue.depthK || 1)
    if (!(scale > 0) || !Number.isFinite(scale)) return
    const cost = amount => Math.max(.01, Math.round(100 * quote.buy * scale * Math.expm1(amount/scale))/100)
    const money = ship.credits + task.escrow
    const available = Math.floor(scale + (c.market?.p?.[task.sys]?.[good] || 0))
    let low = base, high = Math.min(n,available)
    while (low < high) {
      const mid = Math.ceil((low+high)/2)
      if (cost(mid) <= money+1e-6) low = mid
      else high = mid-1
    }
    if (low <= base) return
    const total = cost(low)
    ship.credits = Math.max(0,money-total)
    task.escrow = total
    task.want = low
  }
}
