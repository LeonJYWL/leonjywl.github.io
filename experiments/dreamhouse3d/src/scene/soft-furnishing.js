import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function fromBlender([x,y,z]) {
  return new THREE.Vector3(x,z,-y);
}

function batch(root, pattern) {
  const inverse = root.matrixWorld.clone().invert();
  const batches = new Map();
  root.traverse(m => {
    if (!m.visible || !m.isMesh || !pattern.test(m.name) || m.children.length) return;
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
    draw.receiveShadow = true;
    draw.castShadow = parts[0].name.startsWith('Service_');
    draw.name = 'Display / ' + parts[0].material.name;
    root.add(draw);
    parts.forEach(m => { m.visible = false; });
  }
}


// Read the supporting plane before static batching. One translucent draw for all
// feet, without adding a light, render target, or external image. World metres.
function contacts(model) {
  const points = [], colors = [], faces = [];
  const bounds = new THREE.Box3(), center = new THREE.Vector3(), size = new THREE.Vector3();
  model.traverse(m => {
    if (!m.isMesh || !/^(ShelfArt_(Kiln|Plinth|Path|Casket)|Accent_(Bud|Tray|Valet|Stone|Lotus|Media|Rings)|Pantry_(Cup|Tureen$|Scallop|Porcelain$|Serving|Mill|Board)|Ritual_(Soap|Tumbler|Folded$)|Service_(Saucer|Pour$)|Volume_)/.test(m.name)) return;
    bounds.setFromObject(m, true);
    bounds.getCenter(center);
    bounds.getSize(size);
    const book = m.name.startsWith('Volume_');
    if (book) {
      // Half height in local Z. The world box of a curved row overstates
      // the width of the spine; use the actual footprint instead.
      const upright = size.y > .16;
      if (upright && Math.abs(m.matrixWorld.elements[5]) > .001) return;
      size.x = new THREE.Vector3().setFromMatrixColumn(m.matrixWorld, upright ? 0 : 2).length();
      size.z = new THREE.Vector3().setFromMatrixColumn(m.matrixWorld, 1).length();
    }
    const axis = book && size.y < .16 ? 8 : 0;
    const angle = book ? Math.atan2(m.matrixWorld.elements[axis+2],m.matrixWorld.elements[axis]) : 0;
    const first = points.length/3, n = book ? 8 : 16;
    const wide = book || /Board|Folded|Tray|Plinth|Casket/.test(m.name);
    const edge = wide ? .53 : .36;
    const halo = book ? .009 : Math.min(.046, size.x*.24);
    const y = bounds.min.y + .0012;
    for (const outer of [false, true]) {
      for (let i=0; i<n; i++) {
        const a=(i+.5)*Math.PI*2/n;
        const shape = t => wide ? Math.sign(t)*Math.pow(Math.abs(t),.46) : t;
        const dx = shape(Math.cos(a)) * (size.x*edge + (outer ? halo : -halo*.6));
        const dz = shape(Math.sin(a)) * (size.z*edge + (outer ? halo : -halo*.6));
        points.push(center.x + dx*Math.cos(angle) - dz*Math.sin(angle),y,
                    center.z + dz*Math.cos(angle) + dx*Math.sin(angle));
        colors.push(.018,.011,.006,outer ? 0 : (book ? .21 : .32));
        if (outer) {
          const j=first+i, k=first+(i+1)%n;
          faces.push(j,k,k+n,j,k+n,j+n);
        } else if (i>1) faces.push(first,first+i,first+i-1);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points,3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors,4));
  g.setIndex(faces);
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
    transparent:true, vertexColors:true, depthWrite:false, side:THREE.DoubleSide, forceSinglePass:true,
  }));
  mesh.name = 'Contact / static display';
  model.add(mesh);
}

// Build batches at load time only. Keep the pivot assembly, tracks' moving
// panels, blinds, and all previous interactive objects separate.
export function setupSoft(model) {
  model.updateMatrixWorld(true);
  contacts(model);
  model.traverse(m => {
    if (!m.isMesh) return;
    if (/^(Volume_|ShelfArt_|Pantry_|Ritual_|Accent_|Curtain_|Track_|Blind_|Portal_|ResidenceDoor_)/.test(m.name)) m.castShadow = false;
    if (m.name.startsWith('Service_')) m.receiveShadow = m.castShadow = true;
  });
  for (const pattern of [/^(Volume_|ShelfArt_)/, /^Service_/, /^(Ritual_|Pantry_|Accent_)/, /^(Portal_|Track_)/]) batch(model, pattern);
}

export const poses = {
  shelf: [[-4.2, -1.16, 1.51], [-8.2, 1.91, 1.54], 21.5],
  service: [[-7.78, -2.714, 1.524], [-8.004, -1.615, 0.856], 25],
  panorama: [[-3.43, 0.713, 2.174], [-3.508, -7.66, 1.024], 16.85],
  suiteDrape: [[7.5, 0.411, 2.462], [8.377, -6.709, 1.172], 26],
  landing: [[1.282, 6.631, 1.76], [3.515, 7, 1.142], 15.75],
  lock: [[4.846, 6.705, 1.429], [2.623, 6.85, 1.182], 18.8],
  portal: [[4.763, 6.624, 1.636], [2.272, 6.846, 1.166], 25],
  spa: [[10.043, 2.54, 2.073], [8.5, 5.617, 1.013], 22.6],
  coffee: [[0.87, -3.071, 1.74], [-0.48, -1.5, 0.531], 34],
};
