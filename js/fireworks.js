/**
 * 阶段 4 · 轻量烟花 / 漂浮音符 / 星屑爆裂
 *
 * - 全程只用 Canvas 2D，不使用 WebGL、three.js、tsParticles 或 Howler
 * - 引擎在进入阶段 4（用户已交互）后才初始化，首屏不加载任何烟花脚本
 * - 粒子总数硬上限 ≤60；DPR 固定 1；点击才发射，6.8 秒后自动收敛
 * - 音符 / 星屑：GSAP 驱动少量 DOM 节点
 */
export function createFireworks({ config, quality, handlers = {} }) {
  const gsap = window.gsap;
  const canvas = document.getElementById('fireworks-canvas');
  const notesLayer = document.getElementById('notes-layer');
  const sparkLayer = document.getElementById('spark-layer');
  const stage = document.getElementById('stage-4');
  const meterBar = document.querySelector('#fireworks-meter i');

  const tier = quality.tier in config.notesPerClick ? quality.tier : 'mobile';
  const maxLayers = config.maxLayers[tier] ?? config.maxLayers.mobile;
  const noteCount = config.notesPerClick[tier] ?? config.notesPerClick.mobile;
  const sparkCount = config.sparksPerClick[tier] ?? config.sparksPerClick.mobile;
  const palette = config.palette;
  const noteGlyphs = ['♪', '♫', '♩', '♬', '♪', '♫', '♩', '♬'];
  const particleLimit = Math.max(8, Math.min(60, Number(quality?.maxParticles) || 36));

  let engine = null;
  let stopTimer = null;
  let fadeStopTimer = null;
  let activeLayers = [];

  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const rand = (min, max) => min + Math.random() * (max - min);
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  /* ─────────────────────────── Canvas 2D 引擎 ─────────────────────────── */

  function createCanvas2DEngine() {
    if (!canvas) return null;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return null;
    const particles = [];
    let width = 1;
    let height = 1;
    let frameId = 0;
    let lastFrame = 0;
    let running = false;

    function resize() {
      const rect = canvas.getBoundingClientRect();
      const nextWidth = Math.max(1, Math.round(rect.width || canvas.clientWidth || window.innerWidth));
      const nextHeight = Math.max(1, Math.round(rect.height || canvas.clientHeight || window.innerHeight));
      if (nextWidth === width && nextHeight === height) return;
      width = nextWidth;
      height = nextHeight;
      // DPR 固定 1，X5 / 低端设备不处理高倍屏像素。
      canvas.width = width;
      canvas.height = height;
    }

    function clear() {
      ctx.clearRect(0, 0, width, height);
    }

    function frame(now) {
      if (!running) return;
      const dt = Math.min(0.05, (now - lastFrame) / 1000 || 0.016);
      lastFrame = now;
      clear();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.life += dt;
        if (p.life >= p.ttl) {
          particles.splice(i, 1);
          continue;
        }
        p.px = p.x;
        p.py = p.y;
        p.vy += 105 * dt;
        p.vx *= 1 - 0.72 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const fade = Math.max(0, 1 - p.life / p.ttl);
        ctx.globalAlpha = fade;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(0.8, p.size * (0.45 + fade * 0.6));
        ctx.beginPath();
        ctx.moveTo(p.px, p.py);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        ctx.globalAlpha = Math.min(1, fade * 1.15);
        ctx.fillStyle = '#fff7ef';
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.6, p.size * 0.42), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      if (particles.length) {
        frameId = window.requestAnimationFrame(frame);
      } else {
        running = false;
        frameId = 0;
        clear();
      }
    }

    function burst(x, y) {
      resize();
      const perBurst = quality?.isX5 ? (quality.x5Lite ? 12 : 20) : tier === 'desktop' ? 28 : 22;
      const count = Math.min(particleLimit, perBurst);
      for (let i = 0; i < count; i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const speed = rand(65, 220);
        particles.push({
          x,
          y,
          px: x,
          py: y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - rand(10, 50),
          life: 0,
          ttl: rand(0.7, 1.5),
          size: rand(1.1, 2.4),
          color: pick(palette),
        });
      }
      while (particles.length > particleLimit) particles.shift();
      if (!running) {
        running = true;
        lastFrame = performance.now();
        clear();
        frameId = window.requestAnimationFrame(frame);
      }
    }

    function stop() {
      running = false;
      if (frameId) window.cancelAnimationFrame(frameId);
      frameId = 0;
      particles.length = 0;
      clear();
    }

    return {
      burst,
      stop,
      resize,
      get state() {
        return { engine: 'canvas2d', dpr: 1, count: particles.length, limit: particleLimit, running };
      },
    };
  }

  function ensureEngine() {
    if (engine) return engine;
    engine = createCanvas2DEngine();
    if (engine) window.addEventListener('resize', engine.resize, { passive: true });
    return engine;
  }

  function warmup() {
    ensureEngine();
    return Promise.resolve(Boolean(engine));
  }

  /* ─────────────────────────── DOM 音符 / 星屑 ─────────────────────────── */

  function removeLayer(layer) {
    if (!layer) return;
    layer.nodes.forEach((node) => {
      try {
        gsap.killTweensOf(node);
        node.remove();
      } catch {
        /* noop */
      }
    });
    layer.nodes.length = 0;
  }

  function spawnNote(x, y, group) {
    if (noteCount <= 0) return;
    const el = document.createElement('span');
    el.className = 'music-note';
    el.textContent = pick(noteGlyphs);
    el.style.setProperty('--size', `${rand(17, 34).toFixed(1)}px`);
    el.style.setProperty('--c', pick(palette));
    notesLayer.appendChild(el);
    group.nodes.push(el);

    const startX = x + rand(-36, 36);
    const startY = y + rand(-22, 24);
    const angle = -Math.PI / 2 + rand(-0.95, 0.95);
    const distance = rand(80, 230);
    const midX = startX + Math.cos(angle) * distance;
    const midY = startY + Math.sin(angle) * distance;
    const endX = midX + rand(-70, 70);
    const endY = midY - rand(30, 120);
    const rotation = rand(-120, 120);

    gsap.set(el, {
      x: startX,
      y: startY,
      xPercent: -50,
      yPercent: -50,
      scale: 0.25,
      opacity: 0,
      rotation: rand(-25, 25),
    });

    gsap
      .timeline({ onComplete: () => el.remove() })
      .to(el, { opacity: 1, scale: 1, duration: 0.42, ease: 'power2.out' }, 0)
      .to(el, { x: midX, y: midY, rotation: rotation * 0.5, duration: 2.1, ease: 'power2.out' }, 0)
      .to(el, { x: endX, y: endY, rotation, duration: 2.5, ease: 'sine.inOut' }, 1.7)
      .to(el, { opacity: 0, duration: 0.9, ease: 'power1.in' }, 3.45);
  }

  function spawnSpark(x, y, group, index) {
    const isStar = index % 5 === 0;
    const el = document.createElement('span');
    el.className = isStar ? 'stardust stardust--star' : 'stardust';
    el.style.setProperty('--c', pick(palette));
    el.style.setProperty('--size', `${(isStar ? rand(8, 15) : rand(3, 7)).toFixed(1)}px`);
    sparkLayer.appendChild(el);
    group.nodes.push(el);

    const angle = Math.random() * Math.PI * 2;
    const distance = rand(26, 185);
    const endX = x + Math.cos(angle) * distance;
    const endY = y + Math.sin(angle) * distance * 0.82;

    gsap.set(el, {
      x,
      y,
      xPercent: -50,
      yPercent: -50,
      scale: 0.15,
      opacity: 0,
      rotation: 0,
    });

    gsap
      .timeline({ onComplete: () => el.remove() })
      .to(el, { opacity: 1, scale: 1, duration: 0.14, ease: 'power2.out' }, 0)
      .to(el, { x: endX, y: endY, rotation: rand(90, 280), duration: rand(0.95, 1.4), ease: 'expo.out' }, 0)
      .to(el, { opacity: 0, scale: 0.2, duration: 0.85, ease: 'power1.in' }, 0.72)
      .to(el, { y: endY + rand(28, 64), duration: 1.5, ease: 'power1.in' }, 0.72);
  }

  function spawnBurst(x, y) {
    while (activeLayers.length >= maxLayers) {
      removeLayer(activeLayers.shift());
    }
    const group = { nodes: [] };
    activeLayers.push(group);
    for (let i = 0; i < noteCount; i += 1) spawnNote(x, y, group);
    for (let i = 0; i < sparkCount; i += 1) spawnSpark(x, y, group, i);
    window.setTimeout(() => {
      const index = activeLayers.indexOf(group);
      if (index >= 0) activeLayers.splice(index, 1);
    }, 5200);
  }

  function armAutoStop() {
    window.clearTimeout(stopTimer);
    window.clearTimeout(fadeStopTimer);
    stage.classList.add('is-lit');
    if (meterBar) {
      gsap.killTweensOf(meterBar);
      gsap.fromTo(meterBar, { scaleX: 1 }, { scaleX: 0, duration: config.durationMs / 1000, ease: 'none' });
    }
    stopTimer = window.setTimeout(() => {
      stage.classList.remove('is-lit');
      fadeStopTimer = window.setTimeout(() => {
        if (engine) engine.stop();
      }, 950);
    }, config.durationMs);
  }

  async function trigger({ clientX, clientY } = {}) {
    if (!notesLayer || !sparkLayer || !canvas) return;

    const rect = notesLayer.getBoundingClientRect();
    let x = typeof clientX === 'number' ? clientX - rect.left : rect.width / 2;
    let y = typeof clientY === 'number' ? clientY - rect.top : rect.height / 2;
    if (!Number.isFinite(x) || !Number.isFinite(y) || (clientX === 0 && clientY === 0)) {
      x = rect.width / 2;
      y = rect.height / 2;
    }
    x = clamp(x, 18, rect.width - 18);
    y = clamp(y, 18, rect.height - 18);

    spawnBurst(x, y);
    armAutoStop();

    const instance = ensureEngine();
    if (!instance) {
      const error = new Error('canvas2d unavailable');
      handlers.onError?.(error);
      throw error;
    }
    instance.burst(x, y);
  }

  function reset() {
    window.clearTimeout(stopTimer);
    window.clearTimeout(fadeStopTimer);
    stage?.classList.remove('is-lit');
    if (meterBar) {
      gsap.killTweensOf(meterBar);
      gsap.set(meterBar, { scaleX: 1 });
    }
    activeLayers.forEach(removeLayer);
    activeLayers = [];
    if (notesLayer) notesLayer.innerHTML = '';
    if (sparkLayer) sparkLayer.innerHTML = '';
    if (engine) engine.stop();
  }

  return {
    warmup,
    trigger,
    reset,
    getStats: () => ({
      mode: 'canvas2d',
      ...(engine ? engine.state : { engine: 'canvas2d', dpr: 1, count: 0, limit: particleLimit, running: false }),
    }),
  };
}
