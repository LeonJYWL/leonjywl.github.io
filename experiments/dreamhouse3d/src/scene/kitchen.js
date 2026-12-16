import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const cameras = {
  kitchen: [[-7.63,2.593,2.16],[-7.69,6.04,.814],16.95],
  island: [[-4.52,2.684,1.435],[-7.54,4.921,.656],29],
  line: [[-7.66,3.12,3.58],[-7.69,7.37,1.19],18.1],
  tv: [[.23,-3.43,1.34],[4.47,-1.62,1.18],40.8],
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

export function setupKitchen(scene, model) {
  model.updateMatrixWorld(true);
  RectAreaLightUniformsLib.init();
  const locate = name => model.getObjectByName(name).getWorldPosition(new THREE.Vector3());
  const task = new THREE.RectAreaLight(0xffd69f, 18.6, 5.618, .057);
  task.position.copy(locate('KTaskSource'));
  task.lookAt(locate('KTaskAim'));
  scene.add(task);
  for (const [key,tint,power,range,angle] of [
    ['KIsland',0xffe1ba,12.3,4.14,1.22],
    ['KReturn',0xffead3,9.15,4.8,1.37],
  ]) {
    const light = new THREE.SpotLight(tint,power,range,angle,.86,2);
    light.position.copy(locate(key+'Source'));
    light.target.position.copy(locate(key+'Aim'));
    scene.add(light,light.target);
  }
  batch(model,/^(Joinery_|Tall_|Island_|Peninsula_|Induction_.*zone|Hood_|Sink_)/);
  for (const name of ['BarChair01','BarChair02','BarChair03']) {
    batch(model.getObjectByName(name),/^CounterSeat_/);
  }
}
