/* ==========================================================================
   audio.js — Web Audio API 即時合成音效 (CS:GO 槍聲、拉栓、爆頭、手榴彈與閃光耳鳴)
   ========================================================================== */
window.DS = window.DS || {};

DS.Audio = (() => {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  let ctx = null;
  let masterVol = 0.7;

  function ensure() {
    if (!AudioCtx) return null;
    if (!ctx) ctx = new AudioCtx();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function setVolume(v) {
    masterVol = Math.max(0, Math.min(1, v));
  }

  function playNoise(duration, freq, gainPeak, filterType = 'bandpass', q = 1) {
    if (!ensure()) return;
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) data[i] = Math.random() * 2 - 1;

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, ctx.currentTime);
    filter.Q.value = q;

    const gain = ctx.createGain();
    const peak = Math.max(0.001, gainPeak * masterVol);
    gain.gain.setValueAtTime(peak, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0008, ctx.currentTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }

  function playTone(fStart, fEnd, duration, type, gainPeak, delay = 0) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, fStart), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, fEnd), t0 + duration);

    const peak = Math.max(0.001, gainPeak * masterVol);
    gain.gain.setValueAtTime(peak, t0);
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.01);
  }

  return {
    ensure,
    setVolume,
    shoot(weaponId, vol = 1) {
      if (weaponId === 'ak47') {
        playNoise(0.16, 980, 0.38 * vol, 'lowpass');
        playTone(185, 42, 0.12, 'sawtooth', 0.30 * vol);
      } else if (weaponId === 'm4a4') {
        playNoise(0.13, 1450, 0.30 * vol, 'bandpass');
        playTone(230, 58, 0.09, 'triangle', 0.22 * vol);
      } else if (weaponId === 'awp') {
        // 標誌性低沉轟鳴 + 尾音回響 + 0.45s 後拉栓聲
        playNoise(0.42, 520, 0.65 * vol, 'lowpass');
        playNoise(0.24, 2100, 0.38 * vol, 'bandpass');
        playTone(140, 28, 0.35, 'sawtooth', 0.50 * vol);
        if (vol >= 0.9) {
          playTone(620, 880, 0.06, 'square', 0.09, 0.48);
          playTone(860, 540, 0.07, 'square', 0.09, 0.64);
        }
      } else if (weaponId === 'usps') {
        // 消音器噗聲
        playNoise(0.065, 2600, 0.16 * vol, 'bandpass', 2.2);
        playTone(390, 140, 0.05, 'sine', 0.10 * vol);
      } else if (weaponId === 'deagle') {
        playNoise(0.22, 1250, 0.46 * vol, 'lowpass');
        playTone(240, 48, 0.18, 'sawtooth', 0.35 * vol);
      } else if (weaponId === 'knife') {
        playNoise(0.11, 2500, 0.16 * vol, 'highpass');
      }
    },
    scope() {
      playTone(980, 1420, 0.035, 'triangle', 0.12);
    },
    reload() {
      playTone(460, 320, 0.06, 'square', 0.09);
      playTone(760, 960, 0.07, 'square', 0.09, 0.42);
    },
    hit() {
      playTone(880, 580, 0.045, 'triangle', 0.14);
    },
    headshot() {
      // CS:GO 爆頭金屬頭盔叮聲
      playTone(1950, 2400, 0.11, 'sine', 0.28);
      playTone(2900, 1600, 0.14, 'triangle', 0.18);
    },
    footstep(vol = 0.05) {
      playNoise(0.05, 320, vol, 'lowpass');
    },
    pinPull() {
      playTone(1400, 1900, 0.045, 'triangle', 0.11);
    },
    grenadeBounce(vol = 1) {
      playTone(1150, 740, 0.04, 'triangle', 0.12 * vol);
    },
    explosion(distFactor = 1) {
      const v = Math.max(0.15, distFactor);
      playNoise(0.65, 260, 0.72 * v, 'lowpass');
      playTone(95, 22, 0.55, 'sawtooth', 0.55 * v);
    },
    flashbang(blindIntensity = 0.4) {
      playNoise(0.18, 3200, 0.42, 'highpass');
      playTone(920, 260, 0.12, 'square', 0.24);
      if (blindIntensity > 0.25) {
        // 閃光耳鳴聲 (隨致盲程度持續 1.2s - 2.8s)
        const ringDur = 0.8 + blindIntensity * 2.2;
        playTone(3450, 3380, ringDur, 'sine', 0.16 * blindIntensity, 0.04);
      }
    },
    smokeHiss(vol = 1) {
      playNoise(1.4, 1800, 0.24 * vol, 'bandpass', 0.7);
    },
    buy() {
      playTone(660, 990, 0.05, 'triangle', 0.12);
    },
    roundStart() {
      playTone(440, 554, 0.08, 'triangle', 0.12);
      playTone(554, 659, 0.12, 'triangle', 0.12, 0.1);
    },
    roundWin(ctWon) {
      if (ctWon) {
        playTone(523, 659, 0.14, 'triangle', 0.15);
        playTone(659, 784, 0.24, 'triangle', 0.15, 0.14);
      } else {
        playTone(440, 392, 0.14, 'sawtooth', 0.11);
        playTone(349, 293, 0.24, 'sawtooth', 0.11, 0.14);
      }
    }
  };
})();
