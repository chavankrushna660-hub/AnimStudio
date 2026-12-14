import { VectorObject } from '../types';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function getInterpolatedObjects(
  fromObjects: { [id: string]: VectorObject },
  toObjects: { [id: string]: VectorObject },
  t: number
): { [id: string]: VectorObject } {
  if (t <= 0 || !toObjects) return fromObjects;
  if (t >= 1) return toObjects;

  const result: { [id: string]: VectorObject } = {};
  const ids = Object.keys(fromObjects);
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    const a = fromObjects[id];
    const b = toObjects[id];
    if (!b) {
      result[id] = a;
      continue;
    }

    const interpTransform = {
      ...a.transform,
      x: lerp(a.transform.x, b.transform.x, t),
      y: lerp(a.transform.y, b.transform.y, t),
      rotation: lerp(a.transform.rotation, b.transform.rotation, t),
      scaleX: lerp(a.transform.scaleX, b.transform.scaleX, t),
      scaleY: lerp(a.transform.scaleY, b.transform.scaleY, t),
    };

    let interpPoints = a.points;
    if (a.points && b.points && a.points.length === b.points.length && a.points.length <= 2000) {
      interpPoints = new Array(a.points.length);
      for (let p = 0; p < a.points.length; p++) {
        interpPoints[p] = {
          x: lerp(a.points[p].x, b.points[p].x, t),
          y: lerp(a.points[p].y, b.points[p].y, t),
          pressure: a.points[p].pressure,
        };
      }
    }

    result[id] = {
      ...a,
      opacity: lerp(a.opacity ?? 1, b.opacity ?? 1, t),
      transform: interpTransform,
      points: interpPoints,
    };
  }
  return result;
}
