import {canOrder} from './flights.js'
import {roomFor} from './capacity.js'
import {albatross,ownsAlbatross} from './charters.js'
import {albatrossPad,preferredPad,deliveryQuote} from './landing.js'
import {refrigerated,takeFood,storageLine} from './warehouse.js'

const intervals=[60,180,300,600,900]
const modes={supply:'Pick up supply',food:'Pick up food',deliver:'Deliver supply'}
const colony=s=>s?.mode==='outpost' && s.outpost && !s.megaland && !s.roadside && !s.underground &&
  !s.orbitSite && s.status!=='lost' && !s.abandoning
function sites(c){
  return (c.systems||[]).flatMap(sys=>sys.planets.filter(p=>!p.destroyed)
    .flatMap(p=>(p.sites||[]).filter(colony).map(site=>({site,planet:p}))))
}
function aircraft(c,engine,hires){
  const rows=[]
  for(const [id,slot] of Object.entries(c.ship.craft?.fleet||{})){
    if(!slot?.owned||slot.wreck)continue
    const fit=engine.stats(c,id)
    const kind=engine.craft?.[id]?.of||id
    if(!Number.isFinite(fit?.cargo)||fit.cargo<30)continue
    const name=engine.isMule(id)?'Mule':kind==='kestrel'?'Kestrel':engine.craft?.[id]?.name||id
    const suffix=id.match(/\d+$/)?.[0]
    rows.push({id,cap:Math.floor(fit.cargo),label:name+(suffix?' '+suffix:'')})
  }
  // Only the Albatross has a surface flight implementation among the
  // registered charters. Adding another here also needs pad rules in port()
  // and a launch path in send() that understands its ID.
  const alba=hires.aircraft(c,albatross)
  if(alba)rows.push({id:albatross,cap:alba.cap,label:'Albatross',fee:alba.fee})
  return rows
}
const structure=(list,kind)=>list?.find(b=>b.kind===kind&&b.built&&!b.wrecked&&!b.removed)
const taskFor=(c,plane)=>[...c.air?.tasks||[],...c.air?.queue||[]].some(t=>t.craft===plane)
const reserve=job=>job.mode==='food'?'food':'supply'
const remaining=(n,cap)=>Math.max(0,Math.min(n,Math.floor(cap)))
const nativePickup=site=>site.outpost?.pickup

function logistics(g,site,job,ops){
  const c=g.campaign,live=g.site===site&&g.fob,good=reserve(job)
  const supply=live||site.outpost,field=live?'supply':'stock'
  const store=good==='food'?site.colony:supply,k=good==='food'?'food':field
  const cap=live?ops.capacity(live):site.outpost.cap??ops.capacity({game:{site},structures:site.state?.structures||[]})
  const down=job.mode==='deliver'
  const source=down?c.ship:store,dest=down?store:c.ship
  const from=down?good:k,to=down?k:good
  const room=down?cap-(supply[field]||0):roomFor(c,good)
  const available=(source?.[from]||0)+(job.craft===albatross&&good==='food'&&site.colony?refrigerated(c,site):0)
  return {source,dest,from,to,max:remaining(job.n,Math.min(room,available)),good}
}
function port(g,site,plane,engine,ops){
  const live=site===g.site&&g.fob,structures=live?live.structures:site.state?.structures
  const mule=engine.isMule(plane)
  if(plane===albatross){
    if(live){
      const pad=preferredPad(g,ops)
      return pad.kind?{pad}:{hold:pad.issues[0]||'Build an Albatross or main pad, or use manual placement.'}
    }
    const pad=structure(structures,albatrossPad)||structure(structures,'landingPad')
    return pad?{pad}:{hold:'Waiting for an Albatross or main pad.'}
  }
  const pad=mule?structure(structures,'mulePad'):live?ops.mainPad(g)||g.L?.yardPad:structure(structures,'landingPad')
  if(mule&&!pad)return {hold:'Waiting for a Mule Pad.'}
  if(live){
    if(g.ship && !['away','wrecked'].includes(g.ship.state))return {hold:'Waiting for surface traffic.'}
    if(pad){
      const r=mule?13:7
      const occupied=[...g.units||[],...g.vehicles||[],...g.enemies||[]].some(u=>
        u?.pos&&!u.dead&&!u.removed&&!u.indoors&&!u.inbound&&!u.inCraft&&!u.extracted&&!u.isAir&&!u.isDrone&&
        (!u.away||u.away===site.id)&&Math.abs(u.pos.x-pad.x)<r&&Math.abs(u.pos.z-pad.z)<r)
      if(occupied)return {hold:'Waiting for the '+(mule?'Mule':'main')+' pad to clear.'}
    }
  }
  return {pad}
}

// Colony assignments share the original order and stock rules. A native
// flight owns its own manifest, timing and pilot once accepted by air ops.
export function colonyRuns(api,engine,hires,ops){
  const field=api.registerCampaignField('routes',()=>({plans:[],pending:[],remote:null}))
  let game,panel,elapsed=0
  const data=()=>game?.campaign?.[field]
  hires.remoteBusy=()=>data()?.remote?'Colony flight':null
  hires.remoteTrip=c=>{
    const j=c[field]?.remote
    return j?{time:c.time-j.start,home:c.time>=j.end-8?Math.max(0,j.end-c.time):null}:null
  }
  function send(site,j){
    const g=game,c=g.campaign,book=data(),live=g.site===site
    if(!colony(site)||!ops.over(g,site)||c.ship.courseQ||g.visit)return {why:'Megaship required overhead.'}
    if(live&&(!g.fob||g.extracting))return {why:'Wait for the landing site to be ready.'}
    if(j.every && (site.colony?.tradeHold||site.siege||c.time-c.departAsked<120))return {why:'Colony pickups paused.'}
    const plane=aircraft(c,engine,hires).find(a=>a.id===j.craft)
    if(!plane||j.every&&plane.fee)return {why:'Assigned aircraft unavailable.'}
    if(hires.surfaceStatus?.()?.site===site.id||book.remote?.site===site.id)return {why:'Colony flight in progress.'}
    const location=port(g,site,plane.id,engine,ops)
    if(location.hold)return location
    const spec={...j,n:Math.min(j.n,plane.cap)}
    if(plane.id===albatross){
      if(hires.aircraft(c,albatross).blocked)return {why:'Albatross in flight.'}
      // On the active map, landing.js owns the aircraft and cargo transfer.
      // For another colony, store one timed trip and let tick() settle it.
      // Both paths return before engine.request(), which expects a fleet ID.
      if(live){
        const quote=deliveryQuote(g,ops,hires,j.mode)
        if(quote.why)return {why:quote.why}
        const n=Math.min(spec.n,quote.max)
        return {why:hires.surfaceRun(site.id,n,j.mode,location.pad),n}
      }
      if(!ownsAlbatross(c))return {why:'Visit this colony to charter a flight.'}
      const {max}=logistics(g,site,spec,ops)
      if(!max)return {why:'No cargo or storage available.'}
      book.remote={...spec,n:max,start:c.time,end:c.time+20}
      return {n:max}
    }
    if(taskFor(c,plane.id))return {why:'Assigned aircraft busy.'}
    const kind=j.mode==='deliver'?'resupply':'lift'
    const q=logistics(g,site,spec,ops)
    if(!q.max)return {why:'No cargo or storage available.'}
    const options={craft:plane.id,manifest:{supply:0,food:0,items:{},[q.good]:q.max}}
    const why=engine.check(g,kind,site,options) || engine.pick(g,c.air,kind,site,options).why
    if(why)return {why}
    const sent=engine.request(g,kind,site,options)
    return sent?{n:q.max,queued:sent==='queued'}:{why:'Air operations declined the flight.'}
  }
  function order(action,siteId,craft,mode,n,every=0){
    const c=game?.campaign,book=data()
    if(!book||!canOrder(engine))return 'Only the host can assign flights.'
    const site=sites(c).find(row=>row.site.id===siteId)?.site
    if(!site)return 'Select an owned surface colony.'
    const plan=book.plans.find(j=>j.site===siteId),pickup=nativePickup(site)
    if(action==='cancel'){
      book.pending=book.pending.filter(j=>j.site!==siteId)
      return null
    }
    if(action==='stop'){
      if(plan&&pickup&&!pickup.every&&plan.restore){
        pickup.every=plan.restore
        pickup.t=plan.restore
        pickup.why=null
      }
      book.plans=book.plans.filter(j=>j.site!==siteId)
      return null
    }
    if(!['once','schedule'].includes(action)||!Object.hasOwn(modes,mode))return 'Invalid route.'
    const plane=aircraft(c,engine,hires).find(a=>a.id===craft)
    if(!plane||!Number.isSafeInteger(n)||n<1||n>plane.cap)return 'Check the aircraft and cargo amount.'
    const j={site:siteId,craft,mode,n,label:plane.label}
    if(action==='schedule'){
      if(!intervals.includes(every)||plane.fee)return 'Schedules require an owned aircraft and a valid interval.'
      // Pause the previous pickup only for this colony. Stop restores its
      // cadence. If the player enables it again, give control back to it.
      const restore=pickup?.every||plan?.restore||(pickup?0:c.pickupEvery??300)
      const config=site.outpost.pickup??={lift:{supply:true,food:true,colonists:false},n:0,last:null}
      config.every=0
      config.t=0
      config.why=null
      book.plans=book.plans.filter(p=>p.site!==siteId)
      book.plans.push({...j,every,left:every,restore})
      return null
    }
    if(book.pending.some(t=>t.site===siteId))return 'Cancel the waiting run first.'
    const result=send(site,j)
    if(result.hold){
      book.pending.push({...j,reason:result.hold})
      return null
    }
    return result.why||null
  }
  const submit=api.registerOrder('colonyRun',order)
  function tick(c,dt){
    const book=c[field]
    if(!book||game?.campaign!==c||engine.session()?.role==='guest'||!(dt>0))return
    if(!book.remote&&!book.plans.length&&!book.pending.length){elapsed=0;return}
    if((elapsed+=dt)<.5)return
    const delta=elapsed
    elapsed=0
    const available=new Map(sites(c).map(r=>[r.site.id,r.site]))
    const orbit=s=>s&&ops.over(game,s)&&!c.ship.courseQ&&!game.visit
    const j=book.remote
    if(j){
      const site=available.get(j.site)
      if(!orbit(site)||!ownsAlbatross(c))book.remote=null
      else if(c.time>=j.end){
        const check=port(game,site,albatross,engine,ops)
        if(check.hold){j.end=c.time+9;j.reason=check.hold}
        else{
          // The player may have opened this colony while the plane was out.
          // Resolve the current stores and free space again before moving cargo.
          const q=logistics(game,site,j,ops)
          book.remote=null
          if(q.max>0){
            if(q.good==='food'){
              if(!takeFood(c,site,q.max))return
            }else q.source[q.from]-=q.max
            q.dest[q.to]=(q.dest[q.to]||0)+q.max
            game.alert?.('Albatross · '+modes[j.mode]+' · '+q.max+' · '+site.name,'info',5)
          }
        }
      }
    }
    book.pending=book.pending.filter(j=>{
      const site=available.get(j.site)
      if(!orbit(site))return false
      const result=send(site,j)
      if(result.hold){j.reason=result.hold;return true}
      if(result.why)game.alert?.(String(result.why),'warn',4)
      return false
    })
    book.plans=book.plans.filter(j=>{
      const site=available.get(j.site)
      if(!site||nativePickup(site)?.every)return false
      if(!orbit(site))return true
      j.left=Math.max(0,j.left-delta)
      if(j.left>0)return true
      const result=send(site,j)
      j.reason=result.why||result.hold||null
      j.left=result.hold?2:result.why?15:j.every
      return true
    })
  }
  function open(siteId){
    if(!panel?.open)panel=runDialog(game,engine,hires,submit,field,siteId,ops)
    return panel
  }
  hires.openRuns=open
  return {init(g){panel?.close();game=g;elapsed=0},tick,open,field}
}

function runDialog(g,engine,hires,submit,field,siteId,ops){
  const c=g.campaign,h=engine.escape
  const ship=c.ship,book=c[field]
  let selected,craft,mode,n,every,message=''
  const plan=()=>book.plans.find(p=>p.site===selected)
  function select(id){
    selected=id
    const row=plan()
    craft=row?.craft||albatross
    mode=row?.mode||'supply'
    n=row?.n||100
    every=row?.every||300
    message=''
  }
  select(siteId||g.site?.id)
  const button=(key,value,text,active=false,off=false)=>`<button class="ui-btn ui-btn--sm${active?' ui-btn--primary':''}" data-run-${key}="${h(String(value))}" ${off?'disabled':''}>${h(text)}</button>`
  const row='display:flex;gap:6px;align-items:center;flex-wrap:wrap'
  const caption=j=>j.label+' · '+modes[j.mode]+' · '+j.n
  return engine.dialog({id:'local-freight-runs',title:'Colony runs',icon:'lander',width:570,every:750,
    html(){
      const colonies=sites(c)
      if(!colonies.length)return '<p>Found a surface colony to assign supply runs.</p>'
      let target=colonies.find(r=>r.site.id===selected)
      if(!target){target=colonies.find(r=>r.planet.id===ship.planet)||colonies[0];select(target.site.id)}
      const planes=aircraft(c,engine,hires)
      const chosen=planes.find(a=>a.id===craft)||planes.at(-1)
      craft=chosen.id
      n=Math.min(n,chosen.cap)
      const active=plan(),pending=book.pending.find(j=>j.site===selected)
      const overhead=ship.planet===target.planet.id&&ship.state==='orbit'&&!ship.courseQ
      const flying=hires.surfaceStatus?.()
      const status=flying?.site===selected?flying.hold?'Holding · '+flying.hold:flying.phase:
        book.remote?.site===selected?book.remote.reason||'In flight':null
      const host=canOrder(engine)
      return `<section style="display:grid;gap:11px">
        <label>Colony <select data-run-site style="max-width:100%;padding:6px;background:#142433;color:#fff">
          ${colonies.map(({site,planet})=>`<option value="${h(site.id)}" ${selected===site.id?'selected':''}>${h(planet.name+' · '+site.name)}</option>`).join('')}
        </select></label>
        ${storageLine(g,target.site,ops)}
        ${active?`<div style="padding:9px;border-left:3px solid #5fcab1;background:#102934">
          <b>${h(caption(active))} every ${active.every/60} min</b>
          <div>${h(!overhead?'Waiting for orbit':active.reason||'Next in '+Math.ceil(active.left)+' s')}</div>
          ${button('action','stop','Stop schedule',false,!host)}</div>`:''}
        ${pending?`<div>${h(caption(pending)+' · '+pending.reason)} ${button('action','cancel','Cancel waiting run',false,!host)}</div>`:''}
        ${status?'<b>Albatross · '+h(status)+'</b>':''}
        <div class="ui-label">Aircraft · colony cargo</div>
        <div style="${row}">${planes.map(a=>button('plane',a.id,a.label+' · '+a.cap,a.id===craft)).join('')}</div>
        <div style="${row}">${Object.entries(modes).map(([key,label])=>button('mode',key,label,key===mode)).join('')}</div>
        ${engine.stepper({k:'route',value:n,min:1,max:chosen.cap,step:1,quick:true,label:'Up to',width:76})}
        <small>${craft===albatross?'Prefers its own pad, then the main pad. Use Air support → Albatross for open ground.':
          engine.isMule(craft)?'Requires a ready pilot and a Mule Pad.':'Requires a ready pilot. Uses normal flight and landing rules.'}
          ${chosen.fee?'Charter · '+chosen.fee+' CR per trip. Buy to schedule.':''}</small>
        <div style="${row}">${button('action','once','Send now',true,!host||!overhead||!!pending)}
          ${!overhead?'Fly into orbit for manual dispatch.':''}</div>
        <div class="ui-label">Repeat while in orbit</div>
        <div style="${row}">${intervals.map(i=>button('time',i,i/60+' min',i===every)).join('')}</div>
        <small>One schedule per colony. Replaces its normal pickups until stopped. Flights wait for a clear pad. Transfers can empty stores.</small>
        ${button('action','schedule',active?'Update schedule':'Start schedule',false,!host||!!chosen.fee)}
        <strong role="status">${h(message)}</strong>
      </section>`
    },
    after(body,refresh){
      const site=body.querySelector('[data-run-site]')
      if(!site)return
      site.onchange=()=>{select(site.value);refresh()}
      for(const [key,set] of Object.entries({plane:v=>craft=v,mode:v=>mode=v,time:v=>every=+v})){
        for(const b of body.querySelectorAll('[data-run-'+key+']'))b.onclick=()=>{
          set(b.getAttribute('data-run-'+key));message='';refresh()
        }
      }
      engine.bindStepper(body,(_,value)=>{n=value;message='';refresh()})
      for(const b of body.querySelectorAll('[data-run-action]'))b.onclick=()=>{
        const action=b.dataset.runAction
        const why=submit(action,selected,craft,mode,n,every)
        message=why||({schedule:'Schedule saved.',stop:'Schedule stopped.',cancel:'Waiting run cancelled.',
          once:book.pending.some(j=>j.site===selected)?'Waiting for a pad.':'Flight order accepted.'})[action]
        refresh()
      }
    }
  })
}
