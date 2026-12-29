// Steam 27744807. The preview and the tactical aircraft share the same GLB.
// Clones own only transforms. Never dispose the shared model on departure.
import {fittings} from './fittings.js'

export async function loadAlbatross(api,core) {
  const base = new URL('./assets/',document.baseURI).href
  const [T,{GLTFLoader}] = await Promise.all([
    import(base+'three-BqrrMk75.js'), import(base+'GLTFLoader-CmijxN9h.js')
  ])
  async function load(kind) {
    const response=await fetch(api.url+'models/'+kind+'.glb')
    if (!response.ok) throw Error('Cannot load '+kind)
    const {scene}=await new GLTFLoader().parseAsync(await response.arrayBuffer(),'')
    scene.traverse(obj=>{
      if (obj.isMesh) obj.castShadow = obj.receiveShadow = true
    })
    return scene
  }
  const scene = await load('albatross')
  // These are Blender object names preserved by the GLB exporter. Keep
  // each moving part separate with its origin at the hinge or axle. If you
  // rename a part, update this check and the lookups in rig() together.
  for (const part of ['Airframe','LandingRamp','SupplyPallet','Fan_Aft_L','Fan_Aft_R','Fan_Fore_L','Fan_Fore_R'])
    if (!scene.getObjectByName(part)) throw Error('Missing '+part)
  scene.name = api.id+':albatross'
  // A scene object can have only one parent. Give the viewer, landing site
  // and dock separate copies so opening a preview cannot move the live ship.
  const make = () => rig(scene.clone(true))
  const kits=await fittings(api,T,core,load)
  const preview=prop=>kits.get(prop)?.preview() || make().root
  return {make,orbital:()=>orbital(T,make()),warn:(...a)=>api.warn(...a),
    viewer:()=>viewer(T,preview,api),card:prop=>kits.has(prop)?card(prop):''}
}

// Small, nested exhaust cones at the two rear nozzles. These are unique
// to the ship view, never shared with the tactical or preview materials.
function orbital(T,plane){
  const {root}=plane
  const mount=new T.K()
  mount.name='local.freight:berth'
  const cone=new T.d(1,1,16,1,true)
  const jets=[]
  for(const side of [-1,1])for(const inner of [true,false]){
    const material=new T.x({color:inner?0xddfffc:0x40cee8,
      transparent:true,depthWrite:false,side:2,toneMapped:false})
    const jet=new T.w(cone,material)
    jet.rotation.z=Math.PI/2
    jet.position.set(-8.29,2.44,side*2.52)
    root.add(jet)
    jets.push({jet,inner})
  }
  return {root,mount,animate(time,powered,pose){
    plane.pose(powered?time*19:0,0,0)
    for(const {jet,inner} of jets){
      jet.visible=powered
      if(!powered)continue
      const k=pose.throttle
      const length=(.66+5.3*k)*(inner ? .64 : 1)*(1+.06*Math.sin(time*24))
      const r=inner ? .34 : .55
      jet.position.x=-8.29-length/2
      jet.scale.set(r,length,r)
      jet.material.opacity=(inner ? .76 : .26)*(.5+.5*k)
    }
  },dispose(){
    for(const {jet} of jets)jet.material.dispose()
    cone.dispose()
  }}
}

export function rig(root) {
  const fans = ['Fan_Aft_L','Fan_Aft_R','Fan_Fore_L','Fan_Fore_R'].map(n=>root.getObjectByName(n))
  const ramp = root.getObjectByName('LandingRamp'), pallet = root.getObjectByName('SupplyPallet')
  // landing.js drives open and travel from 0 to 1. Reversing travel shows
  // a pickup. The pallet is visual only, so a redraw cannot transfer cargo.
  function pose(spin,open,travel=0) {
    fans.forEach((m,i)=>{ m.rotation.y = (i===0 || i===3 ? 1 : -1)*spin })
    ramp.rotation.z = open*2
    pallet.visible = travel>0 && travel<1
    if (pallet.visible) {
      const slide = Math.min(1,travel*1.18)
      pallet.position.x = -6.28 - 4.89*slide
      pallet.position.y = 1.24 - 1.218*Math.min(1,Math.max(0,(slide-.25)/.51))
      pallet.scale.setScalar(Math.min(1,(1-travel)/.12))
    }
  }
  pose(0,0)
  return {root,pose}
}

// Render on user input only. The modal may refresh its text every half second.
function viewer(T,preview,api) {
  let renderer,area,scene,cam,angle=.91,elevation=.55,model,drag,kind
  function draw() {
    const r=40*Math.cos(elevation)
    const [mid,base]=kind==='dropKestrelHull'?[1.8,5.15]:kind==='dropHeavyLander'?[3.5,9.6]:[2.5,8.05]
    const h=base*(1+Math.max(0,Math.sin(elevation)-.52)*1.1)
    Object.assign(cam,{left:-h/.46,right:h/.46,top:h,bottom:-h})
    cam.updateProjectionMatrix()
    cam.position.set(r*Math.cos(angle),mid+40*Math.sin(elevation),r*Math.sin(angle))
    cam.lookAt(0,mid,0)
    renderer.render(scene,cam)
  }
  function clear() {
    if (renderer) {
      renderer.domElement.remove()
      renderer.dispose()
      renderer.forceContextLoss()
    }
    area=renderer=scene=cam=model=drag=kind=null
  }
  function attach(body) {
    const el = body.querySelector('[data-airframe]')
    if (!el) { clear(); return }
    const next=el.dataset.airframe
    if (area===el && kind===next && el.contains(renderer?.domElement)) return
    if (!renderer) {
      try {
        renderer = new T.aF({antialias:true,alpha:true,preserveDrawingBuffer:true})
        renderer.setSize(1000,460,false)
        const canvas=renderer.domElement
        canvas.style.cssText='width:100%;height:auto;display:block;cursor:grab;touch-action:none'
        canvas.tabIndex=0
        canvas.setAttribute('aria-label','Aircraft. Drag or use arrow keys to rotate.')
        canvas.onpointerdown=e=>{
          if(e.button!==0)return
          canvas.setPointerCapture(e.pointerId)
          drag=[e.clientX,e.clientY,angle,elevation]
          canvas.style.cursor='grabbing'
        }
        canvas.onpointermove=e=>{
          if(!drag)return
          angle=drag[2]+(e.clientX-drag[0])*.013
          elevation=Math.max(-.22,Math.min(1.48,drag[3]+(e.clientY-drag[1])*.012))
          draw()
        }
        canvas.onlostpointercapture=()=>{drag=null; canvas.style.cursor='grab'}
        canvas.onkeydown=e=>{
          if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return
          e.preventDefault()
          e.stopPropagation()
          if (e.key==='ArrowLeft'||e.key==='ArrowRight') angle+=e.key==='ArrowLeft'?-.2:.2
          else elevation=Math.max(-.22,Math.min(1.48,elevation+(e.key==='ArrowUp' ? .13 : -.13)))
          draw()
        }
        scene=new T.aC()
        cam=new T.aH(-17.5,17.5,8.05,-8.05,.1,100)
        const key=new T.aB(0xfff4dc,2.35),rim=new T.aB(0xaddaff,2.1)
        key.position.set(8,14,4)
        rim.position.set(-8,7,-8)
        scene.add(new T.aA(0xe0efff,0x8698ae,1.7),key,rim)
      } catch(err) {
        clear()
        api.warn('Freight viewer unavailable',String(err))
        el.textContent='3D preview unavailable'
        return
      }
    }
    if (next!==kind) {
      model?.removeFromParent()
      model=preview(next)
      scene.add(model)
      kind=next
    }
    area=el
    el.replaceChildren(renderer.domElement)
    draw()
  }
  function thumbnail() {
    if(!renderer||!model)return
    const top=new T.aH(-10,10,10,-10,.1,100)
    top.position.set(0,40,0)
    top.up.set(1,0,0)
    top.lookAt(0,0,0)
    renderer.setSize(224,224,false)
    try {
      renderer.render(scene,top)
      return renderer.domElement.toDataURL('image/png')
    } finally {
      renderer.setSize(1000,460,false)
      draw()
    }
  }
  return {attach,clear,thumbnail}
}

const card = prop => `<div data-k="aircraft-model" style="border:1px solid #536375;background:radial-gradient(ellipse at center,#314556,#101820);position:relative;overflow:hidden">
  <div data-airframe="${prop}"></div>
  <small style="position:absolute;left:10px;top:8px;letter-spacing:2px;pointer-events:none">${prop==='dropKestrelHull'?'K-01':prop==='dropHeavyLander'?'HL-2':'ALBATROSS'}</small>
  <small style="position:absolute;right:10px;bottom:8px;color:#bfd1dc;pointer-events:none">Drag to rotate</small>
</div>`
export const modelCard = card('albatross')

