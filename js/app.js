import '../vendor/liquid-glass-svg/auto.js';
import { CONFIG } from './config.js';
import { initScene } from './scene.js';
import { createMusicPlayer } from './audio.js';
import { createFireworks } from './fireworks.js';

const gsap = window.gsap;
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const stageEls = $$('.stage');
const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

function createEl(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/* ───────────────────────────── 设备性能分级 ───────────────────────────── */

function detectQuality() {
  const reduced = reducedQuery.matches;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const small = window.innerWidth < 700;
  const uaMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const cores = Number(navigator.hardwareConcurrency) || 4;
  const memory = Number(navigator.deviceMemory) || 4;
  const lowPower = reduced || cores <= 2 || memory <= 2 || (uaMobile && cores <= 3);
  const tier = lowPower ? 'low' : uaMobile || coarse || small ? 'mobile' : 'desktop';

  return {
    tier,
    reduced,
    lowPower,
    fpsLimit: tier === 'low' ? 36 : tier === 'mobile' ? 45 : 60,
    detectRetina: tier === 'desktop',
  };
}

const quality = detectQuality();
if (quality.lowPower) document.body.classList.add('is-low-power');

const state = {
  stage: 1,
  unlocked: false,
  transitioning: false,
  gateLocked: false,
  letterPage: 0,
  letterStarted: false,
  letterReady: false,
  letterBusy: false,
  letterTl: null,
};

/* ───────────────────────────── 配置渲染 ───────────────────────────── */

function renderTimeline() {
  const list = $('#timeline');
  if (!list) return;
  list.innerHTML = '';

  CONFIG.memories.forEach((memory) => {
    const [year, ...rest] = String(memory.date).split('.');
    const md = rest.length ? `.${rest.join('.')}` : '';

    const item = createEl('li', 'timeline__item');
    const node = createEl('div', 'timeline__node');
    node.appendChild(createEl('span', '', ''));
    const card = createEl('div', 'timeline__card');
    const ghost = createEl('span', 'timeline__ghost', memory.ghost || '');
    ghost.setAttribute('aria-hidden', 'true');

    const date = createEl('div', 'timeline__date');
    date.appendChild(createEl('span', 'timeline__year', year));
    date.appendChild(createEl('span', 'timeline__md', md));

    const body = createEl('div', 'timeline__body');
    body.appendChild(createEl('p', 'timeline__label', memory.label));
    body.appendChild(createEl('p', 'timeline__en', memory.en));

    card.appendChild(ghost);
    card.appendChild(date);
    card.appendChild(body);
    if (memory.note) card.appendChild(createEl('p', 'timeline__note', memory.note));

    item.appendChild(node);
    item.appendChild(card);
    list.appendChild(item);
  });
}

function renderFinale() {
  const wishes = $('#finale-wishes');
  if (wishes) {
    wishes.innerHTML = '';
    CONFIG.finale.wishes.forEach((wish, index) => {
      const line = createEl('p', index === 0 ? 'finale__wish finale__wish--hero' : 'finale__wish');
      if (index === 0) {
        const matched = String(wish).match(/^(\d{4})(.*)$/);
        if (matched) {
          line.appendChild(createEl('span', 'finale__wish-year', matched[1]));
          line.appendChild(document.createTextNode(matched[2]));
        } else {
          line.textContent = wish;
        }
      } else {
        line.textContent = wish;
      }
      wishes.appendChild(line);
    });
    wishes.setAttribute('aria-label', CONFIG.finale.wishes.join('，'));
  }

  const signature = $('#finale-signature');
  if (signature) signature.textContent = CONFIG.finale.signature;
  const signatureLabel = $('.finale__sign-label');
  if (signatureLabel) signatureLabel.textContent = CONFIG.finale.signatureLabel;
  const seal = $('.finale__seal');
  if (seal) seal.textContent = CONFIG.finale.seal;
  const foot = $('#finale-foot');
  if (foot) foot.textContent = CONFIG.finale.foot;
  const replayLabel = $('#replay .btn__label');
  if (replayLabel) replayLabel.textContent = CONFIG.finale.replayLabel;

  const mark = $('#finale-mark');
  if (mark) {
    mark.textContent = '';
    const parts = String(CONFIG.finale.mark).split('/');
    if (parts.length === 2) {
      mark.appendChild(document.createTextNode(`${parts[0].trim()} `));
      mark.appendChild(createEl('i', '', '/'));
      mark.appendChild(document.createTextNode(` ${parts[1].trim()}`));
    } else {
      mark.textContent = CONFIG.finale.mark;
    }
  }
}

function buildLetterDots() {
  const dots = $('#letter-dots');
  if (!dots) return;
  dots.innerHTML = '';
  CONFIG.letter.pages.forEach(() => dots.appendChild(createEl('span', '', '')));
}

/* ───────────────────────────── HUD ───────────────────────────── */

function updateHUD(stage = state.stage) {
  const current = $('#stage-current');
  if (current) current.textContent = String(stage).padStart(2, '0');

  $$('#hud-steps span').forEach((el) => {
    const step = Number(el.dataset.step);
    el.classList.toggle('is-done', step < stage);
    el.classList.toggle('is-current', step === stage);
  });

  const mini = $('#music-mini');
  if (mini) mini.hidden = !(state.unlocked && stage >= 2);
}

/* ───────────────────────────── 音乐 UI ───────────────────────────── */

function updateMusicUI(info) {
  const card = $('#music-card');
  if (!card) return;
  const playing = info.status === 'playing';

  card.classList.toggle('is-playing', playing);

  const toggle = $('#music-toggle');
  if (toggle) {
    toggle.classList.toggle('is-playing', playing);
    toggle.setAttribute('aria-pressed', String(playing));
    toggle.setAttribute('aria-label', playing ? '暂停 BY2《双星》' : '播放 BY2《双星》');
  }

  const mini = $('#music-mini');
  if (mini) {
    mini.classList.toggle('is-playing', playing);
    mini.setAttribute('aria-pressed', String(playing));
    mini.setAttribute('aria-label', playing ? '暂停 BY2《双星》' : '播放 BY2《双星》');
  }

  const statusEl = $('#music-status');
  if (statusEl) {
    statusEl.textContent = info.message;
    statusEl.classList.toggle('is-missing', info.status === 'missing');
    statusEl.classList.toggle('is-loading', info.status === 'loading');
    statusEl.classList.toggle('is-playing', playing);
  }

  const loopBtn = $('#music-loop');
  if (loopBtn) {
    loopBtn.classList.toggle('is-on', info.loop);
    loopBtn.setAttribute('aria-pressed', String(info.loop));
  }
}

function pulseMissingMusic() {
  const statusEl = $('#music-status');
  if (!statusEl) return;
  gsap.killTweensOf(statusEl);
  if (quality.reduced) {
    gsap.set(statusEl, { opacity: 1, y: 0 });
    return;
  }
  gsap.fromTo(statusEl, { opacity: 0.35, y: 4 }, { opacity: 1, y: 0, duration: 0.55, ease: 'power2.out' });
}

function bindMusic(music) {
  $('#music-toggle')?.addEventListener('click', () => music.toggle());
  $('#music-mini')?.addEventListener('click', () => music.toggle());
  $('#music-loop')?.addEventListener('click', () => music.toggleLoop());
}

/* ───────────────────────────── 阶段 1 · 门禁 ───────────────────────────── */

function updateCodeCells() {
  const input = $('#passcode');
  if (!input) return;
  const digits = input.value.replace(/\D/g, '').slice(0, 8);
  if (input.value !== digits) input.value = digits;
  const focused = document.activeElement === input && !state.gateLocked;
  const activeIndex = Math.min(digits.length, 7);
  $$('.code-cell').forEach((cell, index) => {
    const digit = digits[index] || '';
    if (cell.textContent !== digit) cell.textContent = digit;
    cell.classList.toggle('is-filled', Boolean(digit));
    cell.classList.toggle('is-active', focused && index === activeIndex);
  });
}

function clearGateError() {
  const card = $('#gate-card');
  const feedback = $('#gate-feedback');
  const input = $('#passcode');
  const field = $('#code-field');
  if (card) card.classList.remove('is-error');
  if (input) input.setAttribute('aria-invalid', 'false');
  if (feedback) {
    feedback.textContent = '';
    gsap.set(feedback, { clearProps: 'opacity,transform' });
  }
  if (field) {
    gsap.killTweensOf(field);
    gsap.set(field, { clearProps: 'x,transform' });
  }
}

function showGateError(message) {
  const card = $('#gate-card');
  const feedback = $('#gate-feedback');
  const input = $('#passcode');
  const field = $('#code-field');
  if (!card || !feedback) return;

  feedback.textContent = message;
  card.classList.add('is-error');
  input?.setAttribute('aria-invalid', 'true');

  if (quality.reduced) {
    gsap.set(feedback, { opacity: 1, y: 0 });
    return;
  }
  gsap.killTweensOf(feedback);
  gsap.fromTo(feedback, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' });
  if (field && !quality.reduced) {
    gsap.killTweensOf(field);
    gsap.fromTo(
      field,
      { x: 0 },
      {
        keyframes: [{ x: -6 }, { x: 5 }, { x: -3 }, { x: 2 }, { x: 0 }],
        duration: 0.5,
        ease: 'power2.out',
      }
    );
  }
}

function bindGate() {
  const form = $('#gate-form');
  const input = $('#passcode');
  if (!form || !input) return;

  input.addEventListener('input', () => {
    updateCodeCells();
    if (!state.unlocked) clearGateError();
  });
  input.addEventListener('focus', updateCodeCells);
  input.addEventListener('blur', () => window.setTimeout(updateCodeCells, 0));

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (state.transitioning || state.gateLocked || state.unlocked) return;

    const value = input.value.trim();
    const expected = String(CONFIG.gate.passcode);

    if (!new RegExp(`^\\d{${CONFIG.gate.length}}$`).test(value)) {
      showGateError(CONFIG.gate.messages.incomplete);
      return;
    }
    if (value !== expected) {
      showGateError(CONFIG.gate.messages.wrong);
      return;
    }
    unlockGate();
  });

  updateCodeCells();
}

function unlockGate() {
  if (state.unlocked || state.transitioning) return;

  state.unlocked = true;
  state.gateLocked = true;
  state.transitioning = true;

  const input = $('#passcode');
  const button = $('#gate-submit');
  const card = $('#gate-card');
  const feedback = $('#gate-feedback');

  input?.blur();
  if (input) input.disabled = true;
  if (button) button.disabled = true;
  card?.classList.remove('is-error');
  card?.classList.add('is-unlocked');
  if (feedback) feedback.textContent = CONFIG.gate.messages.welcome;

  if (!quality.reduced) {
    gsap.to('#gate-seal', { scale: 1.14, rotation: 16, duration: 0.7, ease: 'back.out(2)' });
  }

  playUnseal(() => {
    state.transitioning = false;
    state.gateLocked = false;
    goToStage(2);
  });
}

function spawnUnsealParticles() {
  const petalLayer = $('#unseal-petals');
  const dustLayer = $('#unseal-dust');
  if (!petalLayer || !dustLayer) return;
  petalLayer.innerHTML = '';
  dustLayer.innerHTML = '';

  const petalCount = quality.lowPower ? 10 : 18;
  const dustCount = quality.lowPower ? 16 : 36;

  for (let i = 0; i < petalCount; i += 1) {
    const petal = document.createElement('span');
    petal.className = 'petal';
    petalLayer.appendChild(petal);

    const angle = Math.random() * Math.PI * 2;
    const distance = 150 + Math.random() * 270;
    const dx = Math.cos(angle) * distance;
    const dy = Math.sin(angle) * distance * 0.82;
    const rotation = Math.random() * 300 - 150;

    gsap.set(petal, { x: 0, y: 0, scale: 0.2, opacity: 0, rotation });
    gsap
      .timeline({ delay: 0.15 + Math.random() * 0.18, onComplete: () => petal.remove() })
      .to(petal, { opacity: 1, duration: 0.16 }, 0)
      .to(petal, { x: dx, y: dy, scale: 0.7 + Math.random() * 0.8, rotation: rotation + (Math.random() * 160 - 80), duration: 1.25, ease: 'expo.out' }, 0)
      .to(petal, { y: dy + 76, opacity: 0, duration: 0.8, ease: 'power1.in' }, 0.6);
  }

  for (let i = 0; i < dustCount; i += 1) {
    const dust = document.createElement('span');
    dust.className = 'unseal-dust';
    dust.style.setProperty('--s', `${(2 + Math.random() * 3.4).toFixed(1)}px`);
    dustLayer.appendChild(dust);

    const angle = Math.random() * Math.PI * 2;
    const distance = 90 + Math.random() * 320;
    const dx = Math.cos(angle) * distance;
    const dy = Math.sin(angle) * distance * 0.85;

    gsap.set(dust, { x: 0, y: 0, scale: 0.2, opacity: 0 });
    gsap
      .timeline({ delay: 0.12 + Math.random() * 0.2, onComplete: () => dust.remove() })
      .to(dust, { opacity: 1, duration: 0.12 }, 0)
      .to(dust, { x: dx, y: dy, scale: 1, duration: 1 + Math.random() * 0.38, ease: 'expo.out' }, 0)
      .to(dust, { opacity: 0, duration: 0.62, ease: 'power1.in' }, 0.56)
      .to(dust, { y: dy + 46, duration: 1.18, ease: 'power1.in' }, 0.56);
  }
}

function playUnseal(onAdvance) {
  const fx = $('#unseal-fx');
  if (!fx) {
    onAdvance?.();
    return;
  }

  let advanced = false;
  const advance = () => {
    if (advanced) return;
    advanced = true;
    onAdvance?.();
  };

  fx.classList.add('is-active');
  gsap.set(fx, { opacity: 1 });

  if (quality.reduced) {
    window.setTimeout(advance, 120);
    window.setTimeout(() => {
      fx.classList.remove('is-active');
      gsap.set(fx, { clearProps: 'opacity' });
    }, 420);
    return;
  }

  spawnUnsealParticles();

  gsap
    .timeline({
      onComplete: () => {
        fx.classList.remove('is-active');
        gsap.set(fx, { clearProps: 'opacity' });
      },
    })
    // 只动外层容器：不要直接 tween 挂载 liquid-glass 的卡片，
    // 否则库会因 style 变化持续重建折射图，低端/桌面大尺寸下会阻塞主线程。
    .to('.stage__inner--gate', { opacity: 0, y: -24, duration: 0.6, ease: 'power2.in' }, 0.05)
    .fromTo('.unseal-fx__core', { scale: 0.2, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.5, ease: 'power3.out' }, 0.02)
    .to('.unseal-fx__core', { scale: 3.4, opacity: 0, duration: 0.95, ease: 'power2.in' }, 0.55)
    .fromTo('.unseal-fx__flash', { opacity: 0 }, { opacity: 0.95, duration: 0.16, ease: 'power2.in' }, 0.26)
    .to('.unseal-fx__flash', { opacity: 0, duration: 0.7, ease: 'power2.out' }, 0.43)
    .add(advance, 0.98)
    .to(fx, { opacity: 0, duration: 0.8, ease: 'power2.out' }, 1.02)
    .set(fx, { opacity: 1 });
}

function animateGateIn() {
  if (quality.reduced || !gsap) return;
  gsap
    .timeline()
    // 同上：只让 stage 内层整体淡入，不逐帧修改玻璃卡片的 style。
    .fromTo('.stage__inner--gate', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 1, ease: 'power3.out' }, 0)
    .fromTo('#gate-seal', { scale: 0.55, rotation: -24, opacity: 0 }, { scale: 1, rotation: 0, opacity: 1, duration: 0.9, ease: 'back.out(1.8)' }, 0.3)
    .fromTo('.gate__whisper', { opacity: 0 }, { opacity: 1, duration: 0.7, ease: 'power2.out' }, 0.55);
}

function resetGate() {
  const input = $('#passcode');
  const button = $('#gate-submit');
  const card = $('#gate-card');
  const feedback = $('#gate-feedback');
  const intro = $('.gate__intro');
  const seal = $('#gate-seal');
  const whisper = $('.gate__whisper');
  const inner = $('.stage__inner--gate');

  if (input) {
    input.disabled = false;
    input.value = '';
  }
  if (button) button.disabled = false;
  card?.classList.remove('is-error', 'is-unlocked');
  if (feedback) feedback.textContent = '';
  state.gateLocked = false;
  state.unlocked = false;

  gsap.set([inner, intro, card, feedback, seal, whisper].filter(Boolean), {
    clearProps: 'opacity,transform,filter,scale,rotation,x,y',
  });
  updateCodeCells();
}

/* ───────────────────────────── 阶段推进 ───────────────────────────── */

function getStage(target) {
  return document.getElementById(`stage-${target}`);
}

function animateMemoryIn() {
  if (quality.reduced) return;
  const items = $$('#timeline .timeline__item');
  gsap
    .timeline()
    .fromTo('.stage-head--memory', { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.7, ease: 'power3.out' }, 0)
    // 动布局外层而非 #music-card 本身，避免触发玻璃滤镜反复重建
    .fromTo('.memory-layout', { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out' }, 0.1)
    .fromTo(items, { opacity: 0, y: 22 }, { opacity: 1, y: 0, duration: 0.75, stagger: 0.12, ease: 'power3.out' }, 0.25)
    .fromTo('.stage--memory .stage-actions', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power2.out' }, '-=0.2');
}

function animateFireworksIn() {
  if (quality.reduced) return;
  gsap.fromTo('#fireworks-copy', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.9, ease: 'power3.out' });
}

function animateFinaleIn() {
  if (quality.reduced) return;
  const wishes = $$('#finale-wishes .finale__wish');
  gsap
    .timeline()
    .fromTo('.stage--finale .chapter', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power2.out' }, 0)
    .fromTo('.finale__kicker', { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power2.out' }, 0.1)
    .fromTo(wishes, { opacity: 0, y: 28, filter: 'blur(8px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 0.9, stagger: 0.22, ease: 'power3.out' }, 0.2)
    .fromTo('.finale__signature', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.7, ease: 'power2.out' }, '-=0.2')
    .fromTo('.finale__mark', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power2.out' }, '-=0.3')
    .fromTo('.finale__foot', { opacity: 0 }, { opacity: 1, duration: 0.6, ease: 'power2.out' }, '-=0.2')
    .fromTo('.btn--replay', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.7, ease: 'back.out(1.4)' }, '-=0.2');
}

function onStageEnter(stage) {
  if (stage === 1) {
    animateGateIn();
    return;
  }
  if (stage === 2) {
    animateMemoryIn();
    return;
  }
  if (stage === 3) {
    startLetter();
    return;
  }
  if (stage === 4) {
    const tip = $('#fireworks-tip');
    if (tip) tip.textContent = CONFIG.fireworks.tip;
    getStage(4)?.classList.remove('is-lit');
    fireworks.warmup();
    animateFireworksIn();
    return;
  }
  if (stage === 5) {
    animateFinaleIn();
  }
}

function goToStage(target) {
  if (state.transitioning || target === state.stage) return;
  if (target < 1 || target > 5) return;

  const prev = getStage(state.stage);
  const next = getStage(target);
  if (!next) return;

  const commit = () => {
    if (prev) {
      prev.classList.remove('is-active');
      gsap.set(prev, { clearProps: 'opacity,transform,filter' });
    }
    next.classList.add('is-active');
    next.scrollTop = 0;
    state.stage = target;
    updateHUD(target);
    onStageEnter(target);
  };

  if (quality.reduced) {
    commit();
    return;
  }

  state.transitioning = true;
  const tl = gsap.timeline({
    onComplete: () => {
      state.transitioning = false;
    },
  });

  if (prev) {
    tl.to(prev, { opacity: 0, y: -26, filter: 'blur(10px)', duration: 0.46, ease: 'power2.inOut' }, 0);
  }
  tl.add(commit);
  tl.fromTo(next, { opacity: 0, y: 30, filter: 'blur(10px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 0.88, ease: 'power3.out' });
  tl.set(next, { clearProps: 'opacity,transform,filter' });
}

/* ───────────────────────────── 阶段 3 · 信笺 ───────────────────────────── */

function setLetterNextWaiting(waiting) {
  const next = $('#letter-next');
  if (!next) return;
  next.classList.toggle('is-waiting', waiting);
  next.disabled = waiting;
  next.setAttribute('aria-disabled', waiting ? 'true' : 'false');
}

function renderLetterPage(index, { animate = true, fast = false } = {}) {
  const letter = CONFIG.letter;
  const pages = letter.pages || [];
  const page = pages[index];
  if (!page) return;

  if (state.letterTl) {
    state.letterTl.kill();
    state.letterTl = null;
  }

  const linesEl = $('#letter-lines');
  const lines = Array.isArray(page.lines) ? page.lines : [page.lines];
  const salutation = $('#letter-salutation');
  const sign = $('#letter-sign');
  const badge = $('#letter-badge');
  const total = pages.length;
  const isLast = index === total - 1;

  if (linesEl) {
    linesEl.innerHTML = '';
    lines.forEach((line) => linesEl.appendChild(createEl('p', 'letter-line', line)));
  }

  const kicker = $('#letter-page-kicker');
  if (kicker) kicker.textContent = page.kicker || `信笺 · ${String(index + 1).padStart(2, '0')}`;
  const count = $('#letter-page-count');
  if (count) count.textContent = `${String(index + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;

  if (salutation) {
    const showSalutation = index === 0 && Boolean(letter.salutation);
    salutation.hidden = !showSalutation;
    salutation.textContent = showSalutation ? letter.salutation : '';
  }

  if (badge) {
    badge.textContent = letter.placeholderBadge || '';
    badge.hidden = !letter.placeholder;
  }

  if (sign) {
    sign.textContent = letter.signature || '';
    sign.classList.remove('is-shown');
  }

  $$('#letter-dots span').forEach((dot, dotIndex) => {
    dot.classList.toggle('is-active', dotIndex === index);
    dot.classList.toggle('is-done', dotIndex < index);
  });

  const nextLabel = $('#letter-next-label');
  if (nextLabel) nextLabel.textContent = isLast ? letter.lastPageNextLabel : '下一页';

  const prev = $('#letter-prev');
  if (prev) prev.style.visibility = index === 0 ? 'hidden' : 'visible';

  state.letterBusy = true;
  state.letterReady = false;
  setLetterNextWaiting(true);
  if (prev) prev.disabled = true;

  const finish = () => {
    state.letterReady = true;
    state.letterBusy = false;
    setLetterNextWaiting(false);
    if (prev) prev.disabled = false;
    if (isLast && sign) sign.classList.add('is-shown');
  };

  if (quality.reduced || !animate) {
    if (linesEl) gsap.set(linesEl.children, { clearProps: 'opacity,transform,filter' });
    finish();
    return;
  }

  const lineNodes = linesEl ? $$('.letter-line', linesEl) : [];
  state.letterTl = gsap.timeline({ onComplete: finish }).fromTo(
    lineNodes,
    { opacity: 0, y: 22, filter: 'blur(7px)' },
    {
      opacity: 1,
      y: 0,
      filter: 'blur(0px)',
      duration: fast ? 0.5 : 0.95,
      stagger: fast ? 0.14 : 0.34,
      ease: 'power2.out',
    }
  );
}

function startLetter() {
  if (state.letterStarted) return;
  state.letterStarted = true;
  state.letterPage = 0;
  renderLetterPage(0, { animate: true });
}

function goLetterPage(index, { fast = false } = {}) {
  const total = CONFIG.letter.pages.length;
  if (index < 0 || index >= total) return;
  if (state.transitioning || state.letterBusy || !state.letterReady) return;

  state.letterBusy = true;
  state.letterReady = false;
  setLetterNextWaiting(true);
  const prev = $('#letter-prev');
  if (prev) prev.disabled = true;

  if (quality.reduced) {
    state.letterPage = index;
    renderLetterPage(index, { animate: false });
    return;
  }

  const paper = $('#letter-paper');
  gsap
    .timeline()
    .to(paper, { opacity: 0, y: -14, rotationY: -7, filter: 'blur(7px)', duration: 0.42, ease: 'power2.in' })
    .add(() => {
      state.letterPage = index;
      renderLetterPage(index, { animate: true, fast });
    })
    .fromTo(
      paper,
      { opacity: 0, y: 16, rotationY: 7, filter: 'blur(7px)' },
      { opacity: 1, y: 0, rotationY: 0, filter: 'blur(0px)', duration: fast ? 0.65 : 0.85, ease: 'power3.out' }
    );
}

function resetLetter() {
  if (state.letterTl) {
    state.letterTl.kill();
    state.letterTl = null;
  }
  state.letterStarted = false;
  state.letterPage = 0;
  state.letterReady = false;
  state.letterBusy = false;

  const lines = $('#letter-lines');
  if (lines) lines.innerHTML = '';
  const sign = $('#letter-sign');
  sign?.classList.remove('is-shown');
  const paper = $('#letter-paper');
  if (paper) gsap.set(paper, { clearProps: 'opacity,transform,filter,rotationY,y' });
  const prev = $('#letter-prev');
  if (prev) {
    prev.disabled = false;
    prev.style.visibility = 'hidden';
  }
  setLetterNextWaiting(false);
}

function bindLetter() {
  $('#letter-prev')?.addEventListener('click', () => goLetterPage(state.letterPage - 1, { fast: true }));
  $('#letter-next')?.addEventListener('click', () => {
    if (state.transitioning || state.letterBusy) return;
    const total = CONFIG.letter.pages.length;
    if (state.letterPage >= total - 1) {
      if (!state.letterReady) return;
      goToStage(4);
      return;
    }
    goLetterPage(state.letterPage + 1);
  });
}

/* ───────────────────────────── 阶段 4 · 烟花 ───────────────────────────── */

function triggerFireworksAt(clientX, clientY) {
  if (state.stage !== 4 || state.transitioning) return;
  const orb = $('#fireworks-trigger');
  if (orb && !quality.reduced) {
    gsap.killTweensOf(orb);
    gsap.fromTo(orb, { scale: 1 }, { scale: 0.935, duration: 0.13, yoyo: true, repeat: 1, ease: 'power2.out', clearProps: 'scale' });
  }
  fireworks
    .trigger({ clientX, clientY })
    .then(() => {
      const tip = $('#fireworks-tip');
      if (tip) tip.textContent = CONFIG.fireworks.tipAfter;
    })
    .catch(() => {
      const tip = $('#fireworks-tip');
      if (tip) tip.textContent = '星光暂时没有点亮，请再轻触一次';
    });
}

function bindFireworks() {
  const stageInner = $('#fireworks-stage');
  stageInner?.addEventListener('click', (event) => {
    if (event.target.closest('#fireworks-skip')) return;
    if (state.stage !== 4 || state.transitioning) return;

    let x = event.clientX;
    let y = event.clientY;
    if (event.detail === 0 || (x === 0 && y === 0)) {
      const orb = $('#fireworks-trigger');
      const rect = orb?.getBoundingClientRect();
      if (rect) {
        x = rect.left + rect.width / 2;
        y = rect.top + rect.height / 2;
      }
    }
    triggerFireworksAt(x, y);
  });

  $('#fireworks-skip')?.addEventListener('click', (event) => {
    event.stopPropagation();
    if (state.transitioning) return;
    goToStage(5);
  });
}

/* ───────────────────────────── 重播 ───────────────────────────── */

function replay() {
  if (state.transitioning) return;
  music.reset();
  fireworks.reset();
  resetLetter();
  resetGate();
  state.unlocked = false;
  state.transitioning = false;
  goToStage(1);
}

/* ───────────────────────────── 启动 ───────────────────────────── */

initScene({ isLowPower: quality.lowPower, reducedMotion: quality.reduced });
renderTimeline();
renderFinale();
buildLetterDots();

const music = createMusicPlayer(CONFIG.audio, {
  onChange: updateMusicUI,
  onMissing: pulseMissingMusic,
});

const fireworks = createFireworks({
  config: CONFIG.fireworks,
  quality,
  handlers: {
    onError: () => {
      const tip = $('#fireworks-tip');
      if (tip) tip.textContent = '星光暂时没有点亮，请再轻触一次';
    },
  },
});

bindMusic(music);
bindGate();
bindLetter();
bindFireworks();
$('#to-letter')?.addEventListener('click', () => goToStage(3));
$('#replay')?.addEventListener('click', replay);

updateHUD(1);
updateCodeCells();
animateGateIn();

// 调试/扩展钩子：打开控制台可查看当前状态；不影响正常流程
window.__LETTER_350__ = {
  config: CONFIG,
  get state() {
    return { ...state };
  },
  music,
  fireworks,
  goToStage,
};
