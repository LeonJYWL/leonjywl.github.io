import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {poses,defaults,build} from './house.js';
import {interfaceFor} from './ui.js';

const $=q=>document.querySelector(q);
const local=new URLSearchParams(location.search);
const reduced=matchMedia('(prefers-reduced-motion:reduce)');
function progress(t,fraction=1,bytes=0){
  $('#loading label').textContent=t;
  if(fraction==null) $('progress').removeAttribute('value');
  else $('progress').value=fraction;
  $('#loading output').textContent=bytes?(fraction==null?(bytes/1e6).toFixed(1)+' MB':Math.floor(100*fraction)+'%'):'';
}
const from=([x,y,z])=>new T.Vector3(x,z,-y);

export async function start(){
  const canvas=$('#view');
  if(!canvas.getContext('webgl2',{antialias:true,powerPreference:'high-performance'}))throw Error('请启用 WebGL 2 和浏览器硬件加速');
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  renderer.info.autoReset=false;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(34,1,.048,3900);
  const controls=new OrbitControls(camera,canvas);
  controls.maxPolarAngle=Math.PI*.49;
  controls.minDistance=.42;
  controls.maxDistance=85;
  controls.zoomSpeed=.82;
  controls.enableDamping=false;
  controls.enabled=false;
  const initial=Object.hasOwn(poses,local.get('view'))?local.get('view'):'main';
  const state={...defaults},values={...defaults},jobs=new Map();
  const app={view:initial,navigate,toggle,zoom,reset,state};
  let lens,ui,queued=false,frames=0,transition;
  function place(view){
    app.view=view;
    // Let the long frontage run up a portrait display instead of losing
    // half the screen to the tower below the apartment.
    const portrait=canvas.clientWidth/canvas.clientHeight<.71;
    let [eye,focus,mm]=poses[view];
    if(view==='main' && portrait)[eye,focus,mm]=[[-22,0,42],[0,0,0],44];
    // Stay inside the closed fabric even when users switch rooms mid-animation.
    // The comparison capture retains the original open-curtain camera.
    if(view==='work' && !local.has('clean'))[eye,focus,mm]=[[1.11,-7.41,2.04],[0,-5.5,.81],20.9];
    if(view==='reading' && !local.has('clean'))eye=[-4.67,-7.39,1.73];
    camera.position.copy(from(eye));controls.target.copy(from(focus));
    lens=mm;fit();controls.update();
    ui?.refresh();
  }
  function fit(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    camera.aspect=w/h;
    const phone=w<820||matchMedia('(pointer:coarse)').matches;
    const dpr=Math.min(devicePixelRatio,phone?1.35:1.75,Math.sqrt((phone?1450000:3550000)/(w*h)));
    if(canvas.width!==Math.floor(w*dpr)||canvas.height!==Math.floor(h*dpr))renderer.setDrawingBufferSize(w,h,dpr);
    const minimum={main:.33,rear:.33,work:.735,tea:.82,kitchen:.80}[app.view]??.91;
    const ratio=app.view==='main'&&w/h<.71 ? w/h*1.69 : Math.min(Math.max(camera.aspect,minimum),1.5);
    camera.fov=T.MathUtils.radToDeg(2*Math.atan(18/(lens*ratio)));
    if(!local.has('clean')&&['kitchen','work','reading','tea','niche','bath'].includes(app.view)){
      camera.setViewOffset(w,h,0,h*(w/h<.8 ? .05 : .035),w,h);
    }else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  place(initial);
  const house=await build(renderer,scene,camera,controls,progress);
  function draw(){
    house.update();
    renderer.info.reset();
    renderer.render(scene,camera);
    frames++;
  }
  function enqueue(){
    if(queued)return;
    queued=true;
    requestAnimationFrame(now=>{
      for(const [key,job] of jobs){
        const t=T.MathUtils.clamp((now-job.start)/job.ms,0,1);
        const v=T.MathUtils.lerp(job.from,job.to,t*t*(3-2*t));
        values[key]=v;house.apply(key,v);
        if(t>=1)jobs.delete(key);
      }
      draw();queued=false;
      if(jobs.size)enqueue();
    });
  }
  function toggle(key){
    const to=Number(state[key]=!state[key]);
    const ms=reduced.matches||['tvOn','pcOn','city'].includes(key)?0:key.endsWith('Curtain')?940:key.endsWith('Door')?675:235;
    const v=+values[key];
    jobs.delete(key);
    if(!ms||to===v){values[key]=to;house.apply(key,to)}
    else jobs.set(key,{from:v,to,start:performance.now(),ms:Math.max(85,ms*Math.abs(v-to))});
    enqueue();
  }
  function navigate(view){
    if(!Object.hasOwn(poses,view))return;
    clearTimeout(transition);
    const curtain=$('#fade');
    controls.enabled=false;
    curtain.style.opacity=1;
    transition=setTimeout(()=>{
      place(view);draw();
      controls.enabled=true;curtain.style.opacity=0;
    },reduced.matches?0:178);
  }
  function zoom(scale){
    const v=camera.position.clone().sub(controls.target);
    camera.position.copy(controls.target).addScaledVector(v,scale);
    controls.update();
  }
  function reset(){
    jobs.clear();
    for(const key in defaults){values[key]=state[key]=defaults[key];house.apply(key,+defaults[key])}
    navigate('main');
  }
  progress('正在绘制首帧');
  fit();draw();
  performance.mark('firstDraw');
  // All geometry in the single tea shadow cone is stationary.
  renderer.shadowMap.autoUpdate=false;
  controls.enabled=true;
  controls.addEventListener('change',enqueue);
  let portrait=camera.aspect<.71;
  window.addEventListener('resize',()=>{
    if(portrait!==(canvas.clientWidth/canvas.clientHeight<.71)&&app.view==='main')place('main');
    else fit();
    portrait=camera.aspect<.71;
    enqueue();
  });
  ui=interfaceFor(app);
  enablePicking(canvas,camera,house.targets,ui);
  canvas.addEventListener('webglcontextlost',()=>{
    $('#loading').hidden=false;
    progress('图形连接已中断，请重新加载');
    $('#loading button').hidden=false;
  });
  if(local.has('stats'))window.audit={...app,...house,get view(){return app.view},controls,scene,renderer,camera,draw,place,frames:()=>frames};
  await new Promise(requestAnimationFrame);
  $('#loading').hidden=true;
  $('#ui').hidden=local.has('clean');
  document.body.dataset.ready='true';
  performance.mark('ready');
}

function enablePicking(canvas,camera,targets,ui){
  const ray=new T.Raycaster(),pt=new T.Vector2(),pointers=new Set();
  function hit(x,y){
    pt.set(x/canvas.clientWidth*2-1,1-y/canvas.clientHeight*2);
    ray.setFromCamera(pt,camera);
    return ray.intersectObjects(targets,false)[0]?.object.userData.action;
  }
  let tap,hover;
  canvas.addEventListener('pointerdown',e=>{
    pointers.add(e.pointerId);
    tap=!ui.expanded()&&pointers.size===1&&e.button===0?e:null;
    ui.close();
  });
  canvas.addEventListener('pointermove',e=>{
    if(tap&&Math.hypot(e.clientX-tap.clientX,e.clientY-tap.clientY)>5)tap=null;
    if(!pointers.size&&e.pointerType==='mouse'&&!hover){
      hover=requestAnimationFrame(()=>{
        hover=0;
        canvas.style.cursor=hit(e.clientX,e.clientY)?'pointer':'';
      });
    }
  });
  canvas.addEventListener('pointercancel',e=>{pointers.delete(e.pointerId);tap=null});
  canvas.addEventListener('pointerup',e=>{
    pointers.delete(e.pointerId);
    if(tap&&tap.pointerId===e.pointerId&&e.timeStamp-tap.timeStamp<600&&Math.hypot(e.clientX-tap.clientX,e.clientY-tap.clientY)<6){
      const id=hit(e.clientX,e.clientY);
      if(id)ui.toggle(id);
    }
    tap=null;
  });
}
