import { EngineRenderMode, EngineStats, Point, VectorObject } from '../types';
import { calculateBoundingBox, simplifyDouglasPeucker } from './math';

/* ============================================================================
 * 1. SPATIAL QUADTREE (O(log N) Viewport Culling & Hit-Testing for 100k+ Objs)
 * ============================================================================ */

export interface SpatialBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface SpatialItem<T = string> {
  id: T;
  bounds: SpatialBounds;
}

class QuadNode<T> {
  bounds: SpatialBounds;
  depth: number;
  items: SpatialItem<T>[] = [];
  children: QuadNode<T>[] | null = null;

  constructor(bounds: SpatialBounds, depth: number) {
    this.bounds = bounds;
    this.depth = depth;
  }
}

export class SpatialQuadtree<T = string> {
  private root: QuadNode<T>;
  private maxItems: number;
  private maxDepth: number;
  public nodeCount = 1;

  constructor(bounds: SpatialBounds, maxItems = 24, maxDepth = 8) {
    this.root = new QuadNode<T>(bounds, 0);
    this.maxItems = maxItems;
    this.maxDepth = maxDepth;
  }

  public clear(bounds?: SpatialBounds) {
    this.root = new QuadNode<T>(bounds || this.root.bounds, 0);
    this.nodeCount = 1;
  }

  private intersects(a: SpatialBounds, b: SpatialBounds): boolean {
    return a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;
  }

  private subdivide(node: QuadNode<T>) {
    const { minX, minY, maxX, maxY } = node.bounds;
    const midX = (minX + maxX) * 0.5;
    const midY = (minY + maxY) * 0.5;
    const d = node.depth + 1;
    node.children = [
      new QuadNode<T>({ minX, minY, maxX: midX, maxY: midY }, d),
      new QuadNode<T>({ minX: midX, minY, maxX, maxY: midY }, d),
      new QuadNode<T>({ minX, minY: midY, maxX: midX, maxY }, d),
      new QuadNode<T>({ minX: midX, minY: midY, maxX, maxY }, d),
    ];
    this.nodeCount += 4;
  }

  public insert(item: SpatialItem<T>) {
    this.insertInto(this.root, item);
  }

  private insertInto(node: QuadNode<T>, item: SpatialItem<T>) {
    if (!this.intersects(node.bounds, item.bounds)) return;
    if (!node.children) {
      node.items.push(item);
      if (node.items.length > this.maxItems && node.depth < this.maxDepth) {
        this.subdivide(node);
        const existing = node.items;
        node.items = [];
        for (let i = 0; i < existing.length; i++) {
          this.pushToChildren(node, existing[i]);
        }
      }
      return;
    }
    this.pushToChildren(node, item);
  }

  private pushToChildren(node: QuadNode<T>, item: SpatialItem<T>) {
    const children = node.children!;
    let fitIndex = -1;
    let fitCount = 0;
    for (let i = 0; i < 4; i++) {
      if (this.intersects(children[i].bounds, item.bounds)) {
        fitIndex = i;
        fitCount++;
      }
    }
    if (fitCount === 1 && fitIndex !== -1) {
      this.insertInto(children[fitIndex], item);
    } else {
      // Straddles quadrants: keep in parent node so each item is visited once
      node.items.push(item);
    }
  }

  public queryRect(rect: SpatialBounds, out: T[] = []): T[] {
    this.queryNode(this.root, rect, out);
    return out;
  }

  private queryNode(node: QuadNode<T>, rect: SpatialBounds, out: T[]) {
    if (!this.intersects(node.bounds, rect)) return;
    for (let i = 0; i < node.items.length; i++) {
      const it = node.items[i];
      if (this.intersects(it.bounds, rect)) {
        out.push(it.id);
      }
    }
    if (node.children) {
      for (let i = 0; i < 4; i++) {
        this.queryNode(node.children[i], rect, out);
      }
    }
  }

  public queryPoint(x: number, y: number, radius = 8): T[] {
    return this.queryRect({
      minX: x - radius,
      minY: y - radius,
      maxX: x + radius,
      maxY: y + radius,
    });
  }
}

/* ============================================================================
 * 2. IMPERATIVE BULK SCENE STORE (Handles 100,000+ Live Animated Objects)
 *    Flat Float32Array memory layout: zero React diffing overhead, zero GC!
 *    Stride = 10 floats per instance:
 *    [0]=x, [1]=y, [2]=sizeX, [3]=sizeY, [4]=rotation,
 *    [5]=r, [6]=g, [7]=b, [8]=a, [9]=shapeType (0=circle,1=box,2=tri,3=capsule,4=softGlow)
 * ============================================================================ */

export const INSTANCE_STRIDE = 10;

export class BulkSceneStore {
  public capacity = 120000;
  public count = 0;
  public revision = 0;

  // Base static/initial state + animation kinematics
  public baseX: Float32Array;
  public baseY: Float32Array;
  public sizeX: Float32Array;
  public sizeY: Float32Array;
  public baseRot: Float32Array;
  public vx: Float32Array;
  public vy: Float32Array;
  public vRot: Float32Array;
  public phase: Float32Array;
  public r: Float32Array;
  public g: Float32Array;
  public b: Float32Array;
  public a: Float32Array;
  public shapeType: Float32Array;

  // Packed GPU-ready buffer for visible culled instances
  public gpuBuffer: Float32Array;
  public visibleCount = 0;
  public culledCount = 0;

  // Spatial bucket grid for ultra-fast O(1) chunk culling of 100k bulk objects
  private gridCols = 32;
  private gridRows = 32;
  private worldMinX = -2000;
  private worldMinY = -2000;
  private worldW = 6000;
  private worldH = 5000;
  private buckets: Int32Array[] = [];
  private bucketCounts: Int32Array;

  constructor(capacity = 120000) {
    this.capacity = capacity;
    this.baseX = new Float32Array(capacity);
    this.baseY = new Float32Array(capacity);
    this.sizeX = new Float32Array(capacity);
    this.sizeY = new Float32Array(capacity);
    this.baseRot = new Float32Array(capacity);
    this.vx = new Float32Array(capacity);
    this.vy = new Float32Array(capacity);
    this.vRot = new Float32Array(capacity);
    this.phase = new Float32Array(capacity);
    this.r = new Float32Array(capacity);
    this.g = new Float32Array(capacity);
    this.b = new Float32Array(capacity);
    this.a = new Float32Array(capacity);
    this.shapeType = new Float32Array(capacity);
    this.gpuBuffer = new Float32Array(capacity * INSTANCE_STRIDE);
    this.bucketCounts = new Int32Array(this.gridCols * this.gridRows);
  }

  public clear() {
    this.count = 0;
    this.visibleCount = 0;
    this.culledCount = 0;
    this.buckets = [];
    this.bucketCounts.fill(0);
    this.revision++;
  }

  /**
   * Spawns up to 100,000+ rich, colorful animated vector shapes & stroke capsules
   * arranged in organic galaxy spirals + clustered brush ribbons across the artboard.
   */
  public spawnStressTest(targetCount: number, artboardW: number, artboardH: number) {
    const n = Math.min(targetCount, this.capacity);
    this.count = n;
    const cx = artboardW * 0.5;
    const cy = artboardH * 0.5;
    const spreadX = artboardW * 0.92;
    const spreadY = artboardH * 0.92;

    // Vibrant curated studio palette
    const palette: [number, number, number][] = [
      [0.96, 0.62, 0.04], // amber
      [0.22, 0.74, 0.97], // sky
      [0.96, 0.25, 0.37], // rose
      [0.20, 0.83, 0.60], // emerald
      [0.65, 0.55, 0.98], // violet
      [0.99, 0.88, 0.28], // yellow
      [0.98, 0.45, 0.09], // orange
    ];

    // Fast deterministic PRNG (Mulberry32)
    let seed = 0x1337beef ^ n;
    const rand = () => {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    for (let i = 0; i < n; i++) {
      const mode = i % 5;
      let x = 0;
      let y = 0;
      if (mode < 2) {
        // Organic spiral bands
        const t = (i / n) * Math.PI * 16;
        const rad = Math.sqrt(rand()) * Math.min(spreadX, spreadY) * 0.48;
        x = cx + Math.cos(t + rand() * 0.4) * rad * (artboardW / Math.max(1, artboardH));
        y = cy + Math.sin(t + rand() * 0.4) * rad;
      } else {
        // Distributed vector field across entire artboard
        x = (rand() - 0.5) * spreadX + cx;
        y = (rand() - 0.5) * spreadY + cy;
      }

      const shape = i % 4; // 0=circle, 1=rounded rect, 2=triangle, 3=stroke capsule
      const baseSize = n >= 50000 ? 2.2 + rand() * 5.2 : 3.5 + rand() * 8.5;
      this.baseX[i] = x;
      this.baseY[i] = y;
      this.sizeX[i] = shape === 3 ? baseSize * 2.6 : baseSize;
      this.sizeY[i] = shape === 3 ? baseSize * 0.45 : baseSize;
      this.baseRot[i] = rand() * Math.PI * 2;
      this.vx[i] = (rand() - 0.5) * 14;
      this.vy[i] = (rand() - 0.5) * 14;
      this.vRot[i] = (rand() - 0.5) * 1.8;
      this.phase[i] = rand() * Math.PI * 2;

      const col = palette[i % palette.length];
      this.r[i] = col[0];
      this.g[i] = col[1];
      this.b[i] = col[2];
      this.a[i] = 0.72 + rand() * 0.25;
      this.shapeType[i] = shape;
    }

    this.rebuildSpatialGrid(artboardW, artboardH);
    this.revision++;
  }

  private rebuildSpatialGrid(artboardW: number, artboardH: number) {
    this.worldMinX = -artboardW * 0.5;
    this.worldMinY = -artboardH * 0.5;
    this.worldW = Math.max(100, artboardW * 2);
    this.worldH = Math.max(100, artboardH * 2);
    const totalCells = this.gridCols * this.gridRows;
    this.bucketCounts.fill(0);

    const invW = this.gridCols / this.worldW;
    const invH = this.gridRows / this.worldH;

    for (let i = 0; i < this.count; i++) {
      const col = Math.max(0, Math.min(this.gridCols - 1, Math.floor((this.baseX[i] - this.worldMinX) * invW)));
      const row = Math.max(0, Math.min(this.gridRows - 1, Math.floor((this.baseY[i] - this.worldMinY) * invH)));
      this.bucketCounts[row * this.gridCols + col]++;
    }

    this.buckets = new Array(totalCells);
    const writeIdx = new Int32Array(totalCells);
    for (let c = 0; c < totalCells; c++) {
      this.buckets[c] = new Int32Array(this.bucketCounts[c]);
    }

    for (let i = 0; i < this.count; i++) {
      const col = Math.max(0, Math.min(this.gridCols - 1, Math.floor((this.baseX[i] - this.worldMinX) * invW)));
      const row = Math.max(0, Math.min(this.gridRows - 1, Math.floor((this.baseY[i] - this.worldMinY) * invH)));
      const cell = row * this.gridCols + col;
      this.buckets[cell][writeIdx[cell]++] = i;
    }
  }

  /**
   * Evaluates visible instances inside the camera frustum at animation time `tSec`
   * with optional LOD stride when rapidly panning/zooming ultra-large scenes.
   */
  public packVisibleInstances(
    viewBounds: SpatialBounds,
    tSec: number,
    lodStep = 1
  ): number {
    if (this.count === 0) {
      this.visibleCount = 0;
      this.culledCount = 0;
      return 0;
    }

    const invW = this.gridCols / this.worldW;
    const invH = this.gridRows / this.worldH;
    const pad = 36;

    const minCol = Math.max(0, Math.min(this.gridCols - 1, Math.floor((viewBounds.minX - pad - this.worldMinX) * invW)));
    const maxCol = Math.max(0, Math.min(this.gridCols - 1, Math.floor((viewBounds.maxX + pad - this.worldMinX) * invW)));
    const minRow = Math.max(0, Math.min(this.gridRows - 1, Math.floor((viewBounds.minY - pad - this.worldMinY) * invH)));
    const maxRow = Math.max(0, Math.min(this.gridRows - 1, Math.floor((viewBounds.maxY + pad - this.worldMinY) * invH)));

    const buf = this.gpuBuffer;
    const step = Math.max(1, lodStep | 0);
    let outCount = 0;
    const animateMotion = tSec > 0.0001;

    for (let row = minRow; row <= maxRow; row++) {
      const rowOffset = row * this.gridCols;
      for (let col = minCol; col <= maxCol; col++) {
        const bucket = this.buckets[rowOffset + col];
        if (!bucket || bucket.length === 0) continue;
        for (let j = 0; j < bucket.length; j += step) {
          const idx = bucket[j];
          let x = this.baseX[idx];
          let y = this.baseY[idx];
          let rot = this.baseRot[idx];

          if (animateMotion) {
            const ph = this.phase[idx];
            x += Math.sin(tSec * 1.6 + ph) * this.vx[idx];
            y += Math.cos(tSec * 1.4 + ph) * this.vy[idx];
            rot += tSec * this.vRot[idx];
          }

          if (
            x < viewBounds.minX - pad ||
            x > viewBounds.maxX + pad ||
            y < viewBounds.minY - pad ||
            y > viewBounds.maxY + pad
          ) {
            continue;
          }

          const off = outCount * INSTANCE_STRIDE;
          buf[off] = x;
          buf[off + 1] = y;
          buf[off + 2] = this.sizeX[idx] * (step > 1 ? 1.15 : 1.0);
          buf[off + 3] = this.sizeY[idx] * (step > 1 ? 1.15 : 1.0);
          buf[off + 4] = rot;
          buf[off + 5] = this.r[idx];
          buf[off + 6] = this.g[idx];
          buf[off + 7] = this.b[idx];
          buf[off + 8] = this.a[idx];
          buf[off + 9] = this.shapeType[idx];
          outCount++;
        }
      }
    }

    this.visibleCount = outCount;
    this.culledCount = Math.max(0, this.count - outCount);
    return outCount;
  }
}

/* ============================================================================
 * 3. OFFSCREEN LAYER TILE CACHE & DYNAMIC LOD
 * ============================================================================ */

interface CachedLayerEntry {
  canvas: HTMLCanvasElement;
  revision: number;
  lod: number;
  width: number;
  height: number;
}

export class LayerTileCache {
  private cache = new Map<string, CachedLayerEntry>();

  public getOrRender(
    layerId: string,
    revision: number,
    lod: number,
    width: number,
    height: number,
    renderFn: (ctx: CanvasRenderingContext2D) => void
  ): HTMLCanvasElement | null {
    if (typeof document === 'undefined' || width <= 0 || height <= 0) return null;
    const existing = this.cache.get(layerId);
    if (
      existing &&
      existing.revision === revision &&
      existing.lod === lod &&
      existing.width === width &&
      existing.height === height
    ) {
      return existing.canvas;
    }

    const canvas = existing ? existing.canvas : document.createElement('canvas');
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.clearRect(0, 0, width, height);
    renderFn(ctx);

    this.cache.set(layerId, { canvas, revision, lod, width, height });
    return canvas;
  }

  public invalidateAll() {
    this.cache.clear();
  }
}

export function getLodPoints(points: Point[], lodLevel: number): Point[] {
  if (!points || points.length <= 12 || lodLevel <= 0) return points;
  const tol = lodLevel === 1 ? 1.5 : lodLevel === 2 ? 3.5 : 7.0;
  return simplifyDouglasPeucker(points, tol);
}

/* ============================================================================
 * 4. WEBGL2 GPU-INSTANCED VECTOR, STROKE & PARTICLE RENDERER
 *    Renders 100,000+ crisp SDF shapes, stroke capsules & particles in 1 draw call!
 * ============================================================================ */

const VERTEX_SHADER_SRC = `#version 300 es
precision highp float;

// Unit quad corner (-1..1)
layout(location = 0) in vec2 a_quad;

// Per-instance attributes (stride = 10 floats = 40 bytes)
layout(location = 1) in vec2 a_pos;
layout(location = 2) in vec2 a_size;
layout(location = 3) in float a_rot;
layout(location = 4) in vec4 a_color;
layout(location = 5) in float a_shape;

uniform vec2 u_resolution;
uniform vec2 u_camPos;
uniform float u_camZoom;
uniform float u_camRot;
uniform vec2 u_artboardCenter;

out vec2 v_uv;
out vec4 v_color;
out float v_shape;

void main() {
  float c = cos(a_rot);
  float s = sin(a_rot);
  vec2 local = a_quad * a_size;
  vec2 rotated = vec2(local.x * c - local.y * s, local.x * s + local.y * c);
  vec2 world = a_pos + rotated;

  // Apply Camera View Transform
  vec2 rel = world - u_camPos;
  float cc = cos(-u_camRot);
  float ss = sin(-u_camRot);
  vec2 camRotated = vec2(rel.x * cc - rel.y * ss, rel.x * ss + rel.y * cc);
  vec2 screen = camRotated * u_camZoom + u_artboardCenter;

  // Screen pixels -> NDC (-1..1, Y flipped)
  vec2 ndc = (screen / u_resolution) * 2.0 - 1.0;
  gl_Position = vec4(ndc.x, -ndc.y, 0.0, 1.0);

  v_uv = a_quad;
  v_color = a_color;
  v_shape = a_shape;
}
`;

const FRAGMENT_SHADER_SRC = `#version 300 es
precision mediump float;

in vec2 v_uv;
in vec4 v_color;
in float v_shape;

out vec4 outColor;

void main() {
  float alpha = v_color.a;
  int st = int(v_shape + 0.5);

  if (st == 0) {
    // Anti-aliased Circle
    float d = length(v_uv);
    float edge = 1.0 - smoothstep(0.84, 1.0, d);
    if (edge <= 0.01) discard;
    alpha *= edge;
  } else if (st == 1) {
    // Rounded Vector Box
    vec2 q = abs(v_uv) - vec2(0.75);
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.22;
    float edge = 1.0 - smoothstep(-0.06, 0.06, d);
    if (edge <= 0.01) discard;
    alpha *= edge;
  } else if (st == 2) {
    // Crisp Triangle
    vec2 p = v_uv;
    float d1 = p.y - 0.85;
    float d2 = -0.866 * p.x - 0.5 * p.y - 0.45;
    float d3 =  0.866 * p.x - 0.5 * p.y - 0.45;
    float d = max(d1, max(d2, d3));
    float edge = 1.0 - smoothstep(-0.08, 0.04, d);
    if (edge <= 0.01) discard;
    alpha *= edge;
  } else if (st == 3) {
    // Vector Stroke Capsule
    vec2 p = v_uv;
    p.x -= clamp(p.x, -0.65, 0.65);
    float d = length(p);
    float edge = 1.0 - smoothstep(0.28, 0.44, d);
    if (edge <= 0.01) discard;
    alpha *= edge;
  } else {
    // Soft Radial Particle Glow
    float d = length(v_uv);
    if (d > 1.0) discard;
    float glow = pow(1.0 - d, 1.8);
    alpha *= glow;
  }

  outColor = vec4(v_color.rgb * alpha, alpha);
}
`;

export class WebGL2HyperRenderer {
  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private instanceVbo: WebGLBuffer | null = null;
  private uResolution: WebGLUniformLocation | null = null;
  private uCamPos: WebGLUniformLocation | null = null;
  private uCamZoom: WebGLUniformLocation | null = null;
  private uCamRot: WebGLUniformLocation | null = null;
  private uArtboardCenter: WebGLUniformLocation | null = null;
  public isReady = false;

  constructor(canvas: HTMLCanvasElement) {
    try {
      const gl = canvas.getContext('webgl2', {
        alpha: true,
        antialias: true,
        premultipliedAlpha: true,
        preserveDrawingBuffer: true, // Required so video export compositing can read GPU canvas
        powerPreference: 'high-performance',
      });
      if (!gl) return;
      this.gl = gl;
      this.init(gl);
    } catch {
      this.isReady = false;
    }
  }

  private compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.warn('WebGL2 shader compile error:', gl.getShaderInfoLog(sh));
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  private init(gl: WebGL2RenderingContext) {
    const vs = this.compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
    if (!vs || !fs) return;

    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn('WebGL2 link error:', gl.getProgramInfoLog(prog));
      return;
    }
    this.program = prog;
    this.uResolution = gl.getUniformLocation(prog, 'u_resolution');
    this.uCamPos = gl.getUniformLocation(prog, 'u_camPos');
    this.uCamZoom = gl.getUniformLocation(prog, 'u_camZoom');
    this.uCamRot = gl.getUniformLocation(prog, 'u_camRot');
    this.uArtboardCenter = gl.getUniformLocation(prog, 'u_artboardCenter');

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    this.vao = vao;

    // Unit quad geometry (2 triangles)
    const quadData = new Float32Array([
      -1, -1,  1, -1, -1,  1,
      -1,  1,  1, -1,  1,  1,
    ]);
    const quadVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadVbo);
    gl.bufferData(gl.ARRAY_BUFFER, quadData, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    // Per-instance streaming VBO
    const instVbo = gl.createBuffer();
    this.instanceVbo = instVbo;
    gl.bindBuffer(gl.ARRAY_BUFFER, instVbo);
    gl.bufferData(gl.ARRAY_BUFFER, 120000 * INSTANCE_STRIDE * 4, gl.DYNAMIC_DRAW);

    const stride = INSTANCE_STRIDE * 4;
    // location 1: pos (vec2)
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, stride, 0);
    gl.vertexAttribDivisor(1, 1);
    // location 2: size (vec2)
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, stride, 8);
    gl.vertexAttribDivisor(2, 1);
    // location 3: rot (float)
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 16);
    gl.vertexAttribDivisor(3, 1);
    // location 4: color (vec4)
    gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(4, 4, gl.FLOAT, false, stride, 20);
    gl.vertexAttribDivisor(4, 1);
    // location 5: shapeType (float)
    gl.enableVertexAttribArray(5);
    gl.vertexAttribPointer(5, 1, gl.FLOAT, false, stride, 36);
    gl.vertexAttribDivisor(5, 1);

    gl.bindVertexArray(null);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.isReady = true;
  }

  public clear(width: number, height: number) {
    const gl = this.gl;
    if (!gl || !this.isReady) return;
    if (gl.canvas.width !== width || gl.canvas.height !== height) {
      gl.canvas.width = width;
      gl.canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  public renderBatch(
    data: Float32Array,
    instanceCount: number,
    width: number,
    height: number,
    camX: number,
    camY: number,
    camZoom: number,
    camRotRad: number,
    centerX: number,
    centerY: number,
    additive = false
  ): number {
    const gl = this.gl;
    if (!gl || !this.isReady || !this.program || !this.vao || !this.instanceVbo || instanceCount <= 0) {
      return 0;
    }

    if (additive) {
      gl.blendFunc(gl.ONE, gl.ONE);
    } else {
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }

    gl.useProgram(this.program);
    gl.uniform2f(this.uResolution, width, height);
    gl.uniform2f(this.uCamPos, camX, camY);
    gl.uniform1f(this.uCamZoom, camZoom);
    gl.uniform1f(this.uCamRot, camRotRad);
    gl.uniform2f(this.uArtboardCenter, centerX, centerY);

    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceVbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data.subarray(0, instanceCount * INSTANCE_STRIDE));
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, instanceCount);
    gl.bindVertexArray(null);

    return 1;
  }

  public dispose() {
    if (this.gl && this.program) {
      this.gl.deleteProgram(this.program);
    }
    this.isReady = false;
  }
}

/* ============================================================================
 * 5. CONDITION-BASED TIER RESOLVER & SCENE INDEXING HELPER
 * ============================================================================ */

export function resolveActiveTier(
  totalObjects: number,
  renderMode: EngineRenderMode
): EngineStats['activeTier'] {
  if (renderMode === 'precision') return 'Precision Hybrid';
  if (renderMode === 'turbo') return 'Turbo Hybrid';
  if (renderMode === 'hyper100k') return 'Hyper GPU 100k';
  // Automatic condition-based tier selection (all 3 engines orchestrated)
  if (totalObjects >= 20000) return 'Hyper GPU 100k';
  if (totalObjects >= 2000) return 'Turbo Hybrid';
  return 'Precision Hybrid';
}

export function buildVectorQuadtree(
  objects: { [id: string]: VectorObject },
  worldBounds: SpatialBounds
): SpatialQuadtree<string> {
  const qt = new SpatialQuadtree<string>(worldBounds, 20, 8);
  const ids = Object.keys(objects);
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    const obj = objects[id];
    if (!obj || obj.isHidden) continue;
    const bb = calculateBoundingBox(obj.points, obj.transform);
    const pad = Math.max(12, (obj.strokeWidth || 4) * 1.5);
    qt.insert({
      id,
      bounds: {
        minX: bb.minX - pad,
        minY: bb.minY - pad,
        maxX: bb.maxX + pad,
        maxY: bb.maxY + pad,
      },
    });
  }
  return qt;
}

// Global singleton BulkSceneStore so 100k objects never touch React state reconciliation!
export const globalBulkStore = new BulkSceneStore(120000);
