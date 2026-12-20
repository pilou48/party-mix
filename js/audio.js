/* =========================================================
   PARTY MIX v2.0 — Moteur Audio (Web Audio API)
   ========================================================= */

window.PartyAudio = (() => {
  let ctx = null;
  let muted = false;

  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function unlock() {
    ensureContext();
  }

  function setMuted(val) {
    muted = Boolean(val);
    return muted;
  }

  function isMuted() {
    return muted;
  }

  function tone(freq, duration = 0.12, type = "sine", volume = 0.18, delay = 0) {
    const c = ensureContext();
    if (!c) return;

    const start = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    gain.connect(c.destination);

    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  return {
    unlock,
    setMuted,
    isMuted,

    click() {
      tone(520, 0.06, "triangle", 0.12);
    },

    wheelTick() {
      tone(680, 0.04, "square", 0.08);
    },

    step() {
      tone(440, 0.08, "sine", 0.14);
    },

    bonus() {
      tone(523.25, 0.10, "triangle", 0.16, 0);
      tone(659.25, 0.10, "triangle", 0.16, 0.09);
      tone(783.99, 0.18, "triangle", 0.18, 0.18);
    },

    trap() {
      tone(300, 0.14, "sawtooth", 0.14, 0);
      tone(210, 0.22, "sawtooth", 0.16, 0.12);
    },

    event() {
      tone(440, 0.09, "sine", 0.15, 0);
      tone(587.33, 0.14, "sine", 0.16, 0.09);
    },

    buzzer() {
      tone(880, 0.14, "square", 0.16);
    },

    success() {
      tone(587.33, 0.10, "triangle", 0.16, 0);
      tone(880, 0.22, "triangle", 0.18, 0.10);
    },

    fail() {
      tone(220, 0.18, "sawtooth", 0.15, 0);
      tone(165, 0.26, "sawtooth", 0.15, 0.15);
    },

    boom() {
      const c = ensureContext();
      if (!c) return;
      const bufferSize = c.sampleRate * 0.45;
      const buffer = c.createBuffer(1, bufferSize, c.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (c.sampleRate * 0.12));
      }
      const noise = c.createBufferSource();
      noise.buffer = buffer;

      const filter = c.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(420, c.currentTime);

      const gain = c.createGain();
      gain.gain.setValueAtTime(0.35, c.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.45);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(c.destination);
      noise.start();
    },

    victory() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => tone(n, 0.22, "triangle", 0.18, idx * 0.12));
    }
  };
})();
