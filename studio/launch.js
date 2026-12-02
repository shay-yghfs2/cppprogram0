(() => {
  const announcement = document.getElementById('launch');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let previous;
  globalThis.EinsteinLaunch = () => {
    previous?.cancel();
    if (reduced.matches || typeof announcement.animate !== 'function') return Promise.resolve();
    announcement.hidden = false;
    const motion = announcement.animate([
      { opacity: 0, transform: 'translateY(12px)' },
      { opacity: 1, transform: 'translateY(0)', offset: .25 },
      { opacity: 1, transform: 'translateY(0)', offset: .65 },
      { opacity: 0, transform: 'translateY(-8px)' },
    ], { duration: 420, easing: 'ease-out', fill: 'both' });
    previous = motion;
    const hide = () => {
      if (previous !== motion) return;
      announcement.hidden = true;
      previous = undefined;
      motion.cancel();
    };
    return motion.finished.then(hide, hide);
  };
  reduced.addEventListener('change', () => {
    if (reduced.matches) previous?.cancel();
  });
})();

