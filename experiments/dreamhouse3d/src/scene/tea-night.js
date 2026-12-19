import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function setupTeaNight(renderer, scene, model, camera, controls, polished = false) {
  scene.background = new THREE.Color(0x15171c);
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = polished ? 1.18 : 1.16;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const room = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(room, polished ? .036 : .07).texture;
  scene.environmentIntensity = polished ? 0.118 : 0.145;
  room.dispose();
  pmrem.dispose();
  scene.add(polished
    ? new THREE.HemisphereLight(0xfffcf8, 0xc9c4bf, 0.24)
    : new THREE.HemisphereLight(0xfbf7f2, 0xc0b8ad, 0.20));

  model.updateMatrixWorld(true);
  model.traverse(o => {
    if (!o.isMesh) return;
    const material = o.material.name;
    if (!material.startsWith('A1') && !material.startsWith('A2') && !material.startsWith('Tea pilot')) return;
    o.receiveShadow = true;
    o.castShadow = !material.includes('diffuser') && !material.includes('LED');
  });
  function spot(origin, target, tint, intensity, distance, angle, penumbra) {
    const light = new THREE.SpotLight(tint, intensity, distance, angle, penumbra, 2);
    light.position.copy(origin);
    light.target.position.copy(target);
    scene.add(light, light.target);
    return light;
  }
  const position = name => model.getObjectByName(name).getWorldPosition(new THREE.Vector3());
  const keySettings = polished ? [0xffdbb7, 7.8, 5.8, 1.32, 0.96] : [0xffd2a3, 9, 4.7, 1.22, 0.88];
  const key = spot(position('TeaLampSource'), position('TeaLampAim'), ...keySettings);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = polished ? 6.5 : 4;
  key.shadow.intensity = polished ? 0.86 : 1;
  key.shadow.normalBias = 0.006;
  key.shadow.bias = -0.00016;
  key.shadow.camera.near = 0.06;
  key.shadow.camera.far = key.distance;
  spot(new THREE.Vector3(-9.15, 2.63, 0.15), new THREE.Vector3(-10.25, 1.42, -1.3),
    ...(polished ? [0xffd5a8, 7.6, 4.8, 1.29, 0.95] : [0xffbf86, 11, 4.3, 1.19, 0.88]));
  spot(new THREE.Vector3(-6.8, 2.6, -0.74), new THREE.Vector3(-6.8, 1.38, -2.2),
    ...(polished ? [0xffd3a6, 5.6, 4.2, 1.26, 0.94] : [0xffc48d, 7, 3.7, 1.16, 0.84]));
}
