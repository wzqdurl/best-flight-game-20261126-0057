// Ridge Runner — autopilot. Flies the plane toward a target point the way a
// calm pilot would: bank into the turn, pitch to hold height, throttle up.
// It flies the menu background and the screenshot runs; the player never sees it.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { clamp } from './noise.js';
import { heightAt } from './terrain.js';
import { headingDegrees } from './plane.js';

/** Steers `plane` toward `target` (a Vector3). Returns stick input. */
export function autopilotInput(plane, target, dt) {
  const to = new THREE.Vector3().subVectors(target, plane.position);
  const desiredHeading = (Math.atan2(to.x, -to.z) * 180) / Math.PI;
  const current = headingDegrees(plane);
  let err = desiredHeading - current;
  err = ((err + 540) % 360) - 180;
  const roll = clamp(err / 60, -0.7, 0.7);
  const wantAlt = target.y;
  const altErr = wantAlt - plane.position.y;
  const pitch = clamp(altErr / 120, -0.5, 0.5);
  const throttleDelta = plane.speed < CONFIG.cruiseSpeed ? 1 : plane.speed > 78 ? -1 : 0;
  return { pitch, roll, throttleDelta };
}

/** The next ring the autopilot should chase, or the beacon when rings are done. */
export function autopilotTarget(rings) {
  const next = rings.find((r) => !r.passed);
  if (next) return next.center.clone();
  return new THREE.Vector3(0, heightAt(0, CONFIG.beaconZ) + 95, CONFIG.beaconZ);
}

/** A slow scenic circuit for the menu background. */
export function menuTarget(t) {
  const a = t * 0.05;
  return new THREE.Vector3(Math.sin(a) * 320, heightAt(Math.sin(a) * 320, -600 - Math.cos(a) * 500) + 110, -600 - Math.cos(a) * 500);
}
