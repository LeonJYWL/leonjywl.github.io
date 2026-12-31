import {sampleWind,windGLSL,displacement} from './wind.js'
import * as T from 'three'
const V=(...a)=>new T.Vector3(...a),clamp=T.MathUtils.clamp,rand=Math.random
export async function fetchRetry(url,cb){
 for(let i=0;i<4;i++){
  const controller=new AbortController()
  let timer
  const watch=()=>{
   clearTimeout(timer)
   timer=setTimeout(()=>controller.abort(),30000)
  }
  try{
   watch()
   const res=await fetch(url,{cache:i?'reload':'default',signal:controller.signal})
   if(!res.ok)throw Error('network '+url)
   const reader=res.body.getReader(),parts=[];let n=0
   for(;;){
    const {done,value}=await reader.read()
    if(done){cb?.(n,true);break}
    watch()
    parts.push(value);n+=value.byteLength;cb?.(n,false,res.headers.has('Content-Encoding'))
   }
   return new Blob(parts)
  }catch(err){
   if(i===3)throw Error('network '+url)
   await new Promise(resolve=>{
    const resume=()=>{
     clearTimeout(delay)
     window.removeEventListener('online',resume)
     resolve()
    }
    const delay=setTimeout(resume,navigator.onLine?400*2**i:8000)
    window.addEventListener('online',resume,{once:true})
   })
  }finally{clearTimeout(timer)}
 }
}
export async function json(url){return JSON.parse(await (await fetchRetry(url)).text())}
export async function garden(scene,progress){
 const [a,b,h,sizes]=await Promise.all(['assets/maple.json','assets/land.json','assets/landheight.json','sizes.json'].map(json))
 const raw=[...a,...b],loaded={},cache=new Map(),maps=new Map(),canopy=[],leaves=[],pick=[],foliage=[],boost=[]
 const needed=new Set(raw.flatMap(r=>[r.file+'.gz',r.instances?r.instances+'.gz':null,r.texture]).filter(Boolean))
 const sum=[...needed].reduce((n,f)=>n+sizes[f],0)
 function file(f){
  if(!cache.has(f))cache.set(f,fetchRetry('./assets/'+f,(n,done,encoded)=>{
   if(!needed.has(f))return
   // The manifest counts stored bytes. Fetch exposes decoded bytes for an HTTP-encoded .gz.
   const size=sizes[f]
   const bytes=done?size:encoded&&f.endsWith('.gz')?0:Math.min(size,n)
   loaded[f]=Math.max(loaded[f]||0,bytes)
   progress(Object.values(loaded).reduce((a,b)=>a+b,0)/sum)
  }))
  return cache.get(f)
 }
 async function binary(f){
  const gz=await file(f+'.gz')
  // Some static hosts already decoded the gzip stream. Only unpack a gzip payload.
  const magic=new Uint8Array(await gz.slice(0,2).arrayBuffer())
  if(magic[0]!==0x1f||magic[1]!==0x8b)return gz.arrayBuffer()
  return new Response(gz.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 }
 function map(f,linear=false){
  if(!maps.has(f))maps.set(f,(async()=>{
   const url=URL.createObjectURL(await file(f)),t=await new T.TextureLoader().loadAsync(url)
   URL.revokeObjectURL(url);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4
   if(!linear)t.colorSpace=T.SRGBColorSpace
   return t
  })())
  return maps.get(f)
 }

 const N=128,field=new Uint8Array(4*N*N),texture=new T.DataTexture(field,N,N)
 texture.magFilter=texture.minFilter=T.LinearFilter;texture.needsUpdate=true
 const u={uSec:{value:0},uWind:{value:new T.Vector2()},uShake:{value:new T.Vector4(0,0,0,0)},uWet:{value:.1},uRain:{value:0},uFlash:{value:0},uSource:{value:V(16,34,50)},uField:{value:texture}}
 function deformation(shader,leaf){
   const src=windGLSL+`uniform float uSec,uWet; uniform vec2 uWind; uniform vec4 uShake; uniform sampler2D uField; varying vec3 vGlobal;\n`
   shader.vertexShader=src+shader.vertexShader.replace('#include <project_vertex>',`
    vec4 wBase=vec4(transformed,1.);
    #ifdef USE_INSTANCING
     wBase=instanceMatrix*wBase;
    #endif
    vGlobal=(modelMatrix*wBase).xyz;
    vec3 p=vGlobal;
    float phase=dot(p,vec3(.16,.13,.08));
    float weight=pow(clamp((p.z-14.)/28.,0.,1.),1.6);
    float lag=.42-.23*weight;
    vec2 wave=sampleWind(p,uSec-lag,uWind);
    float amplitude=weight*(.47+.69*sin(phase+uSec*1.61-3.*lag)+.36*cos(phase*1.56+uSec*2.39-4.*lag));
    float leafShake=0.;
    ${leaf?`
      float impulse=texture2D(uField,p.xy*.02+.5).b;
      leafShake=clamp(position.y+.97,0.,1.67)*(length(uWind)*(.123*sin(phase*4.3+uSec*9.4)+.057*cos(p.y*2.65-uSec*15.3))+.083*impulse*sin(phase*3.5+uSec*23.));
    `:''}
    float sh=uShake.w*exp(-length(p-uShake.xyz)*.147)*smoothstep(13.,24.,p.z);
    vec3 shift=vec3(amplitude*wave+vec2(sh*.64,sh*.14),sh*.59-weight*(.09*length(uWind)+.08*uWet))+vec3(.41,.25,1.)*leafShake;
    #ifdef USE_INSTANCING
     transformed+=transpose(mat3(instanceMatrix))*shift/max(.0001,dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz));
    #else
     transformed+=shift;
    #endif
    #include <project_vertex>`)
 }
 function shade(m,leaf,branch,group){
  m.customProgramCacheKey=()=>'rain2-'+group
  m.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,u)
   if(leaf||branch)deformation(shader,leaf)
   else shader.vertexShader='varying vec3 vGlobal;\n'+shader.vertexShader.replace('#include <project_vertex>',`
    vec4 wBase=vec4(transformed,1.);
    #ifdef USE_INSTANCING
     wBase=instanceMatrix*wBase;
    #endif
    vGlobal=(modelMatrix*wBase).xyz;
    #include <project_vertex>`)
   shader.fragmentShader='varying vec3 vGlobal;uniform float uWet,uRain,uSec,uFlash;uniform vec3 uSource;uniform sampler2D uField;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
   #include <roughnessmap_fragment>
   vec4 landMoist=texture2D(uField,vGlobal.xy*.02+.5);
   float recent=${leaf?'landMoist.b':'landMoist.g'};
   float moisture=max(1.-smoothstep(5.9,7.35,vGlobal.z),min(1.,uWet*.74+landMoist.${leaf?'a':'r'}*.33+recent*.26));
   float channelRain=0.;
   ${group==='ROCKS'||group==='GROUND'?`
     vec3 mpos=vGlobal;
     float riverNoise=sin(mpos.x*4.+mpos.y*5.2+.43*sin(2.*mpos.z))+sin(mpos.y*6.15-mpos.x*1.8+.7*sin(mpos.z*.71));
     channelRain=uRain*smoothstep(6.,7.6,mpos.z)*pow(max(0.,1.-abs(riverNoise)*3.4),1.5)*(.5+.5*sin(mpos.z*3.2+uSec*8.+mpos.x*1.2));
   `:''}
   roughnessFactor=max(.105,roughnessFactor*(1.-moisture*.56-.23*recent-.28*channelRain));`)
   .replace('#include <opaque_fragment>',`
   outgoingLight*=1.-${leaf?'.105':group==='GROUND'?'.32':'.22'}*moisture;
   float fresnelRain=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
   outgoingLight+=vec3(.42,.64,.8)*(recent*.049+channelRain*.041+fresnelRain*.049*moisture)*(.65+uFlash*2.7);
   ${leaf?`outgoingLight+=diffuseColor.rgb*vec3(.20,.10,.04)*(.51+.49*abs(normal.z));
   float rearLight=smoothstep(-.6,.58,dot(normalize(uSource-vGlobal),normalize(vGlobal-cameraPosition)));
   outgoingLight+=uFlash*diffuseColor.rgb*vec3(.92,.92,1.14)*(.42+rearLight+.43*fresnelRain);
   if(!gl_FrontFacing)outgoingLight*=vec3(.97,1.18,1.15);`:''}
   #include <opaque_fragment>`)
  }
 }
 await Promise.all(raw.map(async r=>{
  const [mem,inst,color]=await Promise.all([binary(r.file),r.instances&&binary(r.instances),r.texture&&map(r.texture)])
  const n=r.n,g=new T.BufferGeometry(),leaf=r.group==='LEAVES',branch=r.group==='BRANCHES'
  if(mem.byteLength!==4*(11*n+r.m))throw Error('Mesh length '+r.name)
  for(const [key,start,len] of [['position',0,3],['normal',3,3],['uv',6,2],['color',8,3]])g.setAttribute(key,new T.BufferAttribute(new Float32Array(mem,start*n*4,n*len),len))
  g.setIndex(new T.BufferAttribute(new Uint32Array(mem,44*n,r.m),1))
  const m=new T.MeshStandardMaterial({map:color||null,vertexColors:true,roughness:r.rough,side:T.DoubleSide,alphaTest:leaf?.39:0})
  if(leaf){m.color.setRGB(.74,.75,.79);m.alphaToCoverage=true}
  if(r.group==='MOSS')m.color.setRGB(.92,.91,.81)
  shade(m,leaf,branch,r.group)
  boost.push(async()=>{
   if(r.normal){m.normalMap=await map(r.normal,true);m.normalScale.setScalar(leaf?.55:.85)}
   if(r.roughmap){m.roughnessMap=await map(r.roughmap,true);m.roughness=Math.min(1,r.rough*1.25)}
   m.needsUpdate=true
  })
  let ob
  if(inst){
   const vals=new Float32Array(inst);ob=new T.InstancedMesh(g,m,vals.length/19)
   for(let j=0;j<ob.count;j++){
    const M=new T.Matrix4().fromArray(vals,19*j),tint=new T.Color().fromArray(vals,19*j+16)
    ob.setMatrixAt(j,M);ob.setColorAt(j,tint)
    if(leaf){
     const p=V().setFromMatrixPosition(M)
     canopy.push(p);leaves.push({ob,j,M,tint,p,taken:false})
    }
   }
  }else ob=new T.Mesh(g,m)
  if(leaf||branch){
   const dm=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:m.map,alphaTest:m.alphaTest,side:T.DoubleSide})
   dm.customProgramCacheKey=()=>'wind-shadow-'+r.group
   dm.onBeforeCompile=shader=>{Object.assign(shader.uniforms,u);deformation(shader,leaf)}
   ob.customDepthMaterial=dm
  }
  ob.name=r.name;ob.userData.group=r.group;ob.receiveShadow=true;ob.castShadow=r.group!=='GROUND';scene.add(ob)
  if(leaf||branch||r.group==='ROOTS')foliage.push(ob)
  pick.push(ob)
 }))
 function ground(x,y){
  const X=clamp(2*x+49,0,97.999),Y=clamp(2*y+49,0,97.999),i=Math.floor(X)+Math.floor(Y)*99,a=X%1,b=Y%1
  return ((1-a)*h[i]+a*h[i+1])*(1-b)+((1-a)*h[i+99]+a*h[i+100])*b
 }
 ground.rainLayer={N,field,texture,leaves}
 function animate(t,s,kick){
  ground.rainLayer.kick=kick;ground.rainLayer.sim=s;ground.rainLayer.t=t
  u.uFlash.value=s.flash;u.uRain.value=s.rain;if(s.flashPos)u.uSource.value.copy(s.flashPos)
  u.uSec.value=t;u.uWet.value=s.wet;u.uWind.value.set(Math.cos(s.dir),Math.sin(s.dir)).multiplyScalar(s.wind)
  u.uShake.value.set(...kick.p.toArray(),Math.exp(-2.5*kick.age)*Math.sin(kick.age*21)*1.6)
 }
 return {ground,canopy,leaves,pick,foliage,animate,detail:()=>Promise.all(boost.map(f=>f()))}
}
export function drift(scene,garden,water){
 const {leaves,ground}=garden,items=[],capacity=35
 let next=4;const zero=new T.Matrix4().makeScale(0,0,0)
 const height=(x,y)=>(water.height?.(x,y)??6)+.068
 const anchor=leaves.find(q=>q.ob.name==='Palm0'&&q.j===0)
 const mat=anchor.ob.material.clone();mat.alphaToCoverage=false
 mat.roughness=.39
 const pool=new T.InstancedMesh(anchor.ob.geometry,mat,capacity)
 pool.frustumCulled=false;pool.name='Drift';pool.receiveShadow=true;scene.add(pool)
 function create(q,loc=null){
  if(items.length>=capacity)return
  if(!loc&&q.taken)return items.find(o=>o.src===q)
  const p=loc||q.p.clone(),sc=V(),rot=new T.Quaternion()
  const L=ground.rainLayer
  if(!loc&&L.sim)p.add(displacement(q.p,L.t,L.sim,L.kick,V()))
  q.M.decompose(V(),rot,sc)
  if(!loc){q.ob.setMatrixAt(q.j,zero);q.ob.instanceMatrix.needsUpdate=true;q.taken=true}
  const it={src:loc?null:q,p,rot,sc,v:V(rand()*2-1,-1-rand()*2,0),spin:rand()*6.28,tint:q.tint,age:0,mode:loc?'float':'air',yaw:rand()*6.28}
  items.push(it);return it
 }
 function reset(){
  for(let i of items)restore(i)
  items.length=0;next=5
  for(const [x,y] of [[0,-16],[-7,-20],[-4,-13],[8,-14],[3,-7]])create(leaves[Math.floor(rand()*leaves.length)],V(x,y,6.09))
 }
 function restore(q){
  if(q.src){q.src.ob.setMatrixAt(q.src.j,q.src.M);q.src.ob.instanceMatrix.needsUpdate=true;q.src.taken=false}
 }
 function release(p,count=3){
  const batch=leaves.filter(q=>!q.taken&&q!==anchor&&q.p.z>22)
  if(p)batch.sort((a,b)=>a.p.distanceToSquared(p)-b.p.distanceToSquared(p))
  else batch.sort((a,b)=>a.p.y-b.p.y)
  for(let i=0;i<count&&batch.length;i++)create(batch.splice(Math.floor(rand()*Math.min(batch.length,p?9:300)),1)[0])
 }
 const dummy=new T.Object3D(),wind={},field=ground.rainLayer
 const normal=V(),vertical=V(0,0,1),attitude=new T.Quaternion()
 function shore(x,y){
  return Math.max(ground(x,y),ground(x+.55,y),ground(x-.55,y),ground(x,y+.55),ground(x,y-.55))
 }
 function update(t,dt,s,cinema=false){
  if(!cinema&&s.fall&&(next-=dt)<=0){release(null,1);next=(6+11*rand())/(1+2.5*s.wind+2*s.rain)}
  for(let i=items.length-1;i>=0;i--){
   const q=items[i],{p,v,spin}=q;q.age+=dt
   if(q.age>41&&q.src){restore(q);items.splice(i,1);continue}
   if(q.mode==='air'){
    const steps=Math.ceil(dt/.007)||1,dd=dt/steps
    for(let k=0;k<steps;k++){
     const w=sampleWind(p.x,p.y,p.z,t-dt+dd*k,s,wind)
     const flutter=.6+.4*Math.sin(q.age*6.73+spin)
     v.z+=(-981-(1.71+1.99*flutter)*v.z*Math.abs(v.z))*dd
     v.x+=(w.x*9.7+(2.4+3*flutter)*Math.sin(spin+t*4)-v.x)*dd*4.6
     v.y+=(w.y*9.3-1.3+4.1*Math.cos(t*3+spin)-v.y)*dd*4.8
     p.addScaledVector(v,dd);p.x=clamp(p.x,-23.32,23.32);p.y=clamp(p.y,-23.32,23.32)
     const rock=shore(p.x,p.y)
     if(p.z<=Math.max(height(p.x,p.y),rock+.14)){
      if(rock<6){q.mode='float';p.z=height(p.x,p.y);water.ripple(p.x,p.y,.57)}
      else{p.z=rock+.14;q.mode='rest'}
      break
     }
    }
    q.yaw+=dt*(2+Math.sin(spin))
   }else if(q.mode==='float'){
    const [vx,vy]=water.flow(p.x,p.y)
    sampleWind(p.x,p.y,p.z,t,s,wind)
    let x=p.x+dt*(vx+.53*wind.x),y=p.y+dt*(vy+.53*wind.y)
    if(Math.max(Math.abs(x),Math.abs(y))<23.35&&shore(x,y)<5.92){p.x=x;p.y=y;q.yaw+=.14*dt*(vx-vy)}
    p.z=height(p.x,p.y)
    const impact=Math.exp(-.142*((p.x-6.5)**2+(p.y+.5)**2))
    const u=((p.x*.02+.5)*field.N|0)+field.N*((p.y*.02+.5)*field.N|0)
    const kick=field.field[u*4+1]/255
    q.bob=(.024*s.rain+.067*kick)*Math.sin(t*11.3+spin)+.16*impact*s.flow*Math.sin(t*11+spin)
    const dx=height(p.x-.49,p.y)-height(p.x+.49,p.y)
    const dy=height(p.x,p.y-.49)-height(p.x,p.y+.49)
    q.pitch=(q.pitch||0)+(dx-(q.pitch||0))*(1-Math.exp(-dt*13))
    q.roll=(q.roll||0)+(dy-(q.roll||0))*(1-Math.exp(-dt*13))
    p.z+=Math.abs(q.bob)*.49
   }
  }
  pool.count=items.length
  items.forEach((q,i)=>{
   dummy.position.copy(q.p)
   dummy.scale.copy(q.sc).multiplyScalar(q.src?clamp(41-q.age,0,1):1)
   const air=q.mode==='air'
   if(air){
    // Aerodynamic flutter loses amplitude before contact, so the leaf settles flat.
    const clearance=clamp((q.p.z-Math.max(height(q.p.x,q.p.y),shore(q.p.x,q.p.y)))/3.6,0,1)
    dummy.rotation.set(clearance*1.18*Math.sin(5*q.age+q.spin),clearance*1.23*Math.sin(4.1*q.age),q.yaw)
    dummy.scale.z*=.18+.82*clearance
   }else{
    dummy.scale.z*=q.mode==='float'?.17:.27
    dummy.rotation.set(q.bob||0,0,q.yaw)
    normal.set(q.pitch||0,q.roll||0,1).normalize()
    dummy.quaternion.premultiply(attitude.setFromUnitVectors(vertical,normal))
   }
   if(air&&q.age<.32)dummy.quaternion.slerp(q.rot,1-q.age/.32)
   dummy.updateMatrix();pool.setMatrixAt(i,dummy.matrix);pool.setColorAt(i,q.tint)
  })
  pool.instanceMatrix.needsUpdate=true;if(pool.instanceColor)pool.instanceColor.needsUpdate=true
 }
 reset()
 return {release,reset,update,items,hero:()=>create(anchor),anchor}
}
