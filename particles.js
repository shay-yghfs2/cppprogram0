(() => {
  const canvas = document.getElementById('orbit-particles');
  if (!canvas) return;
  const context = canvas.getContext('2d');
  if (!context) return;

  const orbit = canvas.parentElement;
  const hero = orbit.closest('.hero');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const lifetime = 720;
  const cursorRadius = 78;
  const waveWidth = 23;
  const shades = Array.from({ length: 13 }, () => []);
  let points = [];
  let waves = [];
  let cursor = null;
  let frame = 0;
  let width = 0;
  let height = 0;
  let pixelRatio = 0;

  function draw(time) {
    frame = 0;
    const releaseAge = cursor?.released === undefined ? 0 : Math.max(0, time - cursor.released);
    if (releaseAge >= 180) cursor = null;
    const cursorStrength = (1 - Math.min(1, releaseAge / 180)) ** 2;
    waves = waves.filter(wave => time - wave.started < lifetime);
    const ripples = waves.map(wave => {
      const progress = Math.max(0, time - wave.started) / lifetime;
      return {
        x: wave.x, y: wave.y,
        radius: 8 + 106 * progress,
        strength: 13 * (1 - progress),
      };
    });
    for (const shade of shades) shade.length = 0;
    for (const point of points) {
      let offsetX = 0;
      let offsetY = 0;
      let light = 0;
      if (cursor) {
        const dx = point.x - cursor.x;
        const dy = point.y - cursor.y;
        if (Math.abs(dx) < cursorRadius && Math.abs(dy) < cursorRadius) {
          const distance = Math.hypot(dx, dy);
          if (distance > 0 && distance < cursorRadius) {
            const pressure = (1 - distance / cursorRadius) ** 2 * cursorStrength;
            const push = 20 * pressure * Math.min(1, distance / 12) / distance;
            offsetX += dx * push;
            offsetY += dy * push;
            light += .20 * pressure;
          }
        }
      }
      for (const ripple of ripples) {
        const dx = point.x - ripple.x;
        const dy = point.y - ripple.y;
        const extent = ripple.radius + waveWidth;
        if (Math.abs(dx) >= extent || Math.abs(dy) >= extent) continue;
        const distance = Math.hypot(dx, dy);
        const proximity = 1 - Math.abs(distance - ripple.radius) / waveWidth;
        if (distance === 0 || proximity <= 0) continue;
        const pressure = proximity * proximity * ripple.strength;
        offsetX += dx * pressure / distance;
        offsetY += dy * pressure / distance;
        light += pressure * .016;
      }
      const lengthSquared = offsetX ** 2 + offsetY ** 2;
      if (lengthSquared > 27 ** 2) {
        const scale = 27 / Math.sqrt(lengthSquared);
        offsetX *= scale;
        offsetY *= scale;
      }
      const shade = Math.min(shades.length - 1, Math.round(point.opacity * (1 + light) * 20));
      shades[shade].push(point.x + offsetX, point.y + offsetY);
    }

    context.clearRect(0, 0, width, height);
    context.fillStyle = '#8384ab';
    for (let shade = 1; shade < shades.length; shade++) {
      const dots = shades[shade];
      if (!dots.length) continue;
      context.globalAlpha = shade / 20;
      context.beginPath();
      for (let index = 0; index < dots.length; index += 2) {
        const x = dots[index];
        const y = dots[index + 1];
        context.moveTo(x + 1, y);
        context.arc(x, y, 1, 0, 2 * Math.PI);
      }
      context.fill();
    }
    if (waves.length || cursor?.released !== undefined) requestDraw();
  }

  function requestDraw() {
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function resize() {
    if (reducedMotion.matches) return;
    const nextWidth = canvas.clientWidth;
    const nextHeight = canvas.clientHeight;
    const nextRatio = Math.min(window.devicePixelRatio || 1, 2);
    if (!nextWidth || !nextHeight) return;
    if (nextWidth === width && nextHeight === height && nextRatio === pixelRatio &&
      orbit.classList.contains('particles-ready')) return;

    width = nextWidth;
    height = nextHeight;
    pixelRatio = nextRatio;
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    cursor = null;
    waves = [];
    points = [];
    for (let y = 3; y < height; y += 6) {
      for (let x = 3; x < width; x += 6) {
        const distance = Math.hypot((x / width - .75) / .75, (y / height - .60) / .92);
        const opacity = .51 * Math.max(0, 1 - distance) ** 1.35;
        if (opacity >= .025) points.push({ x, y, opacity });
      }
    }
    cancelAnimationFrame(frame);
    draw(performance.now());
    orbit.classList.add('particles-ready');
  }

  function releaseCursor() {
    if (!cursor || cursor.released !== undefined) return;
    cursor.released = performance.now();
    requestDraw();
  }

  hero.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch' || reducedMotion.matches || !width) return;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (x < 0 || x > rect.width || y < 0 || y > rect.height) {
      releaseCursor();
      return;
    }
    const now = performance.now();
    const last = waves.at(-1);
    if (!cursor || cursor.released !== undefined || !last ||
      (now - last.started >= 54 && Math.hypot(x - last.x, y - last.y) >= 23)) {
      waves.push({ x, y, started: now });
      if (waves.length > 8) waves.shift();
    }
    cursor = { x, y };
    requestDraw();
  }, { passive: true });
  hero.addEventListener('pointerleave', releaseCursor);
  hero.addEventListener('pointercancel', releaseCursor);
  reducedMotion.addEventListener('change', () => {
    if (!reducedMotion.matches) {
      resize();
      return;
    }
    cancelAnimationFrame(frame);
    frame = 0;
    cursor = null;
    waves = [];
    orbit.classList.remove('particles-ready');
  });
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(orbit);
  window.addEventListener('resize', resize, { passive: true });
  resize();
})();
