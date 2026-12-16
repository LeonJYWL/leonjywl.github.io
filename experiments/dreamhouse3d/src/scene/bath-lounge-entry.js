import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const cameras = {
  bath: [[9.55,1.61,3.013],[9.936,5.14,.519],19.5],
  shower: [[10.015,4.044,1.73],[10.806,7.073,1.132],22.5],
  niche: [[4.787,1.569,1.495],[4.95,4.622,.923],22.9],
  entry: [[2.387,6.428,1.445],[4.372,7.149,1.164],17.8],
  gallery: [[-.206,2.116,1.584],[0,7.633,1.325],39.68],
};
function fromBlender([x,y,z]) {
  return new THREE.Vector3(x,z,-y);
}

// Only static parts of fitted units and the individual chair frames are batched.
// Keep movable doors, controls, light fittings, and the cinema out of the batch.
function batch(root, pattern) {
  const inverse = root.matrixWorld.clone().invert();
  const batches = new Map();
  root.traverse(m => {
    if (!m.isMesh || !pattern.test(m.name) || m.children.length) return;
    const key = [m.material.uuid, ...Object.keys(m.geometry.attributes).sort()].join('/');
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key).push(m);
  });
  for (const parts of batches.values()) {
    if (parts.length < 2) continue;
    const source = parts.map(m => m.geometry.clone().applyMatrix4(inverse.clone().multiply(m.matrixWorld)));
    const geo = mergeGeometries(source);
    source.forEach(g => g.dispose());
    if (!geo) continue;
    const draw = new THREE.Mesh(geo,parts[0].material);
    draw.name = 'Fixed / ' + parts[0].material.name;
    root.add(draw);
    parts.forEach(m => { m.visible = false; });
  }
}

export function setupBathLoungeEntry(scene, model, reflection, levels) {
  model.updateMatrixWorld(true);
  const pos = name => model.getObjectByName(name).getWorldPosition(new THREE.Vector3());
  // One low-resolution panorama recorded at the wall mirror; no extra camera passes.
  reflection.colorSpace = THREE.SRGBColorSpace;
  const plate = model.getObjectByName('BathMirror');
  const mirror = plate.material;
  // Project the reflected world ray onto the recorded room, with a small parallax
  // correction for the surface offset from the original capture point.
  mirror.onBeforeCompile = shader => {
    shader.uniforms.roomLevels = levels;
    shader.uniforms.bathProbe = { value: reflection };
    shader.uniforms.probeOrigin = { value: pos('BathMirror') };
    shader.vertexShader = 'varying vec3 glassPoint;\n' + shader.vertexShader.replace(
      '#include <project_vertex>', '#include <project_vertex>\nglassPoint=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader = 'varying vec3 glassPoint; uniform vec3 roomLevels; uniform vec3 probeOrigin; uniform sampler2D bathProbe;\n' +
      shader.fragmentShader.replace('#include <opaque_fragment>', `
        vec3 ray = reflect(normalize(glassPoint - cameraPosition),vec3(0.,0.,1.));
        ray = normalize(ray + (glassPoint - probeOrigin) / 3.8);
        vec2 probeUV = vec2(0.5 + atan(-ray.x,ray.z)/6.2831853,0.5 + asin(clamp(ray.y,-1.,1.))/3.14159265);
        vec3 washRoom = texture2D(bathProbe,probeUV,1.25).rgb;
        outgoingLight = mix(outgoingLight,washRoom * roomLevels.z * vec3(.90,.93,.96),.83);
        #include <opaque_fragment>
      `);
  };
  mirror.needsUpdate = true;
  for (const [name, color, power, range, angle] of [
    ['DMirror',0xffe3c1,2.48,2.33,1.28],
    ['DWash',0xffefda,16.3,5.37,1.46],
    ['DMoon',0xffd09c,2.01,2.9,1.49],
    ['DCove',0xffdebd,4.65,3.6,1.39],
    ['DEntry',0xffe1ba,3.95,3.32,1.42],
    ['DArt',0xffdeb6,1.35,2.24,1.25],
    ['DHall',0xffe8cc,10.15,5.74,1.43],
  ]) {
    const light = new THREE.SpotLight(color,power,range,angle,.91,2);
    light.name = name;
    light.position.copy(pos(name+'Source'));
    light.target.position.copy(pos(name+'Aim'));
    // Broaden the header light across the landing and the three brushed leaves.
    if (name === 'DEntry') {
      light.position.x -= .59;
      light.target.position.set(4.43,.81,-6.94);
      light.penumbra = .72;
    }
    scene.add(light,light.target);
  }
  // Batch fixed fittings by zone. No glazing or moving leaves in these batches.
  for (const pattern of [/^(Rainframe_|Rain_|Soak_|Basin_)/,
    /^(Moon_|Lotus_)/,/^(Landing_|Gallery_|Scroll_)/]) batch(model,pattern);
}

