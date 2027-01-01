/**
 * 全阶段持续氛围引擎
 * - 一块低分辨率 Canvas 绘制流动极光 / 星云 / 玻璃气泡 / 星尘 / 花瓣 / 音符
 * - 所有粒子使用离屏预渲染精灵，每帧只做少量 drawImage
 * - 由 GSAP ticker 统一驱动（无额外 rAF）；页面隐藏时移除 ticker
 * - 鼠标 / 触摸视差；DPR/分辨率按设备档位封顶
 */
export function initAmbient({ quality, ticker } = {}) {
  const canvas = document.getElementById('ambient-canvas');
  const auroraCanvas = document.getElementById('ambient-aurora');
  if (!canvas || !auroraCanvas) return null;
  // 低端 X5 只保留 CSS 极光：不创建上下文、不启动任何 Canvas 粒子。
  if (quality?.x5Lite) return null;
  const ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });
  const actx = auroraCanvas.getContext('2d', { alpha: true, desynchronized: true });
  if (!ctx || !actx) return null;

  const reduced = Boolean(quality?.reduced);
  const tier = quality?.tier || 'mobile';
  const isX5 = Boolean(quality?.isX5);
  // 所有 Canvas 逐像素工作都由 2D 上下文完成，DPR 明确封顶为 1。
  const dpr = 1;
  // 粒子图层：桌面/手机 16fps；X5 10fps；低端 14fps。
  let targetFps = isX5 ? 10 : tier === 'low' ? 14 : 16;
  let interval = 1000 / targetFps;
  let auroraFps = isX5 ? 4 : tier === 'desktop' ? 8 : tier === 'mobile' ? 6 : 4;
  let auroraInterval = 1000 / auroraFps;

  // 总粒子数封顶：桌面 50 / 手机 23 / X5 14 / 低端 7，全部 ≤60。
  // 低端 X5 在入口处已直接返回，不创建 Canvas。
  const counts = isX5
    ? { glows: 2, stars: 6, dust: 3, petals: 1, notes: 1, orbs: 1 }
    : tier === 'desktop'
      ? { glows: 3, stars: 24, dust: 12, petals: 4, notes: 4, orbs: 3 }
      : tier === 'mobile'
        ? { glows: 2, stars: 10, dust: 6, petals: 2, notes: 2, orbs: 1 }
        : { glows: 1, stars: 4, dust: 2, petals: 0, notes: 0, orbs: 0 };

  const palette = {
    rose: [255, 111, 170],
    blush: [255, 173, 211],
    lilac: [173, 132, 255],
    gold: [255, 200, 132],
    champagne: [247, 214, 162],
    mint: [150, 232, 218],
    pearl: [255, 240, 246],
  };

  const rgba = (rgb, a) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;

  // 轻量确定性随机：同一设备每次刷新布局一致，便于复测
  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const rng = mulberry32(20130807);
  const rand = (min, max) => min + rng() * (max - min);
  const pick = (list) => list[Math.floor(rng() * list.length)];

  let width = 1;
  let height = 1;
  let scale = 1;
  let auroraScale = 1;
  let lastSprite = 0;
  let lastAurora = 0;
  let attached = false;
  let startedAt = performance.now();
  let rafId = null;
  let pointerX = 0;
  let pointerY = 0;
  let targetX = 0;
  let targetY = 0;
  let destroyed = false;
  const mask = { glows: true, stars: true, dust: true, orbs: true, petals: true, notes: true };

  /* ─────────────────────────── 离屏精灵 ─────────────────────────── */

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function makeGlow(rgb) {
    const c = makeCanvas(256, 256);
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grd.addColorStop(0, rgba(rgb, 0.95));
    grd.addColorStop(0.24, rgba(rgb, 0.52));
    grd.addColorStop(0.55, rgba(rgb, 0.17));
    grd.addColorStop(1, rgba(rgb, 0));
    g.fillStyle = grd;
    g.fillRect(0, 0, 256, 256);
    return c;
  }

  function makeStar(rgb) {
    const c = makeCanvas(64, 64);
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.12, rgba(rgb, 0.95));
    grd.addColorStop(0.38, rgba(rgb, 0.4));
    grd.addColorStop(1, rgba(rgb, 0));
    g.fillStyle = grd;
    g.beginPath();
    g.arc(32, 32, 32, 0, Math.PI * 2);
    g.fill();
    // 十字星芒
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = 'rgba(255,255,255,.55)';
    g.fillRect(31, 8, 2, 48);
    g.fillRect(8, 31, 48, 2);
    return c;
  }

  function makeOrb(rgb) {
    const c = makeCanvas(320, 320);
    const g = c.getContext('2d');
    g.translate(160, 160);

    const body = g.createRadialGradient(-46, -56, 6, 0, 0, 150);
    body.addColorStop(0, 'rgba(255,255,255,.96)');
    body.addColorStop(0.11, 'rgba(255,232,244,.74)');
    body.addColorStop(0.3, rgba(rgb, 0.42));
    body.addColorStop(0.58, rgba([70, 28, 66], 0.3));
    body.addColorStop(0.82, rgba(rgb, 0.25));
    body.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = body;
    g.beginPath();
    g.arc(0, 0, 148, 0, Math.PI * 2);
    g.fill();

    g.lineWidth = 2.2;
    g.strokeStyle = 'rgba(255,238,249,.42)';
    g.beginPath();
    g.arc(0, 0, 147, 0, Math.PI * 2);
    g.stroke();

    const highlight = g.createRadialGradient(-48, -62, 0, -48, -62, 76);
    highlight.addColorStop(0, 'rgba(255,255,255,.82)');
    highlight.addColorStop(0.36, 'rgba(255,244,250,.34)');
    highlight.addColorStop(1, 'rgba(255,255,255,0)');
    g.save();
    g.rotate(-0.48);
    g.fillStyle = highlight;
    g.beginPath();
    g.ellipse(-48, -62, 68, 38, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();

    const bounce = g.createRadialGradient(38, 86, 0, 38, 86, 82);
    bounce.addColorStop(0, rgba([255, 196, 226], 0.25));
    bounce.addColorStop(1, rgba([255, 196, 226], 0));
    g.fillStyle = bounce;
    g.beginPath();
    g.arc(30, 70, 84, 0, Math.PI * 2);
    g.fill();
    return c;
  }

  function makePetal(rgbA, rgbB) {
    const c = makeCanvas(96, 96);
    const g = c.getContext('2d');
    g.translate(48, 48);
    const grd = g.createLinearGradient(-28, -36, 28, 38);
    grd.addColorStop(0, '#fff9fc');
    grd.addColorStop(0.35, rgba(rgbA, 0.95));
    grd.addColorStop(0.75, rgba(rgbB, 0.88));
    grd.addColorStop(1, 'rgba(255,239,224,.9)');
    g.fillStyle = grd;
    g.beginPath();
    g.moveTo(0, -38);
    g.bezierCurveTo(24, -24, 28, 12, 0, 38);
    g.bezierCurveTo(-28, 12, -24, -24, 0, -38);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,.35)';
    g.lineWidth = 1.5;
    g.stroke();
    g.globalCompositeOperation = 'lighter';
    const gl = g.createLinearGradient(-16, -24, 6, 8);
    gl.addColorStop(0, 'rgba(255,255,255,.6)');
    gl.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gl;
    g.beginPath();
    g.ellipse(-7, -12, 6, 20, -0.5, 0, Math.PI * 2);
    g.fill();
    return c;
  }

  function makeNote(glyph, rgb) {
    const c = makeCanvas(96, 96);
    const g = c.getContext('2d');
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '700 62px "Segoe UI Symbol", "Apple Symbols", "Noto Serif SC", serif';
    g.shadowColor = rgba(rgb, 0.95);
    g.shadowBlur = 18;
    g.fillStyle = rgba(rgb, 0.92);
    g.fillText(glyph, 48, 55);
    g.shadowBlur = 0;
    g.fillStyle = 'rgba(255,255,255,.86)';
    g.fillText(glyph, 48, 55);
    return c;
  }

  const sprites = {
    glows: {
      rose: makeGlow(palette.rose),
      lilac: makeGlow(palette.lilac),
      gold: makeGlow(palette.gold),
      mint: makeGlow(palette.mint),
      blush: makeGlow(palette.blush),
    },
    orbs: [makeOrb(palette.lilac), makeOrb(palette.rose), makeOrb(palette.champagne)],
    stars: [makeStar(palette.pearl), makeStar(palette.blush), makeStar(palette.champagne)],
    petals: [makePetal(palette.rose, palette.champagne), makePetal(palette.blush, palette.lilac)],
    notes: [makeNote('♪', palette.blush), makeNote('♫', palette.champagne), makeNote('♩', palette.lilac)],
  };

  /* ─────────────────────────── 场景数据 ─────────────────────────── */

  const glowDefs = [
    { key: 'rose', x: 0.16, y: 0.18, sx: 0.1, sy: 0.08, fx: 0.061, fy: 0.047, phase: 0.3, size: 1.28, alpha: 0.42, depth: 26, pulse: 0.12 },
    { key: 'lilac', x: 0.83, y: 0.24, sx: 0.1, sy: 0.09, fx: 0.052, fy: 0.066, phase: 2.1, size: 1.35, alpha: 0.38, depth: 34, pulse: 0.1 },
    { key: 'gold', x: 0.74, y: 0.84, sx: 0.12, sy: 0.08, fx: 0.043, fy: 0.058, phase: 4.2, size: 1.2, alpha: 0.28, depth: 22, pulse: 0.11 },
    { key: 'mint', x: 0.12, y: 0.86, sx: 0.11, sy: 0.07, fx: 0.057, fy: 0.039, phase: 5.2, size: 1.15, alpha: 0.2, depth: 18, pulse: 0.09 },
    { key: 'blush', x: 0.48, y: 0.5, sx: 0.2, sy: 0.12, fx: 0.035, fy: 0.04, phase: 1.2, size: 1.45, alpha: 0.16, depth: 40, pulse: 0.08 },
  ].slice(0, counts.glows);

  const orbDefs = [
    { sprite: 0, x: 0.86, y: 0.2, r: 0.13, sx: 0.045, sy: 0.035, fx: 0.05, fy: 0.037, phase: 0.4, alpha: 0.74, depth: 56, rotate: -0.4 },
    { sprite: 1, x: 0.08, y: 0.78, r: 0.09, sx: 0.04, sy: 0.05, fx: 0.041, fy: 0.055, phase: 2.6, alpha: 0.58, depth: 42, rotate: 0.3 },
    { sprite: 2, x: 0.15, y: 0.25, r: 0.042, sx: 0.05, sy: 0.03, fx: 0.062, fy: 0.045, phase: 4.4, alpha: 0.56, depth: 34, rotate: 0.8 },
  ].slice(0, counts.orbs);

  function makeStarDefs() {
    return Array.from({ length: counts.stars }, () => ({
      x: rand(0.02, 0.98),
      y: rand(0.02, 0.98),
      size: rand(4, 12),
      alpha: rand(0.24, 0.72),
      speed: rand(0.5, 1.35),
      phase: rand(0, Math.PI * 2),
      sprite: Math.floor(rng() * sprites.stars.length),
      parallax: rand(6, 18),
    }));
  }

  function makeDustDefs() {
    return Array.from({ length: counts.dust }, () => ({
      x: rand(0, 1),
      y: rand(0, 1),
      vy: rand(0.008, 0.024),
      sway: rand(8, 34),
      swaySpeed: rand(0.25, 0.65),
      size: rand(4, 13),
      alpha: rand(0.28, 0.7),
      phase: rand(0, Math.PI * 2),
      sprite: Math.floor(rng() * sprites.stars.length),
      parallax: rand(8, 26),
    }));
  }

  function makePetalDefs() {
    return Array.from({ length: counts.petals }, () => ({
      x: rand(0, 1),
      y: rand(0, 1),
      vy: rand(0.006, 0.018),
      vx: rand(-0.008, 0.008),
      sway: rand(18, 48),
      swaySpeed: rand(0.3, 0.7),
      size: rand(15, 30),
      alpha: rand(0.34, 0.7),
      rot: rand(-Math.PI, Math.PI),
      rotSpeed: rand(-0.25, 0.25),
      phase: rand(0, Math.PI * 2),
      sprite: Math.floor(rng() * sprites.petals.length),
      parallax: rand(18, 36),
    }));
  }

  function makeNoteDefs() {
    return Array.from({ length: counts.notes }, () => ({
      x: rand(0.04, 0.96),
      y: rand(0, 1),
      vy: rand(0.01, 0.022),
      sway: rand(14, 40),
      swaySpeed: rand(0.25, 0.6),
      size: rand(18, 33),
      alpha: rand(0.3, 0.58),
      rot: rand(-0.3, 0.3),
      rotSpeed: rand(-0.08, 0.08),
      phase: rand(0, Math.PI * 2),
      sprite: Math.floor(rng() * sprites.notes.length),
      parallax: rand(16, 34),
    }));
  }

  let starDefs = makeStarDefs();
  let dustDefs = makeDustDefs();
  let petalDefs = makePetalDefs();
  let noteDefs = makeNoteDefs();

  const wrap = (v) => v - Math.floor(v);
  const m = (v) => Math.min(1, Math.max(0, v));

  /* ─────────────────────────── 绘制 ─────────────────────────── */

  function resize() {
    width = Math.max(1, window.innerWidth || 1);
    height = Math.max(1, window.innerHeight || 1);
    const base = (tier === 'desktop' ? 0.55 : tier === 'mobile' ? 0.7 : 0.45) * dpr;
    const maxPixels = tier === 'desktop' ? 420000 : tier === 'mobile' ? 260000 : 160000;
    scale = Math.min(base, Math.sqrt(maxPixels / Math.max(1, width * height)));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // 极光/星云是低频、超柔的光斑：单独用一块极低分辨率 Canvas 绘制，
    // 再交给 CSS 放大。既保住“流动”感，又避免每帧对大面积做高开销混合。
    const auroraBase = tier === 'desktop' ? 0.2 : tier === 'mobile' ? 0.26 : 0.16;
    const auroraPixels = tier === 'desktop' ? 60000 : tier === 'mobile' ? 26000 : 12000;
    auroraScale = Math.min(auroraBase, Math.sqrt(auroraPixels / Math.max(1, width * height)));
    auroraCanvas.width = Math.max(1, Math.round(width * auroraScale));
    auroraCanvas.height = Math.max(1, Math.round(height * auroraScale));
    actx.setTransform(auroraScale, 0, 0, auroraScale, 0, 0);
    actx.imageSmoothingEnabled = true;
    actx.imageSmoothingQuality = 'high';
  }

  function drawGlows(t, p) {
    actx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < glowDefs.length; i += 1) {
      const g = glowDefs[i];
      const x = width * (g.x + Math.sin(t * g.fx + g.phase) * g.sx) + p.x * g.depth;
      const y = height * (g.y + Math.cos(t * g.fy + g.phase * 1.31) * g.sy) + p.y * g.depth;
      const size = Math.max(width, height) * g.size * (1 + Math.sin(t * g.pulse + g.phase) * 0.06);
      actx.globalAlpha = g.alpha * (0.84 + 0.16 * Math.sin(t * g.fx * 1.7 + g.phase));
      actx.drawImage(sprites.glows[g.key], x - size / 2, y - size / 2, size, size);
    }
  }

  function drawStars(t, p) {
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < starDefs.length; i += 1) {
      const s = starDefs[i];
      const base = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(t * s.speed + s.phase), 2);
      const x = width * s.x + p.x * s.parallax;
      const y = height * s.y + p.y * s.parallax * 0.7 + Math.sin(t * s.speed * 0.6 + s.phase) * 4;
      const size = s.size * (0.82 + base * 0.36);
      ctx.globalAlpha = s.alpha * base;
      ctx.drawImage(sprites.stars[s.sprite], x - size / 2, y - size / 2, size, size);
    }
  }

  function drawDust(t, p) {
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < dustDefs.length; i += 1) {
      const d = dustDefs[i];
      const y = wrap(d.y - t * d.vy) * height + p.y * d.parallax * 0.7;
      const x = wrap(d.x + Math.sin(t * d.swaySpeed + d.phase) * 0.008) * width + p.x * d.parallax;
      const pulse = 0.55 + 0.45 * Math.pow(0.5 + 0.5 * Math.sin(t * d.swaySpeed * 2.1 + d.phase), 2);
      ctx.globalAlpha = d.alpha * pulse;
      ctx.drawImage(sprites.stars[d.sprite], x - d.size / 2, y - d.size / 2, d.size, d.size);
    }
  }

  function drawOrbs(t, p) {
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < orbDefs.length; i += 1) {
      const o = orbDefs[i];
      const r = o.r * Math.min(width, height);
      const x = width * (o.x + Math.sin(t * o.fx + o.phase) * o.sx) + p.x * o.depth;
      const y = height * (o.y + Math.cos(t * o.fy + o.phase * 1.4) * o.sy) + p.y * o.depth * 0.8;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(o.rotate + Math.sin(t * 0.09 + o.phase) * 0.12);
      ctx.globalAlpha = o.alpha * (0.86 + 0.14 * Math.sin(t * 0.17 + o.phase));
      ctx.drawImage(sprites.orbs[o.sprite], -r, -r, r * 2, r * 2);
      ctx.restore();
    }
  }

  function drawPetals(t, p) {
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < petalDefs.length; i += 1) {
      const s = petalDefs[i];
      const y = wrap(s.y - t * s.vy) * height + p.y * s.parallax * 0.8;
      const x = wrap(s.x + t * s.vx + Math.sin(t * s.swaySpeed + s.phase) * 0.02) * width + p.x * s.parallax;
      const rot = s.rot + t * s.rotSpeed + Math.sin(t * s.swaySpeed + s.phase) * 0.55;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.globalAlpha = s.alpha * (0.8 + 0.2 * Math.sin(t * 0.6 + s.phase));
      ctx.drawImage(sprites.petals[s.sprite], -s.size / 2, -s.size / 2, s.size, s.size);
      ctx.restore();
    }
  }

  function drawNotes(t, p) {
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < noteDefs.length; i += 1) {
      const s = noteDefs[i];
      const y = wrap(s.y - t * s.vy) * height + p.y * s.parallax * 0.8;
      const x = wrap(s.x + Math.sin(t * s.swaySpeed + s.phase) * 0.035) * width + p.x * s.parallax;
      const rot = s.rot + t * s.rotSpeed + Math.sin(t * s.swaySpeed * 0.8 + s.phase) * 0.22;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.globalAlpha = s.alpha * (0.78 + 0.22 * Math.sin(t * 0.5 + s.phase));
      ctx.drawImage(sprites.notes[s.sprite], -s.size / 2, -s.size / 2, s.size, s.size);
      ctx.restore();
    }
  }

  function drawAurora(t, p) {
    if (destroyed) return;
    actx.save();
    actx.setTransform(1, 0, 0, 1, 0, 0);
    actx.clearRect(0, 0, auroraCanvas.width, auroraCanvas.height);
    actx.restore();
    actx.setTransform(auroraScale, 0, 0, auroraScale, 0, 0);
    actx.globalAlpha = 1;
    actx.globalCompositeOperation = 'source-over';
    if (mask.glows) drawGlows(t, p);
    auroraCanvas.classList.add('is-ready');
  }

  function drawSprites(t, p) {
    if (destroyed) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (mask.stars) drawStars(t, p);
    if (mask.dust) drawDust(t, p);
    if (mask.orbs) drawOrbs(t, p);
    if (mask.petals) drawPetals(t, p);
    if (mask.notes) drawNotes(t, p);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    canvas.classList.add('is-ready');
  }

  function renderStatic() {
    startedAt = performance.now();
    drawAurora(0, { x: 0, y: 0 });
    drawSprites(0, { x: 0, y: 0 });
  }

  /* ─────────────────────────── 循环 / 生命周期 ─────────────────────────── */

  function tick() {
    if (document.hidden || destroyed) return;
    const now = performance.now();
    // 指针平滑（lerp），视差只影响 Canvas 内部，不写 DOM style
    pointerX += (targetX - pointerX) * 0.06;
    pointerY += (targetY - pointerY) * 0.06;
    const p = { x: pointerX, y: pointerY };
    const t = (now - startedAt) / 1000;

    if (now - lastAurora >= auroraInterval - 0.5) {
      lastAurora = now;
      drawAurora(t, p);
    }
    if (now - lastSprite >= interval - 0.5) {
      lastSprite = now;
      drawSprites(t, p);
    }
  }

  function attach() {
    if (attached || reduced || destroyed) return;
    attached = true;
    if (ticker && typeof ticker.add === 'function') {
      ticker.add(tick);
    } else {
      const loop = () => {
        if (document.hidden || destroyed) {
          rafId = null;
          return;
        }
        tick();
        rafId = window.requestAnimationFrame(loop);
      };
      rafId = window.requestAnimationFrame(loop);
    }
  }

  function detach() {
    if (!attached) return;
    attached = false;
    if (ticker && typeof ticker.remove === 'function') ticker.remove(tick);
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function onVisibility() {
    if (document.hidden) detach();
    else attach();
  }

  function onPointerMove(event) {
    if (destroyed) return;
    targetX = m(event.clientX / Math.max(width, 1)) * 2 - 1;
    targetY = m(event.clientY / Math.max(height, 1)) * 2 - 1;
  }

  function onPointerLeave() {
    targetX = 0;
    targetY = 0;
  }

  function onResize() {
    resize();
    if (reduced) renderStatic();
  }

  resize();
  window.addEventListener('resize', onResize, { passive: true });
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerleave', onPointerLeave, { passive: true });
  document.addEventListener('visibilitychange', onVisibility);

  if (reduced) {
    renderStatic();
  } else {
    // 先同步画一帧静态画面，再挂到 ticker，首屏立即有氛围
    renderStatic();
    attach();
  }

  return {
    destroy() {
      destroyed = true;
      detach();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
      document.removeEventListener('visibilitychange', onVisibility);
    },
    get state() {
      return {
        tier,
        targetFps,
        auroraFps,
        dpr,
        particleCount: counts.glows + counts.stars + counts.dust + counts.petals + counts.notes + counts.orbs,
        counts,
        mask: { ...mask },
        scale,
        width,
        height,
        attached,
        pointerX,
        pointerY,
      };
    },
    setMask(next) {
      Object.assign(mask, next);
    },
    setTargetFps(next) {
      targetFps = Math.max(10, Math.min(60, Number(next) || targetFps));
      interval = 1000 / targetFps;
    },
    setAuroraFps(next) {
      auroraFps = Math.max(4, Math.min(30, Number(next) || auroraFps));
      auroraInterval = 1000 / auroraFps;
    },
  };
}
