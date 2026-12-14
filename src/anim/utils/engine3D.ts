import { Point } from '../types';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Face3D {
  indices: number[];
  color?: string;
}

const DAILY_LIMIT_MAX = 50;

export function getDailyLimitStatus(email: string): { allowed: boolean; count: number; max: number } {
  const key = `animstudio_3d_limit_${email || 'guest'}_${new Date().toISOString().slice(0, 10)}`;
  let count = 0;
  try {
    count = parseInt(window.localStorage.getItem(key) || '0', 10) || 0;
  } catch {
    count = 0;
  }
  return { allowed: count < DAILY_LIMIT_MAX, count, max: DAILY_LIMIT_MAX };
}

export function incrementDailyLimit(email: string): void {
  const key = `animstudio_3d_limit_${email || 'guest'}_${new Date().toISOString().slice(0, 10)}`;
  try {
    const cur = parseInt(window.localStorage.getItem(key) || '0', 10) || 0;
    window.localStorage.setItem(key, String(cur + 1));
  } catch {
    // Ignore storage block
  }
}

export function generate3DGeometry(type: 'car' | 'character' | 'chair' | 'sphere' | 'box' | 'sword') {
  const vertices: Vec3[] = [];
  const faces: Face3D[] = [];
  const bones: any[] = [];

  if (type === 'sphere') {
    const stacks = 10;
    const slices = 14;
    const r = 45;
    for (let i = 0; i <= stacks; i++) {
      const phi = (i * Math.PI) / stacks;
      for (let j = 0; j < slices; j++) {
        const theta = (j * 2 * Math.PI) / slices;
        vertices.push({
          x: r * Math.sin(phi) * Math.cos(theta),
          y: r * Math.cos(phi),
          z: r * Math.sin(phi) * Math.sin(theta),
        });
      }
    }
    for (let i = 0; i < stacks; i++) {
      for (let j = 0; j < slices; j++) {
        const nextJ = (j + 1) % slices;
        const a = i * slices + j;
        const b = i * slices + nextJ;
        const c = (i + 1) * slices + nextJ;
        const d = (i + 1) * slices + j;
        faces.push({ indices: [a, b, c, d], color: '#f59e0b' });
      }
    }
  } else {
    // Procedural multi-part box geometry customized per model preset
    const addBox = (cx: number, cy: number, cz: number, w: number, h: number, d: number, color: string) => {
      const base = vertices.length;
      const hw = w / 2, hh = h / 2, hd = d / 2;
      vertices.push(
        { x: cx - hw, y: cy - hh, z: cz - hd },
        { x: cx + hw, y: cy - hh, z: cz - hd },
        { x: cx + hw, y: cy + hh, z: cz - hd },
        { x: cx - hw, y: cy + hh, z: cz - hd },
        { x: cx - hw, y: cy - hh, z: cz + hd },
        { x: cx + hw, y: cy - hh, z: cz + hd },
        { x: cx + hw, y: cy + hh, z: cz + hd },
        { x: cx - hw, y: cy + hh, z: cz + hd }
      );
      faces.push(
        { indices: [base + 0, base + 1, base + 2, base + 3], color },
        { indices: [base + 5, base + 4, base + 7, base + 6], color },
        { indices: [base + 4, base + 0, base + 3, base + 7], color },
        { indices: [base + 1, base + 5, base + 6, base + 2], color },
        { indices: [base + 4, base + 5, base + 1, base + 0], color },
        { indices: [base + 3, base + 2, base + 6, base + 7], color }
      );
    };

    if (type === 'car') {
      addBox(0, 10, 0, 90, 24, 44, '#ef4444');
      addBox(-5, -10, 0, 48, 22, 38, '#fca5a5');
      addBox(-28, 22, 22, 18, 18, 8, '#171717');
      addBox(28, 22, 22, 18, 18, 8, '#171717');
      addBox(-28, 22, -22, 18, 18, 8, '#171717');
      addBox(28, 22, -22, 18, 18, 8, '#171717');
    } else if (type === 'character') {
      addBox(0, -45, 0, 26, 26, 26, '#fbbf24');
      addBox(0, -8, 0, 32, 42, 18, '#3b82f6');
      addBox(-26, -8, 0, 12, 36, 12, '#fbbf24');
      addBox(26, -8, 0, 12, 36, 12, '#fbbf24');
      addBox(-10, 34, 0, 13, 38, 14, '#1e3a8a');
      addBox(10, 34, 0, 13, 38, 14, '#1e3a8a');
      bones.push({ id: 'spine', from: { x: 0, y: 12, z: 0 }, to: { x: 0, y: -32, z: 0 } });
    } else if (type === 'chair') {
      addBox(0, 5, 0, 46, 8, 46, '#b45309');
      addBox(0, -24, -20, 46, 52, 7, '#92400e');
      addBox(-19, 28, -19, 7, 40, 7, '#78350f');
      addBox(19, 28, -19, 7, 40, 7, '#78350f');
      addBox(-19, 28, 19, 7, 40, 7, '#78350f');
      addBox(19, 28, 19, 7, 40, 7, '#78350f');
    } else if (type === 'sword') {
      addBox(0, -28, 0, 12, 86, 4, '#cbd5e1');
      addBox(0, 18, 0, 44, 8, 10, '#f59e0b');
      addBox(0, 36, 0, 10, 28, 10, '#78350f');
    } else {
      addBox(0, 0, 0, 72, 72, 72, '#f59e0b');
    }
  }

  return { vertices, faces, bones };
}

export function extrude2DTo3D(
  points: Point[],
  fillColor: string = '#f59e0b',
  strokeColor: string = '#000000',
  depth: number = 40,
  _bevel: boolean = false,
  _steps: number = 10,
  _fillGaps: boolean = false,
  _strokeWidth: number = 4
) {
  if (!points || points.length < 2) {
    return {
      vertices: [],
      faces: [],
      center: { x: 0, y: 0 },
    };
  }
  let cx = 0, cy = 0;
  const step = Math.max(1, Math.floor(points.length / 48));
  const sampled: Point[] = [];
  for (let i = 0; i < points.length; i += step) {
    sampled.push(points[i]);
    cx += points[i].x;
    cy += points[i].y;
  }
  cx /= sampled.length;
  cy /= sampled.length;

  const halfD = depth * 0.5;
  const vertices: Vec3[] = [];
  const n = sampled.length;
  for (let i = 0; i < n; i++) {
    vertices.push({ x: sampled[i].x - cx, y: sampled[i].y - cy, z: -halfD });
  }
  for (let i = 0; i < n; i++) {
    vertices.push({ x: sampled[i].x - cx, y: sampled[i].y - cy, z: halfD });
  }

  const faces: Face3D[] = [];
  const frontIdx: number[] = [];
  const backIdx: number[] = [];
  for (let i = 0; i < n; i++) {
    frontIdx.push(i);
    backIdx.push(n + (n - 1 - i));
    const next = (i + 1) % n;
    faces.push({
      indices: [i, next, n + next, n + i],
      color: strokeColor || fillColor || '#f59e0b',
    });
  }
  if (n >= 3) {
    faces.push({ indices: frontIdx, color: fillColor || '#f59e0b' });
    faces.push({ indices: backIdx, color: fillColor || '#d97706' });
  }

  return { vertices, faces, center: { x: cx, y: cy } };
}
