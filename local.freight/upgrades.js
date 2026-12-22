import {canOrder, fleet} from './flights.js'
import {key, prices, level, holdStep, holdLimit, flightLimit, refreshHold} from './capacity.js'
import {albatross} from './charters.js'

const amount = n => Number.isFinite(n) && n > 0 ? n : 0

export function funds(c) {
  const tech = c.ship.hub?.tech
  const banks = [[tech,'relic'], ...['food','supply','credits'].map(k => [tech?.stash,k])]
  const bank = banks.reduce((sum,[o,k]) => sum + amount(o?.[k]),0)
  const project = tech?.current || null
  return {tech, banks, bank, project, progress:project ? amount(tech.progress) : 0}
}

export function upgrades(game, engine, systems, hires) {
  const c = game.campaign, money = funds(c)
  const hold = {id:'hold', label:'Megaship hold', cap:holdLimit(c), rank:level(c,'hold')}
  const planes = fleet(game,engine,systems,{})
  const heavy = hires?.aircraft(c,albatross)
  if (heavy?.owned) planes.push(heavy)
  const rows = [hold,...planes].map(plane => {
    const {id,rank,cap} = plane
    const price = prices[rank]
    if (!price) return {...plane, why:'Fully upgraded'}
    const next = id === 'hold' ? cap + holdStep : flightLimit(plane.cargo,rank+1)
    const draw = Math.max(0,price.rp-money.bank)
    const why = plane.blocked || (!Number.isFinite(cap) || !c.ship.hub || !c[key] ? 'Unavailable' :
      !(c.ship.credits >= price.cr) ? 'Insufficient credits' :
      draw > money.progress ? 'Insufficient RP' : null)
    return {...plane, next, price, draw, why}
  })
  return {money,rows}
}

// The caller confirms a specific tier and project debit. Recompute both
// against the current fleet and balances when processing the host order.
export function purchase(game,engine,systems,hires,id,rank,project=null,approved=0) {
  if (!game?.campaign || !canOrder(engine)) return 'Only the host can install upgrades.'
  const c = game.campaign
  const {money,rows} = upgrades(game,engine,systems,hires)
  const row = rows.find(p => p.id === id)
  if (!row || row.rank !== rank) return 'Aircraft or tier changed. Review the upgrade.'
  if (row.why) return row.why
  const {price,draw} = row
  if (draw !== approved || (draw > 0 && project !== money.project))
    return 'Review and confirm the RP from the current research project.'
  let remaining = price.rp - draw
  const charges = []
  for (const [obj,k] of money.banks) {
    const use = Math.min(remaining,amount(obj?.[k]))
    if (use > 0) charges.push([obj,k,use])
    remaining -= use
  }
  if (remaining > 1e-8) return 'RP balance changed.'
  if (draw) charges.push([money.tech,'progress',draw])

  const state = c[key]
  state[id] = rank+1
  if (id === 'hold') {
    try {
      if (!refreshHold(c,engine,game,row.next)) throw Error('Hold unavailable.')
    } catch {
      if (rank) state[id] = rank
      else delete state[id]
      return 'Could not upgrade the hold. No charge.'
    }
  }
  c.ship.credits -= price.cr
  for (const [obj,k,use] of charges) obj[k] -= use
  return null
}
