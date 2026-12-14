import { Point } from '../types';

export interface MWPTransformPoint {
  id: string;
  x: number;
  y: number;
  radius?: number;
}

export interface MeshWarpPuppetState {
  activeMode: 'pins' | 'transform' | 'extrude' | 'cage';
  transformPoints: MWPTransformPoint[];
  hudBoxPosition: { x: number; y: number };
  hudTransformProperty: 'rotate' | 'scale' | 'height' | 'width' | 'skew' | 'move';
  hudIncrementValue: number;
  hudDecrementValue: number;
  hudAxis: 'x' | 'y' | 'z' | 'all';
  isDeleteMode: boolean;
  influenceRadius: number;
  extrudeDepth: number;
}

export const initialMWPState: MeshWarpPuppetState = {
  activeMode: 'transform',
  transformPoints: [],
  hudBoxPosition: { x: 120, y: 120 },
  hudTransformProperty: 'scale',
  hudIncrementValue: 0,
  hudDecrementValue: 0,
  hudAxis: 'all',
  isDeleteMode: false,
  influenceRadius: 120,
  extrudeDepth: 20,
};

export function applyStrictTransformByPoints(
  originalPoints: Point[],
  controlPoints: MWPTransformPoint[],
  property: 'rotate' | 'scale' | 'height' | 'width' | 'skew' | 'move',
  netValue: number,
  axis: 'x' | 'y' | 'z' | 'all'
): Point[] {
  if (!originalPoints || originalPoints.length === 0 || !controlPoints || controlPoints.length === 0 || netValue === 0) {
    return originalPoints.map(p => ({ ...p }));
  }

  let cx = 0, cy = 0;
  for (const cp of controlPoints) {
    cx += cp.x;
    cy += cp.y;
  }
  cx /= controlPoints.length;
  cy /= controlPoints.length;

  return originalPoints.map(pt => {
    let maxWeight = 0;
    for (const cp of controlPoints) {
      const r = cp.radius || 140;
      const dist = Math.hypot(pt.x - cp.x, pt.y - cp.y);
      if (dist < r) {
        const w = Math.pow(1 - dist / r, 2);
        if (w > maxWeight) maxWeight = w;
      }
    }
    if (maxWeight <= 0) return { ...pt };

    let x = pt.x - cx;
    let y = pt.y - cy;
    const val = netValue * maxWeight;

    if (property === 'move') {
      if (axis === 'x' || axis === 'all') x += val * 2;
      if (axis === 'y' || axis === 'all') y += val * 2;
    } else if (property === 'scale') {
      const s = 1 + val * 0.02;
      if (axis === 'x' || axis === 'all') x *= s;
      if (axis === 'y' || axis === 'all') y *= s;
    } else if (property === 'width') {
      x *= 1 + val * 0.02;
    } else if (property === 'height') {
      y *= 1 + val * 0.02;
    } else if (property === 'rotate') {
      const rad = (val * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const nx = x * cos - y * sin;
      const ny = x * sin + y * cos;
      x = nx;
      y = ny;
    } else if (property === 'skew') {
      x += y * (val * 0.015);
    }

    return { ...pt, x: x + cx, y: y + cy };
  });
}

export function applyStrictExtrude(points: Point[], depth: number = 20): Point[] {
  return points.map(p => ({ ...p, z: (p.z || 0) + depth }));
}
