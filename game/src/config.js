// Ridge Runner — shared tuning. One place for every number the game flies by.
export const CONFIG = {
  // World
  worldWidth: 2600,          // terrain width in metres (x: -1300..1300)
  worldLength: 3800,         // terrain length in metres (z: +400..-3400)
  worldCenterZ: -1500,
  valleyHalfWidth: 230,      // flat-ish valley floor half width
  riverPath: (z) => 95 * Math.sin(z * 0.0016 + 1.2),

  // Runway (heading north, -Z)
  runway: { x: 0, z: 120, length: 280, width: 26, elevation: 44 },

  // Aircraft flight model
  stallSpeed: 30,            // m/s — below this the wing stops flying
  maxSpeed: 95,              // m/s at full throttle, level
  cruiseSpeed: 62,
  thrustAccel: 14,           // m/s^2 at full throttle
  dragK: 0.0022,             // quadratic drag coefficient
  climbFactor: 0.9,          // how much of the speed becomes climb
  rollRate: 1.9,             // rad/s at full deflection
  pitchRate: 1.1,            // rad/s at full deflection
  turnFromBank: 0.75,        // turn rate per radian of bank, scaled by speed
  maxBank: 1.1,              // rad
  maxPitch: 0.55,            // rad
  fuelCapacity: 100,         // units
  fuelBurn: 0.55,            // units/s at full throttle
  fuelBurnIdle: 0.06,
  groundClearance: 2.2,      // metres of gear above terrain when "on the ground"

  // Camera
  chaseDistance: 12.5,
  chaseHeight: 3.4,
  cameraLag: 4.2,

  // Missions
  ringRadius: 17,
  ringPassScore: 500,
  landingSoftBonus: 800,
  beaconZ: -3250,
};
