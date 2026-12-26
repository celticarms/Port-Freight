import {canOrder, destination, fleet} from './flights.js'
import {prices, roomFor, holdLimit, colonyLimit} from './capacity.js'
import {upgrades} from './upgrades.js'
import {modelCard} from './airframe.js'
import {albatross,cost,ownsAlbatross} from './charters.js'

export function openFreight(game, engine, systems, hires, order, upgrade, projects, model, buy) {
  const viewer=model?.viewer()
  const {escape:h, stepper, bindStepper} = engine
  const qty = {supply: 50, food: 50}
  const credits = n => Number(n).toFixed(2).replace(/\.00$/, '')+' CR'
  const row = 'display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap'
  const grid = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(202px,1fr));gap:6px'
  const note = s => '<div style="line-height:1.4;opacity:.84">'+h(s)+'</div>'
  let selected, site, message = ''
  let workshop = false, pending = null
  const rp = n => Number(n.toFixed(4))+' RP'
  const priceTag = credits(cost.cr)+' + '+cost.supply+' supply'
  const offer = () => `<button class="ui-btn ui-btn--sm" data-workshop="offer">Buy Albatross · ${priceTag}</button>`

  function checkout(c) {
    const why = hires.buyBlock(c)
    return `<div style="display:grid;gap:12px">
      <div style="${row}"><b>Buy Albatross</b><span>${credits(c.ship.credits)} · ${Math.floor(c.ship.supply)} supply aboard</span></div>
      ${viewer ? modelCard : ''}
      <b>Permanent ownership · ${priceTag}</b>
      ${note('600 units per trip. No charter fees for market runs, deliveries or pickups. Three cargo upgrades unlock, up to 1,050 units.')}
      ${why ? note(why) : note('After purchase · '+credits(c.ship.credits-cost.cr)+' · '+Math.floor(c.ship.supply-cost.supply)+' supply')}
      <div style="${row}"><button class="ui-btn" data-workshop="cancel">Cancel</button>
        <button class="ui-btn ui-btn--primary" data-workshop="buy" ${why?'disabled':''}>Confirm · ${priceTag}</button></div>
    </div>`
  }

  function workshopHtml(c) {
    if (pending?.offer) return checkout(c)
    const {money,rows} = upgrades(game,engine,systems,hires)
    const {bank,progress,project} = money
    const topic = projects?.[project]?.name || project
    const colonyCapacity = p => {
      if(p.id==='hold'||p.id===albatross)return ''
      const next=p.price?' → '+colonyLimit(p.cargo,p.rank+1):''
      return note(colonyLimit(p.cargo,p.rank)+next+' per colony run')
    }
    const item = p => {
      const {id,label,rank,cap,next,why,price,draw} = p
      const title = label+' · '+rank+'/'+prices.length
      const units = id==='hold' ? ' supply' : id===albatross?' per run':' per market run'
      const capacity = cap + (price ? ' → '+next : '') + units
      const cost = price ? credits(price.cr)+' + '+rp(price.rp) : ''
      const button = price ? `<button type="button" class="ui-btn ui-btn--sm"
        data-upgrade="${h(id)}" ${why ? 'disabled' : ''}>Review · ${cost}</button>` : ''
      return `<section class="mk-card" data-k="upgrade-${h(id)}" style="padding:10px">
        <div style="${row}"><div><b>${h(title)}</b>${note(capacity)}${colonyCapacity(p)}</div>${button}</div>
        ${why ? note(why) : draw > 0 ? note('Requires '+rp(draw)+' from active research.') : ''}
      </section>`
    }
    let content
    if (pending) {
      const p = rows.find(x=>x.id===pending.id)
      const changed = !p || p.why || p.rank!==pending.rank || p.draw!==pending.draw ||
        p.next!==pending.next || (p.draw && pending.project!==project)
      content = (changed ? note('Upgrade terms changed. Review the new cost and capacity.') :
        `<div class="mk-card" style="display:grid;gap:10px;padding:14px">
          <b>${h(p.label)} · Tier ${p.rank+1}</b>
          ${note(p.cap+' → '+p.next+(p.id==='hold'?' supply in the hold':p.id===albatross?' per market run, delivery or pickup':' units per market run'))}
          ${colonyCapacity(p)}
          ${note(credits(p.price.cr)+' + '+rp(p.price.rp-p.draw)+' banked')}
          ${p.draw ? '<b>'+h('This also removes '+rp(p.draw)+' from '+topic+'.')+'</b>'+
            note('Research progress after purchase · '+rp(progress-p.draw)) : note('Active research is unaffected.')}
          <button class="ui-btn ui-btn--primary" data-workshop="install">
            ${p.draw ? 'Use '+rp(p.draw)+' from research and install' : 'Install upgrade'}</button>
        </div>`) + '<button class="ui-btn" data-workshop="cancel">Cancel</button>'
    } else {
      content = (ownsAlbatross(c)?'':offer()) +
        note('Each tier adds 200 supply to the hold or 25% of one aircraft’s base freight capacity.') +
        rows.map(item).join('')
    }
    return `<div style="display:grid;gap:9px">
      <div style="${row}"><b>Cargo upgrades</b><button class="ui-btn ui-btn--sm" data-workshop="back">Back to freight</button></div>
      <div>${credits(c.ship.credits)} · ${rp(bank)} banked${project ? note(topic+' · '+rp(progress)+' in progress') : ''}</div>
      <div role="status">${h(message)}</div>${content}
    </div>`
  }

  function flightLog(c, host) {
    const list = []
    for (const job of c.air?.tasks || []) {
      if (job.kind !== 'market') continue
      const name = engine.craft[job.craft]?.name || 'Air pool'
      const leg = {out:'Outbound', ground:'Trading', home:'Returning'}[job.phase] || 'In flight'
      list.push(note(name+' · '+job.name+' · '+leg+' · '+Math.ceil(job.t)+' s'))
    }
    if (list.length) list.push(note('Open Market to recall an outbound fleet aircraft.'))
    for (const [id,job] of Object.entries(c[hires.key] || {})) {
      const label = job.label+' · '+job.side+' '+job.n+' '+job.good+' · '+Math.max(0, Math.ceil(job.due-c.time))+' s'
      list.push(`<div style="${row}">${note(label)}${host ?
        `<button class="ui-btn ui-btn--sm" data-cancel="${h(id)}">Cancel flight</button>` : ''}</div>`)
    }
    return list.length ? '<div class="ui-label">Flights</div>'+list.join('') : ''
  }

  function html() {
    const c = game.campaign
    if (!c?.ship) return note('No ship in orbit.')
    const host = canOrder(engine)
    if (host && workshop) return workshopHtml(c)
    const dest = destination(game, systems)
    const log = flightLog(c,host)
    if (!host) return note('The host dispatches freight and installs upgrades.')+log
    const hold = holdLimit(c)
    const watch=hires.dockView && (ownsAlbatross(c)||c[hires.key]?.[albatross])
    const header = `<div style="${row}">
      <b>Supply hold · ${Math.floor(c.ship.supply)} / ${Number.isFinite(hold)?hold:'—'}</b>
      ${watch?'<button class="ui-btn ui-btn--sm" data-watch-albatross>View Albatross</button>':''}
      <button class="ui-btn ui-btn--sm" data-workshop="open">Cargo upgrades</button></div>`
    if (dest.why) return header + note(dest.why)+log
    site = dest.site.id
    // Both lists expose an ID, label and trip limit. Combine them only for
    // display. Buying the Albatross moves its button from rentals to owned
    // while main.js still routes the same ID to charters.js.
    const extra = hires.choices(c)
    const owned = [...fleet(game, engine, systems, dest),...extra.filter(p=>p.owned)]
    const rental = extra.filter(p=>!p.owned)
    const planes = [...owned, ...rental]
    const plane = planes.find(p => p.id === selected) || owned.find(p => !p.why) || planes[0]
    selected = plane.id
    const tile = p => {
      const active = p.id === selected
      const text = p.label+' · '+p.cap
      return `<button type="button" class="ui-btn ui-btn--sm${active?' ui-btn--primary':''}"
        aria-pressed="${active}" data-flight="${h(p.id)}" data-k="pick-${h(p.id)}"
        style="height:auto;min-height:34px;white-space:normal;flex-wrap:wrap;padding:7px">
        ${h(text)}${p.why ? '<small>'+h(p.why)+'</small>' : ''}</button>`
    }
    const goods = ['supply','food'].map(good => {
      const quote = dest.market.price(good)
      const have = Math.floor(c.ship[good] || 0)
      const room = roomFor(c,good)
      const n = qty[good] = Math.min(plane.cap, Math.max(1,qty[good]))
      const buy = !quote?.can?.buy || c.ship.credits < quote.buy+(plane.fee || 0) || room < 1
      const button = (side,label,price,off) => `<button type="button"
        class="ui-btn ui-btn--sm" data-side="${side}" data-good="${good}"
        ${off || plane.why ? 'disabled aria-disabled="true"' : ''}>
        ${label} · ${price == null ? '—' : credits(price)}</button>`
      return `<section class="mk-card" data-k="freight-${good}" style="display:grid;gap:10px;padding:12px">
        <div style="${row}"><b>${good==='food'?'Food':'Supply'}</b><span>${have} aboard</span></div>
        ${Number.isFinite(room) ? note(room+' free for delivery') : ''}
        ${stepper({k:good, value:n, min:1, max:plane.cap, step:1, quick:true, label:good+' quantity', width:68})}
        <div style="${row}">
          ${button('buy','Buy',quote?.can?.buy ? quote.buy : null,buy)}
          ${button('sell','Sell',quote.sell,!quote.can.sell || !have)}
        </div>
      </section>`
    }).join('')
    const terms = hires.types.has(selected) ?
      `${plane.owned?'Owned · No charter fee':'Charter · '+plane.fee+' CR on delivery'} · ${plane.seconds} s. Stay in orbit. Stock, prices and funds are checked on return.` :
      'Fleet aircraft launch immediately. Market prices can change before landing.'
    return `<div style="display:grid;gap:10px">${header}
      <div style="${row}"><b>${h(dest.site.name)}</b><span>${credits(c.ship.credits)}</span></div>
      ${owned.length ? '<div class="ui-label">Fleet · units per flight</div>' : ''}
      <div style="${grid}">${owned.map(tile).join('')}</div>
      ${rental.length ? `<div class="ui-label">Charters · units per flight</div>
        <div style="${grid}">${rental.map(tile).join('')}</div>` : ''}
      ${selected===albatross && !plane.owned ? offer() : ''}
      ${viewer ? selected===albatross ? modelCard : model.card(engine.craft[selected]?.prop) : ''}
      <b>${h(plane.label)} · ${plane.cargo} cargo × 2${plane.rank ? ' × '+(1+plane.rank/4) : ''} = ${plane.cap} units</b>
      ${note(plane.why || terms)}
      <div style="${grid}">${goods}</div>
      ${note('Prices per unit. Available stock, space, demand and credits can reduce the load.')}
      <div role="status">${h(message)}</div>${log}
    </div>`
  }
  function after(body, refresh) {
    viewer?.attach(body)
    for (const b of body.querySelectorAll('[data-workshop]')) b.onclick = () => {
      const action = b.dataset.workshop
      if (b.disabled) return
      message = ''
      if (action === 'offer') {
        pending={offer:true,fromWorkshop:workshop}
        workshop=true
        refresh()
        return
      }
      if (action === 'buy' && pending?.offer) {
        const why = buy()
        if (!why) selected=albatross
        message = why || 'Albatross added to your fleet. Market runs, deliveries and pickups are fee-free.'
      }
      if (action === 'install' && pending) {
        const {id,label,rank,project,draw} = pending
        message = upgrade(id,rank,project,draw) || label+' upgraded to tier '+(rank+1)+'.'
      }
      workshop = action==='cancel' && pending?.offer ? pending.fromWorkshop : action !== 'back'
      pending = null
      refresh()
    }
    if (workshop) {
      for (const b of body.querySelectorAll('[data-upgrade]')) b.onclick = () => {
        const {rows,money} = upgrades(game,engine,systems,hires)
        const plane = rows.find(p=>p.id===b.dataset.upgrade)
        if (!plane || plane.why) return
        pending = {...plane,project:money.project}
        message = ''
        refresh()
      }
      return
    }
    const watch=body.querySelector?.('[data-watch-albatross]')
    if(watch)watch.onclick=()=>{
      dialog.close()
      hires.dockView?.watch()
    }
    bindStepper(body,(good,n) => { qty[good] = n; message = ''; refresh() })
    for (const b of body.querySelectorAll('[data-flight]')) b.onclick = () => {
      selected = b.dataset.flight
      message = ''
      refresh()
    }
    for (const b of body.querySelectorAll('[data-side],[data-cancel]')) b.onclick = () => {
      if (b.disabled) return
      const {cancel,side,good} = b.dataset
      const why = cancel ? order(cancel,null,'cancel') : order(selected,site,side,good,qty[good])
      message = why || (cancel ? 'Flight cancelled.' : 'Flight dispatched.')
      refresh()
    }
  }
  const dialog=engine.dialog({id:'local-freight-dispatch', title:'Port freight', icon:'lander',
    width:600, every:500, html, after, onClose:()=>viewer?.clear()})
  return dialog
}
