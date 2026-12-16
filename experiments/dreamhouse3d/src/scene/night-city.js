import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

const query = new URLSearchParams(location.search);
export const views = {
  salonCity: [[-1.84,1.56,-1.1],[-3.9,1.28,-7.73],22.4],
  washAngle: [[9.50,1.65,5.67],[8.918,1.53,7.73],31.6],
  vanityAngle: [[6.52,1.397,-4.72],[4.78,1.23,-4.95],31],
  skyline: [[-4.14,1.64,-3.85],[-4.53,1.25,-8.1],25],
  deskCity: [[2.162,1.76,-4.16],[-.23,1.39,-7.28],22],
  suiteCity: [[10.46,1.39,-1.22],[8.42,1.05,-7.28],26],
  west: [[-7.48,1.61,-3.18],[-11.92,1.19,-4.8],26],
  rear: [[25,27,29],[0,0,0],43],
  washMirror: [[8.78,1.58,5.91],[8.9,1.53,7.73],30],
  dressing: [[6.57,1.385,-5.26],[4.78,1.22,-4.95],32],
};
const world = ([x,y,z]) => new T.Vector3(x,y,-z);

function mirrorPass(renderer, scene, model, camera) {
  const choices = [
    {id:'BathMirror', at:[8.895,1.659,7.727], w:1.441,h:1.046, yaw:0,
      inside:p => p.x>7.935 && p.x<11.81 && p.z < -1.48 && p.z > -7.723},
    {id:'SuiteMirror', at:[4.781,1.307,-4.95], w:.785,h:.785, yaw:Math.PI/2,
      inside:p => p.x>4.79 && p.x<11.79 && p.z > -1.32 && p.z < 7.85},
  ];
  const frustum = new T.Frustum(), pv = new T.Matrix4();
  for (const c of choices) {
    c.center=world(c.at);
    c.original=model.getObjectByName(c.id);
    c.bounds = new T.Box3().setFromObject(c.original);
  }
  // Only a reflected ray can see this underside. The cutaway stays open.
  const ceiling = new T.Mesh(new T.PlaneGeometry(23.7,15.72),
    new T.MeshStandardMaterial({color:0xd4c9bb,roughness:1}));
  ceiling.rotation.x=Math.PI/2;
  ceiling.position.y=3.296;
  ceiling.layers.set(4);
  scene.add(ceiling);
  let previous;
  function create(c) {
    const r=.123, x=c.w/2, y=c.h/2;
    const shape=new T.Shape();
    shape.moveTo(-x+r,-y);
    shape.lineTo(x-r,-y); shape.absarc(x-r,-y+r,r,-Math.PI/2,0);
    shape.lineTo(x,y-r); shape.absarc(x-r,y-r,r,0,Math.PI/2);
    shape.lineTo(-x+r,y); shape.absarc(-x+r,y-r,r,Math.PI/2,Math.PI);
    shape.lineTo(-x,-y+r); shape.absarc(-x+r,-y+r,r,Math.PI,1.5*Math.PI);
    const geo=c.yaw ? new T.CircleGeometry(.3925,80) : new T.ShapeGeometry(shape,10);
    const mirror=new Reflector(geo,{textureWidth:innerWidth<820?480:960,textureHeight:innerWidth<820?320:640,multisample:0,
      color:0xb6b8ba,clipBias:0.00005});
    mirror.name=c.id+' / local reflection';
    mirror.camera.layers.enable(4);
    mirror.position.copy(c.center);
    mirror.rotation.y=c.yaw;
    scene.add(mirror);
    return mirror;
  }
  return () => {
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const p=camera.position;
    // One sided mirrors in disjoint rooms. Only one pass can be live.
    const selected = p.y<3.28 && !query.has('staticMirror') && choices.find(c =>
      c.inside(p) && c.center.distanceTo(p)<4.65 && frustum.intersectsBox(c.bounds) &&
      (c.yaw ? p.x-c.center.x : p.z-c.center.z) > c.center.distanceTo(p)*.16);
    if (selected===previous) return;
    if (previous) {
      previous.original.visible=true;
      previous.live.visible=false;
    }
    if (selected) {
      selected.live ??= create(selected);
      selected.original.visible=false;
      selected.live.visible=true;
    }
    if (query.has('stats')) console.info('Planar',selected?.id ?? 'off');
    previous=selected;
  };
}

export async function setupNight(renderer,scene,model,camera,district,salon,suite,levels) {
  camera.far=3900;
  camera.near=.048;
  {
    let skin;
    district.traverse(m=>{
      if (!m.isMesh) return;
      if (!skin) {
        const map=m.material.map;
        map.anisotropy=Math.min(innerWidth<820?4:8,renderer.capabilities.getMaxAnisotropy());
        skin=new T.MeshBasicMaterial({map,vertexColors:true,side:T.DoubleSide,color:new T.Color(1.24,1.24,1.24)});
        // Normalized directional haze, confined to the exterior.
        skin.fog=true;
      }
      if (m.name==='Midnight') {
        m.material=skin.clone();
        m.material.fog=false;
      } else {
        m.material=skin;
      }
    });
    scene.add(district);
    scene.background=new T.Color(0x090d17);
    scene.fog=new T.Fog(0x212a3b,188,1780);
  }
  // Hold the accepted exposure. Reduce the uniform fill and give the existing
  // lamp pools more weight than the gaps between rooms.
  scene.traverse(o=>{
    if (o.isHemisphereLight) o.intensity=.193;
    if (o.isSpotLight && o.castShadow) {
      o.shadow.radius=3.65;
      o.shadow.normalBias=.011;
      o.shadow.bias=-.00039;
    }
    if (o.isSpotLight && o.name==='KIsland') o.intensity*=1.06;
    if (o.isSpotLight && o.name==='DMirror') o.intensity*=1.09;
    if (o.isPointLight && o.position.x>10) o.intensity*=1.12;
    if (o.isPointLight && o.position.x<0 && o.position.z<3) o.intensity*=1.12;
  });
  // Two baked, low resolution probes. These affect only the room-facing
  // surface of the front glass, never the lighting environment.
  for(const tex of [salon,suite]) {
    tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = T.RepeatWrapping;
  }
  const seen=new Set();
  model.traverse(m=>{
    if (!m.isMesh || seen.has(m.material)) return;
    const mat=m.material;
    seen.add(mat);
    mat.fog=false;
    if (mat.name==='A1 Walnut') mat.shadowSide=T.BackSide;
    if (mat.name==='Clear glazing') {
      mat.depthWrite=false;mat.opacity=.078;mat.roughness=.16;
      mat.onBeforeCompile=shader=>{
        shader.uniforms.roomLevels=levels;
        shader.uniforms.salonProbe={value:salon};
        shader.uniforms.suiteProbe={value:suite};
        shader.vertexShader='varying vec3 glassWorld;\n'+shader.vertexShader.replace(
          '#include <project_vertex>', '#include <project_vertex>\nglassWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
        shader.fragmentShader='varying vec3 glassWorld; uniform vec3 roomLevels; uniform sampler2D salonProbe; uniform sampler2D suiteProbe;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
          float edge=pow(1.0-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),4.);
          diffuseColor.a=min(.24,diffuseColor.a+edge*.23);
          if(glassWorld.z>7.87 && cameraPosition.z<7.86 && cameraPosition.y<3.3){
            bool sleeping = glassWorld.x>4.65;
            vec3 origin=vec3(sleeping ? 8.38 : -3.12,1.54,7.42);
            vec3 bounce=reflect(normalize(glassWorld-cameraPosition),vec3(0.,0.,1.));
            vec3 ray=normalize(glassWorld-origin + bounce*(sleeping ? 5.6 : 7.6));
            vec2 st=vec2(.5+atan(ray.x,-ray.z)/6.2831853,.5+asin(clamp(ray.y,-1.,1.))/3.14159265);
            vec3 interior=sleeping ? texture2D(suiteProbe,st,1.3).rgb : texture2D(salonProbe,st,1.3).rgb;
            outgoingLight=mix(outgoingLight,interior*(sleeping ? roomLevels.y : roomLevels.x),.48);
          }
          #include <opaque_fragment>`);
      };
    }
    for (const tex of [mat.map, mat.normalMap,mat.roughnessMap]) {
      if (tex) tex.anisotropy=Math.min(innerWidth<820?4:8,renderer.capabilities.getMaxAnisotropy());
    }
  });
  const update=mirrorPass(renderer,scene,model,camera);
  // Prepare linear output shader variants up front. One temporary pixel,
  // no draw and no permanent reflection buffer for an overview-only visit.
  if (!query.has('staticMirror')) {
    const prev=renderer.getRenderTarget();
    const scratch=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});
    try {
      renderer.setRenderTarget(scratch);
      await renderer.compileAsync(scene,camera);
    } finally {
      renderer.setRenderTarget(prev);
      scratch.dispose();
    }
    await renderer.compileAsync(scene,camera);
  }
  return {update};
}

