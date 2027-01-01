/**
 * 阶段 4 · 粉金烟花 / 漂浮音符 / 星屑爆裂
 *
 * 主烟花：tsParticles 4.6.0 + @tsparticles/preset-fireworks
 *   - 点击时在星幕底部添加一个短寿命 emitter（名称唯一）
 *   - 每次点击可叠加，emitter 到达寿命后自然停止
 *   - 约 6.8 秒后隐藏画布并暂停引擎，5–8 秒内自动收敛
 * 音符 / 星屑：GSAP 3.15 驱动少量 DOM 节点，移动端限制数量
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
  const tierValue = (value) => (value && typeof value === 'object' ? value[tier] ?? value.mobile : value);
  const emitterDuration = tierValue(config.emitterDuration);
  const emitterDelay = tierValue(config.emitterDelay);
  const fireworksFpsLimit = tier === 'desktop' ? 30 : tier === 'mobile' ? 24 : 20;
  const palette = config.palette;
  const noteGlyphs = ['♪', '♫', '♩', '♬', '♪', '♫', '♩', '♬'];

  let container = null;
  let loadPromise = null;
  let enginePromise = null;
  let stopTimer = null;
  let fadeStopTimer = null;
  let emitterSeq = 0;
  let activeEmitters = [];
  let activeLayers = [];
  let failed = false;

  // tsParticles + fireworks preset 只在阶段 4 首次进入时加载
  const ensureEngine = () => {
    if (window.tsParticles && typeof window.loadFireworksPreset === 'function') return Promise.resolve(true);
    if (!enginePromise) {
      enginePromise = new Promise((resolve) => {
        const script = document.createElement('script');
        script.src = '../vendor/tsparticles/tsparticles.preset.fireworks.bundle.min.js';
        script.async = true;
        script.onload = () => {
          if (!window.tsParticles || typeof window.loadFireworksPreset !== 'function') enginePromise = null;
          resolve(Boolean(window.tsParticles && typeof window.loadFireworksPreset === 'function'));
        };
        script.onerror = () => {
          enginePromise = null;
          resolve(false);
        };
        document.head.appendChild(script);
      });
    }
    return enginePromise;
  };

  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const rand = (min, max) => min + Math.random() * (max - min);
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  const sparkOptions = palette.map((color) => ({
    paint: {
      fill: { enable: true, color: { value: color } },
      stroke: { width: 0 },
    },
    number: { value: 0 },
    opacity: {
      value: { min: 0.18, max: 1 },
      animation: { enable: true, speed: 0.8, sync: false, startValue: 'max', destroy: 'min' },
    },
    shape: { type: 'circle' },
    effect: {
      type: 'trail',
      options: {
        trail: { length: { min: 4, max: 10 }, minWidth: 0.7, maxWidth: 1.3 },
      },
    },
    size: {
      value: { min: 0.8, max: 2.3 },
      animation: { enable: true, speed: 4.8, count: 1, sync: false, startValue: 'min', destroy: 'none' },
    },
    life: { count: 1, duration: { value: { min: 1.15, max: 2.35 } } },
    move: {
      decay: { min: 0.07, max: 0.1 },
      enable: true,
      gravity: { enable: true, inverse: false, acceleration: 4.2 },
      speed: { min: 4, max: 16 },
      direction: 'none',
      outModes: { default: 'destroy' },
    },
  }));

  const options = {
    preset: 'fireworks',
    fullScreen: { enable: false },
    background: { color: 'transparent' },
    fpsLimit: fireworksFpsLimit,
    // 烟花画布固定 1x，避免高 DPR 设备上粒子渲染像素暴涨
    detectRetina: false,
    emitters: [],
    sounds: { enable: false },
    particles: {
      effect: {
        type: 'trail',
        options: { trail: { length: { min: 4, max: 9 }, minWidth: 0.8, maxWidth: 1.2 } },
      },
      paint: {
        stroke: { color: { value: '#fff3e6' }, width: 1 },
        fill: { enable: false },
      },
      destroy: {
        split: { particles: sparkOptions },
      },
    },
  };

  function ensure() {
    if (container) return Promise.resolve(container);
    if (loadPromise) return loadPromise;
    if (failed) return Promise.reject(new Error('fireworks previously failed'));

    loadPromise = (async () => {
      const engineReady = await ensureEngine();
      if (!engineReady) throw new Error('tsParticles bundle failed to load');
      const tp = window.tsParticles;
      if (!tp || typeof tp.load !== 'function') throw new Error('tsParticles engine missing');
      if (typeof window.loadFireworksPreset !== 'function') throw new Error('fireworks preset missing');
      await window.loadFireworksPreset(tp);
      const instance = await tp.load({
        id: 'fireworks-canvas',
        element: canvas,
        options,
      });
      if (!instance) throw new Error('fireworks container was not created');

      // 预设本身带自动发射器；这里移除它们，改为仅在点击时 addEmitter。
      try {
        if (typeof instance.getEmitter === 'function' && typeof instance.removeEmitter === 'function') {
          for (let i = 0; i < 16; i += 1) {
            const existing = instance.getEmitter(i);
            if (!existing) break;
            instance.removeEmitter(i);
          }
        }
      } catch {
        /* 自动发射器清理失败不阻断点击发射 */
      }

      try {
        instance.pause();
      } catch {
        /* noop */
      }
      container = instance;
      return container;
    })().catch((error) => {
      loadPromise = null;
      failed = true;
      throw error;
    });

    return loadPromise;
  }

  document.addEventListener('visibilitychange', () => {
    if (!container) return;
    try {
      if (document.hidden) container.pause();
      else if (stage?.classList.contains('is-lit')) container.play();
    } catch {
      /* noop */
    }
  });

  function warmup() {
    return ensure()
      .then(() => true)
      .catch(() => false);
  }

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

    gsap.timeline({ onComplete: () => el.remove() })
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

    gsap.timeline({ onComplete: () => el.remove() })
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
    // 4.9 秒后这一层 DOM 已自然清理，释放计数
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
        if (!container) return;
        try {
          container.pause();
        } catch {
          /* noop */
        }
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

    try {
      const instance = await ensure();
      instance.play();
      const percent = clamp((x / Math.max(rect.width, 1)) * 100, 12, 88);
      const name = `burst-${Date.now()}-${++emitterSeq}`;
      const emitter = await instance.addEmitter?.({
        autoPlay: true,
        name,
        direction: 'top',
        life: { count: 1, duration: emitterDuration, wait: false },
        rate: { delay: emitterDelay, quantity: 1 },
        size: { width: tier === 'desktop' ? 78 : 64, height: 0, mode: 'percent' },
        position: { x: percent, y: 100 },
        startCount: 0,
      });
      if (emitter) {
        activeEmitters = activeEmitters.filter((item) => instance.getEmitter?.(item));
        activeEmitters.push(name);
        while (activeEmitters.length > maxLayers) {
          const oldest = activeEmitters.shift();
          instance.removeEmitter?.(oldest);
        }
      }
    } catch (error) {
      handlers.onError?.(error);
      throw error;
    }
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
    if (container) {
      activeEmitters.forEach((name) => {
        try {
          container.removeEmitter?.(name);
        } catch {
          /* noop */
        }
      });
      activeEmitters = [];
      try {
        container.pause();
      } catch {
        /* noop */
      }
    }
  }

  return { warmup, trigger, reset, getContainer: () => container };
}
