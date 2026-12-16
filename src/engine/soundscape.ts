import type { AtmosphereState } from '../types/blueprint';

/**
 * Procedural Web Audio API Jiangnan Garden Soundscape.
 * Generates soft flowing stream water, bamboo breeze, optional rain ambience,
 * and contemplative pentatonic guqin plucks. Zero external audio files; muted by default.
 */
class JiangnanSoundscape {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private streamGain: GainNode | null = null;
  private streamLowpass: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private guqinGain: GainNode | null = null;

  private noiseSources: AudioBufferSourceNode[] = [];
  private lfoOscs: OscillatorNode[] = [];
  private guqinTimer: number | null = null;

  private enabled = false;
  private atmosphere: AtmosphereState = {
    season: 'spring',
    timeOfDay: 'noon',
    weather: 'clear',
  };

  isEnabled(): boolean {
    return this.enabled;
  }

  setEnabled(next: boolean): void {
    this.enabled = next;
    if (next) {
      this.ensureAudioGraph();
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => undefined);
      }
      if (this.masterGain && this.ctx) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0.32, now, 0.35);
      }
      this.applyAtmosphereMix();
      this.scheduleNextGuqinNote();
    } else {
      this.stopGuqinLoop();
      if (this.masterGain && this.ctx) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0.0001, now, 0.25);
      }
    }
  }

  setAtmosphere(atm: AtmosphereState): void {
    this.atmosphere = { ...atm };
    if (this.enabled) {
      this.applyAtmosphereMix();
    }
  }

  dispose(): void {
    this.enabled = false;
    this.stopGuqinLoop();
    for (const s of this.noiseSources) {
      try {
        s.stop();
      } catch {
        // ignore
      }
    }
    for (const o of this.lfoOscs) {
      try {
        o.stop();
      } catch {
        // ignore
      }
    }
    this.noiseSources = [];
    this.lfoOscs = [];
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
    this.masterGain = null;
    this.streamGain = null;
    this.streamLowpass = null;
    this.windGain = null;
    this.rainGain = null;
    this.guqinGain = null;
  }

  private ensureAudioGraph(): void {
    if (this.ctx || typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = 0.0001;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Create 4-second seamless pink noise buffer
      const bufferLen = ctx.sampleRate * 4;
      const noiseBuf = ctx.createBuffer(1, bufferLen, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < bufferLen; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.018) * 1.4;
      }

      // 1. Soft garden stream brook (流水)
      const streamSrc = ctx.createBufferSource();
      streamSrc.buffer = noiseBuf;
      streamSrc.loop = true;
      const streamFilter = ctx.createBiquadFilter();
      streamFilter.type = 'bandpass';
      streamFilter.frequency.value = 540;
      streamFilter.Q.value = 0.9;
      const streamLowpass = ctx.createBiquadFilter();
      streamLowpass.type = 'lowpass';
      streamLowpass.frequency.value = 4200;
      const streamGain = ctx.createGain();
      streamGain.gain.value = 0.16;

      const streamLfo = ctx.createOscillator();
      streamLfo.frequency.value = 0.17;
      const streamLfoDepth = ctx.createGain();
      streamLfoDepth.gain.value = 140;
      streamLfo.connect(streamLfoDepth).connect(streamFilter.frequency);
      streamSrc
        .connect(streamFilter)
        .connect(streamLowpass)
        .connect(streamGain)
        .connect(master);
      streamSrc.start();
      streamLfo.start();
      this.streamLowpass = streamLowpass;
      this.streamGain = streamGain;
      this.noiseSources.push(streamSrc);
      this.lfoOscs.push(streamLfo);

      // 2. Bamboo rustling wind (竹风)
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 1350;
      windFilter.Q.value = 2.6;
      const windGain = ctx.createGain();
      windGain.gain.value = 0.045;

      const windLfo = ctx.createOscillator();
      windLfo.frequency.value = 0.09;
      const windLfoDepth = ctx.createGain();
      windLfoDepth.gain.value = 0.025;
      windLfo.connect(windLfoDepth).connect(windGain.gain);
      windSrc.connect(windFilter).connect(windGain).connect(master);
      windSrc.start();
      windLfo.start();
      this.windGain = windGain;
      this.noiseSources.push(windSrc);
      this.lfoOscs.push(windLfo);

      // 3. Rain ambience (烟雨) — active when weather === 'rain'
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = noiseBuf;
      rainSrc.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'highpass';
      rainFilter.frequency.value = 1600;
      const rainLow = ctx.createBiquadFilter();
      rainLow.type = 'lowpass';
      rainLow.frequency.value = 5200;
      const rainGain = ctx.createGain();
      rainGain.gain.value = 0.0001;
      rainSrc.connect(rainFilter).connect(rainLow).connect(rainGain).connect(master);
      rainSrc.start();
      this.rainGain = rainGain;
      this.noiseSources.push(rainSrc);

      // 4. Guqin melodic bus (古琴)
      const guqinGain = ctx.createGain();
      guqinGain.gain.value = 0.24;
      guqinGain.connect(master);
      this.guqinGain = guqinGain;
    } catch {
      // AudioContext unavailable or blocked
    }
  }

  private applyAtmosphereMix(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const isRain = this.atmosphere.weather === 'rain';
    const isSnow = this.atmosphere.weather === 'snow';
    const isMist = this.atmosphere.weather === 'mist';
    const isNight = this.atmosphere.timeOfDay === 'night';

    if (this.streamLowpass) {
      this.streamLowpass.frequency.setTargetAtTime(
        isMist ? 920 : isSnow ? 1100 : 4200,
        now,
        0.5,
      );
    }
    if (this.streamGain) {
      this.streamGain.gain.setTargetAtTime(
        isSnow ? 0.08 : isMist ? 0.13 : 0.16,
        now,
        0.5,
      );
    }
    if (this.windGain) {
      this.windGain.gain.setTargetAtTime(
        isSnow ? 0.075 : isRain ? 0.065 : isMist ? 0.032 : 0.042,
        now,
        0.5,
      );
    }
    if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(isRain ? 0.24 : 0.0001, now, 0.45);
    }
    if (this.guqinGain) {
      this.guqinGain.gain.setTargetAtTime(
        isNight ? 0.28 : isMist ? 0.24 : 0.22,
        now,
        0.5,
      );
    }
  }

  private stopGuqinLoop(): void {
    if (this.guqinTimer !== null) {
      window.clearTimeout(this.guqinTimer);
      this.guqinTimer = null;
    }
  }

  private scheduleNextGuqinNote(): void {
    this.stopGuqinLoop();
    if (!this.enabled) return;

    const delayMs = 2400 + Math.random() * 3400;
    this.guqinTimer = window.setTimeout(() => {
      if (!this.enabled) return;
      this.playGuqinPluck();
      this.scheduleNextGuqinNote();
    }, delayMs);
  }

  private playGuqinPluck(): void {
    if (!this.ctx || !this.guqinGain) return;
    if (this.ctx.state !== 'running') return;

    // Traditional Chinese pentatonic scale (宫商角徵羽 — D major / G major pentatonic)
    const dayScale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];
    const nightScale = [196.0, 220.0, 261.63, 293.66, 329.63, 392.0, 440.0];
    const pool = this.atmosphere.timeOfDay === 'night' ? nightScale : dayScale;
    const freq = pool[Math.floor(Math.random() * pool.length)];

    const now = this.ctx.currentTime;
    const dur = 3.2 + Math.random() * 1.4;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'triangle';
    osc2.type = 'sine';

    // Subtle expressive guqin finger-slide (吟猱) on some notes
    const hasSlide = Math.random() > 0.62;
    const startFreq = hasSlide ? freq * 0.972 : freq;
    osc1.frequency.setValueAtTime(startFreq, now);
    osc2.frequency.setValueAtTime(startFreq * 2, now);
    if (hasSlide) {
      osc1.frequency.exponentialRampToValueAtTime(freq, now + 0.16);
      osc2.frequency.exponentialRampToValueAtTime(freq * 2, now + 0.16);
    }

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, now);
    filter.frequency.exponentialRampToValueAtTime(340, now + dur * 0.85);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.24, now + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0005, now + dur);

    const overtoneGain = this.ctx.createGain();
    overtoneGain.gain.value = 0.28;

    osc1.connect(filter);
    osc2.connect(overtoneGain).connect(filter);
    filter.connect(env).connect(this.guqinGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + dur + 0.05);
    osc2.stop(now + dur + 0.05);
  }
}

export const gardenSoundscape = new JiangnanSoundscape();
