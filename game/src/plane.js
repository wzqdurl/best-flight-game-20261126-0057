// Ridge Runner — the bush plane: built from boxes, cylinders and cones, and
// the arcade flight model that flies it. Forward is -Z, up is +Y.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { clamp, lerp } from './noise.js';
import { heightAt } from './terrain.js';

const CREAM = 0xf2ead8;
const ORANGE = 0xe8542a;
const DARK = 0x2b2e33;
const GLASS = 0x182838;

function lambert(color, extra = {}) {
  return new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });
}

/** Builds the aircraft mesh. Returns { group, prop, strobe, navLeft, navRight }. */
export function buildPlaneMesh() {
  const group = new THREE.Group();

  // Fuselage: a tapered cylinder along Z, nose at -Z.
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 6.4, 10), lambert(CREAM));
  fuselage.rotation.x = Math.PI / 2;
  fuselage.position.set(0, 0, 0.4);
  group.add(fuselage);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.6, 10), lambert(ORANGE));
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, 0, -3.6);
  group.add(nose);
  const tailCone = new THREE.Mesh(new THREE.ConeGeometry(1.0, 2.6, 10), lambert(CREAM));
  tailCone.rotation.x = Math.PI / 2;
  tailCone.position.set(0, 0.15, 4.8);
  group.add(tailCone);

  // Orange cheatline stripe along the fuselage.
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.5, 5.6), lambert(ORANGE));
  stripe.position.set(0, -0.1, 0.3);
  group.add(stripe);

  // Canopy: dark glass bubble.
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.85, 12, 8), lambert(GLASS));
  canopy.scale.set(0.95, 0.75, 1.5);
  canopy.position.set(0, 0.75, -1.1);
  canopy.name = 'canopy';
  group.add(canopy);

  // Main wing with a slight dihedral, orange tips.
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.24, 2.1), lambert(CREAM));
    wing.position.set(side * 3.4, 0.35, -0.4);
    wing.rotation.z = side * 0.07;
    group.add(wing);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.26, 2.1), lambert(ORANGE));
    tip.position.set(side * 6.5, 0.35 + side * 0.07 * 3.1, -0.4);
    tip.rotation.z = side * 0.07;
    group.add(tip);
  }

  // Tail: horizontal stabiliser and vertical fin.
  const stab = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.18, 1.3), lambert(CREAM));
  stab.position.set(0, 0.35, 5.4);
  group.add(stab);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.1, 1.7), lambert(ORANGE));
  fin.position.set(0, 1.15, 5.5);
  group.add(fin);

  // Propeller: spinner cone + two blades, spins with the throttle.
  const prop = new THREE.Group();
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.0, 8), lambert(DARK));
  spinner.rotation.x = -Math.PI / 2;
  spinner.position.set(0, 0, -4.5);
  prop.add(spinner);
  for (const a of [0, Math.PI]) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.34, 2.6, 0.12), lambert(DARK));
    blade.position.set(0, 0, -4.55);
    blade.rotation.z = a;
    prop.add(blade);
  }
  prop.position.set(0, 0, 0);
  group.add(prop);

  // Fixed landing gear.
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.4, 6), lambert(DARK));
    leg.position.set(side * 0.9, -1.15, -0.6);
    leg.rotation.z = side * 0.25;
    group.add(leg);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.32, 10), lambert(0x181818));
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(side * 1.15, -1.8, -0.6);
    group.add(wheel);
  }

  // Navigation lights: red left, green right, white strobe on the tail.
  const navLeft = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 8, 6),
    new THREE.MeshLambertMaterial({ color: 0xff2020, emissive: 0xcc0000 })
  );
  navLeft.position.set(-7.0, 0.4, -0.4);
  group.add(navLeft);
  const navRight = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 8, 6),
    new THREE.MeshLambertMaterial({ color: 0x20ff60, emissive: 0x00aa30 })
  );
  navRight.position.set(7.0, 0.4, -0.4);
  group.add(navRight);
  const strobe = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 8, 6),
    new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xffffff })
  );
  strobe.position.set(0, 0.4, 6.1);
  group.add(strobe);

  return { group, prop, strobe, navLeft, navRight };
}

/** Flight state: position, orientation, speed, throttle, fuel, damage. */
export function createPlane() {
  const { group, prop, strobe } = buildPlaneMesh();
  const state = {
    group,
    prop,
    strobe,
    position: new THREE.Vector3(0, 0, 0),
    quaternion: new THREE.Quaternion(),
    speed: 0,
    throttle: 0,
    fuel: CONFIG.fuelCapacity,
    damage: 0,
    verticalSpeed: 0,
    bank: 0,
    pitch: 0,
    heading: Math.PI, // facing north (-Z) means heading 0; quaternion handles it
    crashed: false,
    landed: false,
    airborne: false,
    onGround: true,
    stallWarning: false,
    blinkT: 0,
  };
  // Start parked on the runway, facing north.
  state.position.set(CONFIG.runway.x, CONFIG.runway.elevation + CONFIG.groundClearance, CONFIG.runway.z + 90);
  state.quaternion.setFromEuler(new THREE.Euler(0, 0, 0));
  return state;
}

/**
 * One physics step. `input` is { pitch: -1..1, roll: -1..1, throttleDelta, flaps }.
 * Returns an event string: 'crash' | 'landed' | null.
 */
export function stepPlane(plane, input, dt) {
  if (plane.crashed) return null;
  const cfg = CONFIG;

  // Throttle.
  plane.throttle = clamp(plane.throttle + input.throttleDelta * dt * 0.9, 0, 1);
  if (plane.fuel <= 0) plane.throttle = 0;

  // Speed: thrust minus drag, plus a gravity component along the pitch.
  const e = new THREE.Euler().setFromQuaternion(plane.quaternion, 'YXZ');
  const thrust = plane.throttle * cfg.thrustAccel;
  // Drag grows with speed and with pitch: pulling hard bleeds energy, so a
  // flare settles the plane instead of floating it past the strip.
  const drag = cfg.dragK * plane.speed * plane.speed * (1 + Math.abs(e.x) * 3);
  const gravityAlong = -9.81 * Math.sin(e.x) * 0.35;
  plane.speed += (thrust - drag + gravityAlong) * dt;
  plane.speed = Math.max(0, plane.speed);

  // Fuel burn.
  plane.fuel = Math.max(0, plane.fuel - (cfg.fuelBurnIdle + plane.throttle * cfg.fuelBurn) * dt);

  // Stalling: below stall speed the wing gives up — controls go soft, nose drops.
  const stalled = plane.speed < cfg.stallSpeed && !plane.onGround;
  plane.stallWarning = stalled;
  const authority = stalled ? 0.35 : 1;

  // Bank and pitch ease toward the pilot's deflection.
  const targetBank = clamp(-input.roll * cfg.maxBank, -cfg.maxBank, cfg.maxBank);
  const targetPitch = clamp(input.pitch * cfg.maxPitch, -cfg.maxPitch, cfg.maxPitch);
  plane.bank = lerp(plane.bank, targetBank, 1 - Math.exp(-dt * 3.2 * authority));
  plane.pitch = lerp(plane.pitch, targetPitch, 1 - Math.exp(-dt * 2.6 * authority));

  // Heading turns with the bank; faster turns at moderate speed. Banking
  // right (negative bank angle) turns the nose right, so the sign flips.
  const turnRate = (-9.81 * Math.tan(plane.bank)) / Math.max(plane.speed, 18) * cfg.turnFromBank * authority;
  const newHeading = e.y - turnRate * dt;
  let newPitch = plane.pitch;
  if (stalled) newPitch = Math.min(newPitch, -0.18); // nose drops in a stall
  plane.quaternion.setFromEuler(new THREE.Euler(newPitch, newHeading, plane.bank, 'YXZ'));

  // Velocity along the nose; the vertical part comes from the pitch angle,
  // plus a sink when the wing is stalled.
  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(plane.quaternion);
  const vel = forward.clone().multiplyScalar(plane.speed);
  vel.y = plane.speed * Math.sin(e.x) * cfg.climbFactor - (stalled ? 6 : 0);
  plane.verticalSpeed = vel.y;
  plane.position.addScaledVector(vel, dt);

  // Ground handling. Only an aircraft that has been airborne can land or
  // crash — the take-off roll on the runway is neither.
  const ground = heightAt(plane.position.x, plane.position.z) + cfg.groundClearance;
  plane.onGround = plane.position.y <= ground + 0.05;
  if (!plane.onGround && plane.position.y > ground + 12) plane.airborne = true;
  if (plane.onGround) {
    plane.position.y = ground;
    plane.speed = Math.max(0, plane.speed - 6 * dt);
    // A gentle touchdown on the runway counts as a landing; anything else is a crash.
    const onRunway =
      Math.abs(plane.position.x - CONFIG.runway.x) < CONFIG.runway.width / 2 &&
      Math.abs(plane.position.z - CONFIG.runway.z) < CONFIG.runway.length / 2;
    const gentle = Math.abs(plane.verticalSpeed) < 6 && Math.abs(plane.bank) < 0.3 && plane.speed < 58;
    if (plane.airborne && plane.speed > 4) {
      if (onRunway && gentle) {
        plane.landed = true;
        return 'landed';
      }
      if (plane.speed > 12 || Math.abs(plane.verticalSpeed) > 6) {
        plane.crashed = true;
        return 'crash';
      }
    }
  }

  // World bounds: turn back at the canyon walls and ends.
  if (Math.abs(plane.position.x) > 1250 || plane.position.z > 380 || plane.position.z < -3380) {
    plane.position.x = clamp(plane.position.x, -1250, 1250);
    plane.position.z = clamp(plane.position.z, -3380, 380);
  }

  // Visuals: propeller spin and strobe blink.
  plane.prop.rotation.z += dt * (4 + plane.throttle * 46);
  plane.blinkT += dt;
  plane.strobe.visible = plane.blinkT % 1.2 < 0.12;

  plane.group.position.copy(plane.position);
  plane.group.quaternion.copy(plane.quaternion);
  return null;
}

/** Heading in degrees, 0 = north (-Z), clockwise. */
export function headingDegrees(plane) {
  const e = new THREE.Euler().setFromQuaternion(plane.quaternion, 'YXZ');
  let deg = (-e.y * 180) / Math.PI;
  deg = ((deg % 360) + 360) % 360;
  return deg;
}

/** Altitude above ground level in metres. */
export function altitudeAGL(plane) {
  return Math.max(0, plane.position.y - heightAt(plane.position.x, plane.position.z));
}
