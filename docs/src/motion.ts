/** prefers-reduced-motion, with ?motion in the URL to force full animation. */
export const reducedMotion = (() => {
  try {
    if (new URLSearchParams(location.search).has('motion')) return false;
    return matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
})();
