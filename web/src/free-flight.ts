import { Vector3, MathUtils } from 'three';
import {
  blocks,
  bounds,
  groundAt,
  sea,
  sites,
  supportAt,
  type FjordSurface,
} from './fjord-ground';

export type FlightAction =
  | 'forward'
  | 'back'
  | 'left'
  | 'right'
  | 'rise'
  | 'lower'
  | 'turnLeft'
  | 'turnRight';
const clearance = 0.14;
export class FreeFlight {
  readonly position = new Vector3(0, clearance, 0);
  readonly velocity = new Vector3();
  readonly visited = new Set<number>([0]);
  heading = 0;
  pitch = 0;
  bank = 0;
  time = 0;
  grounded = true;
  paused = false;
  launchingTo: number | null = null;
  status = 'Landed · Fjord Deck';
  constructor(readonly world: FjordSurface) {}
  takeOff() {
    if (!this.grounded) return;
    this.paused = false;
    this.grounded = false;
    this.launchingTo = this.position.y + 2.6;
    this.status = 'Taking off';
  }
  reset() {
    this.position.set(0, clearance, 0);
    this.velocity.set(0, 0, 0);
    this.heading = this.pitch = this.bank = this.time = 0;
    this.grounded = true;
    this.paused = false;
    this.launchingTo = null;
    this.visited.clear();
    this.visited.add(0);
    this.status = 'Landed · Fjord Deck';
  }
  get location() {
    return sites.findIndex(
      (s) =>
        Math.hypot(s.x - this.position.x, s.z - this.position.z) < s.radius,
    );
  }
  step(dt: number, keys: ReadonlySet<FlightAction>) {
    if (this.paused) return;
    if (this.grounded) {
      if (keys.has('rise')) this.takeOff();
      else return;
    }
    const axis = (a: FlightAction, b: FlightAction) =>
      Number(keys.has(a)) - Number(keys.has(b));
    let forward = axis('forward', 'back'),
      lateral = axis('right', 'left');
    const magnitude = Math.max(1, Math.hypot(forward, lateral));
    forward /= magnitude;
    lateral /= magnitude;
    this.heading += axis('turnRight', 'turnLeft') * 1.35 * dt;
    let vertical = axis('rise', 'lower') * 5;
    if (this.launchingTo !== null) {
      if (keys.has('lower') || this.position.y >= this.launchingTo - 0.12)
        this.launchingTo = null;
      else
        vertical = Math.max(
          vertical,
          Math.min(3.9, (this.launchingTo - this.position.y) * 3 + 0.4),
        );
    }
    const sn = Math.sin(this.heading),
      cs = Math.cos(this.heading),
      speed = 13;
    const gain = 1 - Math.exp(-4.3 * dt),
      vel = this.velocity,
      p = this.position;
    vel.x += ((sn * forward + cs * lateral) * speed - vel.x) * gain;
    vel.z += ((-cs * forward + sn * lateral) * speed - vel.z) * gain;
    vel.y += (vertical - vel.y) * (1 - Math.exp(-6 * dt));
    const x = MathUtils.clamp(p.x + vel.x * dt, bounds.west, bounds.east);
    const z = MathUtils.clamp(p.z + vel.z * dt, bounds.north, bounds.south);
    if (!blocks(this.world, x, p.z, p.y, 0.105)) p.x = x;
    else vel.x = 0;
    if (!blocks(this.world, p.x, z, p.y, 0.105)) p.z = z;
    else vel.z = 0;
    if (
      (p.x === bounds.west && vel.x < 0) ||
      (p.x === bounds.east && vel.x > 0)
    )
      vel.x = 0;
    if (
      (p.z === bounds.north && vel.z < 0) ||
      (p.z === bounds.south && vel.z > 0)
    )
      vel.z = 0;
    const floor = supportAt(this.world, p.x, p.z, p.y) + clearance;
    const y = Math.min(108, p.y + vel.y * dt);
    if (vel.y > 0 && blocks(this.world, p.x, p.z, y, 0.105)) {
      vel.y = 0;
      this.launchingTo = null;
    } else p.y = Math.max(floor, y);
    if (p.y === 108 && vel.y > 0) vel.y = 0;
    this.status = 'Free flight';
    if (this.launchingTo !== null) this.status = 'Taking off';
    if (
      Math.min(
        p.x - bounds.west,
        bounds.east - p.x,
        p.z - bounds.north,
        bounds.south - p.z,
      ) < 0.1
    )
      this.status = 'Edge of flight area';
    if (vel.y <= 0 && p.y <= floor + 0.002) {
      vel.y = 0;
      const overWater =
        floor <= sea + clearance + 0.02 && groundAt(p.x, p.z) <= sea;
      if (overWater) {
        this.status = 'Water level';
      } else if (keys.has('lower')) {
        this.grounded = true;
        this.velocity.set(0, 0, 0);
        const id = this.location;
        if (id >= 0) this.visited.add(id);
        this.status =
          id >= 0 ? 'Landed · ' + sites[id].name : 'Landed on terrain';
      }
    }
    this.pitch += (-forward * 0.14 - this.pitch) * gain;
    this.bank += (-lateral * 0.18 - this.bank) * gain;
    if (this.grounded) this.pitch = this.bank = 0;
    this.time += dt;
  }
}
