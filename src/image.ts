function hex(rgb:number[]){
  return '#'+rgb.map(n=>Math.round(n).toString(16).padStart(2,'0')).join('')
}
// Votar en el centro reduce el peso del fondo de una foto de catálogo.
export function dominant(data:Uint8ClampedArray,width:number,height:number){
  const groups=new Map<number,number[]>()
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const d=Math.hypot((x/width-.5)*1.4,y/height-.48)
    if(d>.46)continue
    const k=(y*width+x)*4
    if(data[k+3]<128)continue
    const [r,g,b]=[data[k],data[k+1],data[k+2]]
    const key=(r>>5)*64+(g>>5)*8+(b>>5)
    const weight=(1-d*1.9)*(Math.min(r,g,b)>247?.25:1)
    const group=groups.get(key)??[0,0,0,0]
    group[0]+=weight
    group[1]+=r*weight
    group[2]+=g*weight
    group[3]+=b*weight
    groups.set(key,group)
  }
  const main=[...groups.values()].sort((a,b)=>b[0]-a[0])[0]
  return main?hex(main.slice(1).map(v=>v/main[0])):'#818181'
}
export async function loadPhoto(file:Blob) {
  if(file.size>16*1024*1024||!/^image\/(jpeg|webp|avif|png)$/i.test(file.type))
    throw Error('Usa una foto JPG, PNG, AVIF o WebP de hasta 16 MB.')
  let image:ImageBitmap
  try{image=await createImageBitmap(file)}
  catch{throw Error('La imagen no se pudo leer. Prueba otra foto de la prenda.')}
  const canvas=document.createElement('canvas')
  const scale=Math.min(1,900/Math.max(image.width,image.height))
  canvas.width=Math.max(1,Math.round(image.width*scale))
  canvas.height=Math.max(1,Math.round(image.height*scale))
  const ctx=canvas.getContext('2d',{willReadFrequently:true})!
  ctx.drawImage(image,0,0,canvas.width,canvas.height)
  image.close()
  const photo=canvas.toDataURL('image/webp',.89)
  const data=ctx.getImageData(0,0,canvas.width,canvas.height).data
  const color=dominant(data,canvas.width,canvas.height)
  return {photo,color}
}
export function samplePhoto(img:HTMLImageElement,x:number,y:number,fraction:number){
  const w=img.naturalWidth,h=img.naturalHeight
  const side=Math.min(w,h)*fraction
  const sx=Math.max(0,Math.min(w-side,w*x-side/2))
  const sy=Math.max(0,Math.min(h-side,h*y-side/2))
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=fraction?384:1
  const ctx=canvas.getContext('2d')!
  ctx.drawImage(img,sx,sy,side||1,side||1,0,0,canvas.width,canvas.height)
  if(!fraction)return hex(Array.from(ctx.getImageData(0,0,1,1).data.slice(0,3)))
  return canvas.toDataURL('image/webp',.92)
}
