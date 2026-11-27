// Ridge Runner — the three missions. Each has its own goal, its own clock
// and its own way to score; the game is the same canyon for all three.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { heightAt } from './terrain.js';
import { altitudeAGL } from './plane.js';

function distanceTo(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function makeRingRun(rings) {
  let next = 0;
  let done = false;
  return {
    id: 'rings',
    name: 'RING RUN',
    timeLimit: 240,
    objectiveText() {
      return 'Fly the canyon — thread every ring before the fuel runs dry.';
    },
    progressText() {
      return `Rings ${Math.min(next, rings.length)} / ${rings.length}`;
    },
    reset() {
      next = 0;
      done = false;
      for (const r of rings) r.passed = false;
    },
    update(plane, dt, events) {
      if (done) return null;
      if (next >= rings.length) {
        done = true;
        return { type: 'complete', score: 1000, text: 'All rings threaded — canyon cleared!' };
      }
      const ring = rings[next];
      if (distanceTo(plane.position, ring.center) < CONFIG.ringRadius + 2) {
        ring.passed = true;
        next++;
        events.ring();
        if (next >= rings.length) {
          done = true;
          return { type: 'complete', score: 1000 + CONFIG.ringPassScore, text: 'All rings threaded — canyon cleared!' };
        }
        return { type: 'ring', score: CONFIG.ringPassScore, text: `Ring ${next} of ${rings.length}` };
      }
      return null;
    },
  };
}

function makeStripLanding() {
  let stage = 0; // 0 = climb out, 1 = circuit, 2 = on final
  let done = false;
  return {
    id: 'landing',
    name: 'STRIP LANDING',
    timeLimit: 300,
    objectiveText() {
      return 'Take off, fly the circuit, and put her down gently on the strip.';
    },
    progressText() {
      return ['Climb out', 'Fly the circuit', 'On final — gear down, nice and easy'][stage];
    },
    reset() {
      stage = 0;
      done = false;
    },
    update(plane, dt, events) {
      if (done) return null;
      const r = CONFIG.runway;
      const distToStrip = Math.hypot(plane.position.x - r.x, plane.position.z - r.z);
      if (stage === 0 && altitudeAGL(plane) > 90) stage = 1;
      if (stage === 1 && distToStrip > 700) stage = 2;
      if (stage === 2 && plane.landed) {
        done = true;
        const soft = Math.max(0, 1 - Math.abs(plane.verticalSpeed) / 6);
        const bonus = Math.round(CONFIG.landingSoftBonus * soft);
        return { type: 'complete', score: 600 + bonus, text: `Down safe — touchdown bonus ${bonus}` };
      }
      return null;
    },
  };
}

function makeBeaconDash() {
  let done = false;
  let gustT = 0;
  return {
    id: 'beacon',
    name: 'BEACON DASH',
    timeLimit: 150,
    objectiveText() {
      return 'Race the clock to the far beacon — mind the gusts off the ridge.';
    },
    progressText() {
      return 'Beacon 3.2 km north — full throttle, steady hands';
    },
    reset() {
      done = false;
      gustT = 0;
    },
    /** Wind gusts push the plane sideways; main.js adds this to the velocity. */
    gust(dt) {
      gustT += dt;
      return Math.sin(gustT * 0.9) * 3.2 + Math.sin(gustT * 2.3) * 1.4;
    },
    update(plane, dt, events) {
      if (done) return null;
      const target = new THREE.Vector3(0, heightAt(0, CONFIG.beaconZ) + 95, CONFIG.beaconZ);
      if (distanceTo(plane.position, target) < 70) {
        done = true;
        return { type: 'complete', score: 900, text: 'Beacon reached — relay delivered!' };
      }
      return null;
    },
  };
}

export function createMissions(rings) {
  const list = [makeRingRun(rings), makeStripLanding(), makeBeaconDash()];
  return {
    list,
    byId(id) {
      return list.find((m) => m.id === id) || list[0];
    },
  };
}
