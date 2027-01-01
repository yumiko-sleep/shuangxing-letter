/**
 * 音乐入口 · 基于 Howler.js 2.2.4
 * - 初始只显示占位，不主动请求不存在的音频
 * - 点击后才尝试加载 assets/shuangxing.mp3
 * - 文件缺失：onloaderror → 优雅回到占位文案，不抛异常
 * - 文件存在：html5 流式加载、淡入淡出、循环 / 重播
 */
export function createMusicPlayer(config, handlers = {}) {
  let howlerPromise = null;
  const ensureHowler = () => {
    if (typeof window !== 'undefined' && typeof window.Howl === 'function') return Promise.resolve(true);
    if (!howlerPromise) {
      howlerPromise = new Promise((resolve) => {
        const script = document.createElement('script');
        script.src = '../vendor/howler/howler.min.js';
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

  let sound = null;
  let pendingPlay = false;
  let fadeTimer = null;
  let loadedOnce = false;
  let ended = false;

  const state = {
    status: 'missing', // missing | loading | playing | paused
    loop: Boolean(config.loop),
    message: config.missingMessage,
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
    try {
      const id = sound.play();
      if (id === null) {
        ended = true;
        state.ended = true;
        setStatus('paused', '播放未开始 · 再点一次试试');
        return;
      }
      sound.volume(0);
      sound.fade(0, volume, fadeInMs);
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
    setStatus('missing', config.missingMessage);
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
