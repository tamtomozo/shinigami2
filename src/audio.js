window.Shinigami = window.Shinigami || {};

window.Shinigami.Audio = (function () {
  let ctx = null;
  let muted = false;

  function ensureCtx() {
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

  function tone(freq, duration, type, volume, endFreq, delay) {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime + (delay || 0);
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type || "square";
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(volume || 0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function noise(duration, volume, delay) {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime + (delay || 0);
    const bufferSize = Math.floor(c.sampleRate * duration);
    const buffer = c.createBuffer(1, bufferSize, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(900, now);
    const gain = c.createGain();
    gain.gain.setValueAtTime(volume || 0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  return {
    setMuted(v) {
      muted = !!v;
    },
    isMuted() {
      return muted;
    },
    playRoomSlide() {
      tone(210, 0.12, "triangle", 0.05, 310);
    },
    playPlaceTrap() {
      tone(340, 0.06, "square", 0.06, 520);
      tone(520, 0.07, "square", 0.05, 680, 0.05);
    },
    playSupply() {
      tone(440, 0.07, "triangle", 0.07, 660);
      tone(660, 0.1, "triangle", 0.07, 880, 0.07);
    },
    playDash() {
      tone(420, 0.14, "sine", 0.06, 160);
    },
    playSlash() {
      noise(0.08, 0.09);
      tone(680, 0.11, "sawtooth", 0.06, 200);
    },
    playBackstab() {
      noise(0.16, 0.16);
      tone(280, 0.08, "square", 0.11, 760);
      tone(760, 0.14, "sawtooth", 0.1, 180, 0.06);
    },
    playGuard() {
      tone(920, 0.06, "triangle", 0.09, 1180);
      tone(620, 0.08, "square", 0.06, 420, 0.05);
    },
    playTrapHit(type) {
      if (type === "door") {
        noise(0.32, 0.18);
        tone(140, 0.28, "sawtooth", 0.12, 42);
      } else if (type === "furniture") {
        tone(220, 0.1, "sawtooth", 0.1, 780);
        tone(780, 0.16, "square", 0.09, 260, 0.09);
      } else {
        noise(0.14, 0.12);
        tone(520, 0.09, "square", 0.1, 140);
      }
    },
    playTrapDisarm() {
      tone(480, 0.08, "triangle", 0.06, 260);
    },
    playAbsorbTick(progress) {
      const f = 320 + progress * 460;
      tone(f, 0.06, "sine", 0.045, f + 90);
    },
    playSoulCaptured() {
      tone(523, 0.11, "triangle", 0.1);
      tone(659, 0.11, "triangle", 0.1, null, 0.1);
      tone(784, 0.11, "triangle", 0.1, null, 0.2);
      tone(1046, 0.28, "triangle", 0.11, null, 0.3);
    },
    playReaperHit() {
      noise(0.18, 0.14);
      tone(220, 0.2, "sawtooth", 0.12, 85);
    },
    playSpyAlert() {
      tone(740, 0.07, "square", 0.06);
      tone(980, 0.09, "square", 0.06, null, 0.08);
    },
    playIntelStolen() {
      tone(320, 0.12, "sawtooth", 0.08, 220);
      tone(220, 0.18, "sawtooth", 0.08, 150, 0.12);
    },
    playVictory() {
      const notes = [523, 659, 784, 1046, 987, 1046];
      notes.forEach((n, idx) => {
        tone(n, idx === notes.length - 1 ? 0.45 : 0.12, "triangle", 0.1, null, idx * 0.11);
      });
    },
    playDefeat() {
      const notes = [330, 294, 262, 196];
      notes.forEach((n, idx) => {
        tone(n, 0.2, "sawtooth", 0.08, null, idx * 0.16);
      });
    },
  };
})();
