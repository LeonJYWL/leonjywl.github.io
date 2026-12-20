/** Pure kinematics and a small adapter for the Y-up GLB. No renderer, page or dependencies. */
const TAU=2*Math.PI;
const mod=(n,p)=>((n%p)+p)%p;
const saturate=n=>Math.min(1,Math.max(0,n));
export function secondsToday(date=new Date()) {
  return 3600*date.getHours()+60*date.getMinutes()+date.getSeconds()+date.getMilliseconds()/1000;
}
export function handAngles(t=secondsToday()) {
  // Avoid perturbing fractional tick boundaries by adding an entire period.
  const period=p=>t>=0?t%p:mod(t,p);
  return {
    BB_HOUR:-TAU*period(43200)/43200,
    BB_MINUTE:-TAU*period(3600)/3600,
    BB_SECONDS:-TAU*Math.floor(period(60)*7+1e-10)/420
  };
}
export function regulator(t) {
  const q=Math.sin(7*Math.PI*(t%2));
  return {angle:4.22*q, fork:.081*Math.atan(9*q), expand:Math.max(0,-q),
          contract:Math.max(0,q), escape:mod(Math.floor(t*7),16)*Math.PI/8};
}
/** Damped pendulum. Gravity is a unit vector in the rotor PARENT's local GLB basis.
 * Motion is illustrative. Decay, mass distribution and friction are not measured. */
export function advanceRotor(state,dt,[gx,gy,gz],impulse=0,{gravity=93,drag=2.1}={}) {
  let {angle=0,velocity=0}=state;
  velocity+=impulse;
  const time=Math.max(0,Math.min(.25,dt)),n=Math.max(1,Math.ceil(time*240)),h=time/n;
  for(let i=0;i<n;i++){
    velocity+=h*gravity*(gx*Math.cos(angle)-gz*Math.sin(angle));
    velocity*=Math.exp(-drag*h);
    angle+=h*velocity;
  }
  return {angle,velocity};
}
/** Pass a loaded Object3D, component-map.json and optionally an Assembly action.
 * Prepare the action with mixer.clipAction(clip).setLoop(THREE.LoopOnce,1).
 * Omit the action to use direct path sampling without an AnimationMixer. */
export function bindWatch(root,map,action=null){
  const get=name=>{
    const n=root.getObjectByName(name);
    if (!n) throw new Error('Missing node '+name);
    return n;
  };
  const axes=Object.fromEntries(Object.keys(map.controls).map(k=>[k,get(k)]));
  const rates=map.parts.filter(p=>'rps' in p).map(p=>[get(p.name),p.rps]);
  const paths=action?[]:map.parts.filter(p=>p.travelGLTFmm).map(p=>[get(p.name),p]);
  const lume=new Set();
  root.traverse(o=>{
    if(!o.material)return;
    for(const m of [o.material].flat()) if(map.lumeLinearRGB[m.name])lume.add(m);
  });
  const set=(k,v)=>{axes[k].rotation.y=v;};
  const weights=axes.BB_HAIRSPRING.morphTargetInfluences;
  if(!weights||weights.length!==2)throw new Error('Expected separate Expand and Contract targets');
  let state={angle:0,velocity:0},clicks=0;
  if(action){action.clampWhenFinished=true;action.play();action.paused=true;}
  return {
    time(t=secondsToday()){for(const [k,v] of Object.entries(handAngles(t)))set(k,v);},
    mechanism(t){
      const r=regulator(t);
      set('BB_BALANCE',r.angle);set('BB_FORK',r.fork);set('BB_ESCAPE',r.escape);
      weights[0]=r.expand;weights[1]=r.contract;
      for(const [o,v] of rates)o.rotation.y=TAU*((v*Math.floor(7*t)/7)%1);
    },
    rotor(dt,g,impulse=0,parameters){
      state=advanceRotor(state,dt,g,impulse,parameters);
      set('BB_ROTOR',state.angle);return {...state};
    },
    index(forward=1){
      clicks+=Math.max(0,Math.trunc(forward));
      set('BB_BEZEL',clicks*TAU/120);return clicks%120;
    },
    night(fraction){
      for(const m of lume){
        m.emissive.setRGB(...map.lumeLinearRGB[m.name]);
        m.emissiveIntensity=saturate(fraction)*(['LUME_HOUR','LUME_INDEX'].includes(m.name)?.784:.916);
      }
      return lume.size;
    },
    disassemble(fraction){
      const t=5*saturate(fraction);
      if(action){
        action.enabled=true;action.paused=true;action.time=t;
        action.getMixer().update(0);
        return;
      }
      // Cubic easing approximates the sampled clip between keys. Same endpoints.
      for(const [o,p] of paths){
        const x=saturate((t-p.start)/(p.end-p.start)),e=x*x*(3-2*x);
        o.position.set(...p.originGLTFmm.map((v,j)=>v+p.travelGLTFmm[j]*e));
      }
    }
  };
}


/** Optional, reversible runtime optimization for repeated opaque leaf meshes.
 * Call update after changing animation/pose and before drawing. Keep original
 * nodes as animation targets. source(hit) resolves instanced raycast results.
 * Dispose before switching visibility of individual components. */
export function instanceRepeats(THREE,root,minimum=3){
  const groups=new Map(),sources=new Map();
  root.traverseVisible(o=>{
    if(!o.isMesh||o.isInstancedMesh||o.isSkinnedMesh||o.children.length||
       Array.isArray(o.material)||o.material.transparent||o.morphTargetInfluences||
       o.matrixWorld.determinant()<0)return;
    const key=o.geometry.uuid+'|'+o.material.uuid;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(o);
  });
  let saved=0;
  for(const list of groups.values()){
    if(list.length<minimum)continue;
    const sample=list[0],batch=new THREE.InstancedMesh(sample.geometry,sample.material,list.length);
    batch.name='Instances_'+sample.name;
    batch.castShadow=sample.castShadow;batch.receiveShadow=sample.receiveShadow;
    batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    root.add(batch);sources.set(batch,list);
    for(const o of list)o.visible=false;
    saved+=list.length-1;
  }
  const inverse=new THREE.Matrix4(),local=new THREE.Matrix4();
  function update(){
    root.updateWorldMatrix(true,true);
    inverse.copy(root.matrixWorld).invert();
    for(const [batch,list] of sources){
      list.forEach((o,i)=>batch.setMatrixAt(i,local.multiplyMatrices(inverse,o.matrixWorld)));
      batch.instanceMatrix.needsUpdate=true;
      batch.computeBoundingSphere();
    }
  }
  update();
  return {saved,batches:sources.size,update,
    source(hit){return sources.get(hit.object)?.[hit.instanceId]??hit.object;},
    dispose(){
      for(const [batch,list] of sources){
        root.remove(batch);batch.dispose();
        for(const o of list)o.visible=true;
      }
      sources.clear();
    }
  };
}
