import {albatross,ownsAlbatross} from './charters.js'
import {canOrder} from './flights.js'

// Two records have different lifetimes. The campaign's parking field saves
// a preferred berth ID. LiveBerth reserves that spot while the ship view is
// active. The 27744807 campaign codec skips class instances and toJSON()
// omits this record from JSON. Recheck both paths after game updates.
export class LiveBerth {
  constructor(){
    this.id=albatross
    this.kind=albatross
    this.size='large'
    this.name='Albatross'
    this.state='docked'
    this.t=0
  }
  toJSON(){return undefined}
}
export function openPads(hub,core) {
  const occupied=new Set(Object.values(hub.dock?.craft||{}).filter(c=>c?.id!==albatross).map(c=>c?.berth))
  return core.pads(hub).filter(p=>p.size==='large'&&!p.off&&!occupied.has(p.id))
}
export function mooring(hub,core,previous) {
  const open=openPads(hub,core)
  const pad=open.find(p=>p.id===previous) || open.find(p=>p.pad) || open.find(p=>p.inside)
  if(pad)return pad
  // With no large berth, wait clear of the stern and its engine exhaust.
  const {x0,z1}=core.layout(hub).bounds
  return {id:null,name:'Waiting for a large berth',x:x0-22,y:15,z:z1+16,ox:-1,oz:0,hold:true}
}

export function changePad(c,core,engine,hires,target) {
  if(!canOrder(engine)||!ownsAlbatross(c)||!c[hires.parking])return 'Owned aircraft required.'
  const hub=c.ship.hub,rec=hub.dock?.craft?.[albatross]
  if(!rec||rec.state!=='docked'||hires.aircraft(c,albatross).blocked)return 'Wait for the Albatross to dock.'
  if(!openPads(hub,core).some(p=>p.id===target))return 'Choose a free large berth.'
  rec.berth=target
  c[hires.parking].berth=target
  hub.dock.rev=(hub.dock.rev||0)+1
  return null
}

const clamp=v=>Math.min(1,Math.max(0,v))
function smooth(v) {
  const t=clamp(v)
  return t*t*(3-2*t)
}
const duration=7
// Read the existing trip clock so opening the ship view never starts a
// second flight. A saved market deadline also lets us reconstruct the
// approach after reload. Distance runs from 0 at the berth to 1 away.
export function leg(c,hires) {
  const job=c[hires.key]?.[albatross]
  if(job){
    const left=job.due-c.time
    const elapsed=hires.types.get(albatross).seconds-left
    if(elapsed<duration)return {phase:'departing',distance:clamp(elapsed/duration)}
    if(left<=duration)return {phase:'arriving',distance:clamp(left/duration)}
    return {phase:'away',distance:1}
  }
  const ground=hires.groundTrip?.(c)
  if(ground){
    if(ground.home!=null)return {phase:'arriving',distance:clamp(ground.home/5)}
    if(ground.time<5)return {phase:'departing',distance:clamp(ground.time/5)}
    return {phase:'away',distance:1}
  }
  return {phase:'docked',distance:0}
}

export function trajectory(p,distance,inbound) {
  const t=clamp(distance)
  const close=smooth(t/.48),far=clamp((t-.39)/.61)
  const thrust=far*far
  const lift=smooth(t/.24)
  const run=(p.inside?29:13)*close+400*thrust
  // Point +X along the berth normal. On approach brake and turn outside
  // the deck, then back in and lower the gear onto the center line.
  const turn=inbound?smooth((t-.19)/.34):0
  const yaw=Math.atan2(-p.oz,p.ox)+Math.PI*turn
  const bank=Math.sin(Math.PI*turn)*.27
  const pitch=far>0 ? (inbound?1:-1)*.26*smooth(far/.52) : 0
  return {x:p.x+p.ox*run,y:p.y+(p.inside?1.1:6.4)*lift-113*thrust,
    z:p.z+p.oz*run,yaw,bank,pitch,lift,throttle:smooth((t-.18)/.55)}
}

export function shipDock(view,core,model,hires,engine,deck) {
  if(!view?.ship?.add || !core?.pads || !core?.layout)return
  let rig,port,last,previous,recall,owner,record,failed=false
  function release(){
    if(!record)return
    if(owner?.dock?.craft?.[albatross]===record){
      delete owner.dock.craft[albatross]
      owner.dock.rev=(owner.dock.rev||0)+1
    }
    if(view.dock.models.get(albatross)?.g===rig.mount)view.dock.models.delete(albatross)
    rig.mount.removeFromParent()
    rig.root.removeFromParent()
    record=null
  }
  function clear() {
    release()
    rig?.root.removeFromParent()
    rig?.dispose()
    rig=port=last=previous=recall=null
  }
  const camera=()=>{
    if(!port || !view.rig)return
    view.glide={x:port.x+port.ox*6,y:port.y+3,z:port.z+port.oz*6}
    view.rig.zoomTarget=76
  }
  function show() {
    const c=view.campaign
    if(!c?.ship?.hub || view.hub!==c.ship.hub)return clear()
    if(owner!==view.hub){clear();owner=view.hub}
    const owned=ownsAlbatross(c)
    const trip=leg(c,hires)
    if(!owned && trip.phase==='docked' && !previous)return
    // An early recall retraces the completed part of the launch. Finishing
    // an ordinary flight has already brought the aircraft to its berth.
    if(trip.phase==='docked' && previous && previous.phase!=='docked' && previous.distance>.05)
      recall={start:c.time,distance:previous.distance}
    if(trip.phase!=='docked')recall=null
    previous=trip
    let current=trip
    if(recall){
      const distance=recall.distance-(c.time-recall.start)/duration
      if(distance>0)current={phase:'arriving',distance}
      else recall=null
    }
    if(!owned && current.phase==='docked')return clear()
    if(!rig){
      rig=model.orbital()
      view.ship.add(rig.root)
    }
    const preference=c[hires.parking]
    port=mooring(owner,core,record?.berth || preference?.berth || port?.id)
    const {phase,distance}=current
    const root=rig.root
    const pose=trajectory(port,distance,phase==='arriving')
    const scale=port.inside ? .72 : .94
    root.scale.setScalar(scale)
    // In solo play the dock looks up a model by aircraft ID. Install our
    // GLB in view.dock.models before adding the matching berth record so
    // the renderer can animate the aircraft, doors and lights together.
    // In co-op the fallback draws directly on the ship. A local reservation
    // in the shared dock could conflict with another player's assignments.
    const native=owned && !port.hold && !engine?.session()?.active &&
      owner.dock?.craft && view.dock?.models && rig.mount
    if(native){
      if(!record){
        record=new LiveBerth()
        view.dock.root.add(rig.mount)
        rig.mount.add(root)
        rig.mount.position.set(port.x,port.y,port.z)
        rig.mount.rotation.y=port.yaw
        view.dock.models.set(albatross,{key:albatross+':',kind:albatross,g:rig.mount,blink:[]})
        owner.dock.craft[albatross]=record
        owner.dock.rev=(owner.dock.rev||0)+1
      }
      record.berth=port.id
      record.state=phase
      record.t=duration*(phase==='arriving'?1-distance:distance)
      if(preference)preference.berth=port.id
      root.visible=true
      root.position.set(0,0,0)
      root.rotation.set(pose.bank,-Math.PI/2,pose.pitch,'YXZ')
    }else{
      release()
      if(!root.parent)view.ship.add(root)
      root.position.set(pose.x,pose.y,pose.z)
      root.rotation.set(pose.bank,pose.yaw,pose.pitch,'YXZ')
      root.visible=distance<.995
    }
    const state=port.hold&&phase==='docked'?'holding':phase
    root.userData.phase=state
    root.userData.berth=port.id
    root.userData.displayName='Albatross'
    const powered=port.hold || distance>0
    rig.animate(c.time,powered,pose)
    // Normally the stock door controller closes an unassigned command bay.
    // Override only its visible panels while this aircraft crosses the sill.
    if(!record && port.inside && distance>0 && distance<.75){
      const opening=smooth(distance/.13)*(1-smooth((distance-.42)/.33))
      for(const door of view.deck?.doors||[]){
        const {closed,open}=door.userData
        if(Number.isFinite(closed)&&Number.isFinite(open))door.position.x=closed+(open-closed)*opening
      }
    }
    last=state
  }
  const controller={
    update(){
      if(failed)return
      try{show();deck?.refresh()}catch(error){
        failed=true
        clear()
        hires.dockView=null
        model.warn('Albatross ship display unavailable',String(error))
      }
    },
    hud(ctx){
      if(record || !rig?.root.visible || view.rig.zoom>1100 || (last==='docked'&&view.rig.zoom>260))return
      const {x,y,z}=rig.root.position
      const p=view.toScreen({x,y:y+7,z})
      if(!p || p.x<0 || p.y<0 || p.x>innerWidth || p.y>innerHeight)return
      const label={departing:'Undocking',arriving:'Docking',docked:'Docked',holding:'Holding'}[last]
      view.label(ctx,p.x,p.y,'ALBATROSS','#6eeabb',(label+' · '+port.name).toUpperCase())
    },
    watch(){controller.update();camera()},
    get location(){return port?.name},
    get state(){return last},
    get assigned(){return record?.berth},
    get pads(){return record?openPads(owner,core):[]}
  }
  hires.dockView=controller
  return controller
}

