// @ts-nocheck
import React from 'react';
import {
  X,
  Camera,
  Flame,
  Combine,
  Gauge,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  Play,
  Square,
  Box,
  Shapes,
  Zap,
  Sparkles,
  RotateCcw,
} from 'lucide-react';
import {
  BooleanOpType,
  CameraEasing,
  CameraKeyframe,
  EngineRenderMode,
  EngineStats,
  ParticleEmitter,
  ParticlePreset,
  VectorObject,
} from '../types';
import { createDefaultCameraKeyframe, evaluateCameraAtFrame } from '../utils/cameraEngine';
import { createParticlePreset } from '../utils/particleEngine';

export default function RightPanel(props: any) {
  const {
    open,
    setOpen,
    selectedObject,
    setSelectedObjectId,
    updateObject,
    deleteObject,
    objects = {},
    activeTool,
    setActiveTool,
    currentFrameIndex = 0,
    setCurrentFrameIndex,
    fps = 12,
    convertTo3D,
    artboardW = 1280,
    artboardH = 720,

    // NEW PRO STUDIO PROPS
    activeShapeType = 'circle',
    setActiveShapeType,
    cameraKeyframes = [],
    setCameraKeyframes,
    directorView = false,
    setDirectorView,
    particleEmitters = [],
    setParticleEmitters,
    selectedEmitterId,
    setSelectedEmitterId,
    booleanTargetId,
    setBooleanTargetId,
    onRunBooleanOp,
    onSpawnBooleanDemo,
    engineMode = 'auto',
    setEngineMode,
    engineStats,
    onSpawnStressTest,
    onClearStressTest,
  } = props;

  if (!open) return null;

  const evalCam = evaluateCameraAtFrame(cameraKeyframes, currentFrameIndex, fps, artboardW, artboardH);
  const currentCamKf = cameraKeyframes.find((k: CameraKeyframe) => k.frameIndex === currentFrameIndex);

  const upsertCameraKeyframe = (patch: Partial<CameraKeyframe>) => {
    setCameraKeyframes((prev: CameraKeyframe[]) => {
      const idx = prev.findIndex(k => k.frameIndex === currentFrameIndex);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], ...patch };
        return next;
      }
      const base: CameraKeyframe = {
        frameIndex: currentFrameIndex,
        x: evalCam.x,
        y: evalCam.y,
        zoom: evalCam.zoom,
        rotation: evalCam.rotation,
        shakeIntensity: 0,
        shakeFrequency: 12,
        easing: 'easeInOut',
        ...patch,
      };
      return [...prev, base].sort((a, b) => a.frameIndex - b.frameIndex);
    });
  };

  const removeCameraKeyframe = (frameIdx: number) => {
    setCameraKeyframes((prev: CameraKeyframe[]) => prev.filter(k => k.frameIndex !== frameIdx));
  };

  const selectedEmitter: ParticleEmitter | undefined = particleEmitters.find(
    (e: ParticleEmitter) => e.id === selectedEmitterId
  ) || particleEmitters[0];

  const updateEmitter = (id: string, patch: Partial<ParticleEmitter>) => {
    setParticleEmitters((prev: ParticleEmitter[]) =>
      prev.map(em => (em.id === id ? { ...em, ...patch } : em))
    );
  };

  const objectList = Object.values(objects) as VectorObject[];
  const eligibleBoolObjects = objectList.filter(o => o.type === 'shape' || o.type === 'stroke');

  const stats: EngineStats = engineStats || {
    fps: 60,
    frameTimeMs: 2.4,
    vectorObjects: objectList.length,
    bulkObjects: 0,
    totalObjects: objectList.length,
    visibleObjects: objectList.length,
    culledObjects: 0,
    activeParticles: 0,
    activeTier: 'Precision Hybrid',
    webglActive: true,
    quadtreeNodes: 1,
    tileCacheActive: true,
    lodLevel: 0,
    drawCalls: 1,
  };

  return (
    <aside className="w-72 bg-neutral-900 border-l border-neutral-800 flex flex-col shrink-0 h-full overflow-hidden text-neutral-200 select-none z-10">
      {/* Header */}
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-neutral-800 bg-neutral-950/60">
        <span className="text-xs font-black uppercase tracking-wider text-white">
          {activeTool === 'CAM'
            ? 'Camera Rig Inspector'
            : activeTool === 'PRT'
            ? 'Particle FX Inspector'
            : activeTool === 'BOL'
            ? 'Vector Booleans'
            : activeTool === 'HYP'
            ? '100k Hyper-Engine'
            : 'Properties Inspector'}
        </span>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="p-1 rounded-lg hover:bg-neutral-800 text-neutral-400 hover:text-white cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Quick Context Switcher for Pro Tools */}
      <div className="grid grid-cols-4 gap-1 p-2 border-b border-neutral-800 bg-neutral-950/40">
        {[
          { id: 'CAM', label: 'Camera', icon: Camera, color: 'text-sky-400' },
          { id: 'PRT', label: 'FX', icon: Flame, color: 'text-orange-400' },
          { id: 'BOL', label: 'Bool', icon: Combine, color: 'text-emerald-400' },
          { id: 'HYP', label: '100k', icon: Gauge, color: 'text-amber-400' },
        ].map(tab => {
          const Icon = tab.icon;
          const active = activeTool === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTool(tab.id)}
              className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                active
                  ? 'bg-neutral-100 text-neutral-950'
                  : 'bg-neutral-800/80 text-neutral-300 hover:bg-neutral-800'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${active ? 'text-neutral-950' : tab.color}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs">
        {/* ============================================================ */}
        {/* 1. KEYFRAMED 2D CAMERA RIG INSPECTOR                         */}
        {/* ============================================================ */}
        {activeTool === 'CAM' && (
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setDirectorView(!directorView)}
                className={`flex-1 py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 border cursor-pointer transition-colors ${
                  directorView
                    ? 'bg-sky-500 text-neutral-950 border-sky-400'
                    : 'bg-neutral-800 text-neutral-200 border-neutral-700 hover:bg-neutral-750'
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{directorView ? 'Director View: ON' : 'Director View: OFF'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  upsertCameraKeyframe(createDefaultCameraKeyframe(currentFrameIndex, artboardW, artboardH))
                }
                className="p-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 cursor-pointer"
                title="Reset Camera at Frame"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center justify-between py-2 border-y border-neutral-800">
              <span className="text-neutral-400 font-semibold tabular-nums">
                Frame {currentFrameIndex + 1} · {currentCamKf ? 'Keyframed' : 'Interpolated'}
              </span>
              {currentCamKf ? (
                <button
                  type="button"
                  onClick={() => removeCameraKeyframe(currentFrameIndex)}
                  className="px-2.5 py-1 rounded-lg bg-rose-950 hover:bg-rose-900 text-rose-300 font-bold text-[11px] cursor-pointer"
                >
                  Delete Key
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => upsertCameraKeyframe({})}
                  className="px-2.5 py-1 rounded-lg bg-sky-500 hover:bg-sky-400 text-neutral-950 font-bold text-[11px] cursor-pointer"
                >
                  + Set Keyframe
                </button>
              )}
            </div>

            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[11px] text-neutral-400">Pan X</span>
                  <input
                    type="number"
                    value={Math.round(evalCam.x)}
                    onChange={e => upsertCameraKeyframe({ x: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-neutral-800 font-mono tabular-nums text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-neutral-400">Pan Y</span>
                  <input
                    type="number"
                    value={Math.round(evalCam.y)}
                    onChange={e => upsertCameraKeyframe({ y: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-neutral-800 font-mono tabular-nums text-white"
                  />
                </label>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between tabular-nums">
                  <span className="text-neutral-400">Zoom</span>
                  <span className="font-mono text-sky-400">{evalCam.zoom.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min={0.25}
                  max={4}
                  step={0.05}
                  value={evalCam.zoom}
                  onChange={e => upsertCameraKeyframe({ zoom: Number(e.target.value) })}
                  className="w-full accent-sky-500"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between tabular-nums">
                  <span className="text-neutral-400">Rotation</span>
                  <span className="font-mono text-sky-400">{Math.round(evalCam.rotation)}°</span>
                </div>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  step={1}
                  value={evalCam.rotation}
                  onChange={e => upsertCameraKeyframe({ rotation: Number(e.target.value) })}
                  className="w-full accent-sky-500"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between tabular-nums">
                  <span className="text-neutral-400">Camera Shake Trauma</span>
                  <span className="font-mono text-amber-400">
                    {Math.round(currentCamKf?.shakeIntensity ?? 0)} px
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={60}
                  step={1}
                  value={currentCamKf?.shakeIntensity ?? 0}
                  onChange={e => upsertCameraKeyframe({ shakeIntensity: Number(e.target.value) })}
                  className="w-full accent-amber-500"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between tabular-nums">
                  <span className="text-neutral-400">Shake Frequency</span>
                  <span className="font-mono text-amber-400">
                    {Math.round(currentCamKf?.shakeFrequency ?? 12)} Hz
                  </span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={35}
                  step={1}
                  value={currentCamKf?.shakeFrequency ?? 12}
                  onChange={e => upsertCameraKeyframe({ shakeFrequency: Number(e.target.value) })}
                  className="w-full accent-amber-500"
                />
              </div>

              <div className="space-y-1">
                <span className="text-neutral-400 block">Easing Curve</span>
                <div className="grid grid-cols-3 gap-1">
                  {(['linear', 'easeInOut', 'easeOut', 'easeIn', 'bounce'] as CameraEasing[]).map(ez => (
                    <button
                      key={ez}
                      type="button"
                      onClick={() => upsertCameraKeyframe({ easing: ez })}
                      className={`py-1 px-1.5 rounded-lg text-[10px] font-bold cursor-pointer ${
                        (currentCamKf?.easing || 'easeInOut') === ez
                          ? 'bg-sky-500 text-neutral-950'
                          : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
                      }`}
                    >
                      {ez}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Keyframe List */}
            <div className="pt-2 border-t border-neutral-800 space-y-1.5">
              <span className="text-[11px] font-bold text-neutral-400 block">
                Camera Keyframes ({cameraKeyframes.length})
              </span>
              {cameraKeyframes.length === 0 ? (
                <p className="text-[11px] text-neutral-500">
                  Drag the camera frame on canvas or click Set Keyframe to animate pan, zoom & shake.
                </p>
              ) : (
                <div className="space-y-1 max-h-36 overflow-y-auto">
                  {cameraKeyframes.map((kf: CameraKeyframe) => (
                    <div
                      key={kf.frameIndex}
                      onClick={() => setCurrentFrameIndex(kf.frameIndex)}
                      className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg cursor-pointer tabular-nums ${
                        kf.frameIndex === currentFrameIndex
                          ? 'bg-sky-500/20 border border-sky-500/50 text-sky-200'
                          : 'bg-neutral-950/70 border border-neutral-800 text-neutral-300 hover:bg-neutral-800'
                      }`}
                    >
                      <span className="font-mono text-[11px]">
                        F{kf.frameIndex + 1} · {kf.zoom.toFixed(1)}x · {Math.round(kf.rotation)}°
                      </span>
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          removeCameraKeyframe(kf.frameIndex);
                        }}
                        className="text-neutral-500 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* 2. 2D PARTICLE SYSTEM & FX EMITTERS INSPECTOR                */}
        {/* ============================================================ */}
        {activeTool === 'PRT' && (
          <div className="space-y-3.5">
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold text-neutral-400 block">Add FX Emitter Preset</span>
              <div className="grid grid-cols-3 gap-1.5">
                {(['fire', 'rain', 'snow', 'sparks', 'smoke', 'confetti', 'magic'] as ParticlePreset[]).map(
                  preset => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        const em = createParticlePreset(preset, artboardW * 0.5, artboardH * 0.55);
                        setParticleEmitters((prev: ParticleEmitter[]) => [...prev, em]);
                        setSelectedEmitterId(em.id);
                      }}
                      className="py-1.5 px-2 rounded-lg bg-neutral-800 hover:bg-orange-500 hover:text-neutral-950 text-neutral-200 font-bold text-[11px] capitalize cursor-pointer transition-colors"
                    >
                      {preset}
                    </button>
                  )
                )}
              </div>
              <p className="text-[10px] text-neutral-500">
                Or click anywhere on the canvas to place a new emitter, and drag emitter pins directly.
              </p>
            </div>

            {/* Emitter List */}
            <div className="space-y-1.5 border-t border-neutral-800 pt-2.5">
              <span className="text-[11px] font-bold text-neutral-400 block">
                Active Emitters ({particleEmitters.length})
              </span>
              {particleEmitters.length === 0 ? (
                <p className="text-[11px] text-neutral-500">No particle emitters yet. Pick a preset above.</p>
              ) : (
                <div className="space-y-1 max-h-32 overflow-y-auto">
                  {particleEmitters.map((em: ParticleEmitter) => (
                    <div
                      key={em.id}
                      onClick={() => setSelectedEmitterId(em.id)}
                      className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg cursor-pointer border ${
                        selectedEmitter?.id === em.id
                          ? 'bg-orange-500/20 border-orange-500/50 text-orange-200'
                          : 'bg-neutral-950/60 border-neutral-800 text-neutral-300'
                      }`}
                    >
                      <span className="truncate font-semibold">{em.name}</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            updateEmitter(em.id, { enabled: !em.enabled });
                          }}
                          className="p-1 hover:bg-neutral-800 rounded cursor-pointer"
                        >
                          {em.enabled ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 text-neutral-500" />}
                        </button>
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            setParticleEmitters((prev: ParticleEmitter[]) => prev.filter(p => p.id !== em.id));
                          }}
                          className="p-1 hover:bg-rose-900/50 text-neutral-500 hover:text-rose-400 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Selected Emitter Physics Sliders */}
            {selectedEmitter && (
              <div className="space-y-2.5 border-t border-neutral-800 pt-2.5">
                <div className="flex justify-between tabular-nums">
                  <span className="text-neutral-400">Emission Rate</span>
                  <span className="font-mono text-orange-400">{selectedEmitter.rate}/s</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={1000}
                  step={10}
                  value={selectedEmitter.rate}
                  onChange={e => updateEmitter(selectedEmitter.id, { rate: Number(e.target.value) })}
                  className="w-full accent-orange-500"
                />

                <div className="flex justify-between tabular-nums">
                  <span className="text-neutral-400">Lifetime</span>
                  <span className="font-mono text-orange-400">{selectedEmitter.lifetime.toFixed(1)}s</span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={6}
                  step={0.1}
                  value={selectedEmitter.lifetime}
                  onChange={e => updateEmitter(selectedEmitter.id, { lifetime: Number(e.target.value) })}
                  className="w-full accent-orange-500"
                />

                <div className="flex justify-between tabular-nums">
                  <span className="text-neutral-400">Speed</span>
                  <span className="font-mono text-orange-400">{selectedEmitter.speed}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={600}
                  step={10}
                  value={selectedEmitter.speed}
                  onChange={e => updateEmitter(selectedEmitter.id, { speed: Number(e.target.value) })}
                  className="w-full accent-orange-500"
                />

                <div className="flex justify-between tabular-nums">
                  <span className="text-neutral-400">Gravity</span>
                  <span className="font-mono text-orange-400">{selectedEmitter.gravity}</span>
                </div>
                <input
                  type="range"
                  min={-300}
                  max={500}
                  step={10}
                  value={selectedEmitter.gravity}
                  onChange={e => updateEmitter(selectedEmitter.id, { gravity: Number(e.target.value) })}
                  className="w-full accent-orange-500"
                />

                <div className="flex justify-between tabular-nums">
                  <span className="text-neutral-400">Wind</span>
                  <span className="font-mono text-orange-400">{selectedEmitter.wind}</span>
                </div>
                <input
                  type="range"
                  min={-200}
                  max={200}
                  step={5}
                  value={selectedEmitter.wind}
                  onChange={e => updateEmitter(selectedEmitter.id, { wind: Number(e.target.value) })}
                  className="w-full accent-orange-500"
                />

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <label className="flex items-center justify-between bg-neutral-950 border border-neutral-800 rounded-lg px-2 py-1.5">
                    <span className="text-[10px] text-neutral-400">Start</span>
                    <input
                      type="color"
                      value={selectedEmitter.startColor}
                      onChange={e => updateEmitter(selectedEmitter.id, { startColor: e.target.value })}
                      className="w-6 h-5 bg-transparent cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center justify-between bg-neutral-950 border border-neutral-800 rounded-lg px-2 py-1.5">
                    <span className="text-[10px] text-neutral-400">End</span>
                    <input
                      type="color"
                      value={selectedEmitter.endColor}
                      onChange={e => updateEmitter(selectedEmitter.id, { endColor: e.target.value })}
                      className="w-6 h-5 bg-transparent cursor-pointer"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {(['normal', 'lighter'] as const).map(bm => (
                    <button
                      key={bm}
                      type="button"
                      onClick={() => updateEmitter(selectedEmitter.id, { blendMode: bm })}
                      className={`py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                        selectedEmitter.blendMode === bm
                          ? 'bg-orange-500 text-neutral-950'
                          : 'bg-neutral-800 text-neutral-300'
                      }`}
                    >
                      {bm === 'lighter' ? 'Additive Glow' : 'Normal Alpha'}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ============================================================ */}
        {/* 3. VECTOR BOOLEAN OPERATIONS (UNION/SUBTRACT/INTERSECT/XOR)  */}
        {/* ============================================================ */}
        {activeTool === 'BOL' && (
          <div className="space-y-3.5">
            <p className="text-[11px] text-neutral-400 leading-relaxed">
              Combine any two vector shapes or closed strokes into a clean editable path.
            </p>

            <div className="space-y-2">
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-neutral-300">Primary Shape (A)</span>
                <select
                  value={selectedObject?.id || ''}
                  onChange={e => setSelectedObjectId(e.target.value || null)}
                  className="w-full px-2.5 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-white"
                >
                  <option value="">-- Select Shape A --</option>
                  {eligibleBoolObjects.map(o => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-neutral-300">Cutter / Secondary Shape (B)</span>
                <select
                  value={booleanTargetId || ''}
                  onChange={e => setBooleanTargetId(e.target.value || null)}
                  className="w-full px-2.5 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-white"
                >
                  <option value="">-- Select Shape B --</option>
                  {eligibleBoolObjects
                    .filter(o => o.id !== selectedObject?.id)
                    .map(o => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              {(
                [
                  { op: 'union', label: 'Union (A + B)' },
                  { op: 'subtract', label: 'Subtract (A - B)' },
                  { op: 'intersect', label: 'Intersect (A ∩ B)' },
                  { op: 'exclude', label: 'Exclude (XOR)' },
                ] as { op: BooleanOpType; label: string }[]
              ).map(item => (
                <button
                  key={item.op}
                  type="button"
                  disabled={!selectedObject || !booleanTargetId}
                  onClick={() => onRunBooleanOp?.(item.op)}
                  className="py-2.5 px-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-neutral-800 disabled:text-neutral-500 text-white font-bold text-[11px] cursor-pointer disabled:cursor-not-allowed transition-colors"
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="pt-2 border-t border-neutral-800">
              <button
                type="button"
                onClick={() => onSpawnBooleanDemo?.()}
                className="w-full py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-emerald-400" />
                <span>Spawn Overlapping Shapes Pair</span>
              </button>
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* 4. 100K HYPER-ENGINE & STRESS TEST BENCHMARK                 */}
        {/* ============================================================ */}
        {activeTool === 'HYP' && (
          <div className="space-y-3.5">
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold text-neutral-400 block">
                Condition-Based Engine Mode
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'auto', label: 'Auto (All 3)' },
                    { id: 'precision', label: 'Precision 2D' },
                    { id: 'turbo', label: 'Turbo Hybrid' },
                    { id: 'hyper100k', label: 'Hyper GPU 100k' },
                  ] as { id: EngineRenderMode; label: string }[]
                ).map(m => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setEngineMode(m.id)}
                    className={`py-2 px-2 rounded-xl text-[11px] font-bold cursor-pointer border transition-colors ${
                      engineMode === m.id
                        ? 'bg-amber-500 text-neutral-950 border-amber-400'
                        : 'bg-neutral-950 text-neutral-300 border-neutral-800 hover:bg-neutral-800'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-neutral-500 leading-relaxed">
                By default, Auto orchestrates Quadtree Culling + Offscreen Tile Cache/LOD + WebGL2 GPU Instancing together.
              </p>
            </div>

            {/* One-Click 100k Stress Test Spawners */}
            <div className="space-y-2 border-t border-neutral-800 pt-3">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-400">
                <Zap className="w-3.5 h-3.5" />
                <span>100k Performance Stress Test</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => onSpawnStressTest?.(10000)}
                  className="py-2 rounded-xl bg-neutral-800 hover:bg-amber-500 hover:text-neutral-950 font-mono font-bold text-xs cursor-pointer transition-colors"
                >
                  10K
                </button>
                <button
                  type="button"
                  onClick={() => onSpawnStressTest?.(50000)}
                  className="py-2 rounded-xl bg-neutral-800 hover:bg-amber-500 hover:text-neutral-950 font-mono font-bold text-xs cursor-pointer transition-colors"
                >
                  50K
                </button>
                <button
                  type="button"
                  onClick={() => onSpawnStressTest?.(100000)}
                  className="py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 font-mono font-black text-xs cursor-pointer transition-colors"
                >
                  100K
                </button>
              </div>
              <button
                type="button"
                onClick={() => onClearStressTest?.()}
                className="w-full py-2 rounded-xl bg-neutral-950 hover:bg-rose-950 border border-neutral-800 hover:border-rose-700 text-neutral-300 hover:text-rose-300 font-bold text-[11px] cursor-pointer transition-colors"
              >
                Clear Bulk Objects ({stats.bulkObjects.toLocaleString()})
              </button>
            </div>

            {/* Real Live Measured Engine Telemetry */}
            <div className="border-t border-neutral-800 pt-3 space-y-2">
              <span className="text-[11px] font-bold text-neutral-400 block">Live Engine Benchmark</span>
              <div className="divide-y divide-neutral-800/80 rounded-xl bg-neutral-950 border border-neutral-800 px-3 py-1 tabular-nums font-mono text-[11px]">
                <div className="flex justify-between py-1.5">
                  <span className="text-neutral-500 font-sans">Active Tier</span>
                  <span className="text-amber-400 font-bold">{stats.activeTier}</span>
                </div>
                <div className="flex justify-between py-1.5">
                  <span className="text-neutral-500 font-sans">Live FPS</span>
                  <span className={stats.fps >= 45 ? 'text-emerald-400 font-bold' : 'text-amber-400 font-bold'}>
                    {stats.fps} FPS ({stats.frameTimeMs.toFixed(1)} ms)
                  </span>
                </div>
                <div className="flex justify-between py-1.5">
                  <span className="text-neutral-500 font-sans">Total Scene Objects</span>
                  <span className="text-white font-bold">{stats.totalObjects.toLocaleString()}</span>
                </div>
                <div className="flex justify-between py-1.5">
                  <span className="text-neutral-500 font-sans">Drawn / Culled</span>
                  <span className="text-sky-400">
                    {stats.visibleObjects.toLocaleString()} / {stats.culledObjects.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between py-1.5">
                  <span className="text-neutral-500 font-sans">GPU Particles</span>
                  <span className="text-orange-400">{stats.activeParticles.toLocaleString()}</span>
                </div>
                <div className="flex justify-between py-1.5">
                  <span className="text-neutral-500 font-sans">WebGL2 GPU Pass</span>
                  <span className={stats.webglActive ? 'text-emerald-400' : 'text-neutral-400'}>
                    {stats.webglActive ? `Active (${stats.drawCalls} calls)` : '2D Fallback'}
                  </span>
                </div>
                <div className="flex justify-between py-1.5">
                  <span className="text-neutral-500 font-sans">Quadtree / Tile Cache</span>
                  <span className="text-neutral-200">
                    {stats.quadtreeNodes} nodes · LOD {stats.lodLevel}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* 5. SHAPE TOOL SELECTOR (WHEN SHP ACTIVE)                     */}
        {/* ============================================================ */}
        {activeTool === 'SHP' && (
          <div className="space-y-2 pb-3 border-b border-neutral-800">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-400">
              <Shapes className="w-3.5 h-3.5" />
              <span>Vector Shape Primitive</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(['circle', 'rect', 'triangle', 'star'] as const).map(s => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setActiveShapeType?.(s)}
                  className={`py-2 rounded-xl capitalize font-bold text-xs cursor-pointer ${
                    activeShapeType === s
                      ? 'bg-amber-500 text-neutral-950'
                      : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* 6. SELECTED OBJECT PROPERTIES (DEFAULT STUDIO INSPECTOR)     */}
        {/* ============================================================ */}
        {activeTool !== 'CAM' && activeTool !== 'PRT' && activeTool !== 'BOL' && activeTool !== 'HYP' && (
          selectedObject ? (
            <div className="space-y-3.5">
              <div className="space-y-1">
                <span className="text-[11px] text-neutral-400">Object Name</span>
                <input
                  type="text"
                  value={selectedObject.name || ''}
                  onChange={e => updateObject(selectedObject.id, { name: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-neutral-800 text-white font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[11px] text-neutral-400">Position X</span>
                  <input
                    type="number"
                    value={Math.round(selectedObject.transform?.x || 0)}
                    onChange={e =>
                      updateObject(selectedObject.id, {
                        transform: { ...selectedObject.transform, x: Number(e.target.value) },
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-neutral-800 font-mono tabular-nums text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-neutral-400">Position Y</span>
                  <input
                    type="number"
                    value={Math.round(selectedObject.transform?.y || 0)}
                    onChange={e =>
                      updateObject(selectedObject.id, {
                        transform: { ...selectedObject.transform, y: Number(e.target.value) },
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-neutral-800 font-mono tabular-nums text-white"
                  />
                </label>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between tabular-nums">
                  <span className="text-neutral-400">Rotation</span>
                  <span className="font-mono text-amber-400">{Math.round(selectedObject.transform?.rotation || 0)}°</span>
                </div>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  value={selectedObject.transform?.rotation || 0}
                  onChange={e =>
                    updateObject(selectedObject.id, {
                      transform: { ...selectedObject.transform, rotation: Number(e.target.value) },
                    })
                  }
                  className="w-full accent-amber-500"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between tabular-nums">
                  <span className="text-neutral-400">Scale</span>
                  <span className="font-mono text-amber-400">{(selectedObject.transform?.scaleX ?? 1).toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={4}
                  step={0.05}
                  value={selectedObject.transform?.scaleX ?? 1}
                  onChange={e => {
                    const s = Number(e.target.value);
                    updateObject(selectedObject.id, {
                      transform: { ...selectedObject.transform, scaleX: s, scaleY: s },
                    });
                  }}
                  className="w-full accent-amber-500"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between tabular-nums">
                  <span className="text-neutral-400">Opacity</span>
                  <span className="font-mono text-amber-400">{Math.round((selectedObject.opacity ?? 1) * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={selectedObject.opacity ?? 1}
                  onChange={e => updateObject(selectedObject.id, { opacity: Number(e.target.value) })}
                  className="w-full accent-amber-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <label className="flex items-center justify-between bg-neutral-950 border border-neutral-800 rounded-lg px-2.5 py-1.5">
                  <span className="text-[11px] text-neutral-400">Fill</span>
                  <input
                    type="color"
                    value={selectedObject.fillColor && selectedObject.fillColor !== 'transparent' ? selectedObject.fillColor : '#f59e0b'}
                    onChange={e => updateObject(selectedObject.id, { fillColor: e.target.value })}
                    className="w-6 h-5 bg-transparent cursor-pointer"
                  />
                </label>
                <label className="flex items-center justify-between bg-neutral-950 border border-neutral-800 rounded-lg px-2.5 py-1.5">
                  <span className="text-[11px] text-neutral-400">Stroke</span>
                  <input
                    type="color"
                    value={selectedObject.strokeColor || '#000000'}
                    onChange={e => updateObject(selectedObject.id, { strokeColor: e.target.value })}
                    className="w-6 h-5 bg-transparent cursor-pointer"
                  />
                </label>
              </div>

              <div className="flex gap-2 pt-2 border-t border-neutral-800">
                {selectedObject.type !== '3d' && convertTo3D && (
                  <button
                    type="button"
                    onClick={() => convertTo3D(selectedObject.id)}
                    className="flex-1 py-2 rounded-xl bg-neutral-800 hover:bg-amber-500 hover:text-neutral-950 font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer transition-colors"
                  >
                    <Box className="w-3.5 h-3.5" />
                    <span>Extrude 3D</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => deleteObject(selectedObject.id)}
                  className="px-3 py-2 rounded-xl bg-rose-950/80 hover:bg-rose-900 text-rose-300 font-bold text-[11px] cursor-pointer"
                >
                  Delete
                </button>
              </div>
            </div>
          ) : (
            <div className="py-6 text-center space-y-3">
              <Sparkles className="w-6 h-6 text-amber-400 mx-auto" />
              <p className="text-xs text-neutral-400 leading-relaxed">
                Select any object on the canvas to edit transform & colors, or open <strong>Camera</strong>, <strong>FX</strong>, <strong>Bool</strong>, or <strong>100k</strong> above.
              </p>
              <div className="rounded-xl bg-neutral-950 border border-neutral-800 p-2.5 text-[11px] font-mono tabular-nums text-neutral-400">
                {stats.activeTier} · {stats.fps} FPS · {stats.totalObjects.toLocaleString()} objs
              </div>
            </div>
          )
        )}
      </div>
    </aside>
  );
}
