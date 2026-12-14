// @ts-nocheck
import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Plus,
  Copy,
  Trash2,
  Layers,
  Bone as BoneIcon,
  Camera,
  Music,
  Volume2,
  VolumeX,
  Upload,
  Sparkles,
  Maximize2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { AudioTrackState, CameraKeyframe, Frame } from '../types';

export default function Timeline(props: any) {
  const {
    frames = [],
    currentFrameIndex = 0,
    setCurrentFrameIndex,
    addFrame,
    deleteFrame,
    duplicateFrame,
    onionSkinEnabled,
    setOnionSkinEnabled,
    showBones,
    setShowBones,
    batchAddFrames,
    fps = 12,
    setFps,
    isPlaying = false,
    setIsPlaying,
    autoTween = false,
    setAutoTween,
    showCanvasSizePanel,
    setShowCanvasSizePanel,
    style,

    // NEW PRO TIMELINE PROPS
    cameraKeyframes = [],
    audioTrack = null,
    onUploadAudio,
    onUpdateAudioTrack,
    onRemoveAudioTrack,
  } = props;

  const [audioExpanded, setAudioExpanded] = useState(true);
  const waveformCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const camKeyframeSet = new Set((cameraKeyframes as CameraKeyframe[]).map(k => k.frameIndex));

  // Render high-resolution Audio Waveform synced pixel-for-pixel to frame slots
  useEffect(() => {
    const canvas = waveformCanvasRef.current;
    if (!canvas || !audioTrack || !audioTrack.peaks || audioTrack.peaks.length === 0) return;

    const frameWidth = 56;
    const totalFrames = Math.max(frames.length, Math.ceil(audioTrack.duration * fps) + audioTrack.startFrame + 2);
    const width = Math.max(400, totalFrames * frameWidth);
    const height = 46;

    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);

    // Subtle frame grid lines
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (let f = 0; f <= totalFrames; f++) {
      const x = f * frameWidth;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }

    // Audio clip span in pixels
    const startPx = audioTrack.startFrame * frameWidth;
    const clipFrames = audioTrack.duration * fps;
    const clipPx = Math.max(24, clipFrames * frameWidth);

    // Clip background
    ctx.fillStyle = audioTrack.muted ? 'rgba(64,64,64,0.35)' : 'rgba(16,185,129,0.16)';
    ctx.fillRect(startPx, 2, clipPx, height - 4);
    ctx.strokeStyle = audioTrack.muted ? 'rgba(115,115,115,0.5)' : 'rgba(16,185,129,0.55)';
    ctx.strokeRect(startPx, 2, clipPx, height - 4);

    // Waveform bars
    const peaks = audioTrack.peaks;
    const midY = height * 0.5;
    const barW = Math.max(1.5, clipPx / peaks.length);
    ctx.fillStyle = audioTrack.muted ? '#737373' : '#34d399';

    for (let i = 0; i < peaks.length; i++) {
      const amp = Math.min(1, peaks[i]) * (height * 0.42);
      const bx = startPx + (i / peaks.length) * clipPx;
      ctx.fillRect(bx, midY - amp, Math.max(1, barW - 0.5), Math.max(2, amp * 2));
    }

    // Lip-sync / Beat peak markers
    if (audioTrack.showBeats && audioTrack.beatFrames?.length > 0) {
      ctx.strokeStyle = 'rgba(251,191,36,0.85)';
      ctx.lineWidth = 1.5;
      for (const bf of audioTrack.beatFrames) {
        const bx = (audioTrack.startFrame + bf) * frameWidth + frameWidth * 0.5;
        ctx.beginPath();
        ctx.moveTo(bx, 2);
        ctx.lineTo(bx, height - 2);
        ctx.stroke();
      }
    }

    // Live Playhead line
    const playheadX = currentFrameIndex * frameWidth + frameWidth * 0.5;
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(playheadX, 0);
    ctx.lineTo(playheadX, height);
    ctx.stroke();
  }, [audioTrack, frames.length, fps, currentFrameIndex]);

  return (
    <section
      style={style}
      className="w-full bg-neutral-900 border-t border-neutral-800 flex flex-col shrink-0 select-none text-neutral-200 z-20 min-h-[140px]"
    >
      {/* Top Timeline Controls Row */}
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-neutral-800 bg-neutral-950/70 overflow-x-auto">
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsPlaying(!isPlaying)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold text-xs cursor-pointer transition-colors ${
              isPlaying
                ? 'bg-rose-600 hover:bg-rose-500 text-white'
                : 'bg-amber-500 hover:bg-amber-400 text-neutral-950'
            }`}
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>

          <div className="flex items-center gap-1 bg-neutral-900 border border-neutral-800 rounded-xl px-2 py-1 text-[11px] font-mono tabular-nums">
            <span className="text-neutral-400">FPS</span>
            <input
              type="number"
              min={1}
              max={60}
              value={fps}
              onChange={e => setFps(Math.max(1, Math.min(60, Number(e.target.value) || 12)))}
              className="w-10 bg-transparent text-amber-400 font-bold outline-none text-center"
            />
          </div>

          <span className="text-[11px] font-mono tabular-nums text-neutral-400 px-1.5">
            F{currentFrameIndex + 1}/{frames.length}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={addFrame}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-xs font-bold cursor-pointer"
            title="Add Frame"
          >
            <Plus className="w-3.5 h-3.5 text-amber-400" />
            <span>Frame</span>
          </button>

          {batchAddFrames && (
            <button
              type="button"
              onClick={() => batchAddFrames(12)}
              className="px-2.5 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-[11px] font-bold cursor-pointer"
              title="Add 12 Frames"
            >
              +12F
            </button>
          )}

          {duplicateFrame && (
            <button
              type="button"
              onClick={() => duplicateFrame(currentFrameIndex)}
              className="p-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 cursor-pointer"
              title="Duplicate Frame"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
          )}

          {deleteFrame && frames.length > 1 && (
            <button
              type="button"
              onClick={() => deleteFrame(currentFrameIndex)}
              className="p-1.5 rounded-xl bg-neutral-800 hover:bg-rose-900/60 text-neutral-400 hover:text-rose-300 cursor-pointer"
              title="Delete Frame"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}

          <div className="w-px h-5 bg-neutral-800 mx-0.5" />

          <button
            type="button"
            onClick={() => setOnionSkinEnabled(!onionSkinEnabled)}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer ${
              onionSkinEnabled ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40' : 'bg-neutral-800 text-neutral-400'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Onion</span>
          </button>

          <button
            type="button"
            onClick={() => setAutoTween(!autoTween)}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer ${
              autoTween ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' : 'bg-neutral-800 text-neutral-400'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Tween</span>
          </button>

          <button
            type="button"
            onClick={() => setShowBones(!showBones)}
            className={`p-1.5 rounded-xl cursor-pointer ${
              showBones ? 'bg-neutral-700 text-white' : 'bg-neutral-800 text-neutral-500'
            }`}
            title="Toggle Bones"
          >
            <BoneIcon className="w-3.5 h-3.5" />
          </button>

          {setShowCanvasSizePanel && (
            <button
              type="button"
              onClick={() => setShowCanvasSizePanel(!showCanvasSizePanel)}
              className="p-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 cursor-pointer"
              title="Canvas Size"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}

          <div className="w-px h-5 bg-neutral-800 mx-0.5" />

          {/* Audio Track Import Button */}
          <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 font-bold text-[11px] cursor-pointer">
            <Music className="w-3.5 h-3.5" />
            <span>{audioTrack ? 'Replace Audio' : 'Add Audio'}</span>
            <input
              type="file"
              accept="audio/*"
              onChange={e => {
                const file = e.target.files?.[0];
                if (file && onUploadAudio) onUploadAudio(file);
                e.target.value = '';
              }}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {/* Frames Strip + Camera Keyframe Indicators */}
      <div className="flex-1 overflow-x-auto overflow-y-hidden px-3 py-2 flex flex-col gap-1.5 min-h-0">
        <div className="flex items-center gap-1.5 shrink-0">
          {frames.map((frame: Frame, idx: number) => {
            const active = idx === currentFrameIndex;
            const hasCamKey = camKeyframeSet.has(idx);
            const objCount = frame?.objects ? Object.keys(frame.objects).length : 0;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => setCurrentFrameIndex(idx)}
                className={`relative w-[50px] h-12 rounded-xl border flex flex-col items-center justify-center shrink-0 transition-all cursor-pointer tabular-nums ${
                  active
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200 shadow-md'
                    : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:border-neutral-600 hover:text-white'
                }`}
              >
                <span className="text-xs font-mono font-bold">{idx + 1}</span>
                <span className="text-[9px] text-neutral-500">{objCount} obj</span>
                {hasCamKey && (
                  <span
                    className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-sky-500 text-neutral-950 flex items-center justify-center"
                    title="Camera Keyframe"
                  >
                    <Camera className="w-2.5 h-2.5" />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Collapsible Audio Waveform Sync Track */}
        {audioTrack && (
          <div className="rounded-xl bg-neutral-950 border border-neutral-800 overflow-hidden shrink-0">
            <div className="flex items-center justify-between px-2.5 py-1 border-b border-neutral-800/80 text-[11px]">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setAudioExpanded(!audioExpanded)}
                  className="text-neutral-400 hover:text-white cursor-pointer"
                >
                  {audioExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
                </button>
                <Music className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="font-semibold text-emerald-300 truncate max-w-[160px]">
                  {audioTrack.fileName}
                </span>
                <span className="font-mono tabular-nums text-neutral-500">
                  {audioTrack.duration.toFixed(1)}s · {audioTrack.beatFrames?.length || 0} beats
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <label className="flex items-center gap-1 text-[10px] text-neutral-400 tabular-nums">
                  <span>Start F</span>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    value={audioTrack.startFrame}
                    onChange={e =>
                      onUpdateAudioTrack?.({ startFrame: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-10 px-1 py-0.5 rounded bg-neutral-900 border border-neutral-700 font-mono text-white text-center"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => onUpdateAudioTrack?.({ showBeats: !audioTrack.showBeats })}
                  className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                    audioTrack.showBeats ? 'bg-amber-500/20 text-amber-300' : 'bg-neutral-800 text-neutral-400'
                  }`}
                >
                  Beats
                </button>

                <button
                  type="button"
                  onClick={() => onUpdateAudioTrack?.({ muted: !audioTrack.muted })}
                  className="p-1 rounded hover:bg-neutral-800 text-neutral-300 cursor-pointer"
                  title="Mute / Unmute"
                >
                  {audioTrack.muted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-400" />}
                </button>

                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={audioTrack.volume}
                  onChange={e => onUpdateAudioTrack?.({ volume: Number(e.target.value) })}
                  className="w-16 accent-emerald-500"
                />

                <button
                  type="button"
                  onClick={onRemoveAudioTrack}
                  className="p-1 rounded hover:bg-rose-900/50 text-neutral-500 hover:text-rose-400 cursor-pointer"
                  title="Remove Audio"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {audioExpanded && (
              <div className="overflow-x-auto bg-neutral-950/90">
                <canvas
                  ref={waveformCanvasRef}
                  onClick={e => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const x = e.clientX - rect.left;
                    const targetFrame = Math.max(0, Math.min(frames.length - 1, Math.floor(x / 56)));
                    setCurrentFrameIndex(targetFrame);
                  }}
                  className="block h-[46px] cursor-pointer"
                />
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
