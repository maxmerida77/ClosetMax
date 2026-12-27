import test from 'node:test'
import assert from 'node:assert/strict'
import {initial, wear, toggle, savePiece, remove, same, runway, validate, slots} from '../src/closet.ts'
import {applyOwnership, buildRealRunwayOutfits, computePurchaseImpact, getActiveShoeOverlay, groupClosetItems, matchRealOutfit, mergeRealCloset, mergeUnifiedCloset, resolveModularStack, syncOwnedCloset} from '../src/antigravity.ts'
import {dominant} from '../src/image.ts'
test('Básicos del perfil y capas independientes',()=>{
  assert.equal(initial.body.height,170)
  const original=wear(initial.items,initial.look)
  assert.equal(original.top.size,'S')
  assert.equal(original.pants.cut,'tech')
  const switched=toggle(initial.look,initial.items[0])
  assert.equal(switched.top,'s0')
  assert.equal(switched.pants,initial.look.pants)
  assert.ok(same(toggle(switched,original.top),initial.look))
  assert.equal(toggle(switched,initial.items[0]).top,undefined)
})
test('La pasarela incluye prendas nuevas y guardadas sin referencias rotas',()=>{
  const p={id:'p1',slot:'top',cut:'slim',name:'Mía',brand:'',size:'S',color:'#123456'}
  const c=savePiece(initial,p)
  assert.equal(c.look.top,p.id)
  assert.ok(runway(c).some(x=>x.look.top===p.id))
  c.saved=[{id:'1',look:c.look,name:'Ropa',preview:'demo'}]
  const fresh=remove(c,p)
  assert.equal(fresh.saved[0].preview,undefined)
  for(const outfit of runway(fresh)){
    const worn=wear(fresh.items,outfit.look)
    for(const s of slots) assert.equal(worn[s]?.id,outfit.look[s])
  }
  const copy=JSON.parse(JSON.stringify(fresh))
  assert.deepEqual(validate(copy),copy)
})
test('Guardar una propuesta no crea un ciclo corto en la pasarela',()=>{
  const c={...initial,saved:[{id:'guardado',name:'Negro',look:runway(initial)[1].look}]}
  const deck=runway(c)
  assert.equal(deck.length,runway(initial).length)
  assert.equal(deck[0].id,'guardado')
  assert.equal(deck.filter(o=>same(o.look,deck[0].look)).length,1)
})
test('Rechaza referencias, medidas e imágenes incorrectas antes de importar',()=>{
  assert.throws(()=>validate({...initial,look:{top:'s4'}}))
  assert.throws(()=>validate({...initial,body:{...initial.body,height:1}}))
  assert.throws(()=>validate({...initial,items:[{...initial.items[0],photo:'https://invalid/1'}]}))
  assert.deepEqual(validate(structuredClone(initial)),initial)
})
test('El color de la prenda prima sobre el fondo claro',()=>{
  const pix=new Uint8ClampedArray(100*100*4).fill(255)
  for(let i=27;i<73;i++)for(let j=23;j<72;j++)pix.set([36,67,162,255],(i*100+j)*4)
  assert.equal(dominant(pix,100,100),'#2443a2')
})
test('Integra catálogo real local de Antigravity y valida rutas locales sin romper respaldos',()=>{
  const catalog={
    phase:'Fase 1',
    deliveryMode:'local_static_no_api',
    basePerson:'/prendas-3d/antigravity/layers/person_base_170cm.png',
    pieces:[
      {id:'A1',slot:'top',cut:'slim',color:'#131316',name:'Playera Slim negra',brand:'H&M',size:'S',photo:'/prendas-3d/antigravity/thumbnails/A1_thumb.png',modelUrl:'/prendas-3d/antigravity/models/A1.glb'},
      {id:'K1',slot:'top',cut:'relaxed',color:'#eeede8',name:'Playera Relaxed blanca',brand:'H&M',size:'XS',photo:'/prendas-3d/antigravity/thumbnails/K1_thumb.png',modelUrl:'/prendas-3d/antigravity/models/K1.glb'},
      {id:'D2',slot:'pants',cut:'slim',color:'#1e2c3d',name:'Jeans slim azul',brand:'Zara',size:'',photo:'/prendas-3d/antigravity/thumbnails/D2_thumb.png',modelUrl:'/prendas-3d/antigravity/models/D2.glb'},
      {id:'L1',slot:'outer',cut:'jacket',color:'#18191d',name:'Chamarra acolchada',brand:'Zara',size:'S',photo:'/prendas-3d/antigravity/thumbnails/L1_thumb.png',modelUrl:'/prendas-3d/antigravity/models/L1.glb'},
    ],
    byId:{
      A1:{id:'A1',brand:'H&M',name:'Playera Slim negra',reference:'1380354001',category:'top',cut:'slim',cutLabel:'Slim Fit',colorHex:'#131316',colorName:'Negro',size:'S',sizeConfirmed:true,frontPhoto:'/prendas-3d/antigravity/renders/A1_front.png',backPhoto:'/prendas-3d/antigravity/renders/A1_back.png',thumbnail:'/prendas-3d/antigravity/thumbnails/A1_thumb.png',personLayer:'/prendas-3d/antigravity/layers/top_A1.png',modelUrl:'/prendas-3d/antigravity/models/A1.glb',materials:[],notes:''},
      K1:{id:'K1',brand:'H&M',name:'Playera Relaxed blanca',reference:'1309319011',category:'top',cut:'relaxed',cutLabel:'Relaxed Fit',colorHex:'#eeede8',colorName:'Blanco',size:'XS',sizeConfirmed:true,frontPhoto:'/prendas-3d/antigravity/renders/K1_front.png',backPhoto:'/prendas-3d/antigravity/renders/K1_back.png',thumbnail:'/prendas-3d/antigravity/thumbnails/K1_thumb.png',personLayer:'/prendas-3d/antigravity/layers/top_K1.png',modelUrl:'/prendas-3d/antigravity/models/K1.glb',materials:[],notes:''},
      D2:{id:'D2',brand:'Zara',name:'Jeans slim azul',reference:'0774/333/400',category:'pants',cut:'slim',cutLabel:'Slim Fit',colorHex:'#1e2c3d',colorName:'Azul',size:'',sizeConfirmed:false,frontPhoto:'/prendas-3d/antigravity/renders/D2_front.png',backPhoto:'/prendas-3d/antigravity/renders/D2_back.png',thumbnail:'/prendas-3d/antigravity/thumbnails/D2_thumb.png',personLayer:'/prendas-3d/antigravity/layers/pants_D2.png',modelUrl:'/prendas-3d/antigravity/models/D2.glb',materials:[],notes:''},
      L1:{id:'L1',brand:'Zara',name:'Chamarra acolchada',reference:'6096/800/800',category:'outer',cut:'jacket',cutLabel:'Combinada',colorHex:'#18191d',colorName:'Negro',size:'S',sizeConfirmed:true,frontPhoto:'/prendas-3d/antigravity/renders/L1_front.png',backPhoto:'/prendas-3d/antigravity/renders/L1_back.png',thumbnail:'/prendas-3d/antigravity/thumbnails/L1_thumb.png',personLayer:'/prendas-3d/antigravity/layers/outer_L1.png',outerStyle:'open',modelUrl:'/prendas-3d/antigravity/models/L1.glb',materials:[],notes:''},
    },
    outfits:[{id:'outfit_5_A1_D2_L1',name:'Lookbook 170 cm',pieces:['A1','D2','L1'],render:'/prendas-3d/antigravity/renders/outfit_5_A1_D2_L1.png',modelHeightCm:170}],
    shoeOverlays:{M1:'/prendas-3d/antigravity/layers/shoes_M1.png',M3:'/prendas-3d/antigravity/layers/shoes_M3.png'},
    pending:[],
    wishlist:[],
  }
  const merged=mergeRealCloset(initial,catalog)
  assert.equal(merged.look.top,'A1')
  assert.equal(merged.look.pants,'D2')
  assert.equal(merged.look.outer,'L1')
  const stack=resolveModularStack(catalog,{top:'K1',pants:'D2',outer:'L1',shoes:'M3'})
  assert.equal(stack.top,'/prendas-3d/antigravity/layers/top_K1.png')
  assert.equal(stack.outer,'/prendas-3d/antigravity/layers/outer_L1.png')
  assert.equal(stack.outerStyle,'open')
  assert.equal(stack.shoes,'/prendas-3d/antigravity/layers/shoes_M3.png')
  assert.ok(matchRealOutfit(catalog,merged.look))
  assert.equal(getActiveShoeOverlay(catalog,{shoes:'M3'}),'/prendas-3d/antigravity/layers/shoes_M3.png')
  assert.ok(buildRealRunwayOutfits(catalog,merged.items).length>=1)
  assert.deepEqual(validate(structuredClone(merged)),merged)
})
test('Permite mover prendas entre Mi clóset y Por comprar sin perder capas ni romper respaldos',()=>{
  const base={
    phase:'Test',
    deliveryMode:'local_static_no_api',
    basePerson:'/prendas-3d/antigravity/layers/person_base_170cm.png',
    pieces:[
      {id:'D2',slot:'pants',cut:'slim',color:'#4b698e',name:'Jeans medio',brand:'Zara',size:'',photo:'/prendas-3d/antigravity/thumbnails/D2_thumb.png'},
    ],
    byId:{
      D2:{id:'D2',brand:'Zara',name:'Jeans medio',reference:'0774/333/427',category:'pants',cut:'slim',cutLabel:'Slim',colorHex:'#4b698e',colorName:'Azul medio',size:'',sizeConfirmed:false,frontPhoto:'/prendas-3d/antigravity/renders/D2_front.png',backPhoto:'/prendas-3d/antigravity/renders/D2_front.png',thumbnail:'/prendas-3d/antigravity/thumbnails/D2_thumb.png',personLayer:'/prendas-3d/antigravity/layers/pants_D2.png',materials:[],notes:''},
    },
    outfits:[],
    shoeOverlays:{},
    pending:[],
    wishlist:[
      {id:'D1',brand:'Zara',name:'Jeans oscuro',reference:'0774/333/400',category:'pants',priority:'alta',gapNote:'Oscuro',thumbnail:'/prendas-3d/antigravity/thumbnails/D1_thumb.png',frontPhoto:'/prendas-3d/antigravity/renders/D1_front.png',personLayer:'/prendas-3d/antigravity/layers/pants_D1.png'},
    ],
    allEntries:{
      D2:{id:'D2',defaultOwned:true,piece:{id:'D2',slot:'pants',cut:'slim',color:'#4b698e',name:'Jeans medio',brand:'Zara',size:'',photo:'/prendas-3d/antigravity/thumbnails/D2_thumb.png'},meta:{id:'D2',brand:'Zara',name:'Jeans medio',reference:'0774/333/427',category:'pants',cut:'slim',cutLabel:'Slim',colorHex:'#4b698e',colorName:'Azul medio',size:'',sizeConfirmed:false,frontPhoto:'/prendas-3d/antigravity/renders/D2_front.png',backPhoto:'/prendas-3d/antigravity/renders/D2_front.png',thumbnail:'/prendas-3d/antigravity/thumbnails/D2_thumb.png',personLayer:'/prendas-3d/antigravity/layers/pants_D2.png',materials:[],notes:''},wishlistItem:{id:'D2',brand:'Zara',name:'Jeans medio',reference:'0774/333/427',category:'pants',priority:'media',gapNote:'',thumbnail:'/prendas-3d/antigravity/thumbnails/D2_thumb.png',frontPhoto:'/prendas-3d/antigravity/renders/D2_front.png',personLayer:'/prendas-3d/antigravity/layers/pants_D2.png'}},
      D1:{id:'D1',defaultOwned:false,piece:{id:'D1',slot:'pants',cut:'slim',color:'#1e2c3d',name:'Jeans oscuro',brand:'Zara',size:'',photo:'/prendas-3d/antigravity/thumbnails/D1_thumb.png'},meta:{id:'D1',brand:'Zara',name:'Jeans oscuro',reference:'0774/333/400',category:'pants',cut:'slim',cutLabel:'Slim',colorHex:'#1e2c3d',colorName:'Azul oscuro',size:'',sizeConfirmed:false,frontPhoto:'/prendas-3d/antigravity/renders/D1_front.png',backPhoto:'/prendas-3d/antigravity/renders/D1_front.png',thumbnail:'/prendas-3d/antigravity/thumbnails/D1_thumb.png',personLayer:'/prendas-3d/antigravity/layers/pants_D1.png',materials:[],notes:''},wishlistItem:{id:'D1',brand:'Zara',name:'Jeans oscuro',reference:'0774/333/400',category:'pants',priority:'alta',gapNote:'Oscuro',thumbnail:'/prendas-3d/antigravity/thumbnails/D1_thumb.png',frontPhoto:'/prendas-3d/antigravity/renders/D1_front.png',personLayer:'/prendas-3d/antigravity/layers/pants_D1.png'}},
    },
    entryOrder:['D2','D1'],
  }
  const flipped=applyOwnership(base,{D1:'owned',D2:'wishlist'})
  assert.equal(flipped.pieces.length,1)
  assert.equal(flipped.pieces[0].id,'D1')
  assert.equal(flipped.wishlist.length,1)
  assert.equal(flipped.wishlist[0].id,'D2')
  assert.equal(flipped.wishlist[0].personLayer,'/prendas-3d/antigravity/layers/pants_D2.png')
  const synced=syncOwnedCloset(initial,flipped,base)
  assert.ok(synced.items.some(p=>p.id==='D1'))
  assert.ok(!synced.items.some(p=>p.id==='D2'))
  assert.deepEqual(validate(structuredClone(synced)),synced)
})
test('Agrupa y ordena el catálogo por corte, color y marca correctamente',()=>{
  const items=[
    {id:'P1',slot:'top',cut:'regular',color:'#151619',name:'Polo negra piqué',brand:'Aéropostale',size:'CH'},
    {id:'K5',slot:'top',cut:'relaxed',color:'#141417',name:'Playera Relaxed Fit negra',brand:'H&M',size:'XS'},
    {id:'K6',slot:'top',cut:'regular',color:'#161619',name:'Playera Regular Fit negra',brand:'H&M',size:'S'},
    {id:'A1',slot:'top',cut:'slim',color:'#131316',name:'Playera Slim Fit negra',brand:'Mango',size:'S'},
    {id:'B',slot:'top',cut:'slim',color:'#f2f2f0',name:'Playera Slim Fit básica /01 blanca',brand:'Zara',size:'S'},
  ]
  const byCut=groupClosetItems(items,null,'cut','top')
  assert.deepEqual(byCut.map(g=>g.label),['Slim Fit','Regular Fit','Relaxed Fit','Polos'])
  assert.deepEqual(byCut[0].items.map(p=>p.id),['A1','B'])
  const byColor=groupClosetItems(items,null,'color','top')
  assert.deepEqual(byColor.map(g=>g.label),['Negro','Blanco'])
  const byBrand=groupClosetItems(items,null,'brand','top')
  assert.deepEqual(byBrand.map(g=>g.label),['Aéropostale','H&M','Mango','Zara'])
  const pants=[
    {id:'E2',slot:'pants',cut:'straight',color:'#17181c',name:'Jeans Standard Fit negros',brand:'Pull&Bear',size:''},
    {id:'C3',slot:'pants',cut:'straight',color:'#18191d',name:'Pantalón de vestir negro a cuadros',brand:'Zara',size:'S'},
    {id:'D2',slot:'pants',cut:'slim',color:'#4b698e',name:'Jeans Slim Fit básico azul medio',brand:'Zara',size:''},
    {id:'C1',slot:'pants',cut:'tech',color:'#151619',name:'Pantalón Técnico Confort negro',brand:'Zara',size:''},
  ]
  const pantsByCut=groupClosetItems(pants,null,'cut','pants')
  assert.deepEqual(pantsByCut.map(g=>g.label),['Jeans Slim Fit','Jeans Standard Fit','Técnico Confort','Vestir / Recto'])
})
test('Unifica prendas propias y Por comprar en un solo catálogo, agrupa por estado y calcula impacto de compra',()=>{
  const base={
    phase:'Unified',
    deliveryMode:'local_static_no_api',
    basePerson:'/prendas-3d/antigravity/layers/person_base_170cm.png',
    pieces:[
      {id:'A1',slot:'top',cut:'slim',color:'#131316',name:'Playera Slim Fit negra',brand:'Mango',size:'S',photo:'/prendas-3d/antigravity/thumbnails/A1_thumb.png?v=12'},
      {id:'D2',slot:'pants',cut:'slim',color:'#4b698e',name:'Jeans Slim Fit azul medio',brand:'Zara',size:'',photo:'/prendas-3d/antigravity/thumbnails/D2_thumb.png?v=12'},
      {id:'M1',slot:'shoes',cut:'sneaker',color:'#f4f4f1',name:'adidas Samba OG',brand:'adidas',size:'',photo:'/prendas-3d/antigravity/thumbnails/M1_thumb.png?v=12'},
    ],
    byId:{
      A1:{id:'A1',brand:'Mango',name:'Playera Slim Fit negra',reference:'MANGO-SLIM-BLK',category:'top',cut:'slim',cutLabel:'Slim Fit',colorHex:'#131316',colorName:'Negro',size:'S',sizeConfirmed:true,frontPhoto:'/prendas-3d/antigravity/renders/A1_front.png?v=12',backPhoto:'/prendas-3d/antigravity/renders/A1_front.png?v=12',thumbnail:'/prendas-3d/antigravity/thumbnails/A1_thumb.png?v=12',personLayer:'/prendas-3d/antigravity/layers/top_A1.png?v=12',materials:[],notes:''},
      D2:{id:'D2',brand:'Zara',name:'Jeans Slim Fit azul medio',reference:'0774/333/427',category:'pants',cut:'slim',cutLabel:'Slim Fit',colorHex:'#4b698e',colorName:'Azul medio',size:'',sizeConfirmed:false,frontPhoto:'/prendas-3d/antigravity/renders/D2_front.png?v=12',backPhoto:'/prendas-3d/antigravity/renders/D2_front.png?v=12',thumbnail:'/prendas-3d/antigravity/thumbnails/D2_thumb.png?v=12',personLayer:'/prendas-3d/antigravity/layers/pants_D2.png?v=12',materials:[],notes:''},
      M1:{id:'M1',brand:'adidas',name:'adidas Samba OG',reference:'B75806',category:'shoes',cut:'sneaker',cutLabel:'Tenis',colorHex:'#f4f4f1',colorName:'Blanco',size:'',sizeConfirmed:false,frontPhoto:'/prendas-3d/antigravity/renders/M1_front.png?v=12',backPhoto:'/prendas-3d/antigravity/renders/M1_front.png?v=12',thumbnail:'/prendas-3d/antigravity/thumbnails/M1_thumb.png?v=12',personLayer:'/prendas-3d/antigravity/layers/shoes_M1.png?v=12',materials:[],notes:''},
    },
    outfits:[],
    shoeOverlays:{M1:'/prendas-3d/antigravity/layers/shoes_M1.png?v=12'},
    pending:[],
    wishlist:[
      {id:'C6',brand:'Zara',name:'Pantalón Técnico Confort crema',reference:'4391/440/712',category:'pants',priority:'alta',gapNote:'Crema',thumbnail:'/prendas-3d/antigravity/thumbnails/C6_thumb.png?v=12',frontPhoto:'/prendas-3d/antigravity/renders/C6_front.png?v=12',personLayer:'/prendas-3d/antigravity/layers/pants_C6.png?v=12'},
    ],
    allEntries:{
      A1:{id:'A1',defaultOwned:true,piece:{id:'A1',slot:'top',cut:'slim',color:'#131316',name:'Playera Slim Fit negra',brand:'Mango',size:'S',photo:'/prendas-3d/antigravity/thumbnails/A1_thumb.png?v=12'},meta:{id:'A1',brand:'Mango',name:'Playera Slim Fit negra',reference:'MANGO-SLIM-BLK',category:'top',cut:'slim',cutLabel:'Slim Fit',colorHex:'#131316',colorName:'Negro',size:'S',sizeConfirmed:true,frontPhoto:'/prendas-3d/antigravity/renders/A1_front.png?v=12',backPhoto:'/prendas-3d/antigravity/renders/A1_front.png?v=12',thumbnail:'/prendas-3d/antigravity/thumbnails/A1_thumb.png?v=12',personLayer:'/prendas-3d/antigravity/layers/top_A1.png?v=12',materials:[],notes:''},wishlistItem:{id:'A1',brand:'Mango',name:'Playera Slim Fit negra',reference:'MANGO-SLIM-BLK',category:'top',priority:'media',gapNote:''}},
      D2:{id:'D2',defaultOwned:true,piece:{id:'D2',slot:'pants',cut:'slim',color:'#4b698e',name:'Jeans Slim Fit azul medio',brand:'Zara',size:'',photo:'/prendas-3d/antigravity/thumbnails/D2_thumb.png?v=12'},meta:{id:'D2',brand:'Zara',name:'Jeans Slim Fit azul medio',reference:'0774/333/427',category:'pants',cut:'slim',cutLabel:'Slim Fit',colorHex:'#4b698e',colorName:'Azul medio',size:'',sizeConfirmed:false,frontPhoto:'/prendas-3d/antigravity/renders/D2_front.png?v=12',backPhoto:'/prendas-3d/antigravity/renders/D2_front.png?v=12',thumbnail:'/prendas-3d/antigravity/thumbnails/D2_thumb.png?v=12',personLayer:'/prendas-3d/antigravity/layers/pants_D2.png?v=12',materials:[],notes:''},wishlistItem:{id:'D2',brand:'Zara',name:'Jeans Slim Fit azul medio',reference:'0774/333/427',category:'pants',priority:'media',gapNote:''}},
      M1:{id:'M1',defaultOwned:true,piece:{id:'M1',slot:'shoes',cut:'sneaker',color:'#f4f4f1',name:'adidas Samba OG',brand:'adidas',size:'',photo:'/prendas-3d/antigravity/thumbnails/M1_thumb.png?v=12'},meta:{id:'M1',brand:'adidas',name:'adidas Samba OG',reference:'B75806',category:'shoes',cut:'sneaker',cutLabel:'Tenis',colorHex:'#f4f4f1',colorName:'Blanco',size:'',sizeConfirmed:false,frontPhoto:'/prendas-3d/antigravity/renders/M1_front.png?v=12',backPhoto:'/prendas-3d/antigravity/renders/M1_front.png?v=12',thumbnail:'/prendas-3d/antigravity/thumbnails/M1_thumb.png?v=12',personLayer:'/prendas-3d/antigravity/layers/shoes_M1.png?v=12',materials:[],notes:''},wishlistItem:{id:'M1',brand:'adidas',name:'adidas Samba OG',reference:'B75806',category:'shoes',priority:'media',gapNote:''}},
      C6:{id:'C6',defaultOwned:false,piece:{id:'C6',slot:'pants',cut:'tech',color:'#d8d0c1',name:'Pantalón Técnico Confort crema',brand:'Zara',size:'',photo:'/prendas-3d/antigravity/thumbnails/C6_thumb.png?v=12'},meta:{id:'C6',brand:'Zara',name:'Pantalón Técnico Confort crema',reference:'4391/440/712',category:'pants',cut:'tech',cutLabel:'Técnico Confort',colorHex:'#d8d0c1',colorName:'Crema',size:'',sizeConfirmed:false,frontPhoto:'/prendas-3d/antigravity/renders/C6_front.png?v=12',backPhoto:'/prendas-3d/antigravity/renders/C6_front.png?v=12',thumbnail:'/prendas-3d/antigravity/thumbnails/C6_thumb.png?v=12',personLayer:'/prendas-3d/antigravity/layers/pants_C6.png?v=12',materials:[],notes:''},wishlistItem:{id:'C6',brand:'Zara',name:'Pantalón Técnico Confort crema',reference:'4391/440/712',category:'pants',priority:'alta',gapNote:'Crema',thumbnail:'/prendas-3d/antigravity/thumbnails/C6_thumb.png?v=12',frontPhoto:'/prendas-3d/antigravity/renders/C6_front.png?v=12',personLayer:'/prendas-3d/antigravity/layers/pants_C6.png?v=12'}},
    },
    entryOrder:['A1','D2','M1','C6'],
  }
  const withRetired={...initial,items:[{id:'A2',slot:'top',cut:'slim',color:'#111111',name:'Duplicada vieja',brand:'H&M',size:'S'},...initial.items]}
  const unified=mergeUnifiedCloset(withRetired,base)
  assert.ok(unified.items.some(p=>p.id==='A1'))
  assert.ok(unified.items.some(p=>p.id==='C6'))
  assert.ok(!unified.items.some(p=>p.id==='A2'))
  const stack=resolveModularStack(base,{top:'A1',pants:'C6',shoes:'M1'})
  assert.equal(stack.pants,'/prendas-3d/antigravity/layers/pants_C6.png?v=12')
  const byStatus=groupClosetItems(unified.items.filter(p=>['A1','D2','M1','C6'].includes(p.id)),base,'status','all',new Set(['A1','D2','M1']))
  assert.deepEqual(byStatus.map(g=>g.label),['En mi clóset','Por comprar'])
  const impact=computePurchaseImpact(base.allEntries.C6.piece,base.pieces)
  assert.equal(impact.combinations,1)
  assert.ok(impact.summary.includes('+1'))
  assert.deepEqual(validate(structuredClone(unified)),unified)
  const pagesBackup=structuredClone(unified)
  pagesBackup.items[0].photo='/ClosetMax/prendas-3d/antigravity/thumbnails/A1_thumb.webp?v=13'
  assert.deepEqual(validate(structuredClone(pagesBackup)),pagesBackup)
})
