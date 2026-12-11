import { Euler, Quaternion, Vector3 } from 'three';

export type PolicyKind = 'rookie' | 'hover' | 'recovery';
export const dt = 0.02;
const mass = 0.8;
const gravity = 9.81;
const maxThrust = 6.668522;
const hoverForce = (mass * gravity) / 4;
const arm = 0.45 / (2 * Math.sqrt(2));
const lag = 1 - Math.exp(-dt / 0.08);
const up = new Vector3(0, 1, 0);
const forward = new Vector3(0, 0, 1);

function forceAt(u: number) {
  if (u <= 0.5) return maxThrust * (210 / 680) * (2 * u) ** 2;
  if (u <= 0.75) return (maxThrust * (210 + 840 * (u - 0.5))) / 680;
  return (maxThrust * (420 + 1040 * (u - 0.75))) / 680;
}

function commandFor(force: number) {
  const grams = (force * 680) / maxThrust;
  if (grams <= 210) return 0.5 * Math.sqrt(grams / 210);
  return grams <= 420 ? 0.5 + (grams - 210) / 840 : 0.75 + (grams - 420) / 1040;
}

// A fresh instance always uses the same starting pose for checkpoint comparisons.
export class Flight {
  readonly target = new Vector3(0, 2, 0);
  readonly position = new Vector3(0.08, 2.06, -0.07);
  readonly velocity = new Vector3();
  readonly rotation = new Quaternion().setFromEuler(
    new Euler(0.045, 0, -0.058, 'YXZ'),
  );
  readonly omega = new Vector3(); // world axes
  readonly commands = new Float32Array(4).fill(commandFor(hoverForce));
  readonly thrust = new Float32Array(4).fill(hoverForce);
  ticks = 0;
  pulseTicks = 0;
  gustStart: number | null = null;
  recoveredAt: number | null = null;
  quietTicks = 0;
  ended = '';

  constructor(readonly kind: PolicyKind) {}

  get time() {
    return this.ticks * dt;
  }
  get error() {
    return this.position.distanceTo(this.target);
  }

  observations() {
    const inv = this.rotation.clone().invert();
    const recovery = this.kind === 'recovery';
    const local = (v: Vector3, scale = 1) =>
      v.clone().applyQuaternion(inv).divideScalar(scale).toArray();
    const data = [
      ...local(this.target.clone().sub(this.position), recovery ? 5 : 2),
      ...local(this.velocity, recovery ? 5 : 3),
      ...local(up),
      ...local(this.omega, recovery ? 10 : 6),
      ...this.commands,
    ];
    if (recovery)
      data.push(...local(forward), ...this.thrust.map((f) => f / maxThrust));
    return Float32Array.from(data);
  }

  actuate(actions: Float32Array) {
    if (actions.length !== 4 || !actions.every(Number.isFinite))
      throw new Error('Invalid policy output.');
    for (let i = 0; i < 4; i++) {
      const a = Math.min(1, Math.max(-1, actions[i]));
      this.commands[i] =
        this.kind === 'recovery'
          ? commandFor(
              hoverForce + a * (a < 0 ? hoverForce : maxThrust - hoverForce),
            )
          : commandFor(hoverForce) + 0.18 * a;
    }
  }

  gust() {
    this.pulseTicks = 10;
    this.gustStart = this.time;
    this.recoveredAt = null;
    this.quietTicks = 0;
  }

  step() {
    if (this.ended) return;
    for (let i = 0; i < 4; i++)
      this.thrust[i] += lag * (forceAt(this.commands[i]) - this.thrust[i]);
    const [fl, fr, br, bl] = this.thrust;
    const inv = this.rotation.clone().invert();
    const localVelocity = this.velocity.clone().applyQuaternion(inv);
    const drag = (v: number, area: number) =>
      -0.5 * 1.225 * area * v * Math.abs(v);
    const force = new Vector3(
      drag(localVelocity.x, 0.035),
      fl + fr + br + bl + drag(localVelocity.y, 0.08),
      drag(localVelocity.z, 0.035),
    )
      .applyQuaternion(this.rotation)
      .addScaledVector(this.velocity, -0.08);
    force.y -= mass * gravity;
    if (this.pulseTicks > 0) {
      force.x += 2;
      this.pulseTicks--;
    }
    this.velocity.addScaledVector(force, dt / mass);
    this.position.addScaledVector(this.velocity, dt);

    const torque = new Vector3(
      arm * (br + bl - fl - fr),
      0.01 * (fl - fr + br - bl),
      arm * (fr + br - fl - bl),
    );
    torque.addScaledVector(this.omega.clone().applyQuaternion(inv), -0.002);
    torque.x /= 0.01;
    torque.y /= 0.019;
    torque.z /= 0.01;
    this.omega.addScaledVector(torque.applyQuaternion(this.rotation), dt);
    const speed = this.omega.length();
    if (speed > 1e-10) {
      const turn = new Quaternion().setFromAxisAngle(
        this.omega.clone().divideScalar(speed),
        speed * dt,
      );
      this.rotation.premultiply(turn).normalize();
    }
    this.ticks++;
    if (this.position.y <= 0.06) this.ended = 'Ground contact';
    else if (this.error > 6) this.ended = 'Outside the flight area';
    if (
      this.gustStart !== null &&
      this.recoveredAt === null &&
      !this.pulseTicks
    ) {
      this.quietTicks =
        this.error <= 0.15 && this.velocity.length() <= 0.1
          ? this.quietTicks + 1
          : 0;
      if (this.quietTicks >= 25) this.recoveredAt = this.time - this.gustStart;
    }
  }
}
