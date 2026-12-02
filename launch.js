(() => {
  const title = document.getElementById('game-title');
  const overlay = document.getElementById('launch');
  const hero = title.closest('.hero');
  const letters = [...title.children];
  const last = letters.at(-1);
  const flight = overlay.querySelector('.launch-flight');
  const glyph = overlay.querySelector('.launch-glyph');
  const text = overlay.querySelector('.launch-text');
  const canvas = overlay.querySelector('.launch-morph');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const liftRatios = [.23, .39, .56, .76, 1];
  const stagger = 105;
  const ascent = 235;
  const flightDuration = 1040;
  const holdDuration = 1000;
  let stop;

  function prepareMorph(metrics) {
    const size = parseFloat(metrics.fontSize);
    const width = Math.ceil(size * 2.5);
    const height = Math.ceil(size * 1.55);
    canvas.width = width * 2;
    canvas.height = height * 2;
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    const output = canvas.getContext('2d');
    if (!output) return null;
    output.scale(2, 2);
    const stencil = document.createElement('canvas');
    stencil.width = width;
    stencil.height = height;
    const pen = stencil.getContext('2d', { willReadFrequently: true });
    if (!pen) return null;
    pen.font = metrics.fontWeight + ' ' + metrics.fontSize + ' ' + metrics.fontFamily;
    pen.textAlign = 'center';
    const step = size < 48 ? 1.5 : 2;

    function sample(word) {
      const center = (width - 6) / 2;
      const measure = pen.measureText(word);
      const baseline = (height - 6 + measure.actualBoundingBoxAscent - measure.actualBoundingBoxDescent) / 2;
      pen.clearRect(0, 0, width, height);
      pen.fillText(word, center, baseline);
      const pixels = pen.getImageData(0, 0, width, height).data;
      const points = [];
      for (let y = 0; y < height; y += step) {
        for (let x = 0; x < width; x += step) {
          if (pixels[(Math.floor(y) * width + Math.floor(x)) * 4 + 3] > 100) points.push([x, y]);
        }
      }
      return points;
    }

    const from = sample(glyph.textContent);
    const to = sample(text.textContent);
    if (!from.length || !to.length) return null;
    const count = Math.max(from.length, to.length);
    const paths = Array.from({ length: count }, (_, index) => {
      const a = from[Math.floor(index * from.length / count)];
      const b = to[Math.floor(index * to.length / count)];
      return { x: a[0], y: a[1], dx: b[0] - a[0], dy: b[1] - a[1], arc: Math.sin(index * 2.4) * size * .08 };
    });
    const layers = [[5, '#41304a'], [2.5, '#aa9884'], [0, '#fff4e2']];

    return (progress) => {
      const t = progress * progress * (3 - 2 * progress);
      const arc = Math.sin(Math.PI * t);
      output.clearRect(0, 0, width, height);
      for (const [depth, color] of layers) {
        output.fillStyle = color;
        for (const point of paths) {
          const x = point.x + point.dx * t + depth;
          const y = point.y + point.dy * t + point.arc * arc + depth;
          output.fillRect(x, y, step * (1.15 - .28 * arc), step * (1.15 - .28 * arc));
        }
      }
    };
  }

  globalThis.EinsteinLaunch = () => {
    stop?.();
    const animations = [];
    let complete;
    const finished = new Promise(resolve => { complete = resolve; });
    let timer;
    let frame;
    const cleanup = () => {
      if (stop !== cleanup) return;
      stop = undefined;
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      overlay.hidden = true;
      overlay.classList.remove('static');
      hero.classList.remove('launching');
      for (const animation of animations) animation.cancel();
      complete();
    };
    stop = cleanup;
    const staticOnly = reducedMotion.matches || typeof overlay.animate !== 'function';
    overlay.classList.toggle('static', staticOnly);
    overlay.hidden = false;
    if (staticOnly) {
      timer = setTimeout(cleanup, holdDuration);
      return finished;
    }

    hero.classList.add('launching');
    const metrics = getComputedStyle(last);
    const peak = Math.min(66, parseFloat(metrics.fontSize) * .96);
    let origin = last.getBoundingClientRect();
    if (origin.top < peak + 8 || origin.bottom > window.innerHeight) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      origin = last.getBoundingClientRect();
    }
    const viewport = overlay.getBoundingClientRect();
    const dx = origin.left + origin.width / 2 - (viewport.left + viewport.width / 2);
    const dy = origin.top + origin.height / 2 - peak - (viewport.top + viewport.height / 2);
    const draw = prepareMorph(metrics);
    const lift = 'cubic-bezier(.17,.62,.36,1)';
    const fall = 'cubic-bezier(.55,0,.85,.44)';
    const flightStart = (letters.length - 1) * stagger + ascent;
    const startTime = document.timeline.currentTime;

    function animate(element, frames, options) {
      const animation = element.animate(frames, { fill: 'both', ...options });
      if (startTime !== null) animation.startTime = startTime;
      animations.push(animation);
      return animation;
    }

    letters.forEach((letter, index) => {
      animate(letter, [
        { transform: 'translateY(0)', easing: lift },
        { transform: 'translateY(' + (-peak * liftRatios[index]) + 'px)', easing: fall },
        { transform: 'translateY(0)' },
      ], { duration: ascent * 2, delay: index * stagger });
    });
    animate(last, [{ opacity: 0 }, { opacity: 0, offset: .75 }, { opacity: 1 }], {
      delay: flightStart, duration: flightDuration, fill: 'none',
    });

    const approach = { delay: flightStart, duration: flightDuration };
    const trajectory = animate(flight, [
      { visibility: 'visible', transform: 'translate3d(' + dx + 'px,' + dy + 'px,0) rotateZ(0deg) rotateY(0deg) scale(1)', easing: 'ease-in' },
      { visibility: 'visible', transform: 'translate3d(' + dx * .52 + 'px,' + dy * .45 + 'px,145px) rotateZ(180deg) rotateY(-57deg) scale(1.12)', offset: .49, easing: 'ease-out' },
      { visibility: 'visible', transform: 'translate3d(0,0,215px) rotateZ(360deg) rotateY(0deg) scale(1)' },
    ], { ...approach, fill: 'forwards' });

    animate(glyph, [
      { opacity: 1 }, { opacity: 1, offset: .12 }, { opacity: 0, offset: draw ? .28 : .76 }, { opacity: 0 },
    ], approach);
    animate(text, [
      { opacity: 0 }, { opacity: 0, offset: draw ? .75 : .28 }, { opacity: 1, offset: .94 }, { opacity: 1 },
    ], approach);
    if (draw) {
      draw(0);
      animate(canvas, [
        { opacity: 0 }, { opacity: 0, offset: .12 }, { opacity: 1, offset: .28 },
        { opacity: 1, offset: .75 }, { opacity: 0, offset: .94 }, { opacity: 0 },
      ], approach);
      const drawFrame = () => {
        const elapsed = Number(trajectory.currentTime) - flightStart;
        if (elapsed >= flightDuration) return;
        if (elapsed >= 0) draw(Math.min(1, Math.max(0, (elapsed / flightDuration - .19) / .65)));
        frame = requestAnimationFrame(drawFrame);
      };
      frame = requestAnimationFrame(drawFrame);
    }

    const fade = animate(overlay, [{ opacity: 1 }, { opacity: 0 }], {
      delay: flightStart + flightDuration + holdDuration, duration: 240, easing: 'ease-in',
    });
    fade.finished.then(cleanup, () => {});
    return finished;
  };

  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) stop?.();
  });
})();

