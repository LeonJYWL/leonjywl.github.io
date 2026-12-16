import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function setupInterior(model,atlas) {
  model.traverse(mesh => {
    if (!mesh.isMesh) return;
    // Shared wood, plaster and metal outside the tea zone must not join its shadow pass.
    if (mesh.castShadow || mesh.receiveShadow) {
      const box = new THREE.Box3().setFromObject(mesh);
      if (box.max.x > -4.9 || box.min.z < -2.54 || box.max.z > 4.7) {
        mesh.castShadow = mesh.receiveShadow = false;
      }
    }
    if (mesh.material.transparent) {
      mesh.material.depthWrite = false;
      mesh.material.side = THREE.FrontSide;
      mesh.renderOrder = mesh.name.startsWith('Shower') ? 1 : 2;
    }
    if (mesh.material.name.includes('Continuous white oak')) mesh.receiveShadow = true;
  });
  addContactShading(model,atlas);
  batchFixedTrim(model);
}

// Indirect contact only. Never stamp a movable object into the mask.
function addContactShading(model,atlas) {
  const map=new THREE.DataTexture(atlas,1200,1120,THREE.RedFormat);
  map.magFilter=THREE.LinearFilter;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  const seen=new Set();
  model.traverse(o=>{
    const mat=o.material;
    if(!mat||seen.has(mat))return;
    const wood=mat.name==='A1 Recessed veneer';
    if(!wood&&!/Quiet wool|Continuous white oak|Dune weave|Bordered kilim|Brushed limestone|Woven wool|hand knotted/.test(mat.name))return;
    seen.add(mat);
    const strength=/Woven wool|hand knotted/.test(mat.name)?.60:1.27;
    mat.customProgramCacheKey=()=>wood?'arc':'floor';
    mat.onBeforeCompile=shader=>{
      shader.uniforms.visibilityAtlas={value:map};
      shader.uniforms.contactDepth={value:strength};
      // eye-to-world reconstruction also works in the two reflected cameras.
      shader.fragmentShader='uniform sampler2D visibilityAtlas; uniform float contactDepth;\n'+
        shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 pRoom=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
        ${wood ? `
          vec2 off=vec2(pRoom.x+8.35,.97-pRoom.z);
          float arc=off.x<0.?3.304*atan(off.x,max(.0001,off.y)):off.x;
          vec2 uvArc=vec2((arc+5.25)/8.5,(pRoom.y-.66)/2.2*(320./1120.));
          outgoingLight*=1.-.95*texture2D(visibilityAtlas,uvArc).r;` : `
          vec2 uvFloor=vec2((pRoom.x+12.)/24.,(320.+50.*(8.-pRoom.z))/1120.);
          float block=texture2D(visibilityAtlas,uvFloor).r;
          outgoingLight*=1.-(1.-smoothstep(.037,.047,pRoom.y))*contactDepth*block;`}
        #include <opaque_fragment>`);
    };
  });
}

// Group only fixed fittings for WebGL. Leave every articulated object in the GLB intact.
function batchFixedTrim(model) {
  const batches = new Map();
  model.traverse(m => {
    if (!m.isMesh || m.material.transparent || m.children.length ||
        !/^(Side_|Facade_mullion|Front_glazing_rail|Base_cabinet|Upper_cabinet|Library_|Display_|Stool_|End_console_|Bath_.*(jamb|partition)|Rear_wall)/.test(m.name)) return;
    const key = [m.material.uuid,m.castShadow,m.receiveShadow,!!m.geometry.index,
      ...Object.keys(m.geometry.attributes).sort()].join(':');
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key).push(m);
  });
  for (const meshes of batches.values()) {
    if (meshes.length < 2) continue;
    const pieces = meshes.map(m => m.geometry.clone().applyMatrix4(m.matrixWorld));
    const merged = mergeGeometries(pieces);
    pieces.forEach(g => g.dispose());
    if (!merged) continue;
    const first = meshes[0];
    const batch = new THREE.Mesh(merged, first.material);
    batch.name = 'Fixed ' + first.material.name;
    batch.castShadow = first.castShadow;
    batch.receiveShadow = first.receiveShadow;
    model.add(batch);
    meshes.forEach(m => { m.visible = false; });
  }
}
