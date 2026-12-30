export const warehouse='local.freight:bulkWarehouse'
export const coldKey='mod:local.freight:cold'
export const capacity=3000

// This Steam build has separate economy and fallback storage maps. The public
// BUILDABLES table only registers construction, so extend just our own kind.
export function registerStorage(api,core){
  const {storageCaps:caps,economy,pantry}=core
  // A balance mod can change the vanilla values. Validate the table shapes
  // without requiring a particular price or rewriting another mod's tiers.
  const valid=n=>Number.isFinite(n)&&n>=0
  const tiers=list=>Array.isArray(list)&&list.length>0&&list.every(valid)
  const store=economy?.storehouse?.store
  if(!tiers(caps?.storehouse)||!(tiers(store)||valid(store))||
      typeof pantry!=='function'||!Object.isExtensible(economy)||!Object.isExtensible(caps))
    throw Error('Unsupported surface storage rules.')
  if(api.registerCampaignField('cold',()=>({}))!==coldKey)throw Error('Unsupported cold storage key.')
  caps[warehouse]=[capacity]
  economy[warehouse]={store:capacity}
}

const amount=x=>Number.isFinite(x)&&x>0?x:0
const bin=site=>'site:'+site.id
export function refrigerated(c,site){
  return amount(c?.[coldKey]?.[bin(site)])
}
function put(c,site,n){
  const bins=c[coldKey]
  if(n>0)bins[bin(site)]=n
  else delete bins[bin(site)]
}
export function warehouseCount(g,site){
  const list=(g.site===site&&g.fob?g.fob:site.state)?.structures
  let n=0
  for(const b of list||[]){
    if(b?.kind===warehouse&&b.built&&!b.wrecked&&!b.removed)n++
  }
  return n
}

// Leave headroom for the next harvest. Food remains in the colony pantry
// for colonists and normal flight orders. Surplus after a loss can leave
// the reserve, but nothing can be added until storage is available again.
export function balance(g,site,pantry){
  const c=g.campaign,food=site.colony
  if(!c?.[coldKey]||!food||!Number.isFinite(food.food)||food.food<0||site.occupied||
     site.mode!=='outpost'||!site.outpost||site.status==='lost')return
  const saved=refrigerated(c,site),space=capacity*warehouseCount(g,site)
  if(!saved&&!space)return
  const max=pantry(food)
  if(!Number.isFinite(max)||max<=0)return
  const target=space?Math.ceil(max*.9):max
  const change=food.food>target?Math.min(Math.max(0,space-saved),food.food-target):
    -Math.min(saved,target-food.food)
  if(change){
    food.food-=change
    put(c,site,saved+change)
  }
}

// Albatross pickups settle only on return. Use refrigerated cargo before
// taking anything out of the pantry, with no separate spend on dispatch.
export function takeFood(c,site,n){
  const saved=refrigerated(c,site),cold=Math.min(n,saved)
  if(!site.colony||!(n>0)||!Number.isFinite(n)||!(site.colony.food>=n-cold))return false
  if(cold)put(c,site,saved-cold)
  site.colony.food-=n-cold
  return true
}

export function storageLine(g,site,ops){
  const count=warehouseCount(g,site),cold=refrigerated(g.campaign,site)
  if(!count&&!cold)return ''
  const live=g.site===site&&g.fob
  const stock=amount(live?live.supply:site.outpost?.stock)
  const max=live?ops.capacity(live):site.outpost?.cap
  const supply=Math.floor(stock)+(Number.isFinite(max)?' / '+Math.floor(max):'')
  return '<div data-freight-storage style="padding:8px;background:#102934;border-left:3px solid #67d6c7">'+
    '<b>Bulk Warehouse × '+count+'</b> · Supply '+supply+
    '<br>Cold store '+Math.floor(cold)+' / '+count*capacity+' · Pantry '+Math.floor(amount(site.colony?.food))+
    (cold>count*capacity?' · Excess available for withdrawal':'')+'</div>'
}

export function storageSystem(api,core,engine){
  registerStorage(api,core)
  let time=0
  return (g,c,dt)=>{
    if(!c?.[coldKey]||engine.session()?.role==='guest'||!(dt>0))return
    time+=dt
    if(time<1)return
    time=0
    for(const system of c.systems||[])for(const p of system.planets||[]){
      if(!p.destroyed)for(const site of p.sites||[])if(site?.mode==='outpost')balance(g,site,core.pantry)
    }
  }
}
