
(() => {
  const root = document.documentElement;
  const light = document.querySelector('.pointer-light');
  const finePointer = matchMedia('(any-hover: hover) and (any-pointer: fine)');
  let frame = 0;
  let x = 0;
  let y = 0;

  function hide() {
    cancelAnimationFrame(frame);
    frame = 0;
    root.classList.remove('precision-pointer');
    light.hidden = true;
  }

  window.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || !finePointer.matches) {
      hide();
      return;
    }
    x = event.clientX;
    y = event.clientY;
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      root.style.setProperty('--pointer-x', x + 'px');
      root.style.setProperty('--pointer-y', y + 'px');
      root.classList.add('precision-pointer');
      light.hidden = false;
    });
  }, { passive: true });

  window.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'mouse') hide();
  }, { passive: true });
  document.addEventListener('pointerout', (event) => {
    if (!event.relatedTarget) hide();
  });
  document.addEventListener('pointercancel', hide);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hide();
  });
  window.addEventListener('blur', hide);
  finePointer.addEventListener('change', hide);
})();

