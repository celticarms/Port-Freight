// Build 27744807. Render the game's own stock prop in place. Only the
// add-on GLBs are authored here. No replacement or rebaking of CRAFT.
const kinds = {dropKestrelHull:'kestrel',dropHeavyLander:'mule'}
const tag = 'local.freight:fittings'

// Each Blender part is centred on an attachment point. Raycast straight
// down for roof panels and inward for side lockers and load restraints.
function fit(T,prop,kit) {
  prop.updateMatrixWorld(true)
  const ray=new T.a7()
  const side=/^(Rib|Locker|Cheek)/
  const parts=[...kit.children]
  for (const obj of parts) {
    const p=obj.position
    const horizontal=side.test(obj.name)
    const axis=horizontal?'z':'y'
    const sign=horizontal?Math.sign(p.z):1
    const start=p.clone()
    start[axis]=sign*35
    const dir=new T.V()
    dir[axis]=-sign
    ray.set(start,dir)
    const hit=ray.intersectObject(prop,true)[0]
    if (!hit) { obj.removeFromParent();continue }
    p[axis]=hit.point[axis]
  }
  if(!kit.children.length)throw Error('No landing surfaces for '+kit.name)
  kit.name=tag
  return kit
}

export async function fittings(api,T,core,load) {
  const ready=new Map(),seen=new WeakSet()
  const craft=api.getTable('CRAFT')
  const stock=[['kestrel','dropKestrelHull'],['heavyLander','dropHeavyLander']]
  await Promise.all(stock.map(async ([id,prop])=>{
    if(craft[id]?.prop!==prop)return
    const kind=kinds[prop]
    try {
      const [kit]=await Promise.all([load(kind),core.preload([prop])])
      const native=()=>core.prop(prop,craft[id].bbox)
      const trim=fit(T,native(),kit)
      ready.set(prop,{trim,preview(){
        const root=new T.K()
        root.add(native(),trim.clone(true))
        return root
      }})
    }catch(err){api.warn(kind+' detail kit unavailable',String(err))}
  }))

  function attach(node) {
    const prop=node?.userData?.propId
    const record=ready.get(prop)
    if (!record || seen.has(node))return
    if (!node.children.some(child=>child.name===tag))node.add(record.trim.clone(true))
    seen.add(node)
  }
  const equip=g=>attach(g.ship?.hullProp)
  api.registerSystem({
    name:'fittings',siteLoaded:equip,liveRestore:equip,visitUpdate:equip,update:equip,
    shipView(view) {
      const checked=new WeakSet()
      return {update(){
        for(const m of view.dock?.models?.values?.()||[]) {
          if (!m.g || checked.has(m.g))continue
          m.g.traverse(attach)
          checked.add(m.g)
        }
      }}
    }
  })
  return ready
}
