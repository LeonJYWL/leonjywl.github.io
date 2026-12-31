import * as T from 'three'
import {OrbitControls} from './vendor/OrbitControls.js'
import {discharge} from './bolt.js'
import {condensation} from './dew.js'
import {cinema} from './cinema.js'
import {studio} from './studio.js'
import {garden,drift,json} from './garden.js'
import {createWater} from './water.js'
import {Sound} from './sound.js'
import {bind} from './controls.js'
const $=s=>document.querySelector(s), V=(...a)=>new T.Vector3(...a),rand=Math.random,clamp=T.MathUtils.clamp
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches,film=new URLSearchParams(location.search).has('film')
const weatherList={Clear:[.21,0,0,0,0],Mist:[.1,0,.82,0,0],Rain:[.39,.48,.14,0,.22],Thunderstorm:[.86,1,.29,0,1],Night:[.15,0,.08,1,0]}
function defaults(){return {weather:'Clear',wind:.21,dir:-.29,power:1,freq:1,retain:0,freezePeak:false,flashPos:V(4,37,43),flashType:"",rain:0,storm:0,night:0,mist:0,wet:.09,flow:1,light:1,bearing:-2.35,fall:!reduced,lightning:!reduced,volume:.44,sound:false,quality:2,flash:0,rotate:false}}
export async function start(){
 T.Object3D.DEFAULT_UP.set(0,0,1)
 const canvas=$('#canvas'),renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance',preserveDrawingBuffer:film})
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true
 renderer.info.autoReset=false
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(28,1,.07,910),orbit=new OrbitControls(camera,canvas)
 orbit.minDistance=1.5;orbit.maxDistance=345;orbit.enableDamping=!reduced;orbit.dampingFactor=.092;orbit.rotateSpeed=.58;orbit.zoomSpeed=.68;orbit.screenSpacePanning=true;orbit.autoRotateSpeed=.46
 const s=defaults(),goal=defaults(),sound=new Sound(),kick={p:V(),age:99}
 const app=window.app={renderer,scene,camera,orbit,s,goal,sound,speed:1,previous:1,frames:0,ready:false,complete:false,flashes:0,hits:0,splashes:0,level:'Auto',view:'Showcase',kick}
 const progress=(stage,f)=>{$('#stage').textContent=stage;$('#percent').textContent=Math.floor(f*100)+'%';$('progress').value=f*100}
 progress('构建摄影棚',.03)
 const set=studio(scene,renderer,camera)
 const [views,trees]=await Promise.all([json('./views.json'),garden(scene,v=>progress('载入红枫与岩层',.06+.8*v))])
 Object.assign(app,{trees,views,set})
 let fly=null,active=0,last=0,t=0,atm=null,autoDpr=1.55,avg=.016,tick=0
 function resize(){
  camera.aspect=innerWidth/innerHeight
  const phone=innerWidth<760||matchMedia('(pointer:coarse)').matches
  s.quality=film?3:app.level==='Auto'?(phone||autoDpr<.93?1:2):['','Balanced','High','Ultra'].indexOf(app.level)
  renderer.setPixelRatio(film?1:Math.min(devicePixelRatio,app.level==='Auto'?autoDpr:[1,1,1.6,2.4][s.quality]))
  renderer.setSize(innerWidth,innerHeight,false);camera.updateProjectionMatrix()
  renderer.shadowMap.needsUpdate=true
 }
 function flyTo(pos,tgt,fov,instant=false){
  if(instant||reduced){camera.position.copy(pos);orbit.target.copy(tgt);camera.fov=fov;camera.updateProjectionMatrix();orbit.update();fly=null}
  else fly={from:camera.position.clone(),to:pos,a:orbit.target.clone(),b:tgt,v:camera.fov,fov,u:0}
  active=15
 }
 function shot(name,instant=false){
  const [eye,tgt,fov]=views[name],v=V(...eye),tar=V(...tgt)
  const factor=camera.aspect<1?Math.min(2.42,(.99/camera.aspect)**.96):1
  if(factor>1&&['Showcase','Front','Maple','Waterfall','Overhead','Leaf Macro','Roots','Water Impact','Glass','Pond'].includes(name))v.sub(tar).multiplyScalar(factor).add(tar)
  if(app.cine?.on)app.cine.toggle(false);app.view=name;$('#camera').value=name;flyTo(v,tar,fov,instant)
 }
 function quality(q){app.level=q;resize()}
 resize();shot('Showcase',true)
 window.addEventListener('resize',()=>{resize();if(!film&&app.view)shot(app.view,true)})
 orbit.addEventListener('start',()=>{fly=null;active=8})
 orbit.addEventListener('change',()=>{active=3})
 progress('合成溪流与反射',.89)
 const water=createWater({scene,renderer,camera,ground:trees.ground}),drifting=drift(scene,trees,water)
 const bolt=discharge(scene),dew=condensation(scene,renderer)
 Object.assign(app,{water,drifting,bolt,dew})
 const cine=app.cine=cinema(app)
 let cooldown=0,armed=false,thunders=[]
 function speed(x){
  if(x>0)app.previous=x
  if(x===0){active=3;renderer.shadowMap.needsUpdate=true}
  app.speed=x;app.sync?.()
 }
 function pause(){speed(app.speed?0:app.previous)}
 function capture(width=3840,save=true){
  const height=width*9/16,pr=renderer.getPixelRatio(),aspect=camera.aspect,size=renderer.getSize(new T.Vector2())
  if(![1920,2560,3840].includes(width)||renderer.capabilities.maxTextureSize<width)throw Error('GPU 尺寸受限')
  try{
   renderer.setPixelRatio(1);renderer.setSize(width,height,false)
   camera.aspect=width/height;camera.updateProjectionMatrix()
   if(canvas.width!==width||canvas.height!==height)throw Error('显存不足')
   draw(true)
   const url=canvas.toDataURL('image/png')
   if(url.length<100)throw Error('无法读取像素')
   if(save){
    const a=document.createElement('a')
    a.download='Terrarium-'+s.weather+'-'+Date.now()+'.png'
    a.href=url
    // Embedded browsers and iOS may discard a synthetic download. Keep the PNG in-page.
    if(!('download' in HTMLAnchorElement.prototype)||/iPhone|iPad|iPod|MicroMessenger/i.test(navigator.userAgent)||(navigator.maxTouchPoints>1&&navigator.platform==='MacIntel')){
     const preview=document.createElement('dialog'),image=new Image(),close=document.createElement('button')
     preview.id='png-preview'
     image.src=url;image.alt='Terrarium3D'
     a.textContent='下载 PNG';close.textContent='关闭'
     close.onclick=()=>preview.close()
     preview.onclose=()=>preview.remove()
     preview.append(image,'长按图片保存',a,close)
     document.body.append(preview)
     preview.showModal()
    }else a.click()
   }
   return url
  }finally{
   camera.aspect=aspect;camera.updateProjectionMatrix();renderer.setSize(size.x,size.y,false);renderer.setPixelRatio(pr)
   draw(true);last=0
  }
 }
 function weather(name,instant=false){
  const [wind,rain,mist,night,storm]=weatherList[name]
  Object.assign(goal,{weather:name,wind,rain,mist,night,storm});s.weather=name
  if(instant)Object.assign(s,{wind,rain,mist,night,storm,wet:rain>.3?.96:.09})
  app.sync?.()
 }
 function strike(type='Major',force=false){
  if(!goal.lightning||!goal.power||!app.speed||(!force&&performance.now()<cooldown))return false
  s.lightning=true;s.power=goal.power
  const event=bolt.strike(s,type,force)
  if(!event)return false
  cooldown=performance.now()+4700;app.flashes++
  armed=goal.freezePeak&&event.type==='Major'
  if(goal.sound)thunders.push({at:t+event.lead+event.distance/343,power:event.peak,d:event.distance})
  return true
 }
 function reset(){
  if(goal.sound)sound.enable(false)
  Object.assign(goal,defaults());Object.assign(s,defaults());drifting.reset()
  if(cine.on)cine.toggle(false)
  bolt.reset(s);dew.reset();atm?.reset();speed(1);thunders=[];armed=false
  water.clear?.();kick.age=99;quality('Auto');weather('Clear');shot('Showcase')
  app.sync?.();renderer.shadowMap.needsUpdate=true
 }
 function interact(x,y,double=false){
  const ray=new T.Raycaster(),ndc=new T.Vector2(x/innerWidth*2-1,1-2*y/innerHeight)
  ray.setFromCamera(ndc,camera)
  const hits=ray.intersectObjects([...trees.pick,water.pool],false)
  const hit=hits.find(h=>{
   if(h.object.userData.group!=='LEAVES'||!h.uv)return true
   return (h.uv.x-.5)**2+(h.uv.y-.54)**2<.21
  })
  if(!hit)return 'none'
  const p=hit.point
  if(double){app.view=null;flyTo(camera.position.clone().lerp(p,.56),p.clone(),camera.fov);return 'focus'}
  if(!app.speed)return 'frozen'
  if(hit.object===water.pool){water.ripple(p.x,p.y,1);app.splashes++;return 'water'}
  if(trees.foliage.includes(hit.object)){kick.p.copy(p);kick.age=0;app.hits++;if(goal.fall)drifting.release(p,3);return 'tree'}
  return 'rock'
 }
 let down=null,pending=null,previous=null,pointers=new Set()
 canvas.addEventListener('pointerdown',e=>{
  if(cine.on){cine.toggle(false);return}
  pointers.add(e.pointerId);down=pointers.size===1&&e.button===0?{x:e.clientX,y:e.clientY,at:performance.now()}:null
 })
 canvas.addEventListener('pointermove',e=>{if(down&&Math.hypot(down.x-e.clientX,down.y-e.clientY)>6)down=null})
 canvas.addEventListener('pointercancel',e=>{down=null;pointers.delete(e.pointerId)})
 canvas.addEventListener('pointerup',e=>{
  pointers.delete(e.pointerId);const start=down;down=null
  if(!start||performance.now()-start.at>430)return
  const x=e.clientX,y=e.clientY
  if(previous&&performance.now()-previous.at<295&&Math.hypot(previous.x-x,previous.y-y)<18){clearTimeout(pending);interact(x,y,true);previous=null}
  else{previous={x,y,at:performance.now()};pending=setTimeout(()=>interact(x,y),298)}
 })
 function advance(dt){
  t+=dt;kick.age+=dt
  const ease=1-Math.exp(-dt*1.35)
  for(const k of ['power','freq','rain','storm','night','mist','flow','light','dir','bearing'])s[k]+=(goal[k]-s[k])*ease
  Object.assign(s,{volume:goal.volume,fall:goal.fall,rotate:goal.rotate,lightning:goal.lightning,sound:goal.sound})
  const gust=.79+.23*Math.sin(t*1.47)+.12*Math.sin(t*3.1)+s.storm*.38*Math.max(0,Math.sin(t*.66))**4
  s.wind+=(goal.wind*gust-s.wind)*(1-Math.exp(-dt*3.2))
  s.wet+=(Math.max(.09,goal.retain,s.rain*1.19,s.mist*.5)-s.wet)*(1-Math.exp(-dt*(s.rain>.1?.8:.037)));s.wet=Math.min(1,s.wet)
  bolt.update(dt,s,()=>strike(null),!film)
  if(armed&&bolt.event?.age>=bolt.event?.lead){armed=false;speed(0)}
  if(!goal.sound)thunders=[]
  while(thunders.length&&thunders[0].at<=t){
   const {power,d}=thunders.shift()
   sound.thunder(0,power,d/343)
  }
  trees.animate(t,s,kick)
  water.update(t,dt,s);drifting.update(t,dt,s,film);atm?.update(t,dt,s);dew.update(t,dt,s)
 }
 function update(real,cut=false){
  const dt=real*app.speed
  if(dt>0)advance(dt)
  if(cine.on){fly=null;cine.update(real);active=3}
  else if(fly&&!cut){
   const f=fly;f.u=Math.min(1,f.u+real*.79);const a=f.u*f.u*(3-2*f.u)
   camera.position.lerpVectors(f.from,f.to,a);orbit.target.lerpVectors(f.a,f.b,a)
   camera.fov=f.v+(f.fov-f.v)*a;camera.updateProjectionMatrix()
   if(f.u>=1)fly=null
  }
  if(!cut&&!cine.on){orbit.autoRotate=!fly&&goal.rotate;orbit.update(real)}
  if(goal.sound){
   s.tempo=app.speed;s.pan=clamp(-camera.position.y/Math.max(1,camera.position.length()),-1,1)
   sound.update(s,camera.position.distanceTo(orbit.target))
  }
  draw(cut);app.frames++;app.time=t;app.onFrame?.()
 }
 function draw(cut){
  camera.updateMatrixWorld()
  set.update(s);water.update(t,0,s)
  const j=app.frames,q=s.quality;renderer.info.reset()
  if(cut||s.flash>.001||j%[1,7,4,2][q]===0||Math.abs(goal.bearing-s.bearing)>.004)renderer.shadowMap.needsUpdate=true
  if(cut||active>0||j%[1,7,4,2][q]===0||s.flash>.08)water.reflect()
  active--;renderer.render(scene,camera)
 }
 function stats(){
  return {water:water.stats(),air:atm?.stats(),dew:dew.stats(),leaves:drifting.items.length,bolt:bolt.stats()}
 }
 Object.assign(app,{update,speedTo:speed,pause,capture,stats,interact,weather,shot,quality,reset,strike})
 bind(app)
 function frame(ms){
  if(document.hidden){last=0;requestAnimationFrame(frame);return}
  const dt=last?clamp((ms-last)*.001,.001,.085):1/60;last=ms;update(dt)
  if(app.complete&&app.speed&&app.level==='Auto'){
   avg+=.035*(dt-avg)
   if(++tick>160){
    tick=0;const prev=autoDpr
    if(avg>.032)autoDpr=Math.max(.75,Math.min(devicePixelRatio,autoDpr)*.83)
    else if(avg<.018)autoDpr=Math.min(1.75,autoDpr+.13)
    if(prev!==autoDpr)resize()
   }
  }
  requestAnimationFrame(frame)
 }
 document.addEventListener('visibilitychange',()=>{last=0;active=8;if(goal.sound)sound.enable(!document.hidden).catch(()=>{})})
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();$('#loading').classList.remove('out');progress('正在恢复图形设备',.1);$('#retry').hidden=false})
 canvas.addEventListener('webglcontextrestored',()=>location.reload())
 progress('编译水面与植被着色器',.95)
 update(.016);app.interactiveMs=performance.now();app.ready=true;progress('就绪',1);$('#loading').classList.add('out')
 if(!film)requestAnimationFrame(frame)
 const extra=await import('./atmosphere.js')
 atm=extra.atmosphere({scene,camera,ground:trees.ground,water,canopy:trees.canopy})
 app.atm=atm
 await trees.detail();renderer.shadowMap.needsUpdate=true;update(.016)
 app.completeMs=performance.now();app.complete=true
}
