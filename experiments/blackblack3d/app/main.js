import {openWatch,T,V,Q,cameras} from './model.js?v=31'
import {icon,parts,shots} from './content.js'
const $=id=>document.getElementById(id), all=s=>[...document.querySelectorAll(s)]
const body=document.body,c=$('watch'),clamp=T.MathUtils.clamp,mix=T.MathUtils.lerp,rad=Math.PI/180
const setIcon=(id,k,label)=>{const b=$(id);b.innerHTML=icon(k);if(label)b.setAttribute('aria-label',label)}
const pressed=(id,yes)=>$(id).setAttribute('aria-pressed',yes)
const pad=n=>String(n).padStart(2,'0')
const mobile=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>1
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
all('[data-icon]').forEach(b=>b.innerHTML=icon(b.dataset.icon))
let toastTimer
function toast(s){$('toast').textContent=s;$('toast').classList.add('active');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('active'),2100)}
export async function start(source,map,ui){
 const model=await openWatch(c,source,map,ui)
 ui.stage('Finalizing the scene','SCENE')
 await new Promise(resolve=>requestAnimationFrame(resolve))
 const {renderer}=model
 const base=(id)=>{
  const s=cameras[id],q=new Q().fromArray(s.q),p=new V(...s.p)
  const d=p.length(),center=p.clone().add(new V(0,0,-d).applyQuaternion(q))
  if(id===11)center.set(0,-22,0)
  if([1,2,3,21].includes(id))center.set(0,0,0)
  if(id===8)center.set(0,-1,0)
  return {q,center,h:s.ortho||36*d/s.lens,d:s.ortho?1200:d}
 }
 const S={id:1,mode:'show',p:0,cut:false,drawer:false,play:0,slow:false,run:true,auto:false,night:0,ring:false,focus:false,minimal:false}
 let turned=false,film=0,dark=0,sun=null,tween=null,travel=null,zoom=1,cur=base(1),drift=new V(),pan=new V(),saved=null,chosen='',picking=null,lastFrame=0,raf=0,lastDraw=0,lastClock='',lastHover=0,scale=1
 const params={dt:0,rotation:new Q(),center:new V()}
 const tmp=new V(),up=new V(0,1,0),X=new V(1,0,0),Z=new V(0,0,1)
 const snapshot=a=>({q:a.q.clone(),center:a.center.clone(),h:a.h,d:a.d})
 const ai=()=>innerWidth/innerHeight
 function ease(t){return t*t*(3-2*t)}
 function framing(){
  const a=ai(),portrait=a<.92,compact=innerHeight<=570&&a>1
  const h=cur.h
  let amount=(portrait?1.24:1.13)*Math.max(1,1/a)
  if(S.id===1)amount=Math.max(.985,.905/a)
  if([2,3,21].includes(S.id))amount=Math.max(1.09,.943/a)
  if([8,9,28,18,22,5,6,7,16].includes(S.id))amount=Math.max(S.id===8?1.31:1.075,(S.id===8?1.19:1)/a)
  if(S.id===13)amount=Math.max(.88,1/a)
  if(S.id===27||S.id===11)amount=Math.max(1.15,.685/a)
  if(saved)amount=Math.max(1.15,1.24/a)
  return h*amount*(compact?1.06:1)*zoom
 }
 function present(){
  const i=shots.findIndex(a=>a[0]===S.id),s=shots[i]
  $('number').textContent=pad(i+1);$('total').textContent=pad(shots.length)
  $('shot').textContent=s[1];$('views').style.setProperty('--pct',100*(i+1)/shots.length+'%')
  body.dataset.mode=S.mode
  all('#modes button').forEach(b=>{b.classList.toggle('selected',b.dataset.mode===S.mode);b.setAttribute('aria-pressed',b.dataset.mode===S.mode)})
  $('macrobar').hidden=S.mode!=='macro'||S.ring||!!saved
  $('movementbar').hidden=S.mode!=='movement'||!!saved
  body.classList.toggle('drawer',S.drawer)
  body.classList.toggle('closeup',macroIds.includes(S.id)||[9,28,18,22].includes(S.id))
  $('unpack').textContent=S.drawer?'收起滑块':'拆解机芯'
  $('scrub').hidden=!(S.mode==='explode'||S.drawer)||!!saved
  $('bezelbar').hidden=!S.ring
  $('ring').hidden=S.cut||S.mode==='explode'||!!saved
  all('#macrobar button').forEach(b=>b.classList.toggle('selected',+b.dataset.id===S.id))
  pressed('ring',S.ring);body.classList.toggle('ring',S.ring)
  pressed('spin',S.auto)
  $('progress').value=Math.round(S.p*1000);readout()
 }
 function readout(){
  const p=Math.round(S.p*1000)
  $('progress').value=p;$('progress').style.setProperty('--v',p)
  $('value').textContent=Math.round(S.p*100)+'%'
  $('progress').parentNode.style.setProperty('--p',S.p*100+'%')
  $('progress').setAttribute('aria-valuetext',$('value').textContent)
 }
 function run(v){
  S.play=v;travel=null
  setIcon('play',v?'pause':'play',v?'暂停':'播放拆解')
  $('reverse').classList.toggle('selected',v<0)
 }
 const closePop=()=>{$('pop').hidden=true;for(const id of ['parts','views'])$(id).setAttribute('aria-expanded',false)}
 function adjust(t,duration=840,fade=false){
  drift.set(0,0,0);pan.set(0,0,0)
  const from=snapshot(cur);from.h*=zoom;zoom=1
  tween={start:performance.now(),duration:reduced?1:duration,from,t}
  if(fade&&!reduced)c.animate([{opacity:.35},{opacity:1}],{duration:580,easing:'ease-out'})
 }
 function unselect(restore=true){
  closePop();$('card').hidden=true;chosen='';picking=null;model.highlight('');$('tip').hidden=true
  if(saved){
   const s=saved;saved=null;model.isolate(null)
   if(restore)adjust(s,620,true)
   present()
  }
 }
 function disableSpin(){S.auto=false;pressed('spin',false)}
 const motionIds=[8,9,28,18,22,27]
 const macroIds=[5,6,7,16]
 function go(id,mode=null){
  if(!ui.full){
   if(![1,2,5,6,21].includes(id)){closePop();return ui.defer(()=>go(id,mode))}
   ui.cancel()
  }
  const prevCut=S.cut,wasExploded=S.p>0,curP=S.p
  unselect(false);disableSpin();run(0);S.ring=false
  S.id=id;S.mode=mode||(id===11?'explode':macroIds.includes(id)?'macro':motionIds.includes(id)?'movement':'show')
  S.cut=motionIds.includes(id);S.drawer=id===27;S.p=0
  const t=base(id)
  if(turned&&id===11&&!prevCut&&Math.abs(new V(0,0,1).applyQuaternion(cur.q).y)<.87)t.q.copy(cur.q)
  turned=false
  const explode=id===11||id===27
  if(explode){
   S.p=prevCut===S.cut?curP:0
   if(!S.p){
    travel={start:performance.now(),from:0,to:1,duration:reduced?5:2350}
    S.play=1;setIcon('play','pause','暂停')
   }else setProgress(curP,false)
   if(S.p<1){const a=explodedView(S.p);t.h=a.h;t.center.copy(a.center);t.d=a.d}
  }else if(wasExploded&&prevCut===S.cut){
   S.p=curP;travel={start:performance.now(),from:curP,to:0,duration:reduced?1:820,leaving:true}
  }
  adjust(t,wasExploded?940:890,prevCut!==S.cut||id===28||id===18)
  present()
 }
 function explodedView(p){
  if(S.cut){
   const t=base(27)
   t.h=34+79*p;t.center.set(0,-(1+35*p),0);t.d=690
   return t
  }
  const t=base(11)
  const lerpTable=(a)=>{const i=Math.min(3,Math.floor(p*4));return mix(a[i],a[i+1],ease(p*4-i))}
  t.h=lerpTable([133,155,163,207,225]);t.center.set(0,lerpTable([-21,-10,-8,-18,-23]),0);return t
 }
 function setProgress(p,frame=true){
  S.p=clamp(p,0,1)
  if(frame){
   let t=explodedView(S.p)
   if(!S.cut&&S.p<.25){
    const z=ease(S.p*4);t.h=mix(87,t.h,z);t.center.y=mix(-5,t.center.y,z)
   }
   if(tween){tween.t.h=t.h;tween.t.center.copy(t.center)}
   else{cur.h=t.h;cur.center.copy(t.center)}
  }
  readout()
 }
 function move(v){go(shots[(shots.findIndex(a=>a[0]===S.id)+v+shots.length)%shots.length][0])}
 const stop=()=>{tween=null;disableSpin();drift.set(0,0,0)}
 function reset(){
  if(!ui.full)ui.cancel()
  if(saved){unselect();return}
  disableSpin();unselect()
  const t=S.drawer?explodedView(S.p):S.p>0?explodedView(S.p):base(S.id)
  if(S.p>0)t.q.copy(base(S.cut?27:11).q)
  adjust(t,680)
 }
 function zoomBy(x){if(tween)tween=null;zoom=clamp(zoom*x,.045,4)}
 const direction=new V(),previousQ=new Q()
 function rotate(x,y){
  if(!ui.full)previousQ.copy(cur.q)
  turned=true
  cur.q.multiply(new Q().setFromAxisAngle(up,-x)).multiply(new Q().setFromAxisAngle(X,-y)).normalize()
  if(!ui.full&&direction.set(0,0,1).applyQuaternion(cur.q).y<.28){
   cur.q.copy(previousQ);drift.set(0,0,0)
   ui.defer(null)
  }
 }
 function translate(x,y){pan.add(tmp.set(-x,y,0).multiplyScalar(framing()/innerHeight).applyQuaternion(cur.q))}
 function hideTip(){picking=null;$('tip').hidden=true;if(!chosen)model.highlight('')}
 function hover(e){
  if(!e||S.minimal||chosen||S.ring)return
  const hit=model.pick(e.clientX,e.clientY)
  if(!hit?.cat)return hideTip()
  const cat=hit.cat
  if(picking!==cat){
   model.highlight(cat);picking=cat
   $('tip').textContent=parts[cat][0]+'  ·  '+parts[cat][1];$('tip').hidden=false
  }
  const tip=$('tip');tip.style.top=Math.min(innerHeight-48,e.clientY+21)+'px'
  tip.style.left=Math.max(6,Math.min(innerWidth-tip.offsetWidth-8,e.clientX+14))+'px'
 }
 let pickedObject
 function select(cat,obj=null){
  if(!parts[cat])return unselect()
  unselect();run(0);disableSpin();S.ring=false
  chosen=cat;pickedObject=obj;model.highlight(cat)
  const [en,zh,txt]=parts[cat]
  $('ordinal').textContent=pad(Object.keys(parts).indexOf(cat)+1)
  $('partName').textContent=en;$('zh').textContent=zh;$('desc').textContent=txt
  $('card').hidden=false;$('isolate').textContent='单独查看'
  present()
 }
 function isolate(){
  if(!ui.full){const part=chosen;return ui.defer(()=>{if(part===chosen)isolate()})}
  if(saved)return unselect()
  const isJewel=chosen==='jewel'
  const one=isJewel?(pickedObject||model.selectables.find(o=>o.userData.watch.cat==='jewel')||model.root.getObjectByProperty('name','none')):null
  const box=new T.Box3(),b=new T.Box3(),mat=new T.Matrix4(),inv=model.rig.matrixWorld.clone().invert()
  let single=one
  model.root.traverse(o=>{
   if(!o.isMesh||o.userData.batched||o.userData.watch.cat!==chosen)return
   if(isJewel&&!single)single=o
   if(single&&o!==single)return
   if(!o.geometry.boundingBox)o.geometry.computeBoundingBox()
   if(o.isInstancedMesh){o.computeBoundingBox();b.copy(o.boundingBox)}
   else b.copy(o.geometry.boundingBox)
   box.union(b.applyMatrix4(mat.multiplyMatrices(inv,o.matrixWorld)))
  })
  if(box.isEmpty())return
  saved=snapshot(cur);saved.h*=zoom;saved.center.add(pan)
  model.isolate(chosen,single);model.highlight('')
  const s=box.getSize(new V()),h=Math.max(s.x,s.y,s.z,.8)*1.45
  let id=({crown:7,valve:16,strap:13,back:3,case:21})[chosen]||(['dial','hands','sapphire','bezel'].includes(chosen)?1:22)
  const t=base(id);t.h=h;t.d=Math.max(56,h*3.9)
  box.getCenter(t.center);adjust(t,730,true);$('isolate').textContent='返回原视图';present()
 }
 function popup(which){
  const el=$('pop'),was=!el.hidden&&el.dataset.list===which
  unselect();if(was)return
  el.dataset.list=which;el.innerHTML='';el.classList.toggle('left',which==='views')
  $(which).setAttribute('aria-expanded','true')
  const list=which==='views'?shots:Object.entries(parts).map(([k,[e,z]])=>[k,e,z])
  list.forEach(([key,en,zh],i)=>{
   const b=document.createElement('button')
   b.innerHTML='<b>'+pad(i+1)+'</b>'+en+'<small>'+zh+'</small>'
   b.classList.toggle('selected',key===S.id)
   b.onclick=()=>which==='views'?go(key):select(key)
   el.append(b)
  })
  el.hidden=false;el.scrollTop=0
 }
 function minimal(yes){
  S.minimal=yes;body.classList.toggle('minimal',yes);$('restore').hidden=!yes
  hideTip();closePop();if(yes){$('card').hidden=true;model.highlight('')}else if(chosen)$('card').hidden=false
 }
 function night(){
  S.night=1-S.night;sun={t:performance.now(),from:dark,to:S.night}
  setIcon('night',S.night?'sun':'moon',S.night?'影棚光':'夜光');pressed('night',!!S.night)
 }
 const resize=()=>{
  const max=Math.sqrt(5100000/(innerWidth*innerHeight))
  const dpr=Math.min(devicePixelRatio||1,mobile?2.45:2,max)*scale
  renderer.setSize(Math.floor(innerWidth*dpr),Math.floor(innerHeight*dpr),false)
 }
 window.addEventListener('resize',resize)
 resize()
 const fs=()=>document.fullscreenElement||document.webkitFullscreenElement
 const updateFS=()=>{setIcon('full',fs()?'shrink':'expand',fs()?'退出全屏':'全屏');resize()}
 async function fullscreen(){
  try{
   if(fs())await (document.exitFullscreen||document.webkitExitFullscreen).call(document)
   else {
    const el=document.documentElement,fn=el.requestFullscreen||el.webkitRequestFullscreen
    if(!fn){minimal(true);return}
    await fn.call(el)
   }
  }catch{minimal(true)}
 }
 document.addEventListener('fullscreenchange',updateFS);document.addEventListener('webkitfullscreenchange',updateFS)
 const bind=(k,fn)=>$(k).onclick=fn
 bind('night',night);bind('reset',reset);bind('full',fullscreen)
 for(const k of ['help','credit'])bind(k,()=>{closePop();$('guide').showModal()})
 bind('close',()=>$('guide').close())
 $('guide').addEventListener('click',e=>{if(e.target===$('guide')&&e.clientX<$('guide').getBoundingClientRect().left)$('guide').close()})
 bind('views',()=>popup('views'));bind('parts',()=>popup('parts'));bind('dismiss',()=>unselect());bind('isolate',isolate)
 bind('prev',()=>move(-1));bind('next',()=>move(1))
 bind('clean',()=>minimal(true));bind('restore',()=>minimal(false))
 bind('plus',()=>zoomBy(.78));bind('minus',()=>zoomBy(1/.78))
 bind('spin',()=>{S.auto=!S.auto;pressed('spin',S.auto)})
 for(const b of all('#modes button'))b.onclick=()=>go(({show:1,movement:8,explode:11,macro:5})[b.dataset.mode])
 for(const b of all('#macrobar button'))b.onclick=()=>go(+b.dataset.id,'macro')
 bind('tick',()=>{S.run=!S.run;setIcon('tick',S.run?'pause':'play',S.run?'暂停机械演示':'播放机械演示')})
 bind('slow',()=>{S.slow=!S.slow;$('slow').textContent=S.slow?'0.25×':'1×'})
 bind('flip',()=>{const t=snapshot(cur);t.q.multiply(new Q().setFromAxisAngle(up,Math.PI));t.h*=zoom;adjust(t,960)})
 bind('unpack',()=>{
  if([9,28,18,22].includes(S.id))go(8)
  S.drawer=!S.drawer
  if(S.drawer){S.id=27;const t=explodedView(S.p);adjust(t,700)}
  else{run(0);if(S.p)travel={start:performance.now(),from:S.p,to:0,duration:720,leaving:true};S.id=8;adjust(base(8),700)}
  present()
 })
 bind('play',()=>run(S.play?0:S.p>=1?-1:1))
 bind('reverse',()=>run(S.play<0?0:-1))
 bind('assemble',()=>{run(0);travel={start:performance.now(),from:S.p,to:0,duration:780}})
 $('progress').oninput=e=>{run(0);setProgress(+e.target.value/1000)}
 const turn=n=>{$('angle').textContent=model.turn(n)*3+'°'}
 bind('ring',()=>{
  const open=!S.ring
  if(open){unselect();go(2);disableSpin();turn(0)}
  S.ring=open;present()
 })
 bind('clickRing',()=>turn(1));bind('align',()=>{model.home();turn(0)})
 bind('endRing',()=>{S.ring=false;present()})

 const points=new Map()
 let drag=null,lastTap=null,tapTimer,hoverEvent=null
 const coords=e=>new T.Vector2(e.clientX,e.clientY)
 function pinch(){const [a,b]=points.values();return {dist:a.distanceTo(b),mid:a.clone().lerp(b,.5)}}
 const theta=e=>Math.atan2(innerHeight*(.5-params.shift)-e.clientY,e.clientX-innerWidth/2)
 c.oncontextmenu=e=>e.preventDefault()
 c.onwheel=e=>{e.preventDefault();zoomBy(Math.exp(clamp(e.deltaY*(e.ctrlKey?.012:.00115),-.32,.32)));hideTip()}
 c.onpointerdown=e=>{
  c.setPointerCapture(e.pointerId);closePop();hideTip();hoverEvent=null
  if(points.size===0){
   const b=S.ring&&model.pick(e.clientX,e.clientY)?.cat==='bezel'
   drag={start:coords(e),moved:false,pan:e.shiftKey||e.button!==0,ring:b,a:theta(e),delta:0,t:performance.now()}
  }
  points.set(e.pointerId,coords(e))
  if(points.size===2){drag.pinch=pinch();drag.moved=true}
 }
 c.onpointermove=e=>{
  if(!points.has(e.pointerId)){if(e.pointerType==='mouse')hoverEvent=e;return}
  const v=coords(e),d=v.clone().sub(points.get(e.pointerId));points.set(e.pointerId,v)
  if(!drag.moved&&v.distanceTo(drag.start)<4)return
  drag.moved=true
  if(points.size===2){
   const p=pinch(),a=drag.pinch
   if(a&&p.dist>2){zoomBy(a.dist/p.dist);translate(p.mid.x-a.mid.x,p.mid.y-a.mid.y)}
   drag.pinch=p;return
  }
  if(drag.pinch)return
  if(drag.ring){
   let a=theta(e),da=a-drag.a;drag.a=a
   drag.delta=Math.max(0,drag.delta+Math.atan2(Math.sin(da),Math.cos(da)))
   const n=Math.floor(drag.delta/(Math.PI/60))
   if(n){turn(n);drag.delta-=n*Math.PI/60}
  }else if(drag.pan){translate(d.x,d.y)}
  else if(!S.ring){
   const k=3.7/Math.min(innerWidth,innerHeight),now=performance.now(),dur=Math.max(12,now-drag.t)
   stop();rotate(d.x*k,d.y*k);drift.set(d.x*k,d.y*k,0).multiplyScalar(580/dur).clampLength(0,2.45);drag.t=now
  }
 }
 c.onpointerleave=()=>{hoverEvent=null;hideTip()}
 c.onpointercancel=e=>{points.delete(e.pointerId);drag=null;points.clear()}
 c.onpointerup=e=>{
  if(!points.has(e.pointerId))return
  points.delete(e.pointerId)
  if(points.size)return
  const tap=!drag.moved
  if(performance.now()-drag.t>95)drift.set(0,0,0)
  if(!tap)return
  if(S.minimal)return minimal(false)
  if(S.ring){if(drag.ring)turn(1);return}
  const now=performance.now(),pt=coords(e),hit=model.pick(e.clientX,e.clientY,true)
  if(lastTap&&now-lastTap.t<350&&lastTap.p.distanceTo(pt)<30){
   clearTimeout(tapTimer);lastTap=null
   if(hit){
    const t=snapshot(cur);t.center.copy(hit.point);t.h*=zoom*.42;adjust(t,615)
    if(!saved)run(0)
   }else reset()
   return
  }
  lastTap={t:now,p:pt}
  clearTimeout(tapTimer);tapTimer=setTimeout(()=>{if(!saved)select(hit?.cat,hit?.object)},288)
 }
 document.addEventListener('keydown',e=>{
  if($('guide').open||e.metaKey||e.ctrlKey||e.altKey||e.target=== $('progress')&&e.key.includes('Arrow'))return
  const actions={arrowleft:()=>move(-1),arrowright:()=>move(1),n:night,h:()=>minimal(!S.minimal),r:reset,'?':()=>$('guide').showModal(),escape:()=>{if(S.minimal)minimal(false);else if(S.ring){S.ring=false;present()}else unselect()}}
  actions[e.key.toLowerCase()]?.()
 })
 all('button[aria-label]').forEach(b=>{
  b.onmouseenter=()=>{b.title=b.getAttribute('aria-label')}
 })
 let slowFrames=0,quickFrames=0
 function frame(now){
  if(ui.lost||document.hidden)return
  const raw=(now-lastFrame)*.001,dt=lastFrame?Math.min(.07,Math.max(0,raw)):0
  lastFrame=now
  if(S.run)film+=Math.max(0,raw<1?raw:0)*(S.slow?.25:1)
  if(raw>.041&&raw<.18){slowFrames++;quickFrames=0}
  else if(raw<.023){quickFrames++;slowFrames=Math.max(0,slowFrames-1)}
  if(slowFrames>28&&scale>.74){scale*=.85;slowFrames=0;resize()}
  if(quickFrames>300&&scale<1){scale=Math.min(1,scale/.85);quickFrames=0;resize()}
  if(sun){
   const f=clamp((now-sun.t)/1500,0,1)
   dark=mix(sun.from,sun.to,ease(f))
   $('ambient').style.opacity=1-dark*.979
   if(f===1)sun=null
  }
  if(travel){
   const k=clamp((now-travel.start)/travel.duration,0,1)
   setProgress(mix(travel.from,travel.to,ease(k)),!travel.leaving)
   if(k===1)run(0)
  }else if(S.play){
   setProgress(S.p+S.play*dt/(S.cut?5:8));if(S.p===0||S.p===1)run(0)
  }
  if(tween){
   const {t,from,duration,start}=tween,ratio=clamp((now-start)/duration,0,1),v=ease(ratio)
   cur.q.slerpQuaternions(from.q,t.q,v)
   cur.h=mix(from.h,t.h,v);cur.d=mix(from.d,t.d,v)
   cur.center.lerpVectors(from.center,t.center,v)
   if(ratio===1)tween=null
  }else if(!points.size){
   if(S.auto)rotate(dt*.25,0)
   if(drift.lengthSq()>.00001){rotate(dt*drift.x,dt*drift.y);drift.multiplyScalar(Math.exp(-6.3*dt))}
  }
  const time=new Date(),clock=[time.getHours(),time.getMinutes(),time.getSeconds()].map(pad).join(':')
  if(clock!==lastClock){lastClock=clock;document.querySelector('time').textContent=clock}
  if(hoverEvent&&now-lastHover>55){hover(hoverEvent);hoverEvent=null;lastHover=now}
  const shift=S.minimal?0:((innerHeight<=570&&ai()>1)?(S.drawer?.094:S.mode==='show'?.035:.088):S.drawer?.092:S.mode!=='show'||S.ring?.068:.036)
  Object.assign(params,{id:S.id,cut:S.cut,progress:S.p,tm:film,dt,night:dark,distance:cur.d,height:framing(),shift:mix(params.shift??shift,shift,Math.min(1,dt*8))})
  params.rotation.copy(cur.q);params.center.copy(cur.center).add(pan)
  params.fit=!saved&&S.p>.02&&!pan.lengthSq()&&!tween&&(S.mode==='explode'||S.drawer)?zoom:0
  model.pose(params)
  if(!lastDraw){body.classList.remove('waiting');performance.mark('watch-interactive')}
  lastDraw=now;raf=requestAnimationFrame(frame)
 }
 // Paint on the foreground event itself. Safari and backgrounded Chrome may defer the first RAF.
 let wakeTimer
 function resume(){
  cancelAnimationFrame(raf);clearTimeout(wakeTimer);lastFrame=0
  if(document.hidden)return
  frame(performance.now())
  wakeTimer=setTimeout(()=>{
   const now=performance.now()
   if(!document.hidden&&now-lastDraw>64){cancelAnimationFrame(raf);frame(now)}
  },95)
 }
 document.addEventListener('visibilitychange',resume)
 document.addEventListener('resume',resume)
 window.addEventListener('focus',resume)
 window.addEventListener('pageshow',resume)
 window.addEventListener('pagehide',e=>{cancelAnimationFrame(raf);clearTimeout(wakeTimer);if(!e.persisted)model.release()})
 present()
 if(location.hostname==='127.0.0.1'||location.hostname==='localhost')
  window.lab={model,go,select,S,params,info:model.info,inspect:()=>({height:framing(),center:params.center.toArray(),q:cur.q.toArray(),zoom,scale,film})}
 frame(performance.now())
 return {
  complete:model.complete,
  stop(){cancelAnimationFrame(raf);clearTimeout(wakeTimer)},
  restore(){model.restore();resize();resume()}
 }
}
