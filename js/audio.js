/**
 * 音乐入口 · 基于 Howler.js 2.2.4
 * - 初始只显示待播放状态，不请求 Howler、也不请求音频
 * - 首次点击后才加载 Howler 与 assets/shuangxing.mp3
 * - html5 模式流式播放，不占首屏关键路径
 * - 文件缺失：onloaderror → 优雅回到降级文案，不抛异常
 * - 文件存在：html5 流式加载、淡入淡出、循环 / 重播
 */
export function createMusicPlayer(config, handlers = {}) {
  let howlerPromise = null;
  const ensureHowler = () => {
    if (typeof window !== 'undefined' && typeof window.Howl === 'function') return Promise.resolve(true);
    if (!howlerPromise) {
      howlerPromise = new Promise((resolve) => {
        const script = document.createElement('script');
        script.src = './vendor/howler/howler.min.js';
        script.async = true;
        script.onload = () => {
          if (typeof window.Howl !== 'function') howlerPromise = null;
          resolve(typeof window.Howl === 'function');
        };
        script.onerror = () => {
          howlerPromise = null;
          resolve(false);
        };
        document.head.appendChild(script);
      });
    }
    return howlerPromise;
  };

  const fadeInMs = config.fadeInMs ?? 1600;
  const fadeOutMs = config.fadeOutMs ?? 700;
  const volume = config.volume ?? 0.82;
  const idleMessage = config.idleMessage ?? `点击播放 · ${config.artist}《${config.title}》`;

  let sound = null;
  let soundId = null;
  let pendingPlay = false;
  let fadeTimer = null;
  let loadedOnce = false;
  let ended = false;

  const state = {
    status: 'idle', // idle | loading | playing | paused | missing
    loop: Boolean(config.loop),
    message: idleMessage,
    ended: false,
  };

  function emit() {
    handlers.onChange?.({ ...state, playing: state.status === 'playing' });
  }

  function setStatus(status, message) {
    state.status = status;
    if (message !== undefined) state.message = message;
    emit();
  }

  function cleanupSound() {
    if (sound) {
      const old = sound;
      sound = null;
      soundId = null;
      try {
        old.unload();
      } catch {
        /* 忽略卸载异常：降级路径不应打断页面 */
      }
    }
  }

  function markMissing(wasAttempt = false) {
    cleanupSound();
    pendingPlay = false;
    ended = false;
    loadedOnce = false;
    state.ended = false;
    setStatus('missing', config.missingMessage);
    if (wasAttempt) handlers.onMissing?.();
  }

  function startPlayback() {
    if (!sound) return;
    if (state.loop !== undefined) sound.loop(state.loop);
    if (ended) {
      try {
        sound.seek(0);
      } catch {
        /* noop */
      }
      ended = false;
      state.ended = false;
    }
    clearTimeout(fadeTimer);
    fadeTimer = null;
    try {
      // 在 play() 之前归零：Howler 开始播放时 _playLock 为 true，
      // 此时调用 volume()/fade() 会被塞进不会执行的队列，首次播放就会静音。
      if (sound.state() === 'loaded') sound.volume(0);
      const id = sound.play(soundId ?? undefined);
      if (id === null) {
        ended = true;
        state.ended = true;
        setStatus('paused', '播放未开始 · 再点一次试试');
        return;
      }
      soundId = id;
      setStatus('playing', `正在播放 · ${config.artist}《${config.title}》`);
    } catch {
      setStatus('paused', '播放未开始 · 再点一次试试');
    }
  }

  function loadAndPlay() {
    if (typeof window.Howl !== 'function') {
      markMissing(true);
      return;
    }
    if (sound && sound.state() === 'loaded') {
      startPlayback();
      return;
    }
    if (sound && sound.state() === 'loading') {
      pendingPlay = true;
      return;
    }

    cleanupSound();
    pendingPlay = true;
    ended = false;
    state.ended = false;
    setStatus('loading', `正在放下 ${config.artist}《${config.title}》…`);

    let self = null;
    try {
      self = new window.Howl({
        src: [config.src],
        html5: true,
        format: ['mp3'],
        loop: state.loop,
        volume: 0,
        preload: true,
        onload() {
          if (sound !== self) return;
          loadedOnce = true;
          if (pendingPlay) {
            pendingPlay = false;
            startPlayback();
          } else {
            setStatus('paused', '已就绪 · 点击播放');
          }
        },
        onloaderror() {
          if (sound !== self) return;
          markMissing(true);
        },
        onplay() {
          if (sound !== self) return;
          if (state.status !== 'playing') return;
          // onplay 在 play() 的 Promise 结束后才触发，此时 _playLock 已释放，
          // 在这里实际启动 Howler 淡入。
          try {
            self.volume(0);
            self.fade(0, volume, fadeInMs);
          } catch {
            /* noop */
          }
          setStatus('playing', `正在播放 · ${config.artist}《${config.title}》`);
        },
        onpause() {
          if (sound !== self) return;
          if (state.status === 'missing') return;
          setStatus('paused', ended ? '播放结束 · 点击重播' : '已暂停 · 点击继续播放');
        },
        onplayerror() {
          if (sound !== self) return;
          setStatus('paused', '播放未开始 · 再点一次试试');
        },
        onend() {
          if (sound !== self) return;
          if (!state.loop) {
            ended = true;
            state.ended = true;
            setStatus('paused', '播放结束 · 点击重播');
          }
        },
      });
      sound = self;
    } catch {
      markMissing(true);
    }
  }

  async function toggle() {
    if (state.status === 'loading') return;
    if (state.status === 'playing') {
      if (!sound) {
        setStatus('paused', '已暂停 · 点击继续播放');
        return;
      }
      clearTimeout(fadeTimer);
      try {
        const current = sound.volume();
        sound.fade(current, 0, fadeOutMs);
      } catch {
        /* noop */
      }
      setStatus('paused', '已暂停 · 点击继续播放');
      fadeTimer = setTimeout(() => {
        if (!sound) return;
        try {
          if (sound.playing()) sound.pause();
        } catch {
          /* noop */
        }
      }, fadeOutMs + 40);
      return;
    }
    if (state.status === 'paused' && sound && sound.state() === 'loaded') {
      // 淡出尚未结束时再次点击：取消暂停定时器，把音量淡回来，不重启音轨。
      if (sound.playing()) {
        clearTimeout(fadeTimer);
        fadeTimer = null;
        try {
          const current = sound.volume();
          sound.fade(current, volume, fadeInMs);
        } catch {
          /* noop */
        }
        setStatus('playing', `正在播放 · ${config.artist}《${config.title}》`);
        return;
      }
      startPlayback();
      return;
    }
    // 首次点击音乐按钮时才加载 Howler（约 36KB），不占首屏关键路径
    setStatus('loading', `正在放下 ${config.artist}《${config.title}》…`);
    const ready = await ensureHowler();
    if (!ready) {
      markMissing(true);
      return;
    }
    loadAndPlay();
  }

  function toggleLoop() {
    state.loop = !state.loop;
    if (sound) {
      try {
        sound.loop(state.loop);
      } catch {
        /* noop */
      }
    }
    emit();
  }

  function reset() {
    clearTimeout(fadeTimer);
    pendingPlay = false;
    ended = false;
    state.ended = false;
    if (sound && sound.state() === 'loaded') {
      try {
        sound.stop();
        sound.volume(0);
      } catch {
        /* noop */
      }
      setStatus('paused', '已暂停 · 点击继续播放');
      return;
    }
    cleanupSound();
    loadedOnce = false;
    setStatus('idle', idleMessage);
  }

  function getState() {
    return {
      ...state,
      playing: state.status === 'playing',
      loadedOnce,
      hasHowler: typeof window !== 'undefined' && typeof window.Howl === 'function',
    };
  }

  emit();

  return {
    toggle,
    toggleLoop,
    reset,
    getState,
    /** 音频没有文件时，每次重试都保持静默降级 */
    get isMissing() {
      return state.status === 'missing';
    },
  };
}
