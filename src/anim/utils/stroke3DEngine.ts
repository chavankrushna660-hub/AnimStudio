import { VectorObject } from '../types';

export function build3DSoulFromVectorObject(obj: VectorObject) {
  const pts = obj.points || [];
  const depth = obj.depth3D || 24;
  return {
    id: obj.id,
    depth,
    points3D: pts.map((p, idx) => ({
      x: p.x,
      y: p.y,
      z: Math.sin((idx / Math.max(1, pts.length)) * Math.PI) * depth * 0.5,
    })),
  };
}
