export const slots = ['top', 'pants', 'outer', 'shoes'] as const
export type Slot = typeof slots[number]
export const labels = { top:'Playeras', pants:'Pantalones', outer:'Chamarras', shoes:'Calzado' }
export const cuts = {
  top: { slim:'Slim fit', relaxed:'Relaxed fit', regular:'Regular', oversized:'Oversize', long:'Manga larga' },
  pants: { slim:'Mezclilla slim', tech:'Técnico confort', straight:'Recto', wide:'Amplio', cargo:'Cargo' },
  outer: { bomber:'Bomber abierta', jacket:'Chamarra abierta', hoodie:'Sudadera con capucha', crew:'Sudadera cerrada' },
  shoes: { sneaker:'Tenis', runner:'Tenis deportivos', loafer:'Zapatos', boot:'Botas' }
}
export type Piece = {
  id: string
  slot: Slot
  cut: string
  color: string
  name: string
  brand: string
  size: string
  sprite?: number
  photo?: string
  print?: string
  source?: string
  modelUrl?: string
}
export type Look = Partial<Record<Slot, string>>
export type Worn = Partial<Record<Slot, Piece>>
export type Outfit = { id:string, name:string, look:Look, preview?:string }
export const measurements = {
  height:['Estatura', 145,205],
  chest:['Pecho', 76,128],
  waist:['Cintura', 60,124],
  hips:['Cadera', 76,132]
} as const
export type Body = Record<keyof typeof measurements,number>
export const defaultBody:Body = {height:170,chest:92,waist:78,hips:94}
export type Closet = {
  version: 1
  body: Body
  items: Piece[]
  saved: Outfit[]
  look: Look
  ownership?: Record<string, 'owned' | 'wishlist'>
  lastOwnedLook?: Look
}

function sample(sprite:number,slot:Slot,cut:string,name:string,color:string,brand='',size=''):Piece {
  return { id:'s'+sprite, slot, cut, color, name, brand, size, sprite }
}
const samples = [
  sample(0,'top','slim','Slim negra','#202023','H&M','S'),
  sample(1,'top','slim','Slim blanca','#f4f3ef','Zara','S'),
  sample(2,'pants','tech','Técnico confort','#25262b','Zara'),
  sample(3,'pants','slim','Mezclilla índigo','#33425a','Zara'),
  sample(4,'pants','slim','Mezclilla negra','#39393d','Zara'),
  sample(5,'shoes','sneaker','Tenis blancos','#f3f2ee'),
  sample(6,'outer','bomber','Bomber negra','#252629'),
  sample(7,'outer','hoodie','Sudadera negra','#202125'),
  sample(8,'shoes','sneaker','Tenis negros','#242426'),
  sample(9,'outer','bomber','Bomber oliva','#575a40'),
  sample(10,'top','regular','Playera marfil','#eee9df'),
  sample(11,'pants','straight','Jeans rectos','#2c2c30'),
  sample(12,'shoes','sneaker','Tenis de piel','#e6e4df'),
  sample(13,'outer','hoodie','Sudadera vino','#582430'),
  sample(14,'pants','wide','Jeans azules','#728dae'),
  sample(15,'top','oversized','Negra oversize','#1b1c1f'),
  sample(16,'pants','cargo','Cargo arena','#c4b294'),
  sample(17,'shoes','runner','Tenis grises','#99999a')
]
export function preset(name:string, t:number,p:number,s:number,o?:number):Outfit {
  const look:Look={top:'s'+t,pants:'s'+p,shoes:'s'+s}
  if(o!=null) look.outer='s'+o
  return {id:'preset'+t+p+s+o,name,look}
}
export const presets = [
  preset('Blanco y negro',1,2,5,6), preset('Índigo',0,3,5), preset('Monocromo',0,2,8),
  preset('Denim lavado',1,4,8),preset('Capas en negro',1,3,5,7),
  preset('Oliva',10,11,12,9),preset('Arena',15,16,8),preset('Azul y vino',0,14,17,13)
]
export const initial: Closet = { version:1, items:samples, body:defaultBody, saved:[], look:presets[0].look }
export function same(a:Look,b:Look){return slots.every(s=>a[s]===b[s])}
export function wear(items:Piece[],look:Look):Worn {
  const result:Worn={}
  for(const s of slots) result[s]=items.find(i=>i.id===look[s]&&i.slot===s)
  return result
}
export function without(look:Look,s:Slot){
  const result={...look}
  delete result[s]
  return result
}
export function toggle(look:Look,p:Piece): Look {
  if (look[p.slot]===p.id) return without(look,p.slot)
  return {...look,[p.slot]:p.id}
}
export function remove(c:Closet,p:Piece):Closet {
  const clean=(l:Look)=>l[p.slot]===p.id?without(l,p.slot):l
  const cleanedLast=c.lastOwnedLook?clean(c.lastOwnedLook):undefined
  return {...c,items:c.items.filter(i=>i.id!==p.id),look:clean(c.look),
    ...(cleanedLast?{lastOwnedLook:cleanedLast}:{}),
    saved:c.saved.map(o=>clean(o.look)===o.look?o:{...o,look:clean(o.look),preview:undefined})
      .filter(o=>Object.keys(o.look).length)}
}
export function savePiece(c:Closet,p:Piece):Closet {
  const before=c.items.find(i=>i.id===p.id)
  if(!before) return {...c,items:[p,...c.items],look:{...c.look,[p.slot]:p.id}}
  const base=before.slot===p.slot?c:remove(c,before)
  return {...base,items:[p,...base.items.filter(i=>i.id!==p.id)],
    saved:base.saved.map(o=>o.look[p.slot]===p.id?{...o,preview:undefined}:o),
    look:{...base.look,[p.slot]:p.id}}
}
export function runway(c:Closet): Outfit[] {
  const available = (look:Look)=>slots.every(s=>!look[s]||c.items.some(i=>i.id===look[s]&&i.slot===s))
  const result:Outfit[]=[]
  for(const o of [...c.saved,...presets]){
    if(available(o.look)&&!result.some(other=>same(other.look,o.look)))result.push(o)
  }
  const bySlot=slots.map(s=>c.items.filter(i=>i.slot===s))
  const first=bySlot.map(group=>group[0]?.id)
  for(const [n,p] of c.items.entries()){
    if (p.sprite!=null && result.some(o=>o.look[p.slot]===p.id)) continue
    const look:Look={}
    slots.forEach((s,k)=>{
      const group=bySlot[k]
      if(s===p.slot) look[s]=p.id
      else if(group.length&&s!=='outer') look[s]=group[n%Math.min(4,group.length)]?.id??first[k]
    })
    if(!result.some(o=>same(o.look,look))) result.push({id:'auto'+p.id,name:p.name,look})
  }
  return result
}
export function validate(value:unknown):Closet {
  const c=value as Closet
  const bad=()=>{throw new Error('El respaldo no es válido. Elige un archivo de ClosetMax.')}
  if(c?.version!==1||!c.body||!Array.isArray(c.items)||!Array.isArray(c.saved)) return bad()
  for (const k of Object.keys(measurements) as (keyof Body)[]){
    const [,min,max]=measurements[k],x=c.body[k]
    if(!Number.isFinite(x)||x<min||x>max)return bad()
  }
  const ids=new Set<string>()
  const image=(v?:string)=>v===undefined||typeof v==='string'&&(/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+=*$/.test(v)||/^(?:\/[a-zA-Z0-9._-]+)*\/prendas-3d\/antigravity\/[a-zA-Z0-9._/-]+\.(png|jpg|jpeg|webp)(?:\?v=[a-zA-Z0-9._-]+)?$/.test(v))
  const model=(v?:string)=>v===undefined||typeof v==='string'&&/^(?:\/[a-zA-Z0-9._-]+)*\/prendas-3d\/antigravity\/[a-zA-Z0-9._/-]+\.glb(?:\?v=[a-zA-Z0-9._-]+)?$/.test(v)
  for (const p of c.items){
    if(!slots.includes(p.slot)||!Object.hasOwn(cuts[p.slot],p.cut)||!/^#[a-f0-9]{6}$/i.test(p.color)||
       ![p.name,p.brand,p.size,p.id,p.cut,p.source??''].every(v=>typeof v==='string')||!p.id||ids.has(p.id)||
       !image(p.photo)||!image(p.print)||!model(p.modelUrl)||p.sprite!=null&&(!Number.isInteger(p.sprite)||p.sprite<0||p.sprite>17))return bad()
    ids.add(p.id)
  }
  const validLook=(l:Look)=>l&&typeof l==='object'&&Object.entries(l).every(([s,id])=>id===undefined||c.items.some(i=>i.slot===s&&i.id===id))
  const validOwnership=(o:unknown)=>o===undefined||(Boolean(o)&&typeof o==='object'&&!Array.isArray(o)&&Object.values(o as Record<string,unknown>).every(v=>v==='owned'||v==='wishlist'))
  if(!validLook(c.look)||!c.saved.every(o=>typeof o.name==='string'&&typeof o.id==='string'&&image(o.preview)&&validLook(o.look)))return bad()
  if(c.lastOwnedLook!==undefined&&!validLook(c.lastOwnedLook))return bad()
  if(!validOwnership(c.ownership))return bad()
  return c
}
