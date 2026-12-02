(() => {
  const AudioEngine = globalThis.AudioContext || globalThis.webkitAudioContext;
  let context;
  let applause;
  let glide;
  let rattle;
  const rollDuration = 440;

  // Effects use a separate random stream so audio never changes the game's dice rolls.
  function noiseStream(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  function createGlide(audio) {
    const rate = audio.sampleRate;
    const sound = audio.createBuffer(1, Math.round(rate * .215), rate);
    const samples = sound.getChannelData(0);
    const noise = noiseStream(121279);
    let surface = 0;
    let low = 0;

    for (let i = 0; i < samples.length; i++) {
      const t = i / samples.length;
      const white = noise() * 2 - 1;
      surface += .22 * (white - surface);
      low += .035 * (surface - low);

      const envelope = Math.min(1, t / .07) * (1 - t) ** .8;
      const texture = .7 + .16 * Math.sin(2 * Math.PI * (16 * t + 5 * t * t)) + .14 * noise();
      const scrape = (surface - low) * .40 + (white - surface) * .041;
      const stop = .05 * Math.sin(2 * Math.PI * 205 * (t - .83) * .215) *
        Math.exp(-105 * Math.abs(t - .85));
      samples[i] = scrape * texture * envelope + stop * (1 - t);
    }
    return sound;
  }

  function createApplause(audio) {
    const rate = audio.sampleRate;
    const sound = audio.createBuffer(2, rate, rate);
    const left = sound.getChannelData(0);
    const right = sound.getChannelData(1);
    const noise = noiseStream(150813);

    // Independent handclaps vary in position, spacing, tone and loudness.
    for (let voice = 0; voice < 10; voice++) {
      const pan = (voice / 9) * 1.8 - .9;
      const leftGain = Math.sqrt((1 - pan) / 2);
      const rightGain = Math.sqrt((1 + pan) / 2);
      const interval = .19 + noise() * .08;
      const color = .11 + noise() * .28;
      let onset = .007 + noise() * .14;

      while (onset < .89) {
        const start = Math.round(onset * rate);
        const length = Math.min(Math.round(.075 * rate), rate - start);
        const volume = .3 + noise() * .7;
        const decay = 85 + noise() * 32;
        let body = 0;
        let bass = 0;
        for (let i = 0; i < length; i++) {
          const t = i / rate;
          const white = noise() * 2 - 1;
          body += color * (white - body);
          bass += .047 * (body - bass);
          const attack = Math.min(1, t * 1700);
          const snap = Math.exp(-t * 460) + .42 * Math.exp(-Math.abs(t - .0037) * 810);
          const palm = attack * Math.exp(-t * decay);
          const sample = volume * ((body - bass) * palm * .48 + (white - body) * snap * .17);
          left[start + i] += sample * leftGain;
          right[start + i] += sample * rightGain;
        }
        onset += interval + (noise() - .5) * .10;
      }
    }

    // Short stereo room reflections and a soft ending within the celebration.
    const reflection = Math.round(.031 * rate);
    const cross = Math.round(.061 * rate);
    for (let i = 0; i < rate; i++) {
      if (i >= reflection) {
        left[i] += left[i - reflection] * .23;
        right[i] += right[i - reflection] * .23;
      }
      if (i >= cross) {
        left[i] += right[i - cross] * .17;
        right[i] += left[i - cross] * .17;
      }
    }
    for (let i = 0; i < rate; i++) {
      const fade = Math.min(1, (rate - i) / (rate * .16));
      left[i] = Math.tanh(left[i] * 1.18) * fade;
      right[i] = Math.tanh(right[i] * 1.18) * fade;
    }
    return sound;
  }

  function createRattle(audio) {
    const rate = audio.sampleRate;
    const sound = audio.createBuffer(1, Math.round(rate * rollDuration / 1000), rate);
    const samples = sound.getChannelData(0);
    const noise = noiseStream(427702);
    const contacts = [.004, .064, .113, .156, .207, .269, .337, .394];

    for (const [index, time] of contacts.entries()) {
      const start = Math.round(rate * time);
      const length = Math.min(Math.round(rate * .042), samples.length - start);
      const tone = 960 + noise() * 710;
      const volume = index === contacts.length - 1 ? .8 : .43 + noise() * .27;
      let smoothed = 0;
      for (let i = 0; i < length; i++) {
        const t = i / rate;
        const white = noise() * 2 - 1;
        smoothed += .25 * (white - smoothed);
        const attack = Math.min(1, t * 3900);
        const tail = Math.min(1, (length - i) / (rate * .005));
        const contact = (white - smoothed) * .28 * Math.exp(-t * 390);
        const edge = Math.sin(2 * Math.PI * tone * t) * .22 * Math.exp(-t * 125);
        const body = Math.sin(2 * Math.PI * (tone * .31) * t) * .12 * Math.exp(-t * 175);
        samples[start + i] += (contact + edge + body) * volume * attack * tail;
      }
    }
    return sound;
  }

  function unlock(event) {
    if (!AudioEngine || !event.isTrusted) return;
    try {
      context ??= new AudioEngine();
      if (context.state !== 'running') context.resume().catch(() => {});
    } catch {
      // Browsers which block or lack audio can still play the game silently.
    }
  }

  function play(buffer, volume, speed = 1, offset = 0) {
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.playbackRate.value = speed;
    gain.gain.value = volume;
    source.connect(gain);
    gain.connect(context.destination);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
    };
    source.start(0, offset);
    globalThis.EinsteinMusic?.duck((buffer.duration - offset) / speed * 1000);
    return () => {
      const now = context.currentTime;
      gain.gain.setTargetAtTime(0, now, .005);
      source.stop(now + .025);
    };
  }

  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('pointerup', unlock, { passive: true });
  window.addEventListener('keydown', unlock);

  globalThis.EinsteinSound = {
    celebrate() {
      if (context?.state === 'running') return play(applause ??= createApplause(context), .64);
    },
    slide(duration = 215) {
      if (context?.state === 'running') return play(glide ??= createGlide(context), .50, 215 / duration);
    },
    roll(duration = rollDuration, elapsed = 0) {
      if (context?.state !== 'running' || !Number.isFinite(duration) || duration <= 0 ||
        !Number.isFinite(elapsed) || elapsed >= duration) return;
      const speed = rollDuration / duration;
      return play(rattle ??= createRattle(context), .47, speed, Math.max(0, elapsed) * speed / 1000);
    },
  };
})();

