import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Same sensor fit and viewpoints as the three 31A Blender cameras.
export const poses = {
  living: [[-1.075,-5.888,3.22], [.69,-1.10,.65], 21.3],
  work: [[1.28,-7.79,2.118], [0,-5.5,.77], 23.5],
  chair: [[1.569,-5.925,1.16], [.025,-6.33,.64], 24],
};
const fromBlender = ([x,y,z]) => new THREE.Vector3(x,z,-y);

export function setupLivingWork(scene, model) {
  model.updateMatrixWorld(true);
  const anchor = name => model.getObjectByName(name).getWorldPosition(new THREE.Vector3());
  function localLamp(prefix, tint, intensity, range, cone) {
    const spot = new THREE.SpotLight(tint, intensity, range, cone, .93, 2);
    spot.position.copy(anchor(prefix + 'Source'));
    spot.target.position.copy(anchor(prefix + 'Aim'));
    scene.add(spot, spot.target);
  }
  localLamp('SalonLamp', 0xffd5a0, 3.25, 5.1, 1.39);
  localLamp('Task', 0xffe9cd, 1.18, 1.65, 1.2);
  // Reflected components are local and do not cast additional shadow maps.
  for (const [p, tint, energy, range] of [
    [[-.62,-1.28,2.91], 0xffe1c1, 8.75, 4.7],
    [[-.42,-6.03,2.364], 0xffe5c9, 3.25, 3.12],
  ]) {
    const light = new THREE.PointLight(tint, energy, range, 2);
    light.position.copy(fromBlender(p));
    scene.add(light);
  }
  // Keep the chair batch in its own moving coordinate system. No screens, light
  // components, drawers or glass are included. Blender and GLB remain modular.
  for (const prefix of ['Lounge','Cocktail','Mount','Ergo','Desk']) {
    const root = prefix === 'Ergo' ? model.getObjectByName('Operator_|_swivel_chair') : model;
    if (!root) continue;
    const groups = new Map();
    root.traverse(m => {
      if (!m.isMesh || !m.name.startsWith(prefix+'_') || /drawer|mouse|compact/.test(m.name)) return;
      const key = [m.material.uuid,!!m.geometry.index,...Object.keys(m.geometry.attributes).sort()].join('-');
      if (!groups.has(key)) groups.set(key,[]);
      groups.get(key).push(m);
    });
    const inv = root.matrixWorld.clone().invert();
    for (const meshes of groups.values()) {
      if (meshes.length < 2) continue;
      const source = meshes.map(m => m.geometry.clone().applyMatrix4(inv.clone().multiply(m.matrixWorld)));
      const merged = mergeGeometries(source);
      source.forEach(g => g.dispose());
      if (!merged) continue;
      const combined = new THREE.Mesh(merged,meshes[0].material);
      combined.name = prefix + ' batch ' + meshes[0].material.name;
      root.add(combined);
      for (const mesh of meshes) mesh.visible=false;
    }
  }
}
