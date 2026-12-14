import { Point } from '../types';

/**
 * Extracts a clean silhouette polygon contour from an HTMLImageElement (PNG with transparency)
 */
export function extractPNGSilhouetteContour(img: HTMLImageElement, targetW: number, targetH: number): Point[] {
  try {
    const sampleSize = 64;
    const canvas = document.createElement('canvas');
    canvas.width = sampleSize;
    canvas.height = sampleSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) return [];
    ctx.drawImage(img, 0, 0, sampleSize, sampleSize);
    const data = ctx.getImageData(0, 0, sampleSize, sampleSize).data;

    // Sample radial boundary points around center
    const cx = sampleSize / 2;
    const cy = sampleSize / 2;
    const rays = 36;
    const contour: Point[] = [];
    for (let i = 0; i < rays; i++) {
      const angle = (i * Math.PI * 2) / rays;
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      let maxR = sampleSize * 0.15;
      for (let r = sampleSize * 0.5; r >= 2; r -= 1) {
        const px = Math.round(cx + dx * r);
        const py = Math.round(cy + dy * r);
        if (px >= 0 && px < sampleSize && py >= 0 && py < sampleSize) {
          const alpha = data[(py * sampleSize + px) * 4 + 3];
          if (alpha > 20) {
            maxR = r;
            break;
          }
        }
      }
      contour.push({
        x: ((cx + dx * maxR) / sampleSize - 0.5) * targetW,
        y: ((cy + dy * maxR) / sampleSize - 0.5) * targetH,
      });
    }
    if (contour.length > 2) contour.push({ ...contour[0] });
    return contour;
  } catch {
    return [
      { x: -targetW / 2, y: -targetH / 2 },
      { x: targetW / 2, y: -targetH / 2 },
      { x: targetW / 2, y: targetH / 2 },
      { x: -targetW / 2, y: targetH / 2 },
      { x: -targetW / 2, y: -targetH / 2 },
    ];
  }
}
