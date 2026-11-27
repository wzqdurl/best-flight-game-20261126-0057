// Ridge Runner — the canyon: terrain mesh, river, runway, trees, rocks,
// rings and the far beacon. heightAt() is the single source of truth for
// the ground: the mesh, the river, the trees and the flight model all ask it.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { fbm2, clamp, lerp, smoothstep, mulberry32 } from './noise.js';

const SEED = 20261126;

/** Ground height in metres at world (x, z). Deterministic, same every load. */
export function heightAt(x, z) {
  const ax = Math.abs(x);
  // Rolling valley floor.
  const floor = 44 + fbm2(x * 0.004, z * 0.004, SEED) * 16 + fbm2(x * 0.02 + 3, z * 0.02, SEED + 5) * 4;
  // Canyon walls rise beyond the valley edge.
  const wall = Math.max(0, ax - CONFIG.valleyHalfWidth);
  const walls = Math.min(430, wall * 0.42 + wall * wall * 0.00045);
  // Blend floor into walls so the valley edge is a smooth shoulder.
  const blend = smoothstep(CONFIG.valleyHalfWidth * 0.7, CONFIG.valleyHalfWidth * 1.6, ax);
  let h = lerp(floor, 44 + walls + fbm2(x * 0.006, z * 0.006, SEED + 9) * 26, blend);
  // Flatten the runway pad.
  const r = CONFIG.runway;
  const dx = Math.abs(x - r.x) / (r.width / 2 + 46);
  const dz = Math.abs(z - r.z) / (r.length / 2 + 46);
  const pad = 1 - smoothstep(0.55, 1, Math.max(dx, dz));
  h = lerp(h, r.elevation, pad);
  return h;
}

/** Slope estimate (rise over run) at (x, z), for colouring and placement. */
function slopeAt(x, z) {
  const e = 6;
  const gx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e);
  const gz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
  return Math.hypot(gx, gz);
}

const GRASS = [0.32, 0.52, 0.26];
const GRASS_DRY = [0.55, 0.52, 0.28];
const ROCK = [0.42, 0.38, 0.34];
const SNOW = [0.92, 0.93, 0.95];
const SAND = [0.76, 0.68, 0.45];

function groundColor(x, z, h, slope, out) {
  const n = fbm2(x * 0.02 + 11, z * 0.02 - 4, SEED + 31) * 0.5 + 0.5;
  let c = GRASS;
  if (n > 0.62) c = GRASS_DRY;
  if (slope > 0.55) c = ROCK;
  if (h > 300) c = SNOW;
  // Sandy banks along the river.
  const riverX = CONFIG.riverPath(z);
  if (Math.abs(x - riverX) < 26 && h < 70) c = SAND;
  const shade = 0.92 + n * 0.16;
  out[0] = c[0] * shade;
  out[1] = c[1] * shade;
  out[2] = c[2] * shade;
  return out;
}

function buildTerrainMesh() {
  const w = CONFIG.worldWidth;
  const l = CONFIG.worldLength;
  const segX = 150;
  const segZ = 220;
  const geo = new THREE.PlaneGeometry(w, l, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = [0, 0, 0];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i) + CONFIG.worldCenterZ;
    const h = heightAt(x, z);
    pos.setY(i, h);
    pos.setZ(i, z);
    const slope = slopeAt(x, z);
    groundColor(x, z, h, slope, c);
    colors[i * 3] = c[0];
    colors[i * 3 + 1] = c[1];
    colors[i * 3 + 2] = c[2];
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.z = 0;
  return mesh;
}

function buildRiver() {
  // A flat ribbon that follows the valley floor, always a little above it.
  const positions = [];
  const indices = [];
  const z0 = 420;
  const z1 = -3450;
  const step = 50;
  let vi = 0;
  for (let z = z0; z >= z1; z -= step) {
    const rx = CONFIG.riverPath(z);
    const y = heightAt(rx, z) + 1.2;
    positions.push(rx - 8, y, z, rx + 8, y, z);
    if (z !== z0) {
      const a = vi - 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    vi += 2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ color: 0x2f7fb8, transparent: true, opacity: 0.95 });
  return new THREE.Mesh(geo, mat);
}

function buildRunway() {
  const group = new THREE.Group();
  const r = CONFIG.runway;
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(r.width, 1.2, r.length),
    new THREE.MeshLambertMaterial({ color: 0x2b2e33 })
  );
  strip.position.set(r.x, r.elevation + 0.4, r.z);
  group.add(strip);
  // Centre dashes.
  const dashMat = new THREE.MeshLambertMaterial({ color: 0xf2f2e8 });
  for (let z = r.z - r.length / 2 + 18; z < r.z + r.length / 2 - 10; z += 28) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.3, 12), dashMat);
    dash.position.set(r.x, r.elevation + 1.1, z);
    group.add(dash);
  }
  // Threshold bars at both ends.
  for (const dz of [-r.length / 2 + 8, r.length / 2 - 8]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(r.width - 4, 0.3, 5), dashMat);
    bar.position.set(r.x, r.elevation + 1.1, r.z + dz);
    group.add(bar);
  }
  // Edge lights: small amber posts.
  const lightMat = new THREE.MeshLambertMaterial({ color: 0xffb020, emissive: 0xff8800 });
  for (let z = r.z - r.length / 2 + 10; z <= r.z + r.length / 2 - 10; z += 40) {
    for (const dx of [-r.width / 2 - 2, r.width / 2 + 2]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.2, 0.7), lightMat);
      post.position.set(r.x + dx, r.elevation + 1.4, z);
      group.add(post);
    }
  }
  return group;
}

function buildTrees(scene) {
  const rand = mulberry32(SEED + 77);
  const trunkGeo = new THREE.CylinderGeometry(0.5, 0.8, 5, 5);
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x5a4028, flatShading: true });
  const coneGeo = new THREE.ConeGeometry(4.2, 13, 6);
  const coneMat = new THREE.MeshLambertMaterial({ color: 0x2a5a2a, flatShading: true });
  const cone2Geo = new THREE.ConeGeometry(3.0, 9, 6);
  const cone2Mat = new THREE.MeshLambertMaterial({ color: 0x35702f, flatShading: true });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, 320);
  const cones = new THREE.InstancedMesh(coneGeo, coneMat, 320);
  const cones2 = new THREE.InstancedMesh(cone2Geo, cone2Mat, 320);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  let placed = 0;
  let tries = 0;
  while (placed < 320 && tries < 4000) {
    tries++;
    const x = (rand() * 2 - 1) * (CONFIG.worldWidth / 2 - 60);
    const z = CONFIG.worldCenterZ + (rand() * 2 - 1) * (CONFIG.worldLength / 2 - 60);
    const h = heightAt(x, z);
    if (h < 48 || h > 260) continue;
    if (slopeAt(x, z) > 0.7) continue;
    if (Math.abs(x - CONFIG.runway.x) < 60 && Math.abs(z - CONFIG.runway.z) < 220) continue;
    if (Math.abs(x - CONFIG.riverPath(z)) < 22) continue;
    const sc = 0.7 + rand() * 0.9;
    const rot = rand() * Math.PI * 2;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot);
    s.set(sc, sc, sc);
    p.set(x, h + 2.2 * sc, z);
    m.compose(p, q, s);
    trunks.setMatrixAt(placed, m);
    p.set(x, h + (5 + 6) * sc, z);
    m.compose(p, q, s);
    cones.setMatrixAt(placed, m);
    p.set(x, h + (5 + 11.5) * sc, z);
    m.compose(p, q, s);
    cones2.setMatrixAt(placed, m);
    placed++;
  }
  trunks.count = placed;
  cones.count = placed;
  cones2.count = placed;
  scene.add(trunks);
  scene.add(cones);
  scene.add(cones2);
}

function buildRocks(scene) {
  const rand = mulberry32(SEED + 91);
  const geo = new THREE.DodecahedronGeometry(3.2, 0);
  const mat = new THREE.MeshLambertMaterial({ color: 0x6d675f, flatShading: true });
  const rocks = new THREE.InstancedMesh(geo, mat, 140);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  let placed = 0;
  let tries = 0;
  while (placed < 140 && tries < 2000) {
    tries++;
    const x = (rand() * 2 - 1) * (CONFIG.worldWidth / 2 - 40);
    const z = CONFIG.worldCenterZ + (rand() * 2 - 1) * (CONFIG.worldLength / 2 - 40);
    const h = heightAt(x, z);
    if (h < 55) continue;
    if (Math.abs(x) < 70 && Math.abs(z - CONFIG.runway.z) < 220) continue;
    const sc = 0.5 + rand() * 1.6;
    e.set(rand() * 3, rand() * 3, rand() * 3);
    q.setFromEuler(e);
    s.set(sc, sc * 0.7, sc);
    p.set(x, h + 0.8 * sc, z);
    m.compose(p, q, s);
    rocks.setMatrixAt(placed, m);
    placed++;
  }
  rocks.count = placed;
  scene.add(rocks);
}

/** Rings for the Ring Run mission: glowing tori down the canyon. */
export function buildRings() {
  const group = new THREE.Group();
  const ringGeo = new THREE.TorusGeometry(CONFIG.ringRadius, 1.7, 10, 28);
  const ringMat = new THREE.MeshLambertMaterial({ color: 0xff7a1a, emissive: 0xcc4400 });
  const hubGeo = new THREE.SphereGeometry(2.2, 10, 8);
  const hubMat = new THREE.MeshLambertMaterial({ color: 0xffd23e, emissive: 0xaa7700 });
  const rings = [];
  const zs = [-260, -620, -980, -1330, -1690, -2050, -2420, -2790];
  for (let i = 0; i < zs.length; i++) {
    const z = zs[i];
    const x = 40 * Math.sin(z * 0.0012);
    const y = heightAt(x, z) + 62 + 26 * Math.sin(i * 1.7);
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(x, y, z);
    ring.rotation.y = Math.PI / 2 + 0.25 * Math.sin(i * 2.1);
    const hub = new THREE.Mesh(hubGeo, hubMat);
    hub.position.copy(ring.position);
    group.add(ring);
    group.add(hub);
    rings.push({ mesh: ring, center: new THREE.Vector3(x, y, z), passed: false, index: i });
  }
  return { group, rings };
}

function buildBeacon() {
  const group = new THREE.Group();
  const z = CONFIG.beaconZ;
  const x = 0;
  const base = heightAt(x, z);
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(1.6, 3.2, 90, 8),
    new THREE.MeshLambertMaterial({ color: 0xd8d8d0, flatShading: true })
  );
  mast.position.set(x, base + 45, z);
  group.add(mast);
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(5, 12, 10),
    new THREE.MeshLambertMaterial({ color: 0xff3040, emissive: 0xff1020 })
  );
  lamp.position.set(x, base + 92, z);
  lamp.name = 'beaconLamp';
  group.add(lamp);
  // Guy wires.
  const wireMat = new THREE.LineBasicMaterial({ color: 0x555555 });
  for (const a of [0.4, 2.5, 4.6]) {
    const pts = [new THREE.Vector3(x, base + 78, z), new THREE.Vector3(x + 34 * Math.cos(a), base + 1, z + 34 * Math.sin(a))];
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
  }
  return group;
}

function buildAirstrip(scene) {
  const r = CONFIG.runway;
  const hangarMat = new THREE.MeshLambertMaterial({ color: 0x8a6f4d, flatShading: true });
  const roofMat = new THREE.MeshLambertMaterial({ color: 0x5a4632, flatShading: true });
  for (const dx of [-46, 46]) {
    const x = r.x + dx;
    const z = r.z + 60;
    const h = heightAt(x, z);
    const hangar = new THREE.Mesh(new THREE.BoxGeometry(26, 12, 20), hangarMat);
    hangar.position.set(x, h + 6, z);
    scene.add(hangar);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(10, 10, 26, 3, 1), roofMat);
    roof.rotation.z = Math.PI / 2;
    roof.rotation.y = Math.PI / 2;
    roof.scale.set(1, 1, 0.55);
    roof.position.set(x, h + 12, z);
    scene.add(roof);
  }
  // Windsock on a pole.
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.35, 12, 6),
    new THREE.MeshLambertMaterial({ color: 0xdddddd })
  );
  pole.position.set(r.x - 34, heightAt(r.x - 34, r.z - 120) + 6, r.z - 120);
  scene.add(pole);
  const sock = new THREE.Mesh(
    new THREE.ConeGeometry(1.6, 7, 8),
    new THREE.MeshLambertMaterial({ color: 0xff6a00, flatShading: true })
  );
  sock.rotation.z = Math.PI / 2.3;
  sock.position.set(r.x - 31, heightAt(r.x - 34, r.z - 120) + 11.4, r.z - 120);
  sock.name = 'windsock';
  scene.add(sock);
}

/** Builds the whole canyon into the scene. Returns the rings for the missions. */
export function buildTerrain(scene) {
  scene.add(buildTerrainMesh());
  scene.add(buildRiver());
  scene.add(buildRunway());
  buildTrees(scene);
  buildRocks(scene);
  buildAirstrip(scene);
  scene.add(buildBeacon());
  const { group, rings } = buildRings();
  scene.add(group);
  return { rings };
}
