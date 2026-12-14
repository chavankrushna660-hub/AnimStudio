// @ts-nocheck
import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  CameraKeyframe,
  EngineRenderMode,
  EngineStats,
  Layer,
  ParticleEmitter,
  Point,
  VectorObject,
} from '../types';
import {
  buildVectorQuadtree,
  getLodPoints,
  globalBulkStore,
  INSTANCE_STRIDE,
  LayerTileCache,
  resolveActiveTier,
  SpatialBounds,
  SpatialQuadtree,
  WebGL2HyperRenderer,
} from '../utils/hyperEngine';
import { evaluateCameraAtFrame } from '../utils/cameraEngine';
import { createParticlePreset, evaluateParticlesToGpuBuffer } from '../utils/particleEngine';
import { calculateBoundingBox, isPointInPolygon, localToWorld, worldToLocal } from '../utils/math';

const PARTICLE_GPU_BUFFER_NORM = new Float32Array(24000 * INSTANCE_STRIDE);
const PARTICLE_GPU_BUFFER_ADD = new Float32Array(24000 * INSTANCE_STRIDE);

function buildShapePoints(shapeType: string, x0: number, y0: number, x1: number, y1: number): { center: Point; pts: Point[] } {
  const cx = (x0 + x1) * 0.5;
  const cy = (y0 + y1) * 0.5;
  const rx = Math.max(8, Math.abs(x1 - x0) * 0.5);
  const ry = Math.max(8, Math.abs(y1 - y0) * 0.5);
  const pts: Point[] = [];

  if (shapeType === 'rect') {
    pts.push(
      { x: -rx, y: -ry },
      { x: rx, y: -ry },
      { x: rx, y: ry },
      { x: -rx, y: ry },
      { x: -rx, y: -ry }
    );
  } else if (shapeType === 'triangle') {
    pts.push(
      { x: 0, y: -ry },
      { x: rx, y: ry },
      { x: -rx, y: ry },
      { x: 0, y: -ry }
    );
  } else if (shapeType === 'star') {
    const spikes = 5;
    for (let i = 0; i <= spikes * 2; i++) {
      const rFactor = i % 2 === 0 ? 1 : 0.45;
      const ang = (i * Math.PI) / spikes - Math.PI / 2;
      pts.push({ x: Math.cos(ang) * rx * rFactor, y: Math.sin(ang) * ry * rFactor });
    }
  } else {
    // Smooth circle / ellipse
    const segs = 36;
    for (let i = 0; i <= segs; i++) {
      const ang = (i * Math.PI * 2) / segs;
      pts.push({ x: Math.cos(ang) * rx, y: Math.sin(ang) * ry });
    }
  }
  return { center: { x: cx, y: cy }, pts };
}

function drawVectorObject2D(
  ctx: CanvasRenderingContext2D,
  obj: VectorObject,
  lodLevel: number,
  isSelected: boolean
) {
  if (!obj || obj.isHidden) return;
  ctx.save();
  ctx.globalAlpha = obj.opacity ?? 1;

  const t = obj.transform || { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 };
  ctx.translate(t.x || 0, t.y || 0);
  if (t.rotation) ctx.rotate((t.rotation * Math.PI) / 180);
  ctx.scale(t.scaleX ?? 1, t.scaleY ?? 1);

  if (obj.type === 'image' && obj.imageUrl) {
    let img = obj._cachedImg;
    if (!img) {
      img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = obj.imageUrl;
      obj._cachedImg = img;
    }
    const w = t.width || 240;
    const h = t.height || 240;
    if (img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, -w * 0.5, -h * 0.5, w, h);
    }
  } else if (obj.type === '3d' && obj.vertices3D && obj.faces3D) {
    const t3 = obj.transform3D || { rx: 15, ry: 35, rz: 0, sx: 1.5, sy: 1.5, sz: 1.5 };
    const rx = ((t3.rx || 0) * Math.PI) / 180;
    const ry = ((t3.ry || 0) * Math.PI) / 180;
    const cosX = Math.cos(rx), sinX = Math.sin(rx);
    const cosY = Math.cos(ry), sinY = Math.sin(ry);
    const proj = obj.vertices3D.map(v => {
      const vx = v.x * (t3.sx || 1.5);
      const vy = v.y * (t3.sy || 1.5);
      const vz = v.z * (t3.sz || 1.5);
      const x1 = vx * cosY + vz * sinY;
      const z1 = -vx * sinY + vz * cosY;
      const y2 = vy * cosX - z1 * sinX;
      const z2 = vy * sinX + z1 * cosX;
      const persp = 420 / Math.max(120, 420 + z2);
      return { x: x1 * persp, y: y2 * persp, z: z2 };
    });
    const sortedFaces = [...obj.faces3D]
      .map(f => {
        let avgZ = 0;
        for (const idx of f.indices) avgZ += proj[idx]?.z || 0;
        return { f, avgZ: avgZ / Math.max(1, f.indices.length) };
      })
      .sort((a, b) => b.avgZ - a.avgZ);

    for (const { f } of sortedFaces) {
      if (f.indices.length < 3) continue;
      ctx.beginPath();
      f.indices.forEach((idx, k) => {
        const p = proj[idx];
        if (!p) return;
        if (k === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
      ctx.fillStyle = f.color || obj.fillColor || '#f59e0b';
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  } else {
    const pts = getLodPoints(obj.points || [], lodLevel);
    if (pts.length >= 2) {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      if (obj.isClosed || obj.type === 'shape') {
        ctx.closePath();
      }
      if (obj.fillColor && obj.fillColor !== 'transparent') {
        ctx.fillStyle = obj.fillColor;
        ctx.fill();
      }
      if (obj.strokeWidth > 0 && obj.strokeColor && obj.strokeColor !== 'transparent') {
        ctx.strokeStyle = obj.strokeColor;
        ctx.lineWidth = obj.strokeWidth;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
      }
    }
    if (obj.subPaths && obj.subPaths.length > 0) {
      for (let s = 0; s < obj.subPaths.length; s++) {
        const sub = getLodPoints(obj.subPaths[s], lodLevel);
        if (sub.length < 2) continue;
        ctx.beginPath();
        ctx.moveTo(sub[0].x, sub[0].y);
        for (let i = 1; i < sub.length; i++) ctx.lineTo(sub[i].x, sub[i].y);
        if (obj.isClosed) ctx.closePath();
        const subFill = obj.subPathFills?.[s] || obj.fillColor;
        if (subFill && subFill !== 'transparent') {
          ctx.fillStyle = subFill;
          ctx.fill();
        }
        ctx.strokeStyle = obj.subPathStrokes?.[s]?.strokeColor || obj.strokeColor || '#000';
        ctx.lineWidth = obj.subPathStrokes?.[s]?.strokeWidth ?? obj.strokeWidth ?? 3;
        ctx.stroke();
      }
    }
  }

  // Selection wireframe highlight
  if (isSelected) {
    const bb = calculateBoundingBox(obj.points || []);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.8 / Math.max(0.25, Math.abs(t.scaleX ?? 1));
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(bb.minX - 6, bb.minY - 6, bb.width + 12, bb.height + 12);
    ctx.setLineDash([]);
  }

  ctx.restore();
}

export default function CanvasArea(props: any) {
  const {
    objects = {},
    setObjects,
    updateObject,
    selectedObjectId,
    setSelectedObjectId,
    activeTool = 'SEL',
    frames = [],
    currentFrameIndex = 0,
    bones = [],
    setBones,
    activeLayerId = 'layer_1',
    onionSkinEnabled = true,
    showBones = true,
    isPlaying = false,
    historyPush,
    layers = [],
    lassoPoints = [],
    setLassoPoints,
    artboardW = 1280,
    artboardH = 720,
    setArtboardW,
    setArtboardH,
    showCanvasSizePanel = false,
    setShowCanvasSizePanel,
    fillToolColor = '#4CAF50',
    brushSettings,
    eraserSettings,
    liquifySettings,
    isRecording = false,
    mwpState,
    setMwpState,

    // NEW HYPER-ENGINE & PRO TOOL PROPS
    activeShapeType = 'circle',
    cameraKeyframes = [],
    setCameraKeyframes,
    directorView = false,
    particleEmitters = [],
    setParticleEmitters,
    selectedEmitterId,
    setSelectedEmitterId,
    engineMode = 'auto',
    onEngineStats,
    fps = 12,
    sceneRevision = 0,
    bulkRevision = 0,
  } = props;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const webglCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvas2DRef = useRef<HTMLCanvasElement | null>(null);
  const webglRendererRef = useRef<WebGL2HyperRenderer | null>(null);
  const tileCacheRef = useRef<LayerTileCache>(new LayerTileCache());
  const quadtreeRef = useRef<SpatialQuadtree<string> | null>(null);

  // Viewport Pan & Zoom state
  const [viewZoom, setViewZoom] = useState(0.72);
  const [viewPan, setViewPan] = useState({ x: 0, y: 0 });
  const [viewportSize, setViewportSize] = useState({ width: 960, height: 600 });

  // Interactive gesture refs (zero React re-renders during drag/draw!)
  const isPointerDownRef = useRef(false);
  const dragModeRef = useRef<string | null>(null);
  const dragStartWorldRef = useRef<Point>({ x: 0, y: 0 });
  const dragStartScreenRef = useRef<Point>({ x: 0, y: 0 });
  const dragOrigTransformRef = useRef<any>(null);
  const activeStrokePtsRef = useRef<Point[]>([]);
  const shapeDraftRef = useRef<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const knifeLineRef = useRef<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const draggingEmitterIdRef = useRef<string | null>(null);
  const boneStartObjIdRef = useRef<string | null>(null);
  const isInteractingRef = useRef(false);

  // Latest props ref for 60 FPS RAF loop without restarting RAF
  const stateRef = useRef<any>({});
  stateRef.current = {
    objects,
    selectedObjectId,
    activeTool,
    frames,
    currentFrameIndex,
    bones,
    onionSkinEnabled,
    showBones,
    isPlaying,
    layers,
    lassoPoints,
    artboardW,
    artboardH,
    brushSettings,
    isRecording,
    mwpState,
    activeShapeType,
    cameraKeyframes,
    directorView,
    particleEmitters,
    selectedEmitterId,
    engineMode,
    fps,
    viewZoom,
    viewPan,
    viewportSize,
    sceneRevision,
    bulkRevision,
  };

  // Resize observer
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(entries => {
      for (const entry of entries) {
        const w = Math.max(320, Math.floor(entry.contentRect.width));
        const h = Math.max(240, Math.floor(entry.contentRect.height));
        setViewportSize({ width: w, height: h });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Initialize WebGL2 GPU Instanced Renderer once
  useEffect(() => {
    const glCanvas = webglCanvasRef.current;
    if (!glCanvas) return;
    const renderer = new WebGL2HyperRenderer(glCanvas);
    webglRendererRef.current = renderer;
    return () => {
      renderer.dispose();
      webglRendererRef.current = null;
    };
  }, []);

  // Rebuild Spatial Quadtree whenever vector objects change (O(N) fast build -> O(log N) queries)
  useEffect(() => {
    const pad = 2000;
    quadtreeRef.current = buildVectorQuadtree(objects, {
      minX: -pad,
      minY: -pad,
      maxX: artboardW + pad,
      maxY: artboardH + pad,
    });
    tileCacheRef.current.invalidateAll();
  }, [objects, sceneRevision, artboardW, artboardH]);

  // Helper: convert client screen coordinates -> artboard world coordinates
  const screenToWorld = useCallback((clientX: number, clientY: number): Point => {
    const canvas = canvas2DRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const st = stateRef.current;

    const evalCam = evaluateCameraAtFrame(
      st.cameraKeyframes,
      st.currentFrameIndex,
      st.fps,
      st.artboardW,
      st.artboardH
    );

    const effZoom = st.directorView ? st.viewZoom * evalCam.zoom : st.viewZoom;
    const camCenterX = st.directorView ? evalCam.x + evalCam.shakeOffsetX : st.artboardW * 0.5 - st.viewPan.x / st.viewZoom;
    const camCenterY = st.directorView ? evalCam.y + evalCam.shakeOffsetY : st.artboardH * 0.5 - st.viewPan.y / st.viewZoom;

    const dx = (sx - rect.width * 0.5) / effZoom;
    const dy = (sy - rect.height * 0.5) / effZoom;
    return {
      x: dx + camCenterX,
      y: dy + camCenterY,
    };
  }, []);

  // Main Unified Hyper-Engine 60 FPS Render Loop (Quadtree + TileCache/LOD + WebGL2 GPU)
  useEffect(() => {
    let rafId = 0;
    let frameCount = 0;
    let lastFpsStamp = performance.now();
    let smoothedFps = 60;
    let lastReportStamp = performance.now();
    let animClockStart = performance.now();

    const renderFrame = (now: number) => {
      const tFrameStart = performance.now();
      const st = stateRef.current;
      const canvas2d = canvas2DRef.current;
      const glCanvas = webglCanvasRef.current;
      const glRenderer = webglRendererRef.current;

      if (canvas2d) {
        const w = st.viewportSize.width;
        const h = st.viewportSize.height;
        if (canvas2d.width !== w || canvas2d.height !== h) {
          canvas2d.width = w;
          canvas2d.height = h;
        }
        const ctx = canvas2d.getContext('2d');
        if (ctx) {
          const evalCam = evaluateCameraAtFrame(
            st.cameraKeyframes,
            st.currentFrameIndex,
            st.fps,
            st.artboardW,
            st.artboardH
          );

          const effZoom = st.directorView ? st.viewZoom * evalCam.zoom : st.viewZoom;
          const camWorldX = st.directorView
            ? evalCam.x + evalCam.shakeOffsetX
            : st.artboardW * 0.5 - st.viewPan.x / st.viewZoom;
          const camWorldY = st.directorView
            ? evalCam.y + evalCam.shakeOffsetY
            : st.artboardH * 0.5 - st.viewPan.y / st.viewZoom;
          const camRotRad = st.directorView
            ? ((evalCam.rotation + evalCam.shakeRotation) * Math.PI) / 180
            : 0;

          // Compute exact world viewport frustum for Quadtree & Bulk Spatial Culling
          const halfWorldW = (w * 0.5) / Math.max(0.05, effZoom);
          const halfWorldH = (h * 0.5) / Math.max(0.05, effZoom);
          const viewBounds: SpatialBounds = {
            minX: camWorldX - halfWorldW * 1.25,
            minY: camWorldY - halfWorldH * 1.25,
            maxX: camWorldX + halfWorldW * 1.25,
            maxY: camWorldY + halfWorldH * 1.25,
          };

          const vectorCount = Object.keys(st.objects).length;
          const bulkCount = globalBulkStore.count;
          const totalObjects = vectorCount + bulkCount;
          const activeTier = resolveActiveTier(totalObjects, st.engineMode);

          // Adaptive LOD level (0=full, 1=mild, 2=aggressive during fast pan/zoom or 20k+)
          let lodLevel = 0;
          if (activeTier === 'Hyper GPU 100k') {
            lodLevel = isInteractingRef.current || effZoom < 0.45 ? 2 : 1;
          } else if (activeTier === 'Turbo Hybrid' && (isInteractingRef.current || effZoom < 0.4)) {
            lodLevel = 1;
          }

          // Time parameter for animated bulk objects & particles
          const tSec = st.isPlaying
            ? (now - animClockStart) * 0.001
            : st.currentFrameIndex / Math.max(1, st.fps);

          // ----------------------------------------------------------
          // PASS 1: WebGL2 GPU-Instanced Bulk 100k Objects + Particles
          // ----------------------------------------------------------
          let drawCalls = 0;
          const bulkLodStep = activeTier === 'Hyper GPU 100k' && isInteractingRef.current ? 2 : 1;
          const visibleBulk = globalBulkStore.packVisibleInstances(viewBounds, tSec, bulkLodStep);

          const normParticles = evaluateParticlesToGpuBuffer(
            st.particleEmitters,
            st.isPlaying ? st.currentFrameIndex + ((now * 0.001 * st.fps) % 1) : st.currentFrameIndex,
            st.fps,
            PARTICLE_GPU_BUFFER_NORM,
            false
          );
          const addParticles = evaluateParticlesToGpuBuffer(
            st.particleEmitters,
            st.isPlaying ? st.currentFrameIndex + ((now * 0.001 * st.fps) % 1) : st.currentFrameIndex,
            st.fps,
            PARTICLE_GPU_BUFFER_ADD,
            true
          );

          const webglActive = Boolean(glRenderer && glRenderer.isReady);
          if (webglActive && glRenderer) {
            glRenderer.clear(w, h);
            if (visibleBulk > 0) {
              drawCalls += glRenderer.renderBatch(
                globalBulkStore.gpuBuffer,
                visibleBulk,
                w,
                h,
                camWorldX,
                camWorldY,
                effZoom,
                camRotRad,
                w * 0.5,
                h * 0.5,
                false
              );
            }
            if (normParticles > 0) {
              drawCalls += glRenderer.renderBatch(
                PARTICLE_GPU_BUFFER_NORM,
                normParticles,
                w,
                h,
                camWorldX,
                camWorldY,
                effZoom,
                camRotRad,
                w * 0.5,
                h * 0.5,
                false
              );
            }
            if (addParticles > 0) {
              drawCalls += glRenderer.renderBatch(
                PARTICLE_GPU_BUFFER_ADD,
                addParticles,
                w,
                h,
                camWorldX,
                camWorldY,
                effZoom,
                camRotRad,
                w * 0.5,
                h * 0.5,
                true
              );
            }
          }

          // ----------------------------------------------------------
          // PASS 2: Precision 2D Canvas (Artboard + Quadtree Culled Vector Objects + Gizmos)
          // ----------------------------------------------------------
          ctx.clearRect(0, 0, w, h);

          // When recording video export, draw opaque surround + artboard + WebGL2 composite into front canvas
          if (st.isRecording) {
            ctx.fillStyle = '#0a0a0a';
            ctx.fillRect(0, 0, w, h);
          }

          ctx.save();
          ctx.translate(w * 0.5, h * 0.5);
          if (camRotRad !== 0) ctx.rotate(-camRotRad);
          ctx.scale(effZoom, effZoom);
          ctx.translate(-camWorldX, -camWorldY);

          // Crisp White Artboard Paper
          ctx.fillStyle = '#ffffff';
          ctx.shadowColor = 'rgba(0,0,0,0.45)';
          ctx.shadowBlur = 24 / Math.max(0.2, effZoom);
          ctx.fillRect(0, 0, st.artboardW, st.artboardH);
          ctx.shadowBlur = 0;

          // Subtle artboard border
          ctx.strokeStyle = 'rgba(255,255,255,0.18)';
          ctx.lineWidth = 1.5 / Math.max(0.2, effZoom);
          ctx.strokeRect(0, 0, st.artboardW, st.artboardH);

          // Onion Skinning (Previous Frame Ghost)
          if (st.onionSkinEnabled && !st.isPlaying && st.currentFrameIndex > 0) {
            const prevFrame = st.frames[st.currentFrameIndex - 1];
            if (prevFrame?.objects) {
              ctx.save();
              ctx.globalAlpha = 0.22;
              const prevObjs = Object.values(prevFrame.objects) as VectorObject[];
              for (let i = 0; i < prevObjs.length; i++) {
                drawVectorObject2D(ctx, prevObjs[i], 1, false);
              }
              ctx.restore();
            }
          }

          // Quadtree Spatial Frustum Query for Vector Objects
          let visibleVectorIds: string[];
          if (quadtreeRef.current && vectorCount > 32) {
            visibleVectorIds = quadtreeRef.current.queryRect(viewBounds);
          } else {
            visibleVectorIds = Object.keys(st.objects);
          }

          const visibleLayerMap = new Map<string, Layer>();
          for (const l of st.layers as Layer[]) visibleLayerMap.set(l.id, l);

          // Draw culled visible vector objects sorted by layer zIndex
          const visibleSet = new Set(visibleVectorIds);
          const sortedLayers = [...(st.layers as Layer[])].sort((a, b) => a.zIndex - b.zIndex);

          for (const layer of sortedLayers) {
            if (!layer.visible || layer.isHidden) continue;
            const layerObjs: VectorObject[] = [];
            for (const id of visibleSet) {
              const obj = st.objects[id];
              if (!obj || obj.isHidden) continue;
              const lid = obj.layerId || sortedLayers[0]?.id || 'layer_1';
              if (lid === layer.id) layerObjs.push(obj);
            }
            if (layerObjs.length === 0) continue;

            ctx.save();
            ctx.globalAlpha = layer.opacity ?? 1;

            // Offscreen Layer Tile Caching for dense static non-selected layers
            const useTileCache =
              activeTier !== 'Precision Hybrid' &&
              layerObjs.length > 60 &&
              !layerObjs.some(o => o.id === st.selectedObjectId);

            if (useTileCache) {
              const cached = tileCacheRef.current.getOrRender(
                layer.id,
                st.sceneRevision,
                lodLevel,
                st.artboardW,
                st.artboardH,
                tCtx => {
                  for (let i = 0; i < layerObjs.length; i++) {
                    drawVectorObject2D(tCtx, layerObjs[i], lodLevel, false);
                  }
                }
              );
              if (cached) {
                ctx.drawImage(cached, 0, 0);
              }
            } else {
              for (let i = 0; i < layerObjs.length; i++) {
                const obj = layerObjs[i];
                drawVectorObject2D(ctx, obj, lodLevel, obj.id === st.selectedObjectId);
              }
            }
            ctx.restore();
          }

          // Fallback 2D render of bulk objects/particles if WebGL2 unavailable
          if (!webglActive && visibleBulk > 0) {
            const buf = globalBulkStore.gpuBuffer;
            const limit = Math.min(visibleBulk, 12000);
            for (let i = 0; i < limit; i++) {
              const off = i * INSTANCE_STRIDE;
              ctx.fillStyle = `rgba(${(buf[off + 5] * 255) | 0},${(buf[off + 6] * 255) | 0},${(buf[off + 7] * 255) | 0},${buf[off + 8].toFixed(2)})`;
              ctx.fillRect(buf[off] - buf[off + 2], buf[off + 1] - buf[off + 3], buf[off + 2] * 2, buf[off + 3] * 2);
            }
          }

          // Live Active Freehand Stroke Draft
          if (activeStrokePtsRef.current.length > 1) {
            const pts = activeStrokePtsRef.current;
            ctx.beginPath();
            ctx.moveTo(pts[0].x, pts[0].y);
            for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
            ctx.strokeStyle = st.brushSettings?.strokeColor || '#000000';
            ctx.lineWidth = st.brushSettings?.strokeWidth || 5;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.stroke();
          }

          // Live Active Shape Draft
          if (shapeDraftRef.current) {
            const d = shapeDraftRef.current;
            const { center, pts } = buildShapePoints(st.activeShapeType, d.x0, d.y0, d.x1, d.y1);
            ctx.save();
            ctx.translate(center.x, center.y);
            ctx.beginPath();
            pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
            ctx.closePath();
            ctx.fillStyle = 'rgba(245, 158, 11, 0.35)';
            ctx.fill();
            ctx.strokeStyle = '#f59e0b';
            ctx.lineWidth = 2.5 / Math.max(0.25, effZoom);
            ctx.stroke();
            ctx.restore();
          }

          // Live Knife Line Preview
          if (knifeLineRef.current) {
            const k = knifeLineRef.current;
            ctx.beginPath();
            ctx.moveTo(k.x0, k.y0);
            ctx.lineTo(k.x1, k.y1);
            ctx.strokeStyle = '#ef4444';
            ctx.lineWidth = 2 / Math.max(0.25, effZoom);
            ctx.setLineDash([6, 4]);
            ctx.stroke();
            ctx.setLineDash([]);
          }

          // Live Lasso Outline
          if (st.lassoPoints && st.lassoPoints.length > 1) {
            ctx.beginPath();
            st.lassoPoints.forEach((p: Point, idx: number) =>
              idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)
            );
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 2 / Math.max(0.25, effZoom);
            ctx.setLineDash([5, 5]);
            ctx.stroke();
            ctx.setLineDash([]);
          }

          // Bones Overlay
          if (st.showBones && st.bones && st.bones.length > 0) {
            for (const bone of st.bones) {
              const a = st.objects[bone.startObjectId];
              const b = st.objects[bone.endObjectId];
              if (!a || !b) continue;
              const ax = a.transform?.x || 0;
              const ay = a.transform?.y || 0;
              const bx = b.transform?.x || 0;
              const by = b.transform?.y || 0;
              ctx.beginPath();
              ctx.moveTo(ax, ay);
              ctx.lineTo(bx, by);
              ctx.strokeStyle = '#fbbf24';
              ctx.lineWidth = 4 / Math.max(0.3, effZoom);
              ctx.stroke();
              ctx.fillStyle = '#0f172a';
              ctx.beginPath();
              ctx.arc(ax, ay, 5 / Math.max(0.3, effZoom), 0, Math.PI * 2);
              ctx.arc(bx, by, 5 / Math.max(0.3, effZoom), 0, Math.PI * 2);
              ctx.fill();
            }
          }

          // Particle Emitter Pins (visible when Particle tool active)
          if (st.activeTool === 'PRT' && !st.isRecording) {
            for (const em of st.particleEmitters as ParticleEmitter[]) {
              const isSel = em.id === st.selectedEmitterId;
              ctx.save();
              ctx.strokeStyle = isSel ? '#fb923c' : 'rgba(251,146,60,0.6)';
              ctx.fillStyle = isSel ? 'rgba(251,146,60,0.28)' : 'rgba(251,146,60,0.12)';
              ctx.lineWidth = 2 / Math.max(0.3, effZoom);
              const r = 14 / Math.max(0.3, effZoom);
              ctx.beginPath();
              ctx.arc(em.x, em.y, r, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
              // Emitter width bar
              ctx.beginPath();
              ctx.moveTo(em.x - em.width * 0.5, em.y);
              ctx.lineTo(em.x + em.width * 0.5, em.y);
              ctx.stroke();
              ctx.restore();
            }
          }

          // Interactive Keyframed 2D Camera Rig Frame Guide (when CAM active and not in Director View)
          if ((st.activeTool === 'CAM' || st.cameraKeyframes.length > 0) && !st.directorView && !st.isRecording) {
            const camW = st.artboardW / Math.max(0.1, evalCam.zoom);
            const camH = st.artboardH / Math.max(0.1, evalCam.zoom);
            ctx.save();
            ctx.translate(evalCam.x + evalCam.shakeOffsetX, evalCam.y + evalCam.shakeOffsetY);
            ctx.rotate(((evalCam.rotation + evalCam.shakeRotation) * Math.PI) / 180);

            ctx.strokeStyle = st.activeTool === 'CAM' ? '#38bdf8' : 'rgba(56,189,248,0.45)';
            ctx.lineWidth = (st.activeTool === 'CAM' ? 3 : 1.5) / Math.max(0.25, effZoom);
            ctx.strokeRect(-camW * 0.5, -camH * 0.5, camW, camH);

            // Action-safe inner guide
            ctx.setLineDash([8, 6]);
            ctx.strokeStyle = 'rgba(56,189,248,0.4)';
            ctx.lineWidth = 1.2 / Math.max(0.25, effZoom);
            ctx.strokeRect(-camW * 0.45, -camH * 0.45, camW * 0.9, camH * 0.9);
            ctx.setLineDash([]);

            // Center crosshair handle
            const ch = 16 / Math.max(0.3, effZoom);
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 2 / Math.max(0.3, effZoom);
            ctx.beginPath();
            ctx.moveTo(-ch, 0); ctx.lineTo(ch, 0);
            ctx.moveTo(0, -ch); ctx.lineTo(0, ch);
            ctx.stroke();

            ctx.restore();
          }

          ctx.restore();

          // Composite WebGL2 GPU Canvas onto `#front-vector-canvas` during video export so GIF/WebM captures 100k objects + FX!
          if (st.isRecording && webglActive && glCanvas) {
            ctx.drawImage(glCanvas, 0, 0);
          }

          // FPS & Engine Stats Reporting (throttled to 250ms so zero React overhead)
          frameCount++;
          const frameTimeMs = performance.now() - tFrameStart;
          if (now - lastFpsStamp >= 500) {
            smoothedFps = Math.round((frameCount * 1000) / Math.max(1, now - lastFpsStamp));
            frameCount = 0;
            lastFpsStamp = now;
          }

          if (onEngineStats && now - lastReportStamp >= 250) {
            lastReportStamp = now;
            const visibleCount = visibleVectorIds.length + visibleBulk;
            onEngineStats({
              fps: smoothedFps,
              frameTimeMs,
              vectorObjects: vectorCount,
              bulkObjects: bulkCount,
              totalObjects,
              visibleObjects: visibleCount,
              culledObjects: Math.max(0, totalObjects - visibleCount),
              activeParticles: normParticles + addParticles,
              activeTier,
              webglActive,
              quadtreeNodes: quadtreeRef.current?.nodeCount || 1,
              tileCacheActive: activeTier !== 'Precision Hybrid',
              lodLevel,
              drawCalls: drawCalls + 1,
            } as EngineStats);
          }
        }
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [onEngineStats]);

  // Fast O(log N) Quadtree Hit-Testing for Pointer Selection
  const pickObjectAtWorld = (pt: Point): VectorObject | null => {
    const candidates = quadtreeRef.current
      ? quadtreeRef.current.queryPoint(pt.x, pt.y, 18)
      : Object.keys(objects);

    for (let i = candidates.length - 1; i >= 0; i--) {
      const obj = objects[candidates[i]];
      if (!obj || obj.isHidden || obj.isLocked) continue;
      const bb = calculateBoundingBox(obj.points || [], obj.transform);
      const pad = Math.max(12, (obj.strokeWidth || 4) * 1.5);
      if (pt.x >= bb.minX - pad && pt.x <= bb.maxX + pad && pt.y >= bb.minY - pad && pt.y <= bb.maxY + pad) {
        return obj;
      }
    }
    return null;
  };

  // Pointer Handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    isPointerDownRef.current = true;
    isInteractingRef.current = true;

    const worldPt = screenToWorld(e.clientX, e.clientY);
    dragStartWorldRef.current = worldPt;
    dragStartScreenRef.current = { x: e.clientX, y: e.clientY };

    // Middle click or Pan/Zoom tool -> Pan viewport
    if (e.button === 1 || activeTool === 'PAN') {
      dragModeRef.current = 'pan';
      dragOrigTransformRef.current = { ...viewPan };
      return;
    }

    if (activeTool === 'ZOM') {
      setViewZoom(z => Math.max(0.15, Math.min(6, e.altKey ? z * 0.8 : z * 1.25)));
      return;
    }

    if (activeTool === 'CAM') {
      const evalCam = evaluateCameraAtFrame(cameraKeyframes, currentFrameIndex, fps, artboardW, artboardH);
      dragModeRef.current = 'camera_pan';
      dragOrigTransformRef.current = { x: evalCam.x, y: evalCam.y, zoom: evalCam.zoom, rotation: evalCam.rotation };
      return;
    }

    if (activeTool === 'PRT') {
      // Check if clicking an existing emitter pin
      const hitEm = (particleEmitters as ParticleEmitter[]).find(
        em => Math.hypot(em.x - worldPt.x, em.y - worldPt.y) < 28 / Math.max(0.3, viewZoom)
      );
      if (hitEm) {
        setSelectedEmitterId?.(hitEm.id);
        draggingEmitterIdRef.current = hitEm.id;
        dragModeRef.current = 'emitter_drag';
      } else {
        const newEm = createParticlePreset('magic', worldPt.x, worldPt.y);
        setParticleEmitters?.((prev: ParticleEmitter[]) => [...prev, newEm]);
        setSelectedEmitterId?.(newEm.id);
        draggingEmitterIdRef.current = newEm.id;
        dragModeRef.current = 'emitter_drag';
      }
      return;
    }

    if (activeTool === 'BRS' || activeTool === 'PEN') {
      dragModeRef.current = 'draw';
      activeStrokePtsRef.current = [{ x: worldPt.x, y: worldPt.y, pressure: e.pressure || 0.5 }];
      return;
    }

    if (activeTool === 'SHP') {
      dragModeRef.current = 'shape';
      shapeDraftRef.current = { x0: worldPt.x, y0: worldPt.y, x1: worldPt.x + 1, y1: worldPt.y + 1 };
      return;
    }

    if (activeTool === 'FIL') {
      const hit = pickObjectAtWorld(worldPt);
      if (hit) {
        historyPush?.();
        updateObject(hit.id, { fillColor: fillToolColor });
        setSelectedObjectId(hit.id);
      }
      return;
    }

    if (activeTool === 'ERS') {
      dragModeRef.current = 'erase';
      historyPush?.();
      const rad = eraserSettings?.radius || 25;
      const hit = pickObjectAtWorld(worldPt);
      if (hit && eraserSettings?.deleteEntireStroke) {
        setObjects((prev: any) => {
          const next = { ...prev };
          delete next[hit.id];
          return next;
        });
      }
      return;
    }

    if (activeTool === 'KNF') {
      dragModeRef.current = 'knife';
      knifeLineRef.current = { x0: worldPt.x, y0: worldPt.y, x1: worldPt.x, y1: worldPt.y };
      return;
    }

    if (activeTool === 'LSO') {
      dragModeRef.current = 'lasso';
      setLassoPoints?.([worldPt]);
      return;
    }

    if (activeTool === 'BON') {
      const hit = pickObjectAtWorld(worldPt);
      if (hit) {
        boneStartObjIdRef.current = hit.id;
        dragModeRef.current = 'bone';
      }
      return;
    }

    if (activeTool === 'LIQ' || activeTool === 'SPD') {
      dragModeRef.current = 'liquify';
      historyPush?.();
      return;
    }

    if (activeTool === 'MWP' && selectedObjectId && objects[selectedObjectId]) {
      const obj = objects[selectedObjectId];
      const localPt = worldToLocal(worldPt, obj.transform);
      setMwpState?.((prev: any) => ({
        ...prev,
        activeMode: 'transform',
        transformPoints: [
          ...prev.transformPoints,
          { id: `pt_${Date.now()}`, x: localPt.x, y: localPt.y, radius: prev.influenceRadius || 120 },
        ],
      }));
      return;
    }

    if (activeTool === 'PVT' && selectedObjectId && objects[selectedObjectId]) {
      const obj = objects[selectedObjectId];
      const localPt = worldToLocal(worldPt, obj.transform);
      updateObject(selectedObjectId, {
        pivots: [{ id: `pvt_${Date.now()}`, name: 'Pivot', localX: localPt.x, localY: localPt.y }],
      });
      return;
    }

    // Default: SEL (Quadtree Pick + Move)
    const hit = pickObjectAtWorld(worldPt);
    if (hit) {
      setSelectedObjectId(hit.id);
      dragModeRef.current = 'move_obj';
      dragOrigTransformRef.current = { ...hit.transform };
      historyPush?.();
    } else {
      setSelectedObjectId(null);
      dragModeRef.current = 'pan';
      dragOrigTransformRef.current = { ...viewPan };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isPointerDownRef.current) return;
    const worldPt = screenToWorld(e.clientX, e.clientY);
    const mode = dragModeRef.current;

    if (mode === 'pan' && dragOrigTransformRef.current) {
      const dx = e.clientX - dragStartScreenRef.current.x;
      const dy = e.clientY - dragStartScreenRef.current.y;
      setViewPan({
        x: dragOrigTransformRef.current.x + dx,
        y: dragOrigTransformRef.current.y + dy,
      });
      return;
    }

    if (mode === 'camera_pan' && dragOrigTransformRef.current && setCameraKeyframes) {
      const dx = worldPt.x - dragStartWorldRef.current.x;
      const dy = worldPt.y - dragStartWorldRef.current.y;
      const nx = dragOrigTransformRef.current.x + dx;
      const ny = dragOrigTransformRef.current.y + dy;
      setCameraKeyframes((prev: CameraKeyframe[]) => {
        const idx = prev.findIndex(k => k.frameIndex === currentFrameIndex);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...next[idx], x: nx, y: ny };
          return next;
        }
        return [
          ...prev,
          {
            frameIndex: currentFrameIndex,
            x: nx,
            y: ny,
            zoom: dragOrigTransformRef.current.zoom,
            rotation: dragOrigTransformRef.current.rotation,
            shakeIntensity: 0,
            shakeFrequency: 12,
            easing: 'easeInOut',
          },
        ].sort((a, b) => a.frameIndex - b.frameIndex);
      });
      return;
    }

    if (mode === 'emitter_drag' && draggingEmitterIdRef.current && setParticleEmitters) {
      const eid = draggingEmitterIdRef.current;
      setParticleEmitters((prev: ParticleEmitter[]) =>
        prev.map(em => (em.id === eid ? { ...em, x: worldPt.x, y: worldPt.y } : em))
      );
      return;
    }

    if (mode === 'draw') {
      const pts = activeStrokePtsRef.current;
      const last = pts[pts.length - 1];
      if (!last || Math.hypot(worldPt.x - last.x, worldPt.y - last.y) >= 2.5) {
        const streamline = brushSettings?.streamline ?? 0.5;
        const sx = last ? last.x + (worldPt.x - last.x) * (1 - streamline * 0.45) : worldPt.x;
        const sy = last ? last.y + (worldPt.y - last.y) * (1 - streamline * 0.45) : worldPt.y;
        pts.push({ x: sx, y: sy, pressure: e.pressure || 0.5 });
      }
      return;
    }

    if (mode === 'shape' && shapeDraftRef.current) {
      shapeDraftRef.current = { ...shapeDraftRef.current, x1: worldPt.x, y1: worldPt.y };
      return;
    }

    if (mode === 'knife' && knifeLineRef.current) {
      knifeLineRef.current = { ...knifeLineRef.current, x1: worldPt.x, y1: worldPt.y };
      return;
    }

    if (mode === 'lasso') {
      setLassoPoints?.((prev: Point[]) => [...prev, worldPt]);
      return;
    }

    if (mode === 'move_obj' && selectedObjectId && dragOrigTransformRef.current) {
      const dx = worldPt.x - dragStartWorldRef.current.x;
      const dy = worldPt.y - dragStartWorldRef.current.y;
      updateObject(selectedObjectId, {
        transform: {
          ...dragOrigTransformRef.current,
          x: dragOrigTransformRef.current.x + dx,
          y: dragOrigTransformRef.current.y + dy,
        },
      });
      return;
    }

    if (mode === 'erase') {
      const rad = eraserSettings?.radius || 25;
      const hit = pickObjectAtWorld(worldPt);
      if (hit && hit.points && hit.points.length > 2) {
        const local = worldToLocal(worldPt, hit.transform);
        const filtered = hit.points.filter(p => Math.hypot(p.x - local.x, p.y - local.y) > rad);
        if (filtered.length !== hit.points.length) {
          if (filtered.length < 2) {
            setObjects((prev: any) => {
              const next = { ...prev };
              delete next[hit.id];
              return next;
            });
          } else {
            updateObject(hit.id, { points: filtered });
          }
        }
      }
      return;
    }

    if (mode === 'liquify' && selectedObjectId && objects[selectedObjectId]) {
      const obj = objects[selectedObjectId];
      const rad = liquifySettings?.brushSize || 60;
      const str = liquifySettings?.brushStrength || 0.3;
      const dx = (worldPt.x - dragStartWorldRef.current.x) * str;
      const dy = (worldPt.y - dragStartWorldRef.current.y) * str;
      const local = worldToLocal(worldPt, obj.transform);
      const nextPts = (obj.points || []).map((p: Point) => {
        const dist = Math.hypot(p.x - local.x, p.y - local.y);
        if (dist < rad) {
          const w = 1 - dist / rad;
          return { ...p, x: p.x + dx * w, y: p.y + dy * w };
        }
        return p;
      });
      updateObject(selectedObjectId, { points: nextPts });
      dragStartWorldRef.current = worldPt;
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isPointerDownRef.current) return;
    isPointerDownRef.current = false;
    isInteractingRef.current = false;
    const mode = dragModeRef.current;
    dragModeRef.current = null;

    if (mode === 'draw' && activeStrokePtsRef.current.length >= 2) {
      const rawPts = activeStrokePtsRef.current;
      activeStrokePtsRef.current = [];
      const bb = calculateBoundingBox(rawPts);
      const localPts = rawPts.map(p => ({ x: p.x - bb.cx, y: p.y - bb.cy, pressure: p.pressure }));
      const id = `stroke_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      const newObj: VectorObject = {
        id,
        name: `Stroke ${Object.keys(objects).length + 1}`,
        type: 'stroke',
        points: localPts,
        strokeColor: brushSettings?.strokeColor || '#000000',
        strokeWidth: brushSettings?.strokeWidth || 5,
        strokeOpacity: brushSettings?.strokeOpacity ?? 1,
        fillColor: 'transparent',
        opacity: brushSettings?.strokeOpacity ?? 1,
        transform: { x: bb.cx, y: bb.cy, rotation: 0, scaleX: 1, scaleY: 1 },
        layerId: activeLayerId,
        isLocked: false,
        isHidden: false,
        pivots: [{ id: `pvt_${id}`, name: 'Center', localX: 0, localY: 0 }],
        parentId: null,
        childrenIds: [],
      };
      historyPush?.();
      setObjects((prev: any) => ({ ...prev, [id]: newObj }));
      setSelectedObjectId(id);
      return;
    }

    if (mode === 'shape' && shapeDraftRef.current) {
      const d = shapeDraftRef.current;
      shapeDraftRef.current = null;
      const { center, pts } = buildShapePoints(activeShapeType, d.x0, d.y0, d.x1, d.y1);
      const id = `shape_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      const newObj: VectorObject = {
        id,
        name: `${activeShapeType.charAt(0).toUpperCase() + activeShapeType.slice(1)} ${Object.keys(objects).length + 1}`,
        type: 'shape',
        shapeType: activeShapeType,
        points: pts,
        strokeColor: brushSettings?.strokeColor || '#171717',
        strokeWidth: Math.max(2, brushSettings?.strokeWidth || 3),
        fillColor: fillToolColor || '#f59e0b',
        opacity: 1,
        isClosed: true,
        transform: { x: center.x, y: center.y, rotation: 0, scaleX: 1, scaleY: 1 },
        layerId: activeLayerId,
        isLocked: false,
        isHidden: false,
        pivots: [{ id: `pvt_${id}`, name: 'Center', localX: 0, localY: 0 }],
        parentId: null,
        childrenIds: [],
      };
      historyPush?.();
      setObjects((prev: any) => ({ ...prev, [id]: newObj }));
      setSelectedObjectId(id);
      return;
    }

    if (mode === 'knife' && knifeLineRef.current) {
      const k = knifeLineRef.current;
      knifeLineRef.current = null;
      if (selectedObjectId && objects[selectedObjectId]) {
        const obj = objects[selectedObjectId];
        const worldPts = (obj.points || []).map((p: Point) => localToWorld(p, obj.transform));
        const left: Point[] = [];
        const right: Point[] = [];
        const dx = k.x1 - k.x0;
        const dy = k.y1 - k.y0;
        for (const wp of worldPts) {
          const cross = dx * (wp.y - k.y0) - dy * (wp.x - k.x0);
          if (cross >= 0) left.push(wp);
          else right.push(wp);
        }
        if (left.length >= 2 && right.length >= 2) {
          historyPush?.();
          const bbL = calculateBoundingBox(left);
          const bbR = calculateBoundingBox(right);
          const idR = `${obj.id}_cut_${Date.now()}`;
          setObjects((prev: any) => ({
            ...prev,
            [obj.id]: {
              ...obj,
              points: left.map(p => ({ x: p.x - bbL.cx, y: p.y - bbL.cy })),
              transform: { ...obj.transform, x: bbL.cx - 6, y: bbL.cy },
            },
            [idR]: {
              ...obj,
              id: idR,
              name: `${obj.name} (Cut)`,
              points: right.map(p => ({ x: p.x - bbR.cx, y: p.y - bbR.cy })),
              transform: { ...obj.transform, x: bbR.cx + 6, y: bbR.cy },
            },
          }));
        }
      }
      return;
    }

    if (mode === 'bone' && boneStartObjIdRef.current) {
      const endWorld = screenToWorld(e.clientX, e.clientY);
      const endObj = pickObjectAtWorld(endWorld);
      if (endObj && endObj.id !== boneStartObjIdRef.current) {
        setBones?.((prev: any[]) => [
          ...prev,
          {
            id: `bone_${Date.now()}`,
            startObjectId: boneStartObjIdRef.current,
            endObjectId: endObj.id,
          },
        ]);
      }
      boneStartObjIdRef.current = null;
      return;
    }

    if (mode === 'lasso' && lassoPoints.length >= 3) {
      // Pick first object inside lasso polygon
      const hit = (Object.values(objects) as VectorObject[]).find(o =>
        isPointInPolygon({ x: o.transform?.x || 0, y: o.transform?.y || 0 }, lassoPoints)
      );
      if (hit) setSelectedObjectId(hit.id);
    }

    draggingEmitterIdRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    setViewZoom(z => Math.max(0.12, Math.min(8, z * factor)));
  };

  return (
    <div
      ref={containerRef}
      className="flex-1 relative bg-neutral-950 overflow-hidden select-none min-w-0 min-h-0"
    >
      {/* LAYER 1 (Underlay): WebGL2 GPU-Instanced 100k Objects + Particles Canvas */}
      <canvas
        ref={webglCanvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none z-10"
      />

      {/* LAYER 2 (Primary Active + Exportable Canvas): Precision 2D Vector Canvas */}
      <canvas
        id="front-vector-canvas"
        ref={canvas2DRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        className="absolute inset-0 w-full h-full z-20 touch-none cursor-crosshair"
        style={{ background: 'transparent' }}
      />

      {/* Compact Zoom / Reset Controls Bottom-Right of Viewport */}
      <div className="absolute bottom-3 right-3 z-30 flex items-center gap-1.5 bg-neutral-900/90 border border-neutral-800 rounded-xl px-2.5 py-1.5 text-[11px] font-mono tabular-nums text-neutral-300 shadow-lg">
        <button
          type="button"
          onClick={() => setViewZoom(z => Math.max(0.15, z * 0.85))}
          className="px-1.5 py-0.5 rounded hover:bg-neutral-800 cursor-pointer"
        >
          -
        </button>
        <button
          type="button"
          onClick={() => {
            setViewZoom(0.72);
            setViewPan({ x: 0, y: 0 });
          }}
          className="px-1.5 py-0.5 rounded hover:bg-neutral-800 text-amber-400 font-bold cursor-pointer"
          title="Reset View"
        >
          {Math.round(viewZoom * 100)}%
        </button>
        <button
          type="button"
          onClick={() => setViewZoom(z => Math.min(6, z * 1.15))}
          className="px-1.5 py-0.5 rounded hover:bg-neutral-800 cursor-pointer"
        >
          +
        </button>
      </div>

      {/* Optional Canvas Size Popup */}
      {showCanvasSizePanel && (
        <div className="absolute top-3 right-3 z-30 w-56 bg-neutral-900 border border-neutral-700 rounded-2xl p-3.5 text-xs text-neutral-200 shadow-2xl space-y-2.5">
          <div className="flex items-center justify-between border-b border-neutral-800 pb-1.5">
            <span className="font-bold text-white">Artboard Resolution</span>
            <button
              type="button"
              onClick={() => setShowCanvasSizePanel(false)}
              className="text-neutral-400 hover:text-white cursor-pointer"
            >
              ✕
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[10px] text-neutral-400">Width</span>
              <input
                type="number"
                value={artboardW}
                onChange={e => setArtboardW?.(Math.max(320, Number(e.target.value) || 1280))}
                className="w-full px-2 py-1 rounded-lg bg-neutral-950 border border-neutral-800 font-mono text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-neutral-400">Height</span>
              <input
                type="number"
                value={artboardH}
                onChange={e => setArtboardH?.(Math.max(240, Number(e.target.value) || 720))}
                className="w-full px-2 py-1 rounded-lg bg-neutral-950 border border-neutral-800 font-mono text-white"
              />
            </label>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {[
              { label: '720p', w: 1280, h: 720 },
              { label: '1080p', w: 1920, h: 1080 },
              { label: '1:1', w: 1080, h: 1080 },
            ].map(p => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setArtboardW?.(p.w);
                  setArtboardH?.(p.h);
                }}
                className="py-1 rounded-lg bg-neutral-800 hover:bg-amber-500 hover:text-neutral-950 font-bold text-[10px] cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
