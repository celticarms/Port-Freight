import {albatross} from './charters.js'
import {modelCard} from './airframe.js'
import {canOrder} from './flights.js'

const stateName={docked:'Docked',arriving:'Docking',departing:'Undocking',away:'In flight',holding:'Holding'}
const tabKey=albatross
const action='sel:x:'+tabKey

// The stock hangar drawer only recognizes aircraft in CRAFT. Use the
// garage extension for controls and mark the same berth in the deck plan.
export function vehicleDeck(hires,engine,model,move,freight) {
  const preview=model.viewer(),escape=engine.escape
  let tile,old,area,picture
  function thumbnail(){
    if(picture)return picture
    if(!area){
      const host=document.createElement('div')
      host.innerHTML=modelCard
      preview.attach(host)
    }
    picture=preview.thumbnail()
    if(!area)preview.clear()
    return picture||''
  }
  function counts(plan){
    const count=(kind,selector)=>{
      const el=plan.querySelector('.hp-sum.t-'+kind+' b')
      if(!el)return
      const n=plan.querySelectorAll(selector).length
      if(el.textContent!==String(n))el.textContent=String(n)
      el.parentElement.hidden=n===0
    }
    count('due','.hp-slot.is-free[data-drop]:not(.is-off)')
    count('ok','.hp-slot.t-ok,.hp-loose.t-ok')
    count('out','.hp-slot.t-out,.hp-loose.t-out')
  }
  function restore(){
    if(tile?.isConnected && tile.dataset.hp===action)tile.replaceWith(old)
    tile=old=null
  }
  function refresh(){
    if(area&&!area.isConnected){preview.clear();area=null}
    const plan=document.getElementById('hangar-dlg')
    const dock=hires.dockView
    if(!plan||!dock?.assigned){restore();return}
    const slot=[...plan.querySelectorAll('button.hp-slot[data-drop]')].find(el=>el.dataset.drop===dock.assigned)
    if(tile!==slot)restore()
    if(!slot)return
    if(slot.dataset.hp!==action||!slot.querySelector('[data-freight-card]')){
      if(!slot.classList.contains('is-free') && slot.dataset.hp!==action)return
      if(!old)old=slot.cloneNode(true)
      tile=slot
      const code=slot.querySelector('.hp-slot__code')?.textContent||''
      slot.dataset.hp=action
      slot.classList.remove('is-free')
      slot.removeAttribute('data-tip')
      slot.setAttribute('aria-label','Albatross · '+dock.location)
      slot.innerHTML=`<span class="hp-slot__code">${escape(code)}</span>
        <span data-freight-card class="hp-pill"></span>
        <span class="hp-slot__bay"><img src="${thumbnail()}" class="hp-slot__pic" style="height:89%;object-fit:contain" alt=""></span>
        <span class="hp-slot__nm"><b>Albatross</b></span>`
    }
    const status=slot.querySelector('[data-freight-card]')
    if(status.textContent!==stateName[dock.state])status.textContent=stateName[dock.state]||'Ready'
    const parked=dock.state==='docked',selected=!!plan.querySelector('[data-albatross-detail]')
    slot.classList.toggle('is-away',!parked)
    slot.classList.toggle('t-ok',parked)
    slot.classList.toggle('t-out',!parked)
    slot.classList.toggle('is-drag',parked)
    if(parked)slot.dataset.drag=albatross
    else delete slot.dataset.drag
    slot.classList.toggle('is-on',selected)
    slot.setAttribute('aria-pressed',String(selected))
    counts(plan)
  }
  const tab={
    key:tabKey,label:'Albatross',icon:'lander',group:'garage',order:1.6,
    html(view){
      const c=view.campaign,craft=hires.aircraft(c,albatross),dock=hires.dockView
      const job=c[hires.key]?.[albatross],host=canOrder(engine)
      const watch=dock&&(craft.owned||job||hires.landingBusy?.())
      const status=job?'Market run · '+Math.max(0,Math.ceil(job.due-c.time))+' s':
        hires.landingBusy?.()||stateName[dock?.state]||(craft.owned?'Ready':'Available to charter')
      const pads=host&&craft.owned&&dock?.state==='docked'&&!craft.blocked ?
        dock.pads.filter(p=>p.id!==dock.assigned):[]
      return `<section data-albatross-detail style="display:grid;gap:10px">
        ${modelCard}<b>${craft.owned?'Owned · Tier '+craft.rank:'Charter · '+craft.fee+' CR'} · ${craft.cap} cargo</b>
        <div>${escape(status)}</div>
        ${watch?`<div>${escape(dock.location||'Waiting for a large berth')}</div>
          <button class="ui-btn ui-btn--primary" data-alba-view>View Albatross</button>`:''}
        ${host?`<button class="ui-btn" data-alba-freight>${craft.owned?'Freight & cargo upgrades':'Buy or charter'}</button>`:''}
        ${pads.length?`<div class="ui-label">Move to a free large berth</div>
          ${pads.map(p=>`<button class="ui-btn ui-btn--sm" data-alba-move="${escape(p.id)}">${escape(p.name)}</button>`).join('')}`:''}
        <small>Use Air support at a surface base to deliver supplies or pick up colony cargo.</small></section>`
    },
    bind(view,body){
      area=body.querySelector('[data-albatross-detail]')
      if(!area)return
      preview.attach(area)
      const close=()=>body.closest('#hangar-dlg')?.querySelector('.ui-dialog__x')?.click()
      const watch=area.querySelector('[data-alba-view]')
      if(watch)watch.onclick=()=>{close();hires.dockView?.watch()}
      const trade=area.querySelector('[data-alba-freight]')
      if(trade)trade.onclick=()=>{close();freight()}
      for(const b of area.querySelectorAll('[data-alba-move]'))b.onclick=()=>{
        const why=move(b.dataset.albaMove)
        if(why)view.game.alert?.(why,'warn',4)
        hires.dockView?.update()
        view.d?.updatePanel?.()
      }
      refresh()
    }
  }
  return {tab,refresh}
}

