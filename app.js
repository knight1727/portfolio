// Three-phase waves in the hero, with the matching phasors in the disc when there is no photo.
const box = document.querySelector('#waves'), arms = document.querySelectorAll('[data-arm]');
const paths = [...box.querySelectorAll('path')], still = matchMedia('(prefers-reduced-motion: reduce)');
let visible = true, frame = 0;
function draw(t) {
  const w = box.clientWidth, h = box.clientHeight, length = Math.max(420, w / 2.2);
  box.setAttribute('viewBox', `0 0 ${w} ${h}`);
  paths.forEach((path, k) => {
    let d = '';
    for (let x = -8; x <= w + 8; x += 8) d += `${d ? 'L' : 'M'}${x} ${(h / 2 - h * 0.36 * Math.sin((2 * Math.PI * (x - w / 2)) / length - t - (k * 2 * Math.PI) / 3)).toFixed(1)}`;
    path.setAttribute('d', d);
  });
  arms.forEach((arm, k) => arm.setAttribute('transform', `rotate(${(t * 180) / Math.PI + k * 120} 100 100)`));
}
function tick(ms) { draw(ms / 2600); frame = visible && !still.matches ? requestAnimationFrame(tick) : 0; }
const start = () => { if (!frame) frame = requestAnimationFrame(tick); };
new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); }).observe(box);
addEventListener('resize', start); still.addEventListener('change', start);
