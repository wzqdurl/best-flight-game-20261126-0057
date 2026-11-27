// Ridge Runner — sky dome, sun and drifting clouds. One flat-shaded style,
// the same as the terrain: low-poly shapes, no textures, no photographs.
import * as THREE from 'three';
import { mulberry32 } from './noise.js';

export function buildSky(scene) {
  // Gradient dome: vertex-coloured sphere, deep blue up top, pale at the horizon.
  const geo = new THREE.SphereGeometry(5200, 24, 16);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const top = [0.22, 0.45, 0.78];
  const horizon = [0.78, 0.87, 0.94];
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 5200; // -1..1
    const t = Math.max(0, Math.min(1, (y + 0.08) / 0.7));
    colors[i * 3] = horizon[0] + (top[0] - horizon[0]) * t;
    colors[i * 3 + 1] = horizon[1] + (top[1] - horizon[1]) * t;
    colors[i * 3 + 2] = horizon[2] + (top[2] - horizon[2]) * t;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const sky = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false }));
  scene.add(sky);

  // Sun disc with a soft halo.
  const sun = new THREE.Mesh(
    new THREE.CircleGeometry(180, 24),
    new THREE.MeshBasicMaterial({ color: 0xfff2c0, fog: false })
  );
  sun.position.set(-1800, 1500, -4200);
  sun.lookAt(0, 0, 0);
  scene.add(sun);
  const halo = new THREE.Mesh(
    new THREE.CircleGeometry(320, 24),
    new THREE.MeshBasicMaterial({ color: 0xfff6d8, transparent: true, opacity: 0.35, fog: false })
  );
  halo.position.set(-1800, 1500, -4250);
  halo.lookAt(0, 0, 0);
  scene.add(halo);

  // Drifting low-poly clouds.
  const clouds = [];
  const rand = mulberry32(4242);
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, transparent: true, opacity: 0.92 });
  for (let i = 0; i < 16; i++) {
    const group = new THREE.Group();
    const puffs = 3 + Math.floor(rand() * 3);
    for (let j = 0; j < puffs; j++) {
      const r = 26 + rand() * 34;
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), cloudMat);
      puff.position.set((rand() - 0.5) * 90, (rand() - 0.5) * 10, (rand() - 0.5) * 40);
      puff.scale.y = 0.42;
      group.add(puff);
    }
    group.position.set((rand() * 2 - 1) * 1600, 420 + rand() * 260, 400 - rand() * 3800);
    group.userData.speed = 2 + rand() * 3;
    scene.add(group);
    clouds.push(group);
  }

  const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.4);
  sunLight.position.set(-900, 1400, -600);
  scene.add(sunLight);
  scene.add(new THREE.HemisphereLight(0xbfd9ff, 0x5a6b4a, 1.5));
  scene.fog = new THREE.Fog(0xc3d5e2, 500, 3400);

  return {
    update(dt) {
      for (const c of clouds) {
        c.position.x += c.userData.speed * dt;
        if (c.position.x > 1800) c.position.x = -1800;
      }
    },
  };
}
