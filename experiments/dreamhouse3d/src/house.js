import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { setupTeaNight } from './scene/tea-night.js';
import { setupInterior } from './scene/interior.js';
import { setupLivingWork, poses as salon } from './scene/living-work.js';
import { setupKitchen, cameras as kitchen } from './scene/kitchen.js';
import { setupBedroom, cameras as suite } from './scene/bedroom.js';
import { setupBathLoungeEntry, cameras as rear } from './scene/bath-lounge-entry.js';
import { setupSoft, poses as soft } from './scene/soft-furnishing.js';
import { setupReading, angles } from './scene/extra-credit.js';
import { setupNight, views as city } from './scene/night-city.js';

const convert = ([x,y,z]) => [x,z,y];
export const poses = {
  main:[[0,-30,30],[0,30*Math.tan(.78625357151)-30,0],45],
  bedEntry:[[5.9,-1.66,1.52],[6.89,1.44,1.04],29],
  bathEntry:[[9.825,3.58,1.52],[7.85,2.5,1.07],22],
  tea:[[-4.27,-4.15,2.36],[-8.37,.11,1.08],23.6],
  ...salon,...kitchen,...suite,...rear,...soft,...angles,
  ...Object.fromEntries(Object.entries(city).map(([key,[p,t,l]])=>[key,[convert(p),convert(t),l]]))
};
export const rooms = [
  ['main','全屋鸟瞰','rear','背面鸟瞰'], ['tea','茶室','shelf','弧形书架'],
  ['living','客厅','tv','电视墙'], ['work','三屏工作区','deskCity','窗外夜景'],
  ['reading','窗边阅读区','panorama','全景落地窗'], ['kitchen','厨房','island','岛台'],
  ['bedroom','主卧','suiteDrape','窗景'], ['bath','卫生间','washMirror','镜前'],
  ['niche','弧形会客龛'], ['landing','私人电梯及玄关','gallery','走廊端景']
];
export const panels = {
  lights: ['分区灯光',...rooms.slice(1).map(([id,name])=>[id,name])],
  drapes: ['窗帘',['publicCurtain','公共区窗帘'],['privateCurtain','主卧双层窗帘']],
  doors: ['房门',['frontDoor','入户门'],['bedDoor','主卧门'],['bathDoor','卫生间门']],
  displays: ['屏幕',['tvOn','客厅电视'],['pcOn','三屏电脑']]
};
export const defaults = Object.fromEntries([...Object.values(panels).flatMap(([, ...rows])=>rows.map(([k])=>[k,true])),['city',true]]);

async function fetchResources(progress) {
  const names=['house-v4.0-final.glb','district.glb','shelter.bin','contact.deflate','salon.jpg','suite.jpg','wash-reflection-32.jpg'];
  const sizes=[], sum=a=>a.reduce((s,v)=>s+v,0);
  let downloaded=0;
  const fetchFile=async file=>{
    const url=new URL('../assets/'+file,import.meta.url);
    let res;
    for(let attempt=0;attempt<3;attempt++){
      try{
        res=await fetch(url);
        if(res.status<500||attempt===2)break;
      }catch{
        if(attempt===2)throw Error('无法获取 '+file+'，请检查网络');
      }
      await new Promise(resolve=>setTimeout(resolve,300*(attempt+1)));
    }
    if(!res.ok) throw Error(file+' · HTTP '+res.status);
    sizes.push(res.headers.has('content-encoding')?0:Number(res.headers.get('content-length')));
    if(!res.body) return res.arrayBuffer();
    const reader=res.body.getReader(), parts=[];
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      parts.push(value);
      downloaded+=value.byteLength;
      const total=sizes.length===names.length && sizes.every(Boolean) ? sum(sizes):0;
      progress('正在加载住宅与城市', total?Math.min(1,downloaded/total):null,downloaded);
    }
    return new Blob(parts).arrayBuffer();
  };
  // Limit simultaneous large requests on small local HTTP/1 servers.
  const results=[];
  async function worker(index){
    for(let i=index;i<names.length;i+=4)results[i]=await fetchFile(names[i]);
  }
  await Promise.all([0,1,2,3].map(worker));
  const [house,city,volume,contact,...images]=results;
  progress('正在解析模型与纹理',1,downloaded);
  performance.mark('received');
  const gltf=new GLTFLoader(), jpeg=new T.TextureLoader();
  async function decode(data){
    const url=URL.createObjectURL(new Blob([data],{type:'image/jpeg'}));
    try{return await jpeg.loadAsync(url)}finally{URL.revokeObjectURL(url)}
  }
  async function expand(buffer){
    if(!('DecompressionStream' in window))return new Uint8Array(1200*1120);
    const stream=new Blob([buffer]).stream().pipeThrough(new DecompressionStream('deflate'));
    const mask=new Uint8Array(await new Response(stream).arrayBuffer());
    if(mask.length!==1200*1120)throw Error('接触遮蔽图尺寸不匹配');
    return mask;
  }
  const [home,district,atlas,...textures]=await Promise.all([gltf.parseAsync(house,''),gltf.parseAsync(city,''),expand(contact),...images.map(decode)]);
  performance.mark('parsed');
  return [home.scene,district.scene,new Uint8Array(volume),atlas,...textures];
}

const lamps = [
  [/^(Library_|ArcLamp_)/,'tea'], [/^SalonLamp_/,'living'], [/^Task_/,'work'],
  [/^KitchenLight_/,'kitchen'], [/^(Silk_|Sconce_)/,'bedroom'], [/^WashLight_/,'bath'],
  [/^Halo_/,'niche'], [/^(GalleryLight_|Landing_.*inset)/,'landing'], [/^Lantern_/,'reading']
];
function isolateEmitters(model) {
  const copies=new Map();
  model.traverse(o=>{
    const mat=o.material;
    if(!mat?.emissive || !mat.emissive.getHex())return;
    const key=lamps.find(([re])=>re.test(o.name))?.[1];
    if(!key)return;
    const id=mat.uuid+key;
    if(!copies.has(id)){
      const copy=mat.clone();
      copy.userData.zone=key;
      copies.set(id,copy);
    }
    o.material=copies.get(id);
  });
}

export async function build(renderer,scene,camera,controls,progress) {
  const [model,district,volume,atlas,publicMap,suiteMap,mirrorMap]=await fetchResources(progress);
  scene.add(model);
  const bounce={value:new Float32Array(9).fill(1)};
  const levels={value:new T.Vector3(1,1,1)};
  isolateEmitters(model);
  const lights=[];
  function install(zones,fn) {
    const offset=scene.children.length;
    fn();
    const added=scene.children.slice(offset).filter(o=>o.isLight&&!o.isHemisphereLight);
    if(added.length!==zones.length)throw Error('灯组不匹配 · '+zones[0]);
    added.forEach((light,i)=>{light.userData.zone=zones[i];lights.push(light)});
  }
  install(['tea','tea','tea'],()=>setupTeaNight(renderer,scene,model,camera,controls,true));
  setupInterior(model,atlas);
  install(['living','work','living','work'],()=>setupLivingWork(scene,model));
  install(Array(3).fill('kitchen'),()=>setupKitchen(scene,model));
  install(Array(4).fill('bedroom'),()=>setupBedroom(scene,model));
  install(['bath','bath','niche','niche','landing','landing','landing'],()=>setupBathLoungeEntry(scene,model,mirrorMap,levels));
  setupSoft(model);
  install(['reading'],()=>setupReading(scene,model,volume,bounce));
  progress('正在预编译夜景与镜面');
  await new Promise(requestAnimationFrame);
  const {update}=await setupNight(renderer,scene,model,camera,district,publicMap,suiteMap,levels);
  performance.mark('compiled');
  const setters=Object.fromEntries(Object.keys(defaults).map(k=>[k,[]]));
  const add=(id,apply)=>setters[id].push(apply);
  // 3 x 3 matrix of local ambient returns, in the same order as the navigation.
  rooms.slice(1).forEach(([key],i)=>add(key,t=>bounce.value[i]=.18+.82*t));
  for(const light of lights){
    if(light.isSpotLight&&light.userData.zone!=='bath')light.intensity*=1.055;
    const base=light.intensity;
    add(light.userData.zone,t=>light.intensity=base*t);
  }
  const emitters=new Set(),targets=[],doors={},folds=[],screens=[];
  const night=scene.background,plain=new T.Color(0x171a20);
  add('city',t=>{district.visible=!!t;scene.background=t?night:plain});
  add('living',t=>levels.value.x=.18+.82*t);
  add('bedroom',t=>levels.value.y=.18+.82*t);
  add('bath',t=>levels.value.z=.18+.82*t);
  const dark=new T.MeshStandardMaterial({color:0x0d1014,metalness:.24,roughness:.257,fog:false});
  const bind=(obj,key)=>obj.traverse(m=>{if(m.isMesh)m.userData.action=key});
  model.traverseVisible(o=>{
    const n=o.name;
    if(n==='ResidenceDoor_Hinge'||/^(Bath|Suite).*hinged_leaf/.test(n)){
      const [key,end]=n[0]==='R'?['frontDoor',0]:n[0]==='B'?['bathDoor',-Math.PI/2]:['bedDoor',Math.PI/2];
      bind(o,key);
      const start=o.rotation.y;
      doors[key]=o;
      add(key,t=>o.rotation.y=T.MathUtils.lerp(end,start,t));
    }
    if(!o.isMesh)return;
    const m=o.material;
    if(n.startsWith('Curtain_')){
      const key=n.startsWith('Curtain_Salon')?'publicCurtain':'privateCurtain';
      if(!o.morphTargetInfluences?.length)throw Error('窗帘形态缺失 · '+n);
      bind(o,key);folds.push(o);
      add(key,t=>o.morphTargetInfluences[0]=1-t);
    }
    if(/^(Screen(Left|Right|Centre)|MediaScreen)$/.test(n)){
      const key=n==='MediaScreen'?'tvOn':'pcOn';
      bind(o,key);screens.push(o);
      add(key,t=>o.material=t?m:dark);
    }
    const zone=m.userData.zone;
    if(zone&&!emitters.has(m)){
      emitters.add(m);
      const strength=m.emissiveIntensity;
      const tint=m.color.clone();
      add(zone,t=>{
        m.emissiveIntensity=strength*t;
        if(!/veneer/.test(m.name))m.color.copy(tint).multiplyScalar(.34+.66*t);
      });
    }
    if(n==='Lantern_Paper'){
      const tint=m.color.clone(),unlit=new T.Color(0x655544);
      add('reading',t=>m.color.lerpColors(unlit,tint,t));
    }
    if(zone&&!n.startsWith('Library_'))o.userData.action=zone;
    const fixture=lamps.slice(1).find(([re])=>re.test(n));
    if(fixture)o.userData.action=fixture[1];
    if(!m.transparent||n.startsWith('Curtain_'))targets.push(o);
  });
  if(Object.keys(doors).length!==3||folds.length!==6||screens.length!==4)throw Error('交互对象校验失败');
  const apply=(key,t)=>setters[key].forEach(set=>set(t));
  return {update,model,district,lights,doors,folds,screens,emitters,targets,apply};
}
