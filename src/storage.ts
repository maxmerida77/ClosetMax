import {createStore,get,getMany,setMany,delMany} from 'idb-keyval'
import {initial, validate, type Closet, type Piece, type Outfit} from './closet'

const db=createStore('closetmax','wardrobe')
type Meta = Pick<Closet,'version'|'look'|'body'|'ownership'|'lastOwnedLook'> & {garments:string[],outfits:string[]}
const itemKey=(x:{id:string})=>'piece:'+x.id
const outfitKey=(x:{id:string})=>'outfit:'+x.id
export async function read():Promise<Closet> {
  const meta=await get<Meta>('index',db)
  if(!meta) return initial
  const {garments,outfits,...rest}=meta
  const items=await getMany<Piece>(garments,db)
  const saved=await getMany<Outfit>(outfits,db)
  return validate({...rest,items,saved})
}
// Fotos y renders se escriben solo cuando cambia su registro.
export async function write(c:Closet,prev?:Closet) {
  const {items,saved,...rest}=c
  const meta:Meta={...rest,garments:items.map(itemKey),outfits:saved.map(outfitKey)}
  const updates:[string,unknown][]=[['index',meta]]
  const keep=new Set([...meta.garments,...meta.outfits])
  const old=new Set([...(prev?.items??[]),...(prev?.saved??[])])
  for(const p of items) if(!old.has(p)) updates.push([itemKey(p),p])
  for(const o of saved) if(!old.has(o)) updates.push([outfitKey(o),o])
  await setMany(updates,db)
  const removed=[...prev?.items.map(itemKey)??[],...prev?.saved.map(outfitKey)??[]].filter(k=>!keep.has(k))
  if(removed.length)await delMany(removed,db)
}
export function download(url:string,filename:string) {
  const a=document.createElement('a')
  a.href=url
  a.download=filename
  a.click()
}
export function backup(data:Closet){
  const url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}))
  download(url,'ClosetMax-'+new Date().toISOString().slice(0,10)+'.json')
  setTimeout(()=>URL.revokeObjectURL(url),5000)
}
