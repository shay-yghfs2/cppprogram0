(() => {
  const track = document.getElementById('background-music');
  const toggle = document.getElementById('music-toggle');
  const preference = 'einstein-chess.studio.music';
  const normalVolume = .74;
  const effectVolume = .30;
  let enabled = true;
  let releaseTimer;
  let releaseFrame;
  let duckUntil = 0;

  try { enabled = localStorage.getItem(preference) !== 'off'; } catch {}

  function showPlayback() {
    const playing = !track.paused;
    toggle.setAttribute('aria-pressed', String(playing));
    toggle.title = playing ? '暂停背景音乐' : '播放背景音乐';
  }

  function play() {
    if (!enabled || !track.paused) return;
    track.play().catch(showPlayback);
  }

  toggle.addEventListener('click', () => {
    enabled = track.paused;
    try { localStorage.setItem(preference, enabled ? 'on' : 'off'); } catch {}
    if (enabled) play();
    else track.pause();
  });

  // Audible autoplay may require an interaction even when the page requests it on load.
  function resumeOnInteraction(event) {
    if (!toggle.contains(event.target)) play();
  }

  document.addEventListener('click', resumeOnInteraction, true);
  document.addEventListener('keydown', resumeOnInteraction, true);
  track.addEventListener('play', showPlayback);
  track.addEventListener('pause', showPlayback);

  globalThis.EinsteinMusic = {
    duck(duration) {
      if (!enabled || track.paused) return;
      clearTimeout(releaseTimer);
      cancelAnimationFrame(releaseFrame);
      track.volume = effectVolume;
      const now = performance.now();
      duckUntil = Math.max(duckUntil, now + duration);
      releaseTimer = setTimeout(() => {
        const start = performance.now();
        const restore = now => {
          const progress = Math.min(1, (now - start) / 180);
          track.volume = effectVolume + (normalVolume - effectVolume) * progress;
          if (progress < 1) releaseFrame = requestAnimationFrame(restore);
        };
        releaseFrame = requestAnimationFrame(restore);
      }, duckUntil - now);
    },
  };

  track.volume = normalVolume;
  showPlayback();
  play();
})();

