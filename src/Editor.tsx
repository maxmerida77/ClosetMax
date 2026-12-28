import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, ImagePlus, Link2, Trash2, X, Check } from 'lucide-react'
import { cuts, labels, slots, type Piece, type Slot } from './closet'
import {loadPhoto,samplePhoto} from './image'

export function Modal({title,close,children,wide=false}:{title:string,close:()=>void,children:ReactNode,wide?:boolean}){
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const prev=document.activeElement instanceof HTMLElement?document.activeElement:null
    const el=ref.current!
    el.showModal()
    return ()=>{
      el.close()
      if(prev&&prev.isConnected)window.requestAnimationFrame(()=>prev.focus({preventScroll:true}))
    }
  },[])
  return <dialog className={wide?'wide':''} aria-labelledby="dialogTitle" ref={ref} onCancel={e=>{e.preventDefault();close()}}
    onClick={e=>{if(e.target===ref.current)close()}}>
    <div className="content">
      <div className="row dialog-header"><h2 id="dialogTitle">{title}</h2>
        <button type="button" className="icon-btn" onClick={close} aria-label="Cerrar"><X/></button>
      </div>
      {children}
    </div>
  </dialog>
}

const ASSET_BASE = import.meta.env.BASE_URL

export function Thumbnail({p}:{p:Piece}){
  if(p.photo)return <img className="photo" alt="" src={p.photo} decoding="async"/>
  if(p.sprite!=null){
    const pos=p.sprite%9
    return <span aria-hidden="true" className="sprite" style={{backgroundImage:p.sprite<9?`url(${ASSET_BASE}basics.webp)`:`url(${ASSET_BASE}catalog.webp)`,backgroundPosition:(pos%3*50)+'% '+(Math.floor(pos/3)*50)+'%'}} />
  }
  return <span className="swatch" style={{background:p.color}}/>
}

export function Editor({piece,slot,close,onSave,onDelete}:{
  piece?:Piece,slot:Slot,close:()=>void,onSave:(p:Piece)=>void,onDelete:(p:Piece)=>void
}){
  const [p,set]=useState<Piece>(()=>piece??{id:crypto.randomUUID(),slot,cut:Object.keys(cuts[slot])[0],name:'',color:'#232323',brand:'',size:''})
  const [loading,busy]=useState(false)
  const [err,error]=useState('')
  const [url,showUrl]=useState(false)
  const [link,setLink]=useState('')
  const [confirm,ask]=useState(false)
  const [crop,setCrop]=useState(false)
  const [side,setSide]=useState(.4)
  const [center,move]=useState([.5,.5])
  const [ratio,setRatio]=useState(1)
  const file=useRef<HTMLInputElement>(null)
  const preview=useRef<HTMLImageElement>(null)
  const update=(changes:Partial<Piece>)=>set(old=>({...old,...changes}))
  async function add(f:Blob){
    busy(true);error('')
    try{
      const img=await loadPhoto(f)
      const filename=f instanceof File?f.name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' '):''
      set(old=>({...old,...img,print:undefined,sprite:undefined,name:old.name||filename.slice(0,54)}))
      move([.5,.5]);setCrop(false);showUrl(false)
    }catch(e){error((e as Error).message)}
    finally{busy(false)}
  }
  useEffect(()=>{
    const paste=(e:ClipboardEvent)=>{
      const f=e.clipboardData?.files[0]
      if(f&&!loading){e.preventDefault();void add(f)}
    }
    window.addEventListener('paste',paste)
    return ()=>window.removeEventListener('paste',paste)
  },[loading])
  async function fetchImage(){
    busy(true)
    try{
      const path=new URL(link.trim())
      if(!['https:','http:'].includes(path.protocol))throw Error()
      const r=await fetch(path.href,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(10000)})
      if(!r.ok||!r.headers.get('content-type')?.startsWith('image/'))throw Error()
      const b=await r.blob()
      await add(b)
    }catch{error('No se pudo abrir esa imagen. Copia la foto de la tienda y pégala aquí o sube el archivo.')}
    finally{busy(false)}
  }
  const width=side*Math.min(1,1/ratio),height=side*Math.min(1,ratio)
  const left=Math.max(0,Math.min(1-width,center[0]-width/2)),top=Math.max(0,Math.min(1-height,center[1]-height/2))
  return <Modal wide title={piece?'Editar prenda':'Agregar prenda'} close={close}>
    <form onSubmit={e=>{
      e.preventDefault()
      if(!p.name.trim())return error('Escribe el nombre de la prenda.')
      if(crop&&preview.current)p.print=samplePhoto(preview.current,center[0],center[1],side)
      onSave({...p,name:p.name.trim(),brand:p.brand.trim(),size:p.size.trim()})
    }}>
      <div className="editor">
        <div>
          <div className="upload" onDragOver={e=>e.preventDefault()} onDrop={e=>{
            e.preventDefault()
            const f=e.dataTransfer.files[0]
            if(f&&!loading)void add(f)
          }}>
            {p.photo?<div className="preview-image">
              <img alt="Foto de la prenda" draggable="false" src={p.photo} ref={preview} onLoad={e=>setRatio(e.currentTarget.naturalWidth/e.currentTarget.naturalHeight)}
                onClick={e=>{
                  const r=e.currentTarget.getBoundingClientRect()
                  const x=(e.clientX-r.x)/r.width,y=(e.clientY-r.y)/r.height
                  if(crop)move([x,y])
                  else update({color:samplePhoto(e.currentTarget,x,y,0)})
                }}/>
                {crop&&<span className="crop" style={{left:left*100+'%',top:top*100+'%',width:width*100+'%',height:height*100+'%'}}/>}
            </div>:p.sprite!=null?<Thumbnail p={p}/>:<button type="button" className="drop" disabled={loading} onClick={()=>file.current?.click()}>
              <ImagePlus size={36}/><strong>{loading?'Leyendo foto…':'Sube o suelta una foto'}</strong><small>También puedes pegarla con Ctrl + V</small>
            </button>}
          </div>
          <input ref={file} type="file" hidden accept="image/png,image/jpeg,image/avif,image/webp" onChange={e=>{
            const f=e.target.files?.[0]
            if(f)void add(f)
            e.target.value=''
          }}/>
          <div className="row filebar">
            {(p.photo||p.sprite!=null)&&<button className="link" type="button" disabled={loading} onClick={()=>file.current?.click()}>Cambiar foto</button>}
            <button className="link" type="button" onClick={()=>showUrl(!url)}><Link2/>URL de imagen<ChevronDown size={14}/></button>
          </div>
          {url&&<div className="row url"><input aria-label="URL directa de imagen" placeholder="https://…/foto.jpg" value={link} onChange={e=>setLink(e.target.value)}/><button type="button" className="outline" disabled={!link.trim()||loading} onClick={fetchImage}>Cargar</button></div>}
          {p.photo&&<p className="hint">{crop?'Toca la foto para centrar el estampado.':'Toca la foto para tomar el color de la tela.'}</p>}
          {p.slot==='top'&&p.photo&&<>
            <label className="check"><input type="checkbox" checked={!!p.print||crop} onChange={e=>{setCrop(e.target.checked);update({print:undefined})}}/>Usar recorte como estampado</label>
            {crop&&<input aria-label="Tamaño del recorte" type="range" min=".08" max=".96" step=".01" value={side} onChange={e=>setSide(+e.target.value)}/>}
          </>}
          {p.sprite!=null&&<p className="hint">Imagen de muestra. Puedes subir una foto real para sustituirla.</p>}
        </div>
        <div className="fields">
          <label>Nombre<input required maxLength={54} value={p.name} placeholder="Playera slim negra" onChange={e=>update({name:e.target.value})}/></label>
          <div className="pair">
            <label>Categoría<select value={p.slot} disabled={!!piece} onChange={e=>{
              const next=e.target.value as Slot
              setCrop(false)
              update({slot:next,cut:Object.keys(cuts[next])[0],print:undefined})
            }}>{slots.map(s=><option key={s} value={s}>{s==='outer'?'Chamarra / Sudadera':labels[s]}</option>)}</select></label>
            <label>Corte<select value={p.cut} onChange={e=>update({cut:e.target.value})}>{Object.entries(cuts[p.slot]).map(([k,t])=><option key={k} value={k}>{t}</option>)}</select></label>
          </div>
          <div className="pair">
            <label>Marca<input maxLength={32} placeholder="Zara" value={p.brand} onChange={e=>update({brand:e.target.value})}/></label>
            <label>Talla<input maxLength={16} placeholder="S" value={p.size} onChange={e=>update({size:e.target.value})}/></label>
          </div>
          <label>Color principal<span className="color-field"><input aria-label="Color principal" type="color" value={p.color} onChange={e=>update({color:e.target.value})}/>{p.color.toUpperCase()}</span></label>
          <label>Enlace del producto <input type="url" placeholder="Opcional · https://…" value={p.source??''} onChange={e=>update({source:e.target.value})}/></label>
        </div>
      </div>
      {err&&<p className="error" role="alert">{err}</p>}
      {confirm?<div className="confirm">
        <p>Se quitará de todos los outfits. Los que queden vacíos también se eliminarán.</p>
        <div className="actions"><button className="outline" type="button" onClick={()=>ask(false)}>Cancelar</button><button className="danger" type="button" onClick={()=>onDelete(p)}>Eliminar prenda</button></div>
      </div>:<div className="actions">
        {piece&&<button className="danger push" type="button" onClick={()=>ask(true)}><Trash2/>Eliminar</button>}
        <button className="primary" type="submit" disabled={loading}><Check/>Guardar y probar</button>
      </div>}
    </form>
  </Modal>
}
