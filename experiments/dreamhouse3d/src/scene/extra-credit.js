import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export const angles = {
  refuge: [[-5.36,-7.59,2.36],[-7.14,-5.60,.51],24],
  pillow: [[7.03,-6.60,1.68],[10.75,-3.24,1.26],24],
  bloom: [[-.22,-3.38,1.04],[-.64,-1.28,.65],39],
  evening: [[-2.83,-4.31,1.47],[-7.20,-5.98,1.03],32],
  lookout: [[-6.99,-5.36,1.03],[-4.05,-8.48,1.0],26],
  teaReader: [[-9.95,-2.66,1.57],[-6.83,-5.98,.847],28],
  windowPage: [[-3.28,-3.65,1.77],[-6.98,-5.74,.981],30],
  reading: [[-4.67,-7.476,1.73],[-7.094,-5.58,.67],29],
  folio: [[-6.69,-6.37,1.31],[-6.19,-5.59,.43],45],
  still: [[2.75,-4.84,2.14],[-.51,-1.29,.59],28],
  silk: [[6.45,-2.66,1.66],[11.16,-3.24,1.395],30],
  passage: [[-2.88,1.69,2.40],[-5.68,-5.49,.86],26],
  notes: [[-1.83,-6.54,1.64],[-.57,-5.38,.95],32],
};
const world = ([x,y,z]) => new THREE.Vector3(x,z,-y);
export function setupReading(scene,model,bytes,bounce) {
  furnish(scene,model);
  roomShelter(model,bytes,bounce);
}

// Only combine stationary materials inside the same part of the apartment.
// The lamp has its own transform. No batching across an interactive parent.
function groupStatic(model) {
  const sets=new Map();
  const shared=new Map();
  model.traverse(o=>{
    if (!o.visible || !o.isMesh || o.children.length) return;
    const type=o.name.match(/^(Page_|Loom_|Canopy_Basil|Canopy_|Dusk_|Studio_)/)?.[0];
    if (type) o.castShadow=false;
    // Keep frames, shelf fittings and stationary hardware local to their
    // immediate parents. A door still moves together with its own hardware.
    if (!type && !/^(Chair_|Tea_|Vanity_|Boudoir_|ResidenceDoor_|Chiller_|Washlet_|Chest_|Media_|Lantern_)/.test(o.name)) return;
    if (o.material.transparent || /screen|mirror|drawer|glazing/i.test(o.name)) return;
    const root=type && !type.startsWith('Dusk') ? model : o.parent;
    const key=[type??'fixture',root.uuid,o.material.uuid,o.castShadow,o.receiveShadow,
      !!o.geometry.index,...Object.keys(o.geometry.attributes).sort()].join('/');
    if (!sets.has(key)) sets.set(key,{root,parts:[]});
    sets.get(key).parts.push(o);
  });
  for (const {root,parts} of sets.values()) {
    if(parts.length<2) continue;
    const toLocal=root.matrixWorld.clone().invert();
    const transforms=parts.map(m=>toLocal.clone().multiply(m.matrixWorld));
    // Equal components in the same local frame can reuse the GPU geometry.
    const signature=parts.map((m,i)=>[m.geometry.uuid,...transforms[i].elements
      .map(v=>Math.round(v*1e5))].join(',')).join('/');
    let combined=shared.get(signature);
    if (!combined) {
      const clones=parts.map((m,i)=>m.geometry.clone().applyMatrix4(transforms[i]));
      combined=mergeGeometries(clones);
      clones.forEach(g=>g.dispose());
      if (!combined) continue;
      combined.computeBoundingSphere();
      shared.set(signature,combined);
    }
    const o=new THREE.Mesh(combined,parts[0].material);
    o.name='Still / '+parts[0].name;
    o.castShadow=parts[0].castShadow;
    o.receiveShadow=parts[0].receiveShadow;
    root.add(o);
    parts.forEach(m=>{m.visible=false;});
  }
}

// A single draw for contacts on fixed surfaces, separated from the light.
// World coordinates in metres. Refit when moving a furnishing or its support.
function occlusion(model) {
  const vertices=[],tints=[],indices=[];
  for (const [x,y,h,rx,ry,alpha,rotation=0,shape=1] of [
    [-6.72,-5.72,0,1.98,1.53,.45,-.095,.94],
    [-7.18,-5.43,.018,.78,.69,.57,.77],[-7.18,-5.43,.018,.53,.53,.68],
    [-6.19,-5.52,.018,.372,.372,.55],[-6.19,-5.52,.018,.265,.265,.76],
    [-7.806,-6.436,.018,.22,.22,.38],[-8.87,-6.69,0,.49,.46,.65],
    [-8.87,-6.69,0,.29,.29,.82],[-6.259,-5.546,.457,.255,.183,.64,-.408,.29],
    [-5.941,-5.441,.457,.092,.092,.55],
    [-1.24,-5.242,.75,.143,.122,.68,-.41,.6],[-.838,-5.557,.75,.176,.124,.73,-.123,.32],
    [-7.768,7.574,.916,.107,.101,.6],
    [11.358,.247,0,.27,.27,.75],[9.896,-4.969,.022,.08,.175,.6,.09],
    [10.051,-4.921,.022,.08,.175,.6,-.13],
  ]) {
    if(h>0&&h<.04)continue;
    const first=vertices.length/3, N=40, c=Math.cos(rotation),s=Math.sin(rotation);
    const sp=t=>Math.sign(t)*Math.abs(t)**shape;
    const radii=rx>1 ? [.82,.93,.962,1] : [.24,.63,.81,1];
    for(let j=0;j<4;j++) {
      for(let i=0;i<N;i++) {
        const a=(i+.5)*Math.PI*2/N, dx=sp(Math.cos(a))*rx*radii[j],dy=sp(Math.sin(a))*ry*radii[j];
        vertices.push(x+dx*c-dy*s,h+.0013,-y-dx*s-dy*c);
        tints.push(.015,.009,.006,alpha*[1,.86,.32,0][j]);
        const k=first+j*N+i,l=first+j*N+(i+1)%N;
        if(j<3) indices.push(k,k+N,l+N,k,l+N,l);
      }
    }
    for(let k=1;k<N-1;k++) indices.push(first,first+k,first+k+1);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(tints,4));
  g.setIndex(indices);
  const mesh=new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
  mesh.name='Window seat / contact';
  mesh.renderOrder=-2;
  model.add(mesh);
}

function furnish(scene,model) {
  model.updateMatrixWorld(true);
  const anchor=model.getObjectByName('ReedLight');
  const glow=new THREE.PointLight(0xffc58c,2.36,3.1,1.67);
  glow.name='Reed / rice paper';
  glow.position.copy(anchor.getWorldPosition(new THREE.Vector3()));
  scene.add(glow);
  model.traverse(m=>{
    if (!m.isMesh) return;
    if (m.name==='Lantern_Paper') {
      // The emitter must not illuminate its own shade as a reflective surface.
      const shell=new THREE.MeshBasicMaterial({color:0xffd8a0});
      shell.color.multiplyScalar(2.24);
      m.material=shell;
    }
    if(m.name.endsWith('Leaves') || m.name==='Dusk_Magnolia') m.material.side=THREE.DoubleSide;
  });
  groupStatic(model);
  occlusion(model);
}

// Low-frequency ambient visibility, first moments packed in Blender XYZ.
// Direct light, glass, displays and pre-existing contact masks stay separate.
function roomShelter(model,bytes,bounce) {
  if (bytes.length!==120*80*17*4) throw new Error('Unexpected visibility volume');
  const volume=new THREE.Data3DTexture(bytes,120,80,17);
  volume.magFilter=volume.minFilter=THREE.LinearFilter;
  volume.format=THREE.RGBAFormat;
  volume.needsUpdate=true;
  const done=new Set();
  model.traverseVisible(o=>{
    const m=o.material;
    if (!m?.isMeshStandardMaterial || m.transparent || done.has(m) ||
        /[Mm]irror|[Ss]creen|shade|LED|diode|diffuser|indicator/.test(m.name)) return;
    done.add(m);
    const previous=m.onBeforeCompile;
    const id=m.customProgramCacheKey();
    m.customProgramCacheKey=()=>id+'/shelter40';
    m.onBeforeCompile=function(shader,renderer) {
      previous.call(this,shader,renderer);
      shader.uniforms.bounce=bounce;
      shader.uniforms.fuzz={value:/linen|boucle|wool|cotton|Flax|Cashmere|velvet|reed|olive|lining/i.test(m.name) ? .24 : 0};
      shader.uniforms.roomShelter={value:volume};
      shader.fragmentShader='uniform mat3 bounce; uniform float fuzz; uniform highp sampler3D roomShelter;\n'+shader.fragmentShader.replace(
        '#include <aomap_fragment>',`#include <aomap_fragment>
        vec3 worldP = cameraPosition - (vec4(vViewPosition,0.) * viewMatrix).xyz;
        vec3 worldN = normalize((vec4(normal,0.) * viewMatrix).xyz);
        vec3 fieldPosition = worldP + .18 * worldN;
        vec4 visibility = texture(roomShelter,vec3(
          .5 + fieldPosition.x/24., .5 - fieldPosition.z/16., fieldPosition.y/3.4));
        float shade = clamp(visibility.r + 2.0 * dot(visibility.gba-.5,
          vec3(worldN.x,-worldN.z,worldN.y))-.047,0.,.69);
        // Smooth, room-scale falloff. Preserve direct light from adjoining rooms.
        float east=smoothstep(4.25,4.98,worldP.x);
        float rear=1.-smoothstep(-2.95,-1.64,worldP.z);
        float west=1.-smoothstep(-5.35,-3.05,worldP.x);
        float front=smoothstep(3.55,4.85,worldP.z);
        float side=mix(bounce[1].x,bounce[0].x,1.-front);
        float central=mix(bounce[0].y,bounce[0].z,front);
        float nearRooms=mix(mix(central,side,west),bounce[1].z,east);
        float innerHall=mix(bounce[2].z,bounce[2].y,smoothstep(2.23,3.68,worldP.x)*(1.-smoothstep(5.61,6.21,-worldP.z)));
        float farRooms=mix(mix(innerHall,bounce[1].y,west),bounce[2].x,smoothstep(7.26,8.12,worldP.x));
        float ambient=mix(nearRooms,farRooms,mix(rear,1.-smoothstep(-1.7,-1.08,worldP.z),east));
        reflectedLight.indirectDiffuse *= (.91 - 1.03 * shade)*ambient;
        reflectedLight.indirectSpecular *= .15+.85*ambient;
        // The lit edge of a soft weave catches light at grazing angles.
        float rim = 1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
        reflectedLight.indirectDiffuse += fuzz*rim*rim*(reflectedLight.indirectDiffuse+reflectedLight.directDiffuse);
        reflectedLight.indirectSpecular *= 1. - .51 * shade;`);
    };
  });
}
