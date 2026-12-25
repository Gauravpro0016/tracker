// Procedural multi-layer ambient sound synthesizer using Web Audio API
export type AmbientChannelId =
  | "rain"
  | "whitenoise"
  | "brownnoise"
  | "lofi"
  | "binaural"
  | "wind";

interface ActiveChannel {
  gain: GainNode;
  cleanup: () => void;
  volume: number;
}

class AmbientSoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private channels = new Map<AmbientChannelId, ActiveChannel>();
  private volume: number = 0.65;

  private initContext() {
    if (typeof window === "undefined") return;
    if (!this.ctx) {
      const AudioContextClass =
        window.AudioContext || (window as any).webkitAudioContext;
      this.ctx = new AudioContextClass();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);
    }
  }

  public setChannelVolume(id: AmbientChannelId, vol: number) {
    const clean = Math.max(0, Math.min(1, vol));
    const ch = this.channels.get(id);
    if (ch && this.ctx) {
      ch.volume = clean;
      ch.gain.gain.setValueAtTime(clean, this.ctx.currentTime);
    }
  }

  public stopChannel(id: AmbientChannelId) {
    const ch = this.channels.get(id);
    if (ch) {
      try {
        ch.cleanup();
        ch.gain.disconnect();
      } catch {
        // ignore cleanup error
      }
      this.channels.delete(id);
    }
  }

  public stop() {
    Array.from(this.channels.keys()).forEach((k) => this.stopChannel(k));
  }

  public isChannelActive(id: AmbientChannelId): boolean {
    return this.channels.has(id);
  }

  public getActiveChannels(): Array<{ id: AmbientChannelId; volume: number }> {
    return Array.from(this.channels.entries()).map(([id, ch]) => ({
      id,
      volume: ch.volume,
    }));
  }

  public toggleChannel(id: AmbientChannelId, initialVol = 0.6): boolean {
    if (this.channels.has(id)) {
      this.stopChannel(id);
      return false;
    }
    this.startChannel(id, initialVol);
    return true;
  }

  public startChannel(id: AmbientChannelId, channelVol = 0.6) {
    if (typeof window === "undefined") return;
    this.stopChannel(id);
    this.initContext();
    if (!this.ctx || !this.masterGain) return;

    const ctx = this.ctx;
    const chGain = ctx.createGain();
    chGain.gain.setValueAtTime(Math.max(0, Math.min(1, channelVol)), ctx.currentTime);
    chGain.connect(this.masterGain);

    let cleanup = () => {};

    if (id === "whitenoise") {
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;

      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.153852;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.016898;
        output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.05;
        b6 = white * 0.115926;
      }

      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;
      src.connect(chGain);
      src.start();
      cleanup = () => {
        src.stop();
        src.disconnect();
      };
    } else if (id === "brownnoise") {
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let lastOut = 0.0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        output[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = output[i];
        output[i] *= 0.28;
      }

      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(420, ctx.currentTime);
      src.connect(filter);
      filter.connect(chGain);
      src.start();
      cleanup = () => {
        src.stop();
        src.disconnect();
        filter.disconnect();
      };
    } else if (id === "rain") {
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = (Math.random() * 2 - 1) * 0.14;
      }

      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1050, ctx.currentTime);
      src.connect(filter);
      filter.connect(chGain);
      src.start();
      cleanup = () => {
        src.stop();
        src.disconnect();
        filter.disconnect();
      };
    } else if (id === "wind") {
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = (Math.random() * 2 - 1) * 0.16;
      }

      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(340, ctx.currentTime);
      filter.Q.setValueAtTime(1.8, ctx.currentTime);

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.setValueAtTime(0.14, ctx.currentTime);
      lfoGain.gain.setValueAtTime(140, ctx.currentTime);
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);

      src.connect(filter);
      filter.connect(chGain);
      src.start();
      lfo.start();
      cleanup = () => {
        src.stop();
        lfo.stop();
        src.disconnect();
        lfo.disconnect();
        lfoGain.disconnect();
        filter.disconnect();
      };
    } else if (id === "binaural") {
      // 10Hz Alpha Focus Waves (200Hz left ear, 210Hz right ear)
      const merger = ctx.createChannelMerger(2);
      const oscLeft = ctx.createOscillator();
      const oscRight = ctx.createOscillator();
      const toneGain = ctx.createGain();

      oscLeft.type = "sine";
      oscRight.type = "sine";
      oscLeft.frequency.setValueAtTime(200, ctx.currentTime);
      oscRight.frequency.setValueAtTime(210, ctx.currentTime);
      toneGain.gain.setValueAtTime(0.06, ctx.currentTime);

      oscLeft.connect(merger, 0, 0);
      oscRight.connect(merger, 0, 1);
      merger.connect(toneGain);
      toneGain.connect(chGain);

      oscLeft.start();
      oscRight.start();
      cleanup = () => {
        oscLeft.stop();
        oscRight.stop();
        oscLeft.disconnect();
        oscRight.disconnect();
        merger.disconnect();
        toneGain.disconnect();
      };
    } else if (id === "lofi") {
      const chords = [
        [261.63, 329.63, 392.0, 493.88],
        [220.0, 261.63, 329.63, 392.0],
        [174.61, 220.0, 261.63, 329.63],
        [196.0, 246.94, 293.66, 349.23],
      ];
      let chordIndex = 0;

      const playChord = () => {
        if (!this.ctx || !this.channels.has("lofi")) return;
        const currentChord = chords[chordIndex % chords.length];
        chordIndex++;

        currentChord.forEach((freq) => {
          const osc = ctx.createOscillator();
          const noteGain = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, ctx.currentTime);

          const now = ctx.currentTime;
          noteGain.gain.setValueAtTime(0.001, now);
          noteGain.gain.exponentialRampToValueAtTime(0.07, now + 1.2);
          noteGain.gain.exponentialRampToValueAtTime(0.001, now + 3.8);

          osc.connect(noteGain);
          noteGain.connect(chGain);
          osc.start(now);
          osc.stop(now + 4);
        });
      };

      playChord();
      const intervalId = setInterval(playChord, 4000);
      cleanup = () => clearInterval(intervalId);
    }

    this.channels.set(id, { gain: chGain, cleanup, volume: channelVol });
  }

  // Backward-compatible single-select helper (used by CommandPalette)
  public play(type: "none" | AmbientChannelId) {
    if (typeof window === "undefined") return;
    this.stop();
    if (type === "none") return;
    this.startChannel(type, 0.65);
  }

  public getState() {
    const active = this.getActiveChannels();
    return {
      type: active[0]?.id || "none",
      active,
      volume: this.volume,
    };
  }
}

export const ambientSound = new AmbientSoundManager();
