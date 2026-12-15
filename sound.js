/**
 * Sintetizador de som orgânico de papel virando (Web Audio API)
 * Sem dependências externas — funciona offline com variação natural a cada folha.
 */
class PaperSoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.noiseBuffer = null;
  }

  _ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuffer && this.ctx) {
      // Buffer de 1 segundo de ruído rosa suavizado (soa como textura fibrosa de papel)
      const sampleRate = this.ctx.sampleRate;
      const length = sampleRate;
      const buffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
        b6 = white * 0.115926;
      }
      this.noiseBuffer = buffer;
    }
    return this.ctx;
  }

  toggle() {
    this.enabled = !this.enabled;
    return this.enabled;
  }

  /**
   * Toca som realista de página virando.
   * @param {boolean} isHardCover - Se verdadeiro, adiciona peso acústico suave de capa dura.
   */
  playFlip(isHardCover = false) {
    if (!this.enabled) return;
    const ctx = this._ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const pitchJitter = 0.92 + Math.random() * 0.16;

    // 1. Camada principal: deslize e arqueamento do papel (bandpass varrendo a frequência)
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.value = pitchJitter;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = "bandpass";
    bandpass.Q.value = isHardCover ? 0.9 : 1.3;
    bandpass.frequency.setValueAtTime(isHardCover ? 650 : 1200, now);
    bandpass.frequency.exponentialRampToValueAtTime(isHardCover ? 1600 : 2800, now + 0.11);
    bandpass.frequency.exponentialRampToValueAtTime(isHardCover ? 480 : 950, now + 0.30);

    const highpass = ctx.createBiquadFilter();
    highpass.type = "highpass";
    highpass.frequency.value = isHardCover ? 180 : 420;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(isHardCover ? 0.42 : 0.34, now + 0.055);
    gain.gain.exponentialRampToValueAtTime(isHardCover ? 0.20 : 0.14, now + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isHardCover ? 0.38 : 0.30));

    src.connect(bandpass);
    bandpass.connect(highpass);
    highpass.connect(gain);
    gain.connect(ctx.destination);

    src.start(now, Math.random() * 0.25, 0.42);

    // 2. Camada secundária: leve acomodação da folha ao pousar
    const settleTime = now + (isHardCover ? 0.22 : 0.17);
    const settleSrc = ctx.createBufferSource();
    settleSrc.buffer = this.noiseBuffer;
    settleSrc.playbackRate.value = pitchJitter * 0.85;

    const settleFilter = ctx.createBiquadFilter();
    settleFilter.type = "lowpass";
    settleFilter.frequency.value = isHardCover ? 520 : 1100;

    const settleGain = ctx.createGain();
    settleGain.gain.setValueAtTime(0.001, settleTime);
    settleGain.gain.linearRampToValueAtTime(isHardCover ? 0.26 : 0.12, settleTime + 0.03);
    settleGain.gain.exponentialRampToValueAtTime(0.001, settleTime + 0.14);

    settleSrc.connect(settleFilter);
    settleFilter.connect(settleGain);
    settleGain.connect(ctx.destination);
    settleSrc.start(settleTime, Math.random() * 0.4, 0.18);

    // 3. Se for capa dura, um leve "thump" abafado de papelão encadernado pousando na mesa
    if (isHardCover) {
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(115, settleTime);
      osc.frequency.exponentialRampToValueAtTime(48, settleTime + 0.09);

      oscGain.gain.setValueAtTime(0.001, settleTime);
      oscGain.gain.linearRampToValueAtTime(0.11, settleTime + 0.012);
      oscGain.gain.exponentialRampToValueAtTime(0.001, settleTime + 0.10);

      osc.connect(oscGain);
      oscGain.connect(ctx.destination);
      osc.start(settleTime);
      osc.stop(settleTime + 0.11);
    }
  }
}

window.paperSound = new PaperSoundEngine();
