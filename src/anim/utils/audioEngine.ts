import { AudioTrackState } from '../types';

/**
 * Web Audio API Timeline Engine
 * Decodes uploaded audio tracks (MP3/WAV/OGG/M4A), extracts high-res waveform peaks,
 * detects beat/lip-sync amplitude frames, and synchronizes playback to timeline FPS.
 */
export class AudioTimelineEngine {
  private ctx: AudioContext | null = null;
  private buffer: AudioBuffer | null = null;
  private source: AudioBufferSourceNode | null = null;
  private gainNode: GainNode | null = null;
  private isPlaying = false;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public async decodeFile(file: File, fps: number): Promise<AudioTrackState> {
    const ctx = this.ensureContext();
    const arrayBuffer = await file.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuffer);
    this.buffer = decoded;

    // Compute normalized waveform peaks (up to 600 buckets)
    const channel = decoded.getChannelData(0);
    const numBuckets = Math.min(600, Math.max(120, Math.ceil(decoded.duration * 30)));
    const blockSize = Math.max(1, Math.floor(channel.length / numBuckets));
    const peaks: number[] = new Array(numBuckets);
    for (let i = 0; i < numBuckets; i++) {
      let maxAmp = 0;
      const start = i * blockSize;
      const end = Math.min(channel.length, start + blockSize);
      for (let j = start; j < end; j += 4) {
        const a = Math.abs(channel[j]);
        if (a > maxAmp) maxAmp = a;
      }
      peaks[i] = maxAmp;
    }

    // Automatic Beat / Lip-Sync Amplitude Peak Frame Detection
    const beatFrames = this.computeBeatFrames(decoded, fps);

    return {
      id: `aud_${Date.now()}`,
      fileName: file.name,
      duration: decoded.duration,
      sampleRate: decoded.sampleRate,
      startFrame: 0,
      volume: 0.85,
      muted: false,
      peaks,
      beatFrames,
      showBeats: true,
    };
  }

  public computeBeatFrames(buffer: AudioBuffer | null, fps: number): number[] {
    const buf = buffer || this.buffer;
    if (!buf) return [];
    const data = buf.getChannelData(0);
    const samplesPerFrame = Math.max(1, Math.floor(buf.sampleRate / Math.max(1, fps)));
    const totalFrames = Math.ceil(data.length / samplesPerFrame);
    const frameEnergy: number[] = new Array(totalFrames);
    let avgEnergy = 0;

    for (let f = 0; f < totalFrames; f++) {
      const start = f * samplesPerFrame;
      const end = Math.min(data.length, start + samplesPerFrame);
      let sum = 0;
      for (let i = start; i < end; i += 8) {
        sum += data[i] * data[i];
      }
      const rms = Math.sqrt(sum / Math.max(1, (end - start) / 8));
      frameEnergy[f] = rms;
      avgEnergy += rms;
    }
    avgEnergy /= Math.max(1, totalFrames);

    const threshold = Math.max(0.06, avgEnergy * 1.45);
    const beats: number[] = [];
    for (let f = 1; f < totalFrames - 1; f++) {
      if (
        frameEnergy[f] > threshold &&
        frameEnergy[f] >= frameEnergy[f - 1] &&
        frameEnergy[f] >= frameEnergy[f + 1]
      ) {
        if (beats.length === 0 || f - beats[beats.length - 1] >= 2) {
          beats.push(f);
        }
      }
    }
    return beats;
  }

  public playFromFrame(frameIndex: number, fps: number, track: AudioTrackState | null) {
    this.stop();
    if (!this.buffer || !track || track.muted) return;

    const ctx = this.ensureContext();
    const offsetSec = (frameIndex - track.startFrame) / Math.max(1, fps);
    if (offsetSec >= this.buffer.duration) return;

    const src = ctx.createBufferSource();
    src.buffer = this.buffer;
    const gain = ctx.createGain();
    gain.gain.value = track.muted ? 0 : track.volume;
    src.connect(gain);
    gain.connect(ctx.destination);

    if (offsetSec >= 0) {
      src.start(0, offsetSec);
    } else {
      src.start(ctx.currentTime + Math.abs(offsetSec), 0);
    }
    this.source = src;
    this.gainNode = gain;
    this.isPlaying = true;
    src.onended = () => {
      this.isPlaying = false;
    };
  }

  public setVolume(volume: number, muted: boolean) {
    if (this.gainNode) {
      this.gainNode.gain.value = muted ? 0 : Math.max(0, Math.min(1, volume));
    }
  }

  public stop() {
    if (this.source) {
      try {
        this.source.stop();
        this.source.disconnect();
      } catch {
        // Already stopped
      }
      this.source = null;
    }
    this.isPlaying = false;
  }

  public clear() {
    this.stop();
    this.buffer = null;
  }

  public hasBuffer(): boolean {
    return this.buffer !== null;
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }
}

export const globalAudioEngine = new AudioTimelineEngine();
