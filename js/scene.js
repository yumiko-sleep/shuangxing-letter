/**
 * 晨雾极光背景里的星点：纯静态 DOM，交给 CSS 做轻量闪烁。
 * 低性能设备减少数量；减少动效模式下不生成。
 */
export function initScene({ isLowPower = false, reducedMotion = false } = {}) {
  const layer = document.getElementById('stars');
  if (!layer) return;

  layer.innerHTML = '';
  if (reducedMotion) {
    layer.hidden = true;
    return;
  }
  layer.hidden = false;

  const viewportWidth = window.innerWidth || 1280;
  const count = isLowPower ? 22 : viewportWidth < 640 ? 38 : 64;
  const fragment = document.createDocumentFragment();

  for (let i = 0; i < count; i += 1) {
    const star = document.createElement('span');
    const gold = Math.random() < 0.22;
    const size = (Math.random() * 1.8 + 0.75).toFixed(2);
    const opacity = (0.25 + Math.random() * 0.62).toFixed(2);
    const duration = (2.8 + Math.random() * 4.6).toFixed(2);
    const delay = (-Math.random() * 7).toFixed(2);

    star.className = gold ? 'star star--gold' : 'star';
    star.style.left = `${(Math.random() * 100).toFixed(2)}%`;
    star.style.top = `${(Math.random() * 100).toFixed(2)}%`;
    star.style.setProperty('--s', `${size}px`);
    star.style.setProperty('--o', opacity);
    star.style.setProperty('--dur', `${duration}s`);
    star.style.setProperty('--delay', `${delay}s`);
    fragment.appendChild(star);
  }

  layer.appendChild(fragment);
}
