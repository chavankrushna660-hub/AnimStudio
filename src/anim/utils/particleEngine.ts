import { ParticleEmitter, ParticlePreset } from '../types';
import { INSTANCE_STRIDE } from './hyperEngine';

export function hexToRgbNorm(hex: string): [number, number, number] {
  const clean = (hex || '#ffffff').replace('#', '');
  const full = clean.length === 3
    ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
    : clean.padEnd(6, '0');
  const num = parseInt(full.slice(0, 6), 16) || 0xffffff;
  return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
}

export function createParticlePreset(preset: ParticlePreset, x: number, y: number): ParticleEmitter {
  const baseId = `prt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const seed = Math.floor(Math.random() * 100000);

  switch (preset) {
    case 'fire':
      return {
        id: baseId, name: 'Fire Emitter', preset, x, y, width: 42,
        rate: 160, lifetime: 1.1, speed: 120, angle: -90, spread: 28,
        gravity: -45, wind: 8, startSize: 16, endSize: 3,
        startColor: '#fde047', endColor: '#ef4444', opacity: 0.9,
        blendMode: 'lighter', seed, enabled: true,
      };
    case 'rain':
      return {
        id: baseId, name: 'Rain Storm', preset, x, y: Math.max(20, y - 180), width: 700,
        rate: 320, lifetime: 1.4, speed: 460, angle: 96, spread: 6,
        gravity: 300, wind: -45, startSize: 12, endSize: 10,
        startColor: '#7dd3fc', endColor: '#38bdf8', opacity: 0.72,
        blendMode: 'normal', seed, enabled: true,
      };
    case 'snow':
      return {
        id: baseId, name: 'Snowfall', preset, x, y: Math.max(20, y - 180), width: 720,
        rate: 140, lifetime: 4.5, speed: 65, angle: 90, spread: 35,
        gravity: 18, wind: 22, startSize: 7, endSize: 4,
        startColor: '#ffffff', endColor: '#e0f2fe', opacity: 0.88,
        blendMode: 'normal', seed, enabled: true,
      };
    case 'sparks':
      return {
        id: baseId, name: 'Sparks Burst', preset, x, y, width: 12,
        rate: 220, lifetime: 0.9, speed: 240, angle: -90, spread: 140,
        gravity: 340, wind: 0, startSize: 6, endSize: 1.5,
        startColor: '#fef08a', endColor: '#f97316', opacity: 0.95,
        blendMode: 'lighter', seed, enabled: true,
      };
    case 'smoke':
      return {
        id: baseId, name: 'Soft Smoke', preset, x, y, width: 32,
        rate: 65, lifetime: 2.6, speed: 55, angle: -90, spread: 38,
        gravity: -15, wind: 18, startSize: 14, endSize: 42,
        startColor: '#a3a3a3', endColor: '#525252', opacity: 0.45,
        blendMode: 'normal', seed, enabled: true,
      };
    case 'confetti':
      return {
        id: baseId, name: 'Confetti Party', preset, x, y, width: 220,
        rate: 150, lifetime: 2.8, speed: 180, angle: -90, spread: 110,
        gravity: 165, wind: 12, startSize: 9, endSize: 7,
        startColor: '#f43f5e', endColor: '#38bdf8', opacity: 0.95,
        blendMode: 'normal', seed, enabled: true,
      };
    case 'magic':
    default:
      return {
        id: baseId, name: 'Magic Dust', preset: 'magic', x, y, width: 140,
        rate: 130, lifetime: 2.0, speed: 50, angle: -90, spread: 360,
        gravity: -12, wind: 0, startSize: 10, endSize: 2,
        startColor: '#c084fc', endColor: '#22d3ee', opacity: 0.92,
        blendMode: 'lighter', seed, enabled: true,
      };
  }
}

// Fast deterministic hash for frame-reproducible particle physics
function hash01(n: number): number {
  let x = (n | 0) ^ 0x27d4eb2d;
  x = Math.imul(x ^ (x >>> 15), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

const CONFETTI_COLORS: [number, number, number][] = [
  [0.96, 0.25, 0.37],
  [0.98, 0.75, 0.14],
  [0.20, 0.83, 0.60],
  [0.22, 0.74, 0.97],
  [0.75, 0.52, 0.99],
];

/**
 * Deterministically evaluates all active particle emitters at `(frameIndex, fps)`
 * directly into a packed GPU Float32Array (zero GC allocation per frame).
 */
export function evaluateParticlesToGpuBuffer(
  emitters: ParticleEmitter[],
  frameIndex: number,
  fps: number,
  targetBuffer: Float32Array,
  additiveFilter: boolean
): number {
  if (!emitters || emitters.length === 0) return 0;
  const tNow = Math.max(0.4, frameIndex / Math.max(1, fps) + 2.0); // pre-warmed by 2s so frame 0 looks alive!
  const maxParticles = Math.floor(targetBuffer.length / INSTANCE_STRIDE);
  let count = 0;

  for (let eIdx = 0; eIdx < emitters.length; eIdx++) {
    const em = emitters[eIdx];
    if (!em.enabled) continue;
    const isAdditive = em.blendMode === 'lighter' || em.blendMode === 'screen';
    if (isAdditive !== additiveFilter) continue;

    const rate = Math.max(1, Math.min(2000, em.rate));
    const life = Math.max(0.1, em.lifetime);
    const totalWindow = Math.min(4000, Math.ceil(rate * life));
    const dtSpawn = 1 / rate;
    const latestSlot = Math.floor(tNow * rate);
    const firstSlot = Math.max(0, latestSlot - totalWindow);

    const [sr, sg, sb] = hexToRgbNorm(em.startColor);
    const [er, eg, eb] = hexToRgbNorm(em.endColor);
    const baseAngleRad = (em.angle * Math.PI) / 180;
    const spreadRad = (em.spread * Math.PI) / 180;

    for (let slot = firstSlot; slot <= latestSlot; slot++) {
      if (count >= maxParticles) break;
      const spawnTime = slot * dtSpawn;
      const age = tNow - spawnTime;
      if (age < 0 || age > life) continue;

      const u = age / life;
      const sBase = slot * 17 + em.seed * 31;
      const r1 = hash01(sBase + 1);
      const r2 = hash01(sBase + 2);
      const r3 = hash01(sBase + 3);
      const r4 = hash01(sBase + 4);

      const pLife = life * (0.65 + r4 * 0.55);
      if (age > pLife) continue;
      const lu = age / pLife;

      const ang = baseAngleRad + (r1 - 0.5) * spreadRad;
      const spd = em.speed * (0.6 + r2 * 0.8);
      const vx0 = Math.cos(ang) * spd;
      const vy0 = Math.sin(ang) * spd;

      const startX = em.x + (r3 - 0.5) * em.width;
      const startY = em.y;

      const sway = em.preset === 'snow' ? Math.sin(age * 3.0 + r1 * 6.28) * 18 : 0;
      const px = startX + vx0 * age + 0.5 * em.wind * age * age + sway;
      const py = startY + vy0 * age + 0.5 * em.gravity * age * age;

      const sz = em.startSize + (em.endSize - em.startSize) * lu;
      const alpha = em.opacity * Math.sin(Math.min(1, lu * 5) * Math.PI * 0.5) * (1 - lu);

      let cr = sr + (er - sr) * lu;
      let cg = sg + (eg - sg) * lu;
      let cb = sb + (eb - sb) * lu;
      let shapeType = 4; // soft glow
      let sizeX = sz;
      let sizeY = sz;
      let rot = r1 * Math.PI * 2 + age * (r2 - 0.5) * 4;

      if (em.preset === 'rain') {
        shapeType = 3; // capsule streak
        sizeX = sz * 1.4;
        sizeY = sz * 0.16;
        rot = Math.atan2(vy0 + em.gravity * age, vx0 + em.wind * age);
      } else if (em.preset === 'confetti') {
        shapeType = 1; // crisp box
        sizeX = sz;
        sizeY = sz * 0.55;
        const cc = CONFETTI_COLORS[slot % CONFETTI_COLORS.length];
        cr = cc[0]; cg = cc[1]; cb = cc[2];
      } else if (em.preset === 'sparks') {
        shapeType = 3;
        sizeX = sz * 1.5;
        sizeY = sz * 0.35;
        rot = Math.atan2(vy0 + em.gravity * age, vx0 + em.wind * age);
      } else if (em.preset === 'snow') {
        shapeType = 0; // circle
      }

      const off = count * INSTANCE_STRIDE;
      targetBuffer[off] = px;
      targetBuffer[off + 1] = py;
      targetBuffer[off + 2] = sizeX;
      targetBuffer[off + 3] = sizeY;
      targetBuffer[off + 4] = rot;
      targetBuffer[off + 5] = cr;
      targetBuffer[off + 6] = cg;
      targetBuffer[off + 7] = cb;
      targetBuffer[off + 8] = Math.max(0, Math.min(1, alpha));
      targetBuffer[off + 9] = shapeType;
      count++;
    }
  }

  return count;
}
