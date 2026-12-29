import {canOrder,availability,aircraftTile} from './flights.js'
import {roomFor,level,colonyLimit,flightLimit} from './capacity.js'
import {albatross,ownsAlbatross} from './charters.js'
import {albatrossPad,preferredPad,deliveryQuote,muleReserved} from './landing.js'
import {refrigerated,takeFood,storageLine} from './warehouse.js'

const intervals=[60,180,300,600,900]
const modes={supply:'Pick up supply',food:'Pick up food',deliver:'Deliver supply'}
const colony=s=>s?.mode==='outpost' && s.outpost && !s.megaland && !s.roadside && !s.underground &&
  !s.orbitSite && s.status!=='lost' && !s.abandoning
function sites(c,lost){
  const rows=[]
  for(const sys of c.systems||[])for(const planet of sys.planets||[]){
    for(const site of planet.sites||[]){
      if(planet.destroyed||site.status==='lost')lost?.add(site.id)
      else if(colony(site))rows.push({site,planet})
    }
  }
  return rows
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
    const base=Math.floor(fit.cargo)
    const rank=level(c,id)
    rows.push({id,base,cap:colonyLimit(base,rank),marketCap:flightLimit(fit.cargo,rank),label:name+(suffix?' '+suffix:'')})
  }
  // Only the Albatross has a surface flight implementation among the
  // registered charters. Adding another here also needs pad rules in port()
  // and a launch path in send() that understands its ID.
  const alba=hires.aircraft(c,albatross)
  if(alba)rows.push({id:albatross,cap:alba.cap,marketCap:alba.cap,label:'Albatross',fee:alba.fee})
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
function port(g,site,plane,engine,ops,allowMule=false){
  const live=site===g.site&&g.fob,structures=live?live.structures:site.state?.structures
  const mule=engine.isMule(plane)
  if(plane===albatross){
    if(live){
      const pad=preferredPad(g,ops,allowMule)
      return pad.kind?{pad}:{hold:pad.issues[0]||'Waiting for a compatible pad. Use Air support for open ground.'}
    }
    const pad=structure(structures,albatrossPad)||
      (allowMule&&!muleReserved(g.campaign,site)&&structure(structures,'mulePad'))||
      structure(structures,'landingPad')
    return pad?{pad}:{hold:allowMule?'Waiting for a clear Albatross, Mule or main pad.':'Waiting for an Albatross or main pad.'}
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

// Steam 27749666 clamps a remote lift twice, at dispatch and at touchdown.
// Mark just the accepted task. A live lift already loads its full manifest.
// The marker survives a save in transit and is consumed before any debit.
const liftKey='mod:local.freight:lift'
function finishLift(g,t,engine,ops){
  const {base,good,n}=t[liftKey]
  delete t[liftKey]
  if(t.kind!=='lift'||t.phase!=='ground'||t.recalled||!['food','supply'].includes(good)||
     !Number.isSafeInteger(n)||!(base>0)||t.manifest?.[good]!==base)return
  const c=g.campaign,site=sites(c).find(r=>r.site.id===t.site)?.site
  if(!site||Math.floor(engine.stats(c,t.craft)?.cargo)!==base)return
  const bonus=Math.min(n,colonyLimit(base,level(c,t.craft)))-base
  const extraRoom=Math.min(bonus,roomFor(c,good))
  if(!(extraRoom>0))return
  // Use the game's own stock debit, including food, storage and live-site
  // checks. Partial native loads stay partial if hands or stores ran short.
  const extra=ops.loadUp(g,site,{[good]:extraRoom},t.craft)[good]
  if(!extra)return
  t.manifest[good]+=extra
  // The game's recall handler puts unfinished ten-unit crates back. Keep
  // that counter and its clock in sync at the original loading rate.
  const ld=t.ld
  if(ld?.n>0){
    const crates=Math.ceil(t.manifest[good]/10)
    const delay=Math.ceil((ld.t1-ld.t0)*(crates-ld.n)/ld.n)
    ld.n=crates
    ld.t1+=delay
    ld.g+=delay
    t.t+=delay
  }
}

// Colony assignments share the original order, pilot and stock rules.
export function colonyRuns(api,engine,hires,ops,systems){
  const field=api.registerCampaignField('routes',()=>({plans:[],pending:[],remote:null}))
  let game,panel,elapsed=0
  const data=()=>game?.campaign?.[field]
  // A site rebuild can replace the native pickup object with a fresh
  // default timer. Pause that replacement once. An explicit change on the
  // same timer pauses our route instead, without erasing the assignment.
  const managed=new WeakSet()
  function pausePickup(site){
    const pickup=site.outpost.pickup??={lift:{supply:true,food:true,colonists:false},n:0,last:null}
    pickup.every=pickup.t=0
    pickup.why=null
    managed.add(pickup)
  }
  hires.routeBook=data
  hires.remoteBusy=()=>data()?.remote?'Colony flight':null
  hires.remoteTrip=c=>{
    const j=c[field]?.remote
    return j?{time:c.time-j.start,home:c.time>=j.end-8?Math.max(0,j.end-c.time):null}:null
  }
  function send(site,j){
    const g=game,c=g.campaign,book=data(),live=g.site===site
    if(!colony(site)||!ops.over(g,site)||c.ship.courseQ||g.visit)return {why:'Megaship required overhead.'}
    if(live&&(!g.fob||g.extracting))return {why:'Wait for the landing site to be ready.'}
    const since=c.time-c.departAsked
    if(j.every && (site.colony?.tradeHold||(site.siege&&site.siege.phase!=='done')||
      (c.departAsked!=null&&since>=0&&since<120)))return {why:'Colony pickups paused.'}
    const plane=aircraft(c,engine,hires).find(a=>a.id===j.craft)
    if(!plane||j.every&&plane.fee)return {why:'Assigned aircraft unavailable.'}
    if(hires.surfaceStatus?.()?.site===site.id||book.remote?.site===site.id)return {why:'Colony flight in progress.'}
    const location=port(g,site,plane.id,engine,ops,j.allowMule)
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
        return {why:hires.surfaceRun(site.id,n,j.mode,location.pad,j.allowMule),n}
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
    // Keep the original pilot and launch checks. Only extend this flight
    // after air ops accepts it. Never alter the shared aircraft definition.
    const n=Math.min(q.max,plane.base)
    const options={craft:plane.id,manifest:{supply:0,food:0,items:{},[q.good]:n}}
    const why=engine.check(g,kind,site,options) || engine.pick(g,c.air,kind,site,options).why
    if(why)return {why}
    const first=c.air.tasks.length,queued=c.air.queue.length
    const sent=engine.request(g,kind,site,options)
    if(!sent)return {why:'Air operations declined the flight.'}
    if(n===q.max)return {n,queued:sent==='queued'}
    const matches=t=>t?.craft===plane.id&&t.site===site.id&&t.kind===kind
    if(sent==='queued'&&matches(c.air.queue[queued])){
      // A queued order hasn't paid yet. Let Freight retry the full order
      // once there is a flight to attach it to, keeping one reservation.
      c.air.queue.splice(queued,1)
      return {hold:'Waiting for aircraft clearance.',retryAt:c.time+10}
    }
    const task=sent==='live'?g.ship?.mission:c.air.tasks.slice(first).find(matches)
    if(task?.kind!==kind||task.manifest?.[q.good]!==n)return {n}
    if(kind==='resupply'){
      const extra=ops.loadDown(g,site,{supply:q.max-n},plane.id).supply
      task.manifest.supply+=extra
      if(sent==='live'&&task.n===n)task.n+=extra
    }else{
      task.manifest[q.good]=q.max
      if(sent==='abstract')task[liftKey]={base:n,good:q.good,n:q.max}
    }
    return {n:task.manifest[q.good]}
  }
  function order(action,siteId,craft,mode,n,every=0,allowMule=false){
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
    if(typeof allowMule!=='boolean'||(allowMule&&craft!==albatross))return 'Invalid pad selection.'
    const j={site:siteId,craft,mode,n,label:plane.label,allowMule}
    if(action==='schedule'){
      if(!intervals.includes(every)||plane.fee)return 'Schedules require an owned aircraft and a valid interval.'
      const restore=pickup?.every||plan?.restore||(pickup?0:c.pickupEvery??300)
      pausePickup(site)
      book.plans=book.plans.filter(p=>p.site!==siteId)
      book.plans.push({...j,every,left:every,restore})
      return null
    }
    if(book.pending.some(t=>t.site===siteId))return 'Cancel the waiting run first.'
    const result=send(site,j)
    if(result.hold){
      book.pending.push({...j,reason:result.hold,retryAt:result.retryAt||0})
      return null
    }
    return result.why||null
  }
  const submit=api.registerOrder('colonyRun',order)
  function tick(c,dt){
    const book=c[field]
    if(!book||game?.campaign!==c||engine.session()?.role==='guest'||!(dt>0))return
    for(const t of c.air?.tasks||[])if(t[liftKey]&&t.xDone)finishLift(game,t,engine,ops)
    if(!book.remote&&!book.plans.length&&!book.pending.length){elapsed=0;return}
    if((elapsed+=dt)<.5)return
    const delta=elapsed
    elapsed=0
    // A missing site can be a temporary map transition. Only discard an
    // assignment when the game explicitly records a loss or destruction.
    const lost=new Set()
    const available=new Map(sites(c,lost).map(r=>[r.site.id,r.site]))
    if(lost.size)book.plans=book.plans.filter(j=>!lost.has(j.site)||available.has(j.site))
    const orbit=s=>s&&ops.over(game,s)&&!c.ship.courseQ&&!game.visit
    const j=book.remote
    if(j){
      const site=available.get(j.site)
      if(!orbit(site)||!ownsAlbatross(c))book.remote=null
      else if(c.time>=j.end){
        const check=port(game,site,albatross,engine,ops,j.allowMule)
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
      if(j.retryAt>c.time)return true
      const result=send(site,j)
      if(result.hold){j.reason=result.hold;j.retryAt=result.retryAt||0;return true}
      if(result.why)game.alert?.(String(result.why),'warn',4)
      return false
    })
    for(const j of book.plans){
      const site=available.get(j.site)
      if(!site){j.reason='Waiting for colony';continue}
      const pickup=nativePickup(site)
      if(!j.paused && !managed.has(pickup))pausePickup(site)
      else if(pickup?.every){
        j.paused=true
        j.reason='Regular pickups active. Update schedule to resume.'
        continue
      }else if(j.paused){
        j.paused=false
        j.reason=null
      }
      if(!orbit(site))continue
      if(j.reason==='Waiting for colony')j.reason=null
      j.left=Math.max(0,j.left-delta)
      if(j.left>0)continue
      const result=send(site,j)
      j.reason=result.why||result.hold||null
      j.left=result.retryAt?result.retryAt-c.time:result.hold?2:result.why?15:j.every
    }
  }
  function open(siteId){
    if(!panel?.open)panel=runDialog(game,engine,hires,submit,field,siteId,ops,systems)
    return panel
  }
  hires.openRuns=open
  return {init(g){panel?.close();game=g;elapsed=0},tick,open,field}
}

function runDialog(g,engine,hires,submit,field,siteId,ops,systems){
  const c=g.campaign,h=engine.escape
  const ship=c.ship,book=c[field]
  let selected,craft,mode,n,every,allowMule,message=''
  const plan=()=>book.plans.find(p=>p.site===selected)
  function select(id){
    selected=id
    const row=plan()
    craft=row?.craft||albatross
    mode=row?.mode||'supply'
    n=row?.n||100
    every=row?.every||300
    allowMule=row?.allowMule===true
    message=''
  }
  select(siteId??g.site?.id)
  const button=(key,value,text,active=false,off=false)=>`<button class="ui-btn ui-btn--sm${active?' ui-btn--primary':''}" data-run-${key}="${h(String(value))}" ${off?'disabled':''}>${h(text)}</button>`
  const row='display:flex;gap:6px;align-items:center;flex-wrap:wrap'
  const caption=j=>j.label+' · '+modes[j.mode]+' · '+j.n
  return engine.dialog({id:'local-freight-runs',title:'Colony runs',icon:'lander',width:570,every:750,
    html(){
      const colonies=sites(c)
      if(!colonies.length)return '<p>Found a surface colony to assign supply runs.</p>'
      let target=colonies.find(r=>r.site.id===selected)
      if(!target){
        const local=colonies.filter(r=>r.planet.id===ship.planet)
        const assigned=r=>book.plans.some(p=>p.site===r.site.id)
        target=local.find(assigned)||local[0]||colonies.find(assigned)||colonies[0]
        select(target.site.id)
      }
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
      const air=systems?.get('airops')
      const options=air && air.game===g&&!air.disabled?air.pick(mode==='deliver'?'resupply':'lift',selected,g).options:[]
      const tiles=planes.map(a=>{
        const native=options.find(o=>o.id===a.id)
        const plane=a.id===albatross?hires.aircraft(c,a.id):native
        const hold=port(g,target.site,a.id,engine,ops,a.id===albatross&&allowMule).hold
        const reason=!overhead?'Waiting for orbit':status?'Colony flight in progress':
          a.fee&&target.site!==g.site?'Charter at colony':hold
        const info=availability(g,hires,a.id,plane,reason)
        return aircraftTile(h,a,info,'run-plane',a.id===craft)
      }).join('')
      return `<section style="display:grid;gap:11px">
        <label>Colony <select data-run-site style="max-width:100%;padding:6px;background:#142433;color:#fff">
          ${colonies.map(({site,planet})=>`<option value="${h(String(site.id))}" ${selected===site.id?'selected':''}>${h(planet.name+' · '+site.name)}${book.plans.some(p=>p.site===site.id)?' · Scheduled':''}</option>`).join('')}
        </select></label>
        ${storageLine(g,target.site,ops)}
        ${active?`<div style="padding:9px;border-left:3px solid #5fcab1;background:#102934">
          <b>${h(caption(active))} every ${active.every/60} min</b>
          <div>${h(!overhead?'Waiting for orbit':active.reason||'Next in '+Math.ceil(active.left)+' s')}</div>
          ${button('action','stop','Stop schedule',false,!host)}</div>`:''}
        ${pending?`<div>${h(caption(pending)+' · '+pending.reason)} ${button('action','cancel','Cancel waiting run',false,!host)}</div>`:''}
        ${status?'<b>Albatross · '+h(status)+'</b>':''}
        <div class="ui-label">Aircraft · maximum per trip</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(195px,1fr));gap:6px">${tiles}</div>
        <div style="${row}">${Object.entries(modes).map(([key,label])=>button('mode',key,label,key===mode)).join('')}</div>
        ${engine.stepper({k:'route',value:n,min:1,max:chosen.cap,step:1,quick:true,label:'Up to (units)',width:76})}
        ${craft===albatross?'<label><input type="checkbox" data-run-mule '+(allowMule?'checked':'')+'> Allow Mule Pad</label>':''}
        <small>${craft===albatross?(allowMule?'Prefers its own pad, then a free Mule pad, then the main pad.':'Prefers its own pad, then the main pad.')+' Use Air support → Albatross for open ground.':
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
      site.onchange=()=>{select(sites(c).find(r=>String(r.site.id)===site.value)?.site.id);refresh()}
      const mule=body.querySelector('[data-run-mule]')
      if(mule)mule.onchange=()=>{allowMule=mule.checked;message='';refresh()}
      for(const [key,set] of Object.entries({plane:v=>craft=v,mode:v=>mode=v,time:v=>every=+v})){
        for(const b of body.querySelectorAll('[data-run-'+key+']'))b.onclick=()=>{
          set(b.getAttribute('data-run-'+key));message='';refresh()
        }
      }
      engine.bindStepper(body,(_,value)=>{n=value;message='';refresh()})
      for(const b of body.querySelectorAll('[data-run-action]'))b.onclick=()=>{
        const action=b.dataset.runAction
        const why=submit(action,selected,craft,mode,n,every,craft===albatross&&allowMule)
        message=why||({schedule:'Schedule saved.',stop:'Schedule stopped.',cancel:'Waiting run cancelled.',
          once:book.pending.some(j=>j.site===selected)?'Waiting for clearance.':'Flight order accepted.'})[action]
        refresh()
      }
    }
  })
}
