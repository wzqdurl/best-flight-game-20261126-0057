// Ridge Runner — bootstrap, game loop, camera, screens and the screenshot
// hooks. The canyon courier: three missions, one valley, no network.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { buildTerrain, heightAt } from './terrain.js';
import { buildSky } from './sky.js';
import { createPlane, stepPlane } from './plane.js';
import { createInput } from './input.js';
import { createHud } from './hud.js';
import { createAudio } from './audio.js';
import { createMissions } from './missions.js';
import { autopilotInput, autopilotTarget, menuTarget } from './autopilot.js';

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot'); // menu | ring | strip | beacon — screenshot runs

// ---------------------------------------------------------------- setup
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
document.getElementById('game').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.5, 9000);

const sky = buildSky(scene);
const { rings } = buildTerrain(scene);
const plane = createPlane();
scene.add(plane.group);
const missions = createMissions(rings);
const input = createInput();
const hud = createHud();
const audio = createAudio();

// ---------------------------------------------------------------- state
let state = 'menu'; // menu | playing | paused | crashed | complete
let mission = null;
let score = 0;
let timeLeft = null;
let missionFailed = false;
let completeText = '';
let cockpitView = false;
let menuTime = 0;
let shotSettled = false;

const camPos = new THREE.Vector3(0, 60, 160);
const camLook = new THREE.Vector3(0, 45, 0);

function startMission(id) {
  mission = missions.byId(id);
  mission.reset();
  score = 0;
  timeLeft = mission.timeLimit;
  missionFailed = false;
  // Fresh aircraft on the runway.
  const fresh = createPlane();
  plane.position.copy(fresh.position);
  plane.quaternion.copy(fresh.quaternion);
  plane.speed = 0;
  plane.throttle = 0;
  plane.fuel = CONFIG.fuelCapacity;
  plane.damage = 0;
  plane.crashed = false;
  plane.landed = false;
  plane.airborne = false;
  plane.onGround = true;
  plane.bank = 0;
  plane.pitch = 0;
  plane.verticalSpeed = 0;
  plane.group.position.copy(plane.position);
  plane.group.quaternion.copy(plane.quaternion);
  state = 'playing';
  showScreen(null);
  audio.unlock();
}

function showScreen(name) {
  for (const id of ['menu-screen', 'pause-screen', 'crash-screen', 'complete-screen']) {
    document.getElementById(id).classList.toggle('hidden', id !== `${name}-screen`);
  }
  document.getElementById('hud').classList.toggle('hidden', name === 'menu');
}

function endFlight(kind, text, bonus = 0) {
  score += bonus;
  if (kind === 'crash') {
    state = 'crashed';
    audio.crashThud();
    document.getElementById('crash-text').textContent = text;
    document.getElementById('crash-score').textContent = `Score ${score}`;
    showScreen('crash');
  } else {
    state = 'complete';
    completeText = text;
    if (kind === 'failed') missionFailed = true;
    else audio.landChime();
    document.getElementById('complete-title').textContent = missionFailed ? 'MISSION FAILED' : 'MISSION COMPLETE';
    document.getElementById('complete-text').textContent = text;
    document.getElementById('complete-score').textContent = `Score ${score}`;
    showScreen('complete');
  }
}

// ---------------------------------------------------------------- camera
function updateCamera(dt) {
  if (cockpitView && state === 'playing') {
    const local = new THREE.Vector3(0, 1.05, -0.6);
    camera.position.copy(local.applyQuaternion(plane.quaternion).add(plane.position));
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(plane.quaternion);
    camera.lookAt(plane.position.clone().addScaledVector(fwd, 60));
    camera.up.set(0, 1, 0);
    plane.group.children.forEach((c) => {
      if (c.name === 'canopy') c.visible = false;
    });
    return;
  }
  plane.group.children.forEach((c) => {
    if (c.name === 'canopy') c.visible = true;
  });
  const back = new THREE.Vector3(0, CONFIG.chaseHeight, CONFIG.chaseDistance)
    .applyQuaternion(plane.quaternion)
    .add(plane.position);
  const k = 1 - Math.exp(-dt * CONFIG.cameraLag);
  camPos.lerp(back, k);
  const lookTarget = plane.position.clone().add(new THREE.Vector3(0, 1.2, 0).applyQuaternion(plane.quaternion));
  camLook.lerp(lookTarget, 1 - Math.exp(-dt * 6));
  camera.position.copy(camPos);
  camera.up.set(0, 1, 0);
  camera.lookAt(camLook);
}

// ---------------------------------------------------------------- loop
const clock = new THREE.Clock();
let elapsed = 0;

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;
  sky.update(dt);

  if (state === 'menu') {
    menuTime += dt;
    // Attract mode: the autopilot flies a slow circuit behind the menu.
    const target = menuTarget(menuTime);
    const stick = autopilotInput(plane, target, dt);
    plane.throttle = 0.72;
    stepPlane(plane, stick, dt);
    if (plane.position.y < heightAt(plane.position.x, plane.position.z) + 40) {
      plane.position.y = heightAt(plane.position.x, plane.position.z) + 90;
    }
    updateCamera(dt);
    renderer.render(scene, camera);
    return;
  }

  if (state === 'paused') {
    renderer.render(scene, camera);
    return;
  }

  if (state === 'playing') {
    // Keys.
    if (input.wasPressed('KeyP') || input.wasPressed('Escape')) {
      state = 'paused';
      showScreen('pause');
      input.endFrame();
      renderer.render(scene, camera);
      return;
    }
    if (input.wasPressed('KeyC')) cockpitView = !cockpitView;
    if (input.wasPressed('KeyM')) {
      const muted = audio.toggleMute();
      document.getElementById('mute-note').textContent = muted ? 'Sound off (M to turn on)' : '';
    }
    audio.unlock();

    const stick = plane._autoStick || input.stick();
    const throttleDelta = plane._autoStick ? plane._autoStick.throttleDelta : input.throttleDelta();
    const events = { ring: () => audio.ringChime() };
    const result = stepPlane(plane, { pitch: stick.pitch, roll: stick.roll, throttleDelta }, dt);

    // Beacon gusts push the plane sideways.
    if (mission.id === 'beacon') {
      plane.position.x += mission.gust(dt) * dt;
    }

    timeLeft -= dt;
    if (timeLeft <= 0 && state === 'playing') {
      endFlight('failed', 'Out of time — the canyon keeps its secrets.');
    }

    if (result === 'crash') {
      endFlight('crash', plane.fuel <= 0 ? 'Out of fuel — she came down in the canyon.' : 'Crashed into the canyon. The courier service sends its regards.');
    } else if (result === 'landed' && mission.id === 'landing') {
      const outcome = mission.update(plane, dt, events);
      if (outcome) endFlight('complete', outcome.text, outcome.score);
    } else if (mission) {
      const outcome = mission.update(plane, dt, events);
      if (outcome) {
        if (outcome.type === 'ring') {
          score += outcome.score;
          document.getElementById('toast').textContent = outcome.text;
          setTimeout(() => document.getElementById('toast').textContent = '', 1600);
        } else if (outcome.type === 'complete') {
          endFlight('complete', outcome.text, outcome.score);
        }
      }
    }

    if (plane.fuel <= 0 && plane.speed < 8 && plane.onGround && !plane.crashed) {
      endFlight('failed', 'Out of fuel on the ground — the mission ends here.');
    }

    updateCamera(dt);
    hud.update(plane, mission, score, timeLeft);
    audio.update(plane.throttle, plane.speed);
    input.endFrame();
    renderer.render(scene, camera);
    return;
  }

  // crashed / complete: keep rendering the scene behind the overlay.
  updateCamera(dt);
  renderer.render(scene, camera);
}

// ---------------------------------------------------------------- menu wiring
for (const btn of document.querySelectorAll('[data-mission]')) {
  btn.addEventListener('click', () => startMission(btn.dataset.mission));
}
document.getElementById('resume-btn').addEventListener('click', () => {
  state = 'playing';
  showScreen(null);
});
document.getElementById('retry-btn').addEventListener('click', () => startMission(mission.id));
document.getElementById('again-btn').addEventListener('click', () => startMission(mission.id));
document.getElementById('menu-btn').addEventListener('click', () => {
  state = 'menu';
  showScreen('menu');
});
document.getElementById('crash-menu-btn').addEventListener('click', () => {
  state = 'menu';
  showScreen('menu');
});
window.addEventListener('keydown', (ev) => {
  if (ev.code === 'KeyR' && (state === 'crashed' || state === 'complete')) startMission(mission.id);
  if (ev.code === 'Enter' && state === 'menu') startMission('rings');
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------------------------------------------------------------- screenshot hooks
// ?shot=ring  — Ring Run, autopilot on, deep in the canyon with rings ahead.
// ?shot=strip — Strip Landing, on final approach to the runway.
// ?shot=beacon — Beacon Dash, low over the river near the beacon.
// ?shot=menu  — the menu over the attract-mode flight.
if (SHOT) {
  const settle = { ring: 11000, strip: 7000, beacon: 6000, menu: 6000 }[SHOT] ?? 8000;
  if (SHOT === 'menu') {
    state = 'menu';
    showScreen('menu');
  } else {
    const missionId = SHOT === 'ring' ? 'rings' : SHOT === 'strip' ? 'landing' : 'beacon';
    startMission(missionId);
    // Stage the aircraft where the shot wants it, already flying north.
    const stage = {
      ring: [0, heightAt(0, -120) + 85, -120, 58, 0.72],
      strip: [0, CONFIG.runway.elevation + 105, CONFIG.runway.z + 300, 52, 0.55],
      beacon: [0, heightAt(0, -2750) + 95, -2750, 68, 0.8],
    }[SHOT];
    if (stage) {
      plane.position.set(stage[0], stage[1], stage[2]);
      plane.quaternion.setFromEuler(new THREE.Euler(0, 0, 0));
      plane.speed = stage[3];
      plane.throttle = stage[4];
      plane.airborne = true;
      plane.onGround = false;
    }
    // Hand the stick to the autopilot for the shot. The strip and beacon
    // targets sit past the runway / beacon, so the plane flies through the
    // frame instead of circling back over the target.
    const autoTimer = setInterval(() => {
      if (state !== 'playing') return;
      const target = SHOT === 'strip'
        ? new THREE.Vector3(CONFIG.runway.x, CONFIG.runway.elevation + 60, CONFIG.runway.z - 500)
        : SHOT === 'beacon'
          ? new THREE.Vector3(0, heightAt(0, CONFIG.beaconZ) + 95, CONFIG.beaconZ - 300)
          : autopilotTarget(rings);
      plane._autoStick = autopilotInput(plane, target, 0.05);
    }, 50);
    window.__autoTimer = autoTimer;
  }
  setTimeout(() => {
    shotSettled = true;
    window.__shotReady = true;
  }, settle);
}

window.__game = { plane, missions, rings, get state() { return state; }, get score() { return score; }, get shotReady() { return shotSettled; } };

if (!SHOT) showScreen('menu');
frame();
