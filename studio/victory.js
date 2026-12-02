(() => {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const holdTime = 1000;
  const fadeTime = 350;
  const gold = '#ffe5a0';
  let active;

  function clear() {
    if (!active) return;
    const { overlay, timer, stopParticles } = active;
    active = undefined;
    clearTimeout(timer);
    stopParticles?.();
    overlay.remove();
  }

  function paintCelebration(canvas, accent) {
    const context = canvas.getContext('2d');
    if (!context) return;

    const colours = [gold, '#fff8d5', accent, '#f288a5', '#97afff', '#8ef2d7'];
    const particles = [];
    const between = (min, max) => min + Math.random() * (max - min);
    for (let index = 0; index < 39; index++) {
      const angle = between(0, 2 * Math.PI);
      const velocity = between(.13, .47);
      const star = index < 15;
      particles.push({
        kind: star ? 'star' : 'ribbon',
        x: between(-.19, .19), y: between(-.055, .045),
        dx: Math.cos(angle) * velocity, dy: Math.sin(angle) * velocity - .11,
        delay: between(0, .13), life: between(.50, .96),
        size: between(.009, .024), spin: between(-9, 9),
        color: star ? colours[index % 3] : colours[index % colours.length],
      });
    }

    const fireworks = [
      { x: -.27, y: -.28, delay: .22, color: gold },
      { x: .29, y: -.19, delay: .39, color: accent },
    ].map(({ x, y, delay, color }) => ({
      x, y, delay, color,
      rays: Array.from({ length: 16 }, (_, index) => ({
        angle: (index / 16) * 2 * Math.PI + between(-.07, .07),
        speed: between(.12, .21),
      })),
    }));

    let scale = 0;
    let width;
    let height;
    let frame;
    const resize = () => {
      const box = canvas.getBoundingClientRect();
      width = box.width;
      height = box.height;
      scale = Math.min(width, height);
      const ratio = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    resize();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
    observer?.observe(canvas);

    function starPath(size) {
      const inner = size * .27;
      context.beginPath();
      context.moveTo(0, -size);
      context.lineTo(inner, -inner);
      context.lineTo(size, 0);
      context.lineTo(inner, inner);
      context.lineTo(0, size);
      context.lineTo(-inner, inner);
      context.lineTo(-size, 0);
      context.lineTo(-inner, -inner);
      context.closePath();
      context.fill();
    }

    function drawFirework(firework, time) {
      const { x, y, delay, color, rays } = firework;
      const burstAge = time - delay;
      context.strokeStyle = color;
      context.lineWidth = Math.max(1, scale * .0032);
      context.lineCap = 'round';
      if (burstAge < 0) {
        const flight = Math.max(0, Math.min(1, (time - delay + .19) / .19));
        if (!flight) return;
        context.globalAlpha = .88;
        context.beginPath();
        context.moveTo(x * Math.max(0, flight - .23) * scale, y * Math.max(0, flight - .23) * scale);
        context.lineTo(x * flight * scale, y * flight * scale);
        context.stroke();
        return;
      }

      const progress = Math.min(1, burstAge / .59);
      context.globalAlpha = (1 - progress) ** 1.8;
      const head = 1 - (1 - progress) ** 2;
      const tail = Math.max(0, head - .24 * (1 - progress));
      for (const { angle, speed } of rays) {
        const dx = Math.cos(angle) * speed;
        const dy = Math.sin(angle) * speed;
        const drop = progress ** 2 * .055;
        context.beginPath();
        context.moveTo((x + dx * tail) * scale, (y + dy * tail + drop) * scale);
        context.lineTo((x + dx * head) * scale, (y + dy * head + drop) * scale);
        context.stroke();
      }
    }

    const start = performance.now();
    function draw(now) {
      const time = (now - start) / 1000;
      context.clearRect(0, 0, width, height);
      context.save();
      context.translate(width / 2, height / 2);
      for (const firework of fireworks) drawFirework(firework, time);
      for (const particle of particles) {
        const age = time - particle.delay;
        if (age < 0 || age >= particle.life) continue;
        const progress = age / particle.life;
        const travel = 1 - (1 - progress) ** 2;
        const size = particle.size * scale;
        context.save();
        context.globalAlpha = (1 - progress * .93) * Math.min(1, progress * 17);
        context.translate((particle.x + particle.dx * travel) * scale,
          (particle.y + particle.dy * travel + progress ** 2 * .17) * scale);
        context.rotate(age * particle.spin);
        context.fillStyle = particle.color;
        if (particle.kind === 'star') {
          starPath(size * (.82 + .18 * Math.sin(progress * 27)));
        } else {
          const flip = .28 + .72 * Math.abs(Math.cos(age * 13 + particle.spin));
          context.fillRect(-size * flip / 2, -size * .77, size * flip, size * 1.54);
        }
        context.restore();
      }
      context.restore();
      if (time < 1.12 && !reducedMotion.matches) frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      canvas.remove();
    };
  }

  function show(side) {
    clear();
    if (side !== 1 && side !== -1) return;
    const surface = document.getElementById('board')?.parentElement;
    if (!surface) return;

    const overlay = document.createElement('div');
    overlay.className = side === 1 ? 'board-victory is-red' : 'board-victory is-blue';
    const title = document.createElement('div');
    title.className = 'victory-title';
    title.setAttribute('role', 'status');
    title.textContent = side === 1 ? '红方胜利' : '蓝方胜利';
    overlay.append(title);
    surface.append(overlay);

    let stopParticles;
    if (!reducedMotion.matches) {
      const canvas = document.createElement('canvas');
      canvas.className = 'victory-sparks';
      canvas.setAttribute('aria-hidden', 'true');
      overlay.prepend(canvas);
      const accent = getComputedStyle(overlay).getPropertyValue('--victory-tone').trim();
      stopParticles = paintCelebration(canvas, accent || gold);
    }
    active = { overlay, stopParticles, timer: setTimeout(clear, holdTime + fadeTime) };
  }

  reducedMotion.addEventListener('change', ({ matches }) => {
    if (matches) active?.stopParticles?.();
  });
  globalThis.EinsteinVictory = { show, clear };
})();

