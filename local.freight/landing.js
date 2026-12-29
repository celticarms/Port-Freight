import {canOrder} from './flights.js'
import {modelCard} from './airframe.js'
import {albatross as id} from './charters.js'
import {roomFor} from './capacity.js'
import {refrigerated,takeFood} from './warehouse.js'

const clamp = x=>Math.max(0,Math.min(1,x))
const ease = t=>clamp(t)**2*(3-2*clamp(t))
const path = [[-12,-3],[-9,-3],[-9,-5],[-6,-5],[-6,-9],[5,-9],[5,-5],[6,-5],
  [6,-3],[9,-3],[9,3],[6,3],[6,5],[5,5],[5,9],[-6,9],[-6,5],[-9,5],[-9,3],[-12,3]]
const width = u=>u < -9 || u > 6 ? 3 : u < -6 || u > 5 ? 5 : 9
// The main deck is 16 x 16. Fit the 17.74 m model between its edge
// lights and face the rear ramp down the open side of the founding yard.
const padScale=.84
export const albatrossPad='local.freight:albatrossPad'
const padKinds={albatross:albatrossPad,main:'landingPad',mule:'mulePad'}
const padNames={albatross:'Albatross pad',main:'Main pad',mule:'Mule pad'}
const built=(g,kind)=>g.fob.structures?.find(b=>b.kind===kind && b.built && !b.removed && !b.wrecked)
function world(x,z,kind,u,v) {
  return kind==='main' ? {x:x+v*padScale,z:z-u*padScale} : {x:x+u,z:z+v}
}
function surfaceHeight(g,{x,z,kind}){
  const y=Math.max(...[-4.32,3.76].flatMap(a=>[-3.49,3.49].map(b=>{
    const foot=world(x,z,kind,a,b)
    return g.groundY(foot.x,foot.z)
  })))
  return y+(kind==='albatross' ? .14 : 0)
}
const delayable=why=>['Occupied','Landing zone in use','Pad reserved for another flight','Building nearby'].includes(why)

// L.pad follows the active native flight and can point at the Mule pad.
// Use the game's actual main-pad lookup for the shortcut and map snap.
function target(g,ops,x,z) {
  if(!Number.isFinite(x)||!Number.isFinite(z))return {x,z,kind:'ground'}
  for (const [pad,kind,r] of [[built(g,albatrossPad),'albatross',16],[ops.mainPad(g),'main',8],
                             [built(g,'mulePad'),'mule',16]]) {
    if (pad && Math.abs(x-pad.x)<=r && Math.abs(z-pad.z)<=r)
      return {x:pad.x,z:pad.z,kind}
  }
  return {x,z,kind:'ground'}
}

// Market runs never touch a surface pad. Reserve a shared Mule Pad for
// an inbound or parked Mule even before its second-pad record exists.
export function muleReserved(c,site){
  return c.air?.tasks?.some(t=>t.site===site.id && t.kind!=='market' && !t.recalled &&
    t.phase!=='home' && (t.pad2?.pad==='mule'||/^heavyLander\d*$/.test(t.craft)))
}
function traffic(g,x,z,kind) {
  if(kind==='mule' && muleReserved(g.campaign,g.site))return 'Pad reserved for another flight'
  const ship=g.ship
  const occupied=p=>p && Math.abs(x-p.x)<19 && Math.abs(z-p.z)<18
  if (ship && !['away','return','outbound','wrecked'].includes(ship.state) &&
      occupied(ship.mission?.lz||g.L?.pad)) return 'Landing zone in use'
  for(const task of g.campaign.air?.tasks||[]){
    if(task.site!==g.site.id || !task.pad2?.pad)continue
    const kind=task.pad2.pad==='main'?'landingPad':'mulePad'
    if(g.fob.structures?.some(b=>b.kind===kind && occupied(b)))return 'Pad reserved for another flight'
  }
}

// Match the three strips in the placement outline against the building's
// rotated footprint. A long wall beside a pad can have a bounding circle
// that reaches the aircraft even if the entire wall is outside the deck.
function overlapsBuilding(b,x,z,kind){
  const [w,d]=b.kind==='lampPost'?[.7,.7]:b.def?.size||[b.w||1,b.d||1]
  const hw=w/2,hd=d/2,cos=Math.cos(b.yaw||0),sin=Math.sin(b.yaw||0)
  const C=Math.abs(cos),S=Math.abs(sin)
  function strip(start,end,half){
    const mid=world(x,z,kind,(start+end)/2,0)
    const dx=b.x-mid.x,dz=b.z-mid.z
    const rx=kind==='main'?half*padScale:(end-start)/2
    const rz=kind==='main'?(end-start)*padScale/2:half
    return Math.abs(dx)<rx+C*hw+S*hd && Math.abs(dz)<rz+S*hw+C*hd &&
      Math.abs(dx*cos-dz*sin)<hw+rx*C+rz*S && Math.abs(dx*sin+dz*cos)<hd+rx*S+rz*C
  }
  return strip(-12,9,3)||strip(-9,6,5)||strip(-6,5,9)
}

// Clearance for the whole aircraft, including the rear pallet track.
function clearance(g,ops,{x,z,kind}) {
  if (![x,z].every(v=>Number.isFinite(v)&&Math.abs(v)<1e5)) return 'Outside map'
  const busy=traffic(g,x,z,kind)
  if (busy)return busy
  function touches(p,r) {
    if(!p)return false
    if(kind!=='main')return Math.abs(p.x-x+1.5)<10.5+r && Math.abs(p.z-z)<9+r
    // Test the nose, wings and cargo lane separately. The corners of
    // the bounding box include the pad's own floodlights and barricades.
    const u=(z-p.z)/padScale,v=Math.abs(p.x-x)/padScale,d=r/padScale
    return (u>=-12-d && u<=9+d && v<=3+d) ||
      (u>=-9-d && u<=6+d && v<=5+d) || (u>=-6-d && u<=5+d && v<=9+d)
  }
  for (const u of [...g.units||[],...g.vehicles||[],...g.enemies||[]]) {
    if (!u || u.dead || u.removed || u.extracted || u.inbound || (u.away && u.away!==g.site.id) ||
        u.inCraft || u.mounted || u.isAir || u.isDrone || u.indoors) continue
    if (touches(u.pos,u.isVehicle?2.5:.55)) return 'Occupied'
  }
  for (const b of g.fob.structures||[]) {
    if (b.removed || b.wrecked) continue
    if (b.x===x && b.z===z && b.built && b.kind===padKinds[kind]) continue
    if (overlapsBuilding(b,x,z,kind)) return 'Building nearby'
  }
  let lo=Infinity,hi=-Infinity
  for (let u=-12;u<=9;u++) for (let v=-width(u);v<=width(u);v++) {
    const {x:a,z:b}=world(x,z,kind,u,v)
    const deck=kind!=='ground' && Math.max(Math.abs(a-x),Math.abs(b-z))<=(kind==='main'?8:16)
    if ((!deck && !ops.spot(g,a,b)) || g.nav.layerAt?.('water',a,b) || g.nav.layerAt?.('lava',a,b))
      return 'Find open ground'
    const y=g.groundY(a,b)
    lo=Math.min(lo,y)
    hi=Math.max(hi,y)
    if (!(hi-lo<=.75)) return 'Too steep'
  }
  return null
}

export function inspect(g,ops,x,z) {
  return clearance(g,ops,target(g,ops,x,z))
}

// The shortcut picks a usable pad. An explicit map click always stays
// where the player aimed it, even when another pad is available.
export function preferredPad(g,ops,allowMule=false) {
  const issues=[]
  for(const [pad,kind] of [[built(g,albatrossPad),'albatross'],[allowMule&&built(g,'mulePad'),'mule'],[ops.mainPad(g),'main']]){
    if(!pad)continue
    const {x,z}=pad
    const reason=clearance(g,ops,{x,z,kind})
    if(!reason)return {x,z,kind,issues}
    issues.push(padNames[kind]+' · '+reason)
  }
  return {issues}
}

// The mode is part of the order. Older four-argument orders are deliveries.
export function deliveryQuote(g,ops,hires,mode='deliver') {
  if (!['deliver','supply','food'].includes(mode)) return {why:'Invalid cargo request.'}
  const c=g?.campaign,ship=c?.ship,type=hires.aircraft(c,id)
  if (!ship || !g.fob || !g.site || !g.nav || g.site.underground || g.site.orbitSite ||
      g.site.status==='lost' || g.extracting || g.__pods?.pick || !g.scene?.isScene)
    return {why:'Select an active surface base.'}
  if (!ops.over(g,g.site) || ship.courseQ) return {why:'Megaship required in orbit overhead.'}
  if (!type || c[hires.key]?.[id]) return {why:'Albatross is on a market run.'}
  const pickup=mode!=='deliver',good=mode==='food'?'food':'supply'
  const site=g.site
  if (pickup && (site.mode!=='outpost' || !site.outpost || site.megaland || site.roadside))
    return {why:'Cargo Pickup requires your own surface colony.'}
  // While on site, outpost.stock is a stale off-screen balance. The live
  // FOB owns supply. The colony tracks its own food, including fractions.
  const source=!pickup ? ship : good==='food' ? site.colony : g.fob
  const stock=Math.floor((source?.[good]||0)+(good==='food'?refrigerated(c,site):0))
  const room=pickup ? roomFor(c,good) : Math.floor(ops.capacity(g.fob)-(g.fob.supply||0))
  const max=Math.max(0,Math.min(type.cap,stock,room))
  const why=!(ship.credits>=type.fee) ? 'Not enough credits.' :
    !(room>=1) ? pickup ? 'No free '+good+' space aboard.' : 'Ground stores are full.' :
    !(max>=1) ? pickup ? 'No '+good+' available at this colony.' : 'No supply aboard.' : null
  return {why,max,room,stock,source,good,pickup,fee:type.fee,cap:type.cap,owned:type.owned}
}

function paint(ctx,g,{x,z,kind},reason,{mode,n}) {
  const color=reason?'#ff725e':'#6eeabb'
  ctx.save()
  ctx.beginPath()
  for (const [u,v] of path) {
    const p=world(x,z,kind,u,v)
    const q=g.pr.worldToScreen({...p,y:g.groundY(p.x,p.z)+.1})
    if (!q) { ctx.restore();return }
    ctx.lineTo(q.x,q.y)
  }
  ctx.closePath()
  ctx.fillStyle=color+'31'
  ctx.strokeStyle=color
  ctx.lineWidth=2
  ctx.fill()
  ctx.stroke()
  const a=Math.max(0,Math.min(innerWidth-265,g.mouse.x+15)),b=Math.max(0,g.mouse.y-59)
  ctx.fillStyle='#0d1725ed'
  ctx.fillRect(a,b,265,52)
  ctx.fillStyle=color
  ctx.textAlign='left'
  ctx.font='bold 13px sans-serif'
  ctx.fillText((mode==='deliver'?'DELIVER ':'PICK UP ')+n+(mode==='food'?' FOOD':' SUPPLY'),a+10,b+20)
  ctx.fillStyle='#ebf2f5'
  ctx.font='12px sans-serif'
  ctx.fillText((reason||padNames[kind]||'Click to land')+'   /   Esc to cancel',a+10,b+39)
  ctx.restore()
}

function nameplate(ctx,g,f) {
  const pos=f.rig.root.position
  const p=g.pr.worldToScreen({x:pos.x,y:pos.y+6,z:pos.z})
  if(!p)return
  const x=Math.round(p.x),y=Math.round(p.y)-20
  ctx.save()
  ctx.fillStyle='#0d1725ee'
  ctx.fillRect(x-84,y-20,168,40)
  ctx.fillStyle='#6eeabb'
  ctx.fillRect(x-84,y-20,3,40)
  ctx.font='bold 13px sans-serif'
  ctx.textAlign='center'
  ctx.fillText('ALBATROSS',x,y-4)
  ctx.fillStyle='#ebf2f5'
  ctx.font='12px sans-serif'
  ctx.fillText(f.aborted?'Cancelled':f.hold?'HOLD · '+f.hold.reason:f.divert?'DIVERTING':f.phase.toUpperCase()+' · '+f.n+' '+f.good,x,y+12,156)
  ctx.restore()
}

// Keep the live flight and its model in this scene. Only completed transfers
// affect saved balances. Deliveries settle at unloading and pickups on return.
export function landing(api,engine,hires,model,ops) {
  let game,flight,aim,panel
  const viewer=model.viewer()
  const alert=(g,s)=>g.alert?.('Albatross · '+s,'info',4)
  const available=g=>!flight && canOrder(engine) && g===game && g?.site && g.active
  function reset() {
    aim=null
    panel?.close()
    panel=null
    viewer.clear()
    flight?.rig.root.removeFromParent()
    flight=null
  }
  // charters.js reads landingBusy to prevent a second launch. docking.js
  // reads groundTrip to show the same departure and return on the megaship.
  // When no local aircraft is flying, routes.js supplies the remote status.
  hires.landingBusy=()=>flight ? (flight.hold?'Holding for pad':flight.pickup?'Cargo pickup':'Ground delivery') : hires.remoteBusy?.()
  hires.groundTrip=c=>flight && c.ship===flight.ship ? {
    time:flight.total,home:flight.phase==='departure'?8-(flight.t-flight.start):null
  } : hires.remoteTrip?.(c)
  function launch(site,n,atX,atZ,mode='deliver',requiredPad=false,service=false,allowMule=false){
    const g=game
    if (!g?.site || site!==g.site.id || flight || hires.remoteBusy?.() || !canOrder(engine) ||
        (!service&&!available(g))) return 'Landing unavailable.'
    const q=deliveryQuote(g,ops,hires,mode)
    if (q.why) return q.why
    if (!Number.isSafeInteger(n) || n<1 || n>q.max) return 'Check cargo amount.'
    const dest=target(g,ops,atX,atZ)
    const {x,z,kind}=dest
    // Earlier clients sent true for their main-pad shortcut.
    if (requiredPad && kind!==(requiredPad===true?'main':requiredPad))return 'Requested landing pad unavailable.'
    const reason=clearance(g,ops,dest)
    if (reason) return reason
    const rig=model.make()
    rig.root.userData.displayName='Albatross'
    if(kind==='main'){
      rig.root.scale.setScalar(padScale)
      rig.root.rotation.y=Math.PI/2
    }
    const surface=surfaceHeight(g,dest)
    rig.root.position.set(x,surface+56,z)
    g.scene.add(rig.root)
    flight={rig,x,y:surface,z,kind,n,mode,allowMule,good:q.good,pickup:q.pickup,source:q.source,
      ship:g.campaign.ship,fee:q.fee,site:g.site,fob:g.fob,t:0,total:0,phase:'approach'}
    alert(g,(q.pickup?'Inbound to collect ':'Inbound with ')+n+' '+q.good+'.')
    return null
  }
  const send=api.registerOrder('land',(site,n,x,z,mode,requiredPad)=>launch(site,n,x,z,mode,requiredPad))
  hires.surfaceRun=(site,n,mode,pad,allowMule)=>launch(site,n,pad.x,pad.z,mode,pad.kind,true,allowMule)
  hires.surfaceStatus=()=>flight&&{craft:id,site:flight.site.id,hold:flight.hold?.reason,phase:flight.divert?'diverting':flight.phase}
  function open(g) {
    if (flight||hires.remoteBusy?.()) return alert(g,flight?.hold?'Holding until the pad clears.':'Flight already in progress.')
    if (!available(g)) return alert(g,'Only the host can call a flight.')
    let mode='deliver',n=100
    const site=g.site
    aim=null
    if(panel?.open)return
    const tab=(key,label,active=mode===key)=>`<button class="ui-btn${active?' ui-btn--primary':''}"
      style="flex:1" aria-pressed="${active}" data-land-mode="${key}">${label}</button>`
    panel=engine.dialog({id:'local-freight-landing',title:'Albatross cargo',icon:'lander',width:510,every:500,
      html:()=>{
        const now=deliveryQuote(g,ops,hires,mode)
        const base=engine.escape(site.name||'Ground base'),up=mode!=='deliver'
        const header=`${modelCard}
          <div style="display:flex;gap:6px">${tab('deliver','Deliver supply')}${tab('pickup','Cargo Pickup',up)}</div>
          <div><b>${up?base+' → Megaship':'Megaship → '+base}</b></div>
          ${up?`<div style="display:flex;gap:6px">${tab('supply','Supply')}${tab('food','Food')}</div>`:''}`
        const wrap=body=>`<div style="display:grid;gap:9px">${header}${body}</div>`
        if(now.why)return wrap(engine.escape(now.why))
        n=Math.max(1,Math.min(now.max,n))
        const {kind,issues}=preferredPad(g,ops)
        const mule=built(g,'mulePad')
        const blocked=mule&&clearance(g,ops,{x:mule.x,z:mule.z,kind:'mule'})
        if(blocked)issues.push('Mule pad · '+blocked)
        return wrap(`<div>${now.stock} ${now.good} ${up?'on site':'aboard'} · ${Number.isFinite(now.room)?now.room:'Unlimited'} free ${up?'aboard':'on site'}</div>
          ${engine.stepper({k:'delivery',value:n,min:1,max:now.max,step:1,quick:true,label:up?'Amount to collect':'Supply to deliver',width:75})}
          <div>${now.cap} capacity · ${now.owned?'Owned · No charter fee.':'Charter · '+now.fee+' CR per trip.'}
            Stay on site. ${up?'Available cargo transfers on return.':'Supply transfers when unloaded.'}</div>
          ${up&&n===now.stock?`<b style="color:#ffc878">This takes the colony’s last whole unit of ${now.good}.</b>`:''}
          <b>${up?'Pick up':'Deliver'} ${n} ${now.good}</b>
          <div style="display:flex;flex-wrap:wrap;gap:6px">
            ${kind?`<button class="ui-btn ui-btn--primary" style="flex:1" data-land-pad="${kind}" data-land-${kind}>Land on ${kind==='albatross'?'Albatross':'main'} pad</button>`:''}
            ${mule?`<button class="ui-btn" data-land-mule ${blocked?'disabled':''}>Land on Mule pad</button>`:''}
            <button class="ui-btn${kind?'':' ui-btn--primary'}" style="flex:1" data-land-aim>Choose landing spot</button>
          </div>${issues.length?'<small>'+engine.escape(issues.join(' · '))+'</small>':''}`)
      },
      after(body,refresh) {
        viewer.attach(body)
        for(const button of body.querySelectorAll('[data-land-mode]'))button.onclick=()=>{
          const key=button.dataset.landMode
          if (button.getAttribute('aria-pressed')!=='true') {mode=key==='pickup'?'supply':key;n=100;refresh()}
        }
        engine.bindStepper(body,(_,value)=>{n=value;refresh()})
        const pick=body.querySelector('[data-land-aim]')
        if(pick) pick.onclick=()=>{
          panel.close()
          if (g.site!==site || !available(g))return
          aim={site,n,mode}
          alert(g,'Click clear ground or a pad. Esc or right-click cancels.')
        }
        const mule=body.querySelector('[data-land-mule]')
        if(mule)mule.onclick=()=>{
          const pad=built(g,'mulePad')
          if(g.site!==site||!available(g)||!pad)return refresh()
          const why=send(site.id,n,pad.x,pad.z,mode,'mule')
          if(why){alert(g,why);refresh()}
          else panel.close()
        }
        const direct=body.querySelector('[data-land-pad]')
        if(direct)direct.onclick=()=>{
          if (g.site!==site || !available(g))return
          const pad=preferredPad(g,ops)
          if(!pad.kind||pad.kind!==direct.dataset.landPad)return refresh()
          const why=send(site.id,n,pad.x,pad.z,mode,pad.kind)
          if(why){alert(g,why);refresh()}
          else panel.close()
        }
      },onClose:()=>viewer.clear()})
  }
  function update(g,dt) {
    const f=flight
    if (!f || g!==game) return
    if (g.site!==f.site || g.fob!==f.fob || g.campaign?.ship!==f.ship || engine.session()?.role==='guest') return reset()
    if (!(dt>0))return
    f.total+=dt
    if(f.divert){
      const d=f.divert,k=ease((d.age+=dt)/d.duration)
      const lerp=(a,b)=>a+(b-a)*k
      f.rig.root.position.set(lerp(d.x,f.x),lerp(d.y,f.y)+14+10*Math.sin(k*Math.PI),lerp(d.z,f.z))
      f.rig.root.rotation.y=lerp(d.yaw,f.kind==='main'?Math.PI/2:0)
      f.rig.root.scale.setScalar(lerp(d.scale,f.kind==='main'?padScale:1))
      f.rig.pose(f.total*21,0,0)
      if(k===1)f.divert=null
      return
    }
    f.t+=dt
    const {rig,x,y,z}=f
    const t=f.t
    const depart=()=>{f.phase='departure'; f.start=t}
    const checkSite=()=>{
      const here=target(g,ops,x,z)
      return here.kind!==f.kind || here.x!==x || here.z!==z ? 'Landing zone changed.' : clearance(g,ops,here)
    }
    function checkCargo() {
      const q=deliveryQuote(g,ops,hires,f.mode)
      if(q.why)return q.why
      if(q.source!==f.source || q.fee!==f.fee)return 'Flight conditions changed.'
      if(f.pickup)f.n=Math.min(f.n,q.max)
      else if(q.max<f.n)return 'Storage or supply changed.'
    }
    // Keep the landing lane clear during approach and loading. Never move
    // the aircraft across the map with the ramp open or cargo half-loaded.
    // A unit can walk onto a pad after launch. While waiting, hold f.t at
    // the current flight step but keep f.total advancing for the rotors and
    // clearance checks. Otherwise a long wait could skip unloading entirely.
    const approachHold=f.phase==='approach' && t>=3
    const groundHold=(f.phase==='loading'||f.phase==='unloading') && t>=12
    if(f.kind!=='ground' && (approachHold||groundHold) &&
        (f.hold||t>=6||!f.nextCheck||f.total>=f.nextCheck)){
      f.nextCheck=f.total+.2
      const reason=checkSite()
      if(delayable(reason) && !checkCargo()){
        if(!f.hold){
          f.hold={age:0,reason}
          alert(g,reason+' · Holding for clearance.')
        }
        f.hold.age+=dt
        f.hold.reason=reason
        f.t=approachHold?3:12
        rig.root.userData.phase='holding'
        rig.root.position.set(x,y+(approachHold?14:0),z)
        rig.pose(f.total*21,groundHold?1:0,groundHold&&!f.pickup?1:0)
        if(approachHold && f.hold.age>=6 && !f.diverted){
          const next=preferredPad(g,ops,f.allowMule)
          if(next.kind && next.kind!==f.kind){
            f.divert={x,y,z,yaw:f.kind==='main'?Math.PI/2:0,scale:f.kind==='main'?padScale:1,
              age:0,duration:Math.max(3,Math.hypot(next.x-x,next.z-z)/18)}
            Object.assign(f,{x:next.x,z:next.z,y:surfaceHeight(g,next),kind:next.kind,hold:null,diverted:true})
            rig.root.userData.phase='diverting'
            alert(g,'Diverting to '+padNames[next.kind]+'.')
          }
        }
        return
      }
      if(f.hold){f.hold=null;alert(g,'Resuming flight.')}
    }
    if (f.phase==='approach' && t>=6) {
      const why=checkCargo() || checkSite()
      if (why) {
        alert(g,why+' · Flight cancelled. No charge.')
        f.aborted=true
        depart()
      } else {
        f.phase=f.pickup?'loading':'unloading'
        alert(g,'Landed. '+(f.pickup?'Loading ':'Unloading ')+f.n+' '+f.good+'.')
        for(const dx of [-4,2])for(const dz of [-6,6])g.fx?.dust?.(x+dx,z+dz,2.3,7)
      }
    }
    if ((f.phase==='loading'||f.phase==='unloading') && t>=12) {
      const reason=checkCargo() || checkSite()
      depart()
      if (reason) {
        f.aborted=true
        alert(g,reason+' · No charge.')
      } else if (f.pickup) {
        alert(g,'Returning to the megaship with '+f.n+' '+f.good+'.')
      } else {
        // The FOB deposit helper clamps to current capacity.
        const amount=ops.deposit(f.fob,f.n)
        if (amount>0) {
          f.ship.supply-=amount
          f.ship.credits-=f.fee
          alert(g,'Delivered '+amount+' supply'+(f.fee?' · '+f.fee+' CR':'')+'. Departing.')
        } else alert(g,'Delivery cancelled. No charge.')
      }
    }
    const exit=f.phase==='departure'?t-f.start:0
    if (exit>=8) {
      if (f.pickup && !f.aborted) {
        // Production, consumption and other flights can change both balances
        // in transit. Transfer only what still fits, in one simulation tick.
        const reason=checkCargo()
        if (reason) alert(g,reason+' · Pickup cancelled. No charge.')
        else {
          if(f.good==='food'){
            if(!takeFood(g.campaign,f.site,f.n))return reset()
          }else f.source[f.good]-=f.n
          f.ship[f.good]=(f.ship[f.good]||0)+f.n
          f.ship.credits-=f.fee
          alert(g,'Received '+f.n+' '+f.good+' aboard'+(f.fee?' · '+f.fee+' CR':'')+'.')
        }
      }
      return reset()
    }
    const rise=clamp((exit-1.7)/6.3)
    const approach=clamp(1-t/6)
    const height=f.aborted ? 2.2+58*rise*rise : 56*approach**2+58*rise**2
    const pos=world(x,z,f.kind,15*rise**3,0)
    rig.root.position.set(pos.x,y+height,pos.z)
    rig.root.rotation.z=-.104*rise
    const travel=ease((t-7.55)/4.45)
    rig.pose(f.total*21, f.aborted ? 0 : ease((t-6)/1.55)*(1-ease(exit/1.55)),f.pickup?1-travel:travel)
    rig.root.userData.phase=f.phase
  }
  api.registerSystem({
    name:'delivery',
    init(g){reset();game=g},siteLoaded:reset,aboard:reset,campaignLoaded:reset,liveRestore:reset,
    update,
    buildBar(bar,g) {
      if (!g.site || !g.fob || g.site.orbitSite || g.site.underground || !canOrder(engine))return
      const b=document.createElement('button')
      b.className='bbtn air'
      b.dataset.air='1'
      b.dataset.albatross='delivery'
      b.innerHTML='Albatross<small>Deliver / Pick up</small>'
      b.title='Deliver supply or lift colony supply or food to the megaship'
      b.onclick=()=>open(g)
      bar.appendChild(b)
      if(hires.openRuns&&g.site.mode==='outpost'){
        const runs=document.createElement('button')
        runs.className='bbtn air'
        runs.dataset.air='1'
        runs.dataset.freightRuns='1'
        runs.innerHTML='Colony runs<small>Assign aircraft</small>'
        runs.onclick=()=>hires.openRuns(g.site.id)
        bar.appendChild(runs)
      }
    },
    key(g,e){if (aim && e.code==='Escape'){aim=null;return true}},
    tacPress(g,e) {
      if (!aim || g!==game)return
      if (e.button===2 || aim.site!==g.site) {aim=null;return true}
      if (e.button!==0)return
      const p=g.pr.screenToGround(e.clientX,e.clientY)
      if (!p)return true
      const why=send(aim.site.id,aim.n,p.x,p.z,aim.mode)
      if (why)alert(g,why)
      else aim=null
      return true
    },
    hud(ctx,g) {
      if (flight && g===game)nameplate(ctx,g,flight)
      if (!aim || g!==game || !g.mouse)return
      if (g.site!==aim.site || !available(g)){aim=null;return}
      const p=g.pr.screenToGround(g.mouse.x,g.mouse.y)
      if(p){
        const dest=target(g,ops,p.x,p.z)
        paint(ctx,g,dest,clearance(g,ops,dest),aim)
      }
    }
  })
}

