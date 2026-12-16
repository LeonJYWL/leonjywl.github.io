import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export const cameras = {
  bedroom: [[5.89,-6.792,2.68],[10.22,-2.79,.91],26.8],
  bed: [[6.384,-3.614,1.762],[10.86,-3.24,.771],32.4],
  vanity: [[8.05,-2.99,1.577],[5.22,-4.95,.828],32.6],
  wardrobe: [[8.294,-3.072,1.632],[9.649,.866,1.097],34],
  facade: [[6.31,-12.99,9.3],[8.31,-3.65,1.0],32],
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

export function setupBedroom(scene, model) {
  model.updateMatrixWorld(true);
  const pos = name => model.getObjectByName(name).getWorldPosition(new THREE.Vector3());
  for (const name of ['AlcoveNorth','AlcoveSouth']) {
    const lamp = new THREE.PointLight(0xffd4a1, 1.24, 3.3, 1.4);
    lamp.position.copy(pos(name+'Source'));
    scene.add(lamp);
  }
  for (const [name, color, intensity, range, angle] of [
    ['SuiteReturn',0xffead7,10.6,5.44,1.42],
    ['ToiletteTask',0xffe2be,2.36,2.76,1.25],
  ]) {
    const lamp = new THREE.SpotLight(color,intensity,range,angle,.9,2);
    lamp.position.copy(pos(name+'Source'));
    lamp.target.position.copy(pos(name+'Aim'));
    scene.add(lamp,lamp.target);
  }
  batch(model,/^(Lining_|Armoire_.*(core|side|band|kick)|Sleep_)/);
  batch(model.getObjectByName('ToiletteChair'),/^Boudoir_/);
  for (const side of ['North','South']) {
    batch(model.getObjectByName('BedLamp'+side),/^(Clay_|Silk_)/);
  }
}
