import * as T from '../vendor/three.module.js'
import {GLTFLoader} from '../vendor/GLTFLoader.js'
import {bindWatch,secondsToday} from './controls.mjs'
import {studio} from './studio.js?v=31'
import cameras from './cameras.js'
const V=T.Vector3,Q=T.Quaternion
export {T,V,Q,cameras}
function classify(group,n,chain){
 if(n.startsWith('Ruby'))return 'jewel'
 if(group==='02')return chain.includes('02.2')?'valve':'crown'
 if(group==='03')return n.startsWith('Front crystal')?'sapphire':chain.includes('BB_BEZEL')?'bezel':null
 if(group==='M06'&&n==='BB_HAIRSPRING')return 'spring'
 if(group==='M05'&&chain.includes('Escape cock'))return 'bridge'
 return ({'01':'case','04':'back','05':'dial','06':'hands','07':'strap',M12:'rotor',M03:'barrel',M06:'balance',M05:'escape',M09:'balanceBridge',M04:'train',M01:'plate',M08:'bridge',M11:'bridge',M10:'winding',M07:'setting'})[group]||null
}
export async function openWatch(canvas,source,map,ui){
 // Stock three.js extension hook. Each accessor has its own backing view.
 // Concealed movement attributes are filled in place before their first draw.
 // Texture zero (arabesque) is used exclusively behind the dial.
 const waves=new T.Texture()
 const loader=new GLTFLoader().register(parser=>({
  name:'BB_views',
  loadTexture(i){if(i===0)return Promise.resolve(waves)},
  loadBufferView(i){
   const size=parser.json.bufferViews[i].byteLength
   return Promise.resolve(source.views[i]??=new ArrayBuffer(size))
  }
 }))
 const gltf=await loader.parseAsync(source.json,'')
 performance.mark('watch-parsed')
 await new Promise(resolve=>requestAnimationFrame(resolve))
 ui.stage('Preparing reflections','SCENE')
 if(!canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'high-performance'}))throw Object.assign(Error('WebGL 2'),{code:'GL2'})
 const root=gltf.scene, get=n=>root.getObjectByName(n)
 get('BB_METRES').scale.setScalar(1)
 const mixer=new T.AnimationMixer(root)
 const action=mixer.clipAction(T.AnimationClip.findByName(gltf.animations,'Assembly')).setLoop(T.LoopOnce,1)
 const watch=bindWatch(root,map,action)
 const rig=new T.Group();rig.add(root)
 const studioRig=studio(canvas,rig)
 const {renderer,glass,glasses,scene}=studioRig
 const parts=new Map(map.parts.map(p=>[p.name,p]))
 const mechRoot=get(map.parts.find(p=>p.group==='M00').name)
 const nodes=[],pool=new Map(),originals=new Map(),batches=[]
 let triangles=0,bytes=0
 const buffers=new Set()
 root.traverse(o=>{
  if(!o.isMesh)return
  let x=o,p
  while(x&&!(p=parts.get(x.name)))x=x.parent
  if(!p)throw Error('No metadata '+o.name)
  const g=o.geometry
  for(const a of [g.index,...Object.values(g.attributes),...(g.morphAttributes.position||[])]){
   if(!buffers.has(a.array)){bytes+=a.array.byteLength;buffers.add(a.array)}
  }
  triangles+=g.index.count/3
  const chain=[];let t=p
  while(t){chain.push(t.blender);t=parts.get(t.parent)}
  const group=p.group,n=p.blender,cat=classify(group,n,chain.join('/'))
  const meta={group,n,cat,mech:group[0]==='M',cover:chain.includes('Escape cock'),glass:o.material===glass}
  o.userData.watch=meta
  nodes.push(o)
  if(!o.material.transparent&&!o.morphTargetInfluences&&!o.children.length){
   const key=[g.uuid,o.material.uuid,cat,group,meta.cover].join('|')
   if(!pool.has(key))pool.set(key,[])
   pool.get(key).push(o)
  }
 })
 // Keep full source graph addressable. Each instance set has one visibility rule.
 for(const list of pool.values()){
  if(list.length<3)continue
  const first=list[0],b=new T.InstancedMesh(first.geometry,first.material,list.length)
  b.userData.watch=first.userData.watch;b.castShadow=b.receiveShadow=true
  b.instanceMatrix.setUsage(T.DynamicDrawUsage);b.frustumCulled=false
  root.add(b);nodes.push(b);batches.push([b,list])
  for(const o of list){o.visible=false;o.userData.batched=true}
 }
 const drawables=nodes.filter(o=>!o.userData.batched)
 for(const o of drawables)originals.set(o,o.material)
 const frameBounds=drawables.filter(o=>!o.isInstancedMesh&&/^(Rotor sector|Twelve scallops|Front crystal|NAIAD|Mainplate   |Vulcanised rubber|Tang frame|Fluted ceramic|Winding stem|Dial blank|Variable inertia rim|Annular automatic|Screw tube)/.test(o.userData.watch.n))
 const extent=new T.Box3(),point=new V()
 function sampleBounds(){
  for(const o of frameBounds){
   const pts=o.geometry.attributes.position,sample=[]
   for(let j=0;j<pts.count;j+=Math.max(1,Math.floor(pts.count/100)))sample.push(new V().fromBufferAttribute(pts,j))
   o.userData.bounds=sample
  }
 }
 async function complete(present){
  if(present.size!==gltf.parser.json.bufferViews.length)throw Error('Missing view')
  const texture=await gltf.parser.loadTexture(0)
  if(!texture)throw Error('Movement texture')
  const {colorSpace,anisotropy}=waves
  waves.copy(texture)
  waves.colorSpace=colorSpace;waves.anisotropy=anisotropy;waves.needsUpdate=true
  for(const o of drawables)if(o.userData.watch.mech){
   const g=o.geometry
   g.boundingSphere=null
   if(o.isInstancedMesh)o.boundingSphere=null
   for(const attr of Object.values(g.attributes))attr.needsUpdate=true
   if(g.index)g.index.needsUpdate=true
  }
  sampleBounds();lastMask=''
 }
 const tick=get('BB_ROTOR'),gravity=new V(),q=new Q(),inv=new T.Matrix4(),local=new T.Matrix4()
 const cam=new T.PerspectiveCamera(25,1,.35,1800),ortho=new T.OrthographicCamera(-1,1,1,-1,.1,1800)
 const target=new V(),offset=new V(),worldUp=new V(0,-1,0)
 let handsAt=0,framingScale=1,lastMask='',prev=-1,lastNight=-1,activeCam=cam,viewQ=new Q(),bezel=0,mode='ar',rotorState={}
 const lightCopies=new Map(),selectables=[]
 let selected='',isolated=null
 function isolate(cat,single){isolated=cat?{cat,single}:null;lastMask=''}
 function highlight(cat){
  if(selected===cat)return
  selected=cat
  for(const o of drawables){
   const m=originals.get(o)
   if(m===glass)continue
   if(cat&&o.userData.watch.cat===cat){
    if(!lightCopies.has(m)){
     const c=m.clone();c.onBeforeCompile=m.onBeforeCompile;c.customProgramCacheKey=m.customProgramCacheKey
     c.emissive.setRGB(.06,.051,.037);c.emissiveIntensity=.8
     lightCopies.set(m,c)
    }
    if(!m.name.startsWith('LUME'))o.material=lightCopies.get(m)
   }else o.material=m
  }
  glass.uniforms.pick.value=cat==='sapphire'||cat==='back'?1:0
 }
 function optics(type){
  mode=type;lastMask=''
  for(const [o,m] of glasses)o.material=type==='stock'?m:glass
 }
 function pose({id=1,cut=false,progress=0,night=0,tm=0,dt=0,center,rotation,height,distance,exact=false,shift=0,freeze=false,fit=0}){
  const aspect=canvas.width/canvas.height
  const shot=cameras[id]
  if(exact){
   rotation=new Q().fromArray(shot.q);distance=new V(...shot.p).length()
   center=new V(...shot.p).add(new V(0,0,-distance).applyQuaternion(rotation))
   height=(shot.ortho||distance*36/shot.lens)/Math.max(1,aspect)
  }
  if(exact&&shot.ortho){
   activeCam=ortho;ortho.left=-(ortho.right=height*aspect*.5);ortho.bottom=-(ortho.top=height*.5)
  }else{
   activeCam=cam;cam.aspect=aspect;cam.fov=T.MathUtils.radToDeg(2*Math.atan(height/(2*distance)))
  }
  const camera=activeCam
  camera.near=Math.max(1.5,distance-245);camera.far=distance+255
  camera.position.set(0,0,distance);camera.updateProjectionMatrix()
  camera.projectionMatrix.elements[9]=-2*shift
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  viewQ.copy(rotation)
  rig.quaternion.copy(rotation).invert()
  rig.position.copy(center).negate().applyQuaternion(rig.quaternion)
  const fraction=cut?.5+.5*progress:progress
  if(prev!==fraction){watch.disassemble(fraction);prev=fraction}
  mechRoot.position.y=cut?1.195:actionOrigin(fraction)
  handsAt=Date.now()
  watch.time(secondsToday(new Date(handsAt)))
  if(lastNight!==night){watch.night(night);lastNight=night}
  watch.mechanism(tm)
  tick.parent.getWorldQuaternion(q).invert()
  gravity.copy(worldUp).applyQuaternion(q)
  if(!freeze)rotorState=watch.rotor(dt,gravity,0,{gravity:85,drag:3.6})
  const front=offset.set(0,0,1).applyQuaternion(rotation).y
  const hideInside=!ui.full||!cut&&progress===0&&front>.26
  const mask=[hideInside,cut,id,mode].join('-')
  if(mask!==lastMask){
   lastMask=mask;selectables.length=0
   for(const o of drawables){
    const {group:g,mech,cover,glass:isGlass}=o.userData.watch
    const visible=!(hideInside&&mech||cut&&(!mech||g==='M02')||
      id===28&&['M09','M11','M12'].includes(g)||
      id===18&&(!['M01','M04','M05','M13'].includes(g)||cover)||
      id===25&&!['M03','M04','M05'].includes(g)||mode==='none'&&isGlass)
    o.visible=isolated?(isolated.single?o===isolated.single:o.userData.watch.cat===isolated.cat):visible
    if(o.visible)selectables.push(o)
   }
  }
  rig.updateMatrixWorld(true)
  inv.copy(root.matrixWorld).invert()
  for(const [b,list] of batches){
   if(!b.visible)continue
   for(let i=0;i<list.length;i++)b.setMatrixAt(i,local.multiplyMatrices(inv,list[i].matrixWorld))
   b.instanceMatrix.needsUpdate=true;b.boundingSphere=null
  }
  if(fit){
   let required=0
   for(const o of frameBounds){
    if(!o.visible)continue
    extent.makeEmpty()
    for(const p of o.userData.bounds)extent.expandByPoint(point.copy(p).applyMatrix4(o.matrixWorld))
    const v=Math.max(extent.max.y/(.47-shift),-extent.min.y/(.44-shift))
    const u=Math.max(Math.abs(extent.min.x),extent.max.x)/(.47*aspect)
    required=Math.max(required,Math.max(u,v)*distance/Math.max(1,distance-extent.max.z))
   }
   const goal=Math.max(1,required*fit/height)
   const factor=framingScale+=(goal-framingScale)*Math.min(1,dt*10)
   camera.projectionMatrix.elements[0]/=factor;camera.projectionMatrix.elements[5]/=factor
   camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  }else framingScale=1
  studioRig.draw(camera,night,height,target.set(0,0,0))
 }
 const track=action.getClip().tracks.find(t=>t.name===mechRoot.name+'.position')
 const origin=track.createInterpolant()
 function actionOrigin(k){return origin.evaluate(k*5)[1]}
 const ray=new T.Raycaster()
 function pick(x,y,skipGlass=false){
  ray.setFromCamera({x:2*x/canvas.clientWidth-1,y:1-2*y/canvas.clientHeight},activeCam)
  const hits=ray.intersectObjects(selectables,false)
  let hit=hits[0]
  if(hit?.object.userData.watch.glass&&(skipGlass||prev<.02)){
   const next=hits.find(h=>!h.object.userData.watch.glass)
   if(next&&next.distance-hit.distance<10)hit=next
  }
  if(!hit)return null
  return {object:hit.object,...hit.object.userData.watch,point:rig.worldToLocal(hit.point.clone())}
 }
 function turn(n){bezel=watch.index(n);return bezel}
 function home(){turn((120-bezel)%120);get('BB_BEZEL').rotation.y=0}
 function info(){
  const gl=renderer.getContext(),dbg=gl.getExtension('WEBGL_debug_renderer_info')
  return {gpu:dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):'unavailable',samples:gl.getParameter(gl.SAMPLES),
   triangles,bytes,batches:batches.length,drawables:drawables.length,render:{...renderer.info.render},memory:{...renderer.info.memory},
   size:[canvas.width,canvas.height],bezel,rotorState,rotor:tick.rotation.y,
   time:Date.now(),handsAt,hands:['BB_HOUR','BB_MINUTE','BB_SECONDS'].map(n=>get(n).rotation.y),
   balance:get('BB_BALANCE').rotation.y,spring:get('BB_HAIRSPRING').morphTargetInfluences.slice(),escape:get('BB_ESCAPE').rotation.y,
   assembly:prev,night:lastNight,mount:mechRoot.position.y}
 }
 return {complete,restore:studioRig.restore,renderer,isolate,pose,highlight,pick,turn,home,info,optics,root,rig,glass,glasses,selectables,get,
  release(){mixer.stopAllAction();mixer.uncacheRoot(root);lightCopies.forEach(m=>m.dispose());batches.forEach(([b])=>b.dispose());studioRig.dispose()}}
}
