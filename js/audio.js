/**
 * 《双星》播放器 · 原生 HTMLAudioElement
 * - 单个 <audio id="bg-music">，preload=auto、loop、volume=0.7
 * - 暗号校验通过的用户手势内直接 play()，不等待按钮点击，也不加载 Howler
 * - 手动暂停才停；切换舞台 / 再拆一次都不暂停
 * - 播放失败自动重试一次，仍失败才显示错误并允许手动重试
 */
export function createMusicPlayer(config, handlers = {}) {
  let audio = document.getElementById('bg-music');
  if (!audio) {
    audio = document.createElement('audio');
    audio.id = 'bg-music';
    audio.hidden = true;
    audio.preload = 'auto';
    audio.loop = true;
    audio.playsInline = true;
    audio.src = config.src;
    document.body.appendChild(audio);
  }

  const volume = Math.min(1, Math.max(0, Number(config.volume) || 0.7));
  const retryLimit = 1;
  const retryDelay = Number(config.retryDelayMs) || 380;
  const idleMessage = config.idleMessage || `解锁后自动播放 · ${config.artist}《${config.title}》`;
  const loadingMessage = config.loadingMessage || `正在准备 ${config.artist}《${config.title}》…`;
  const retryMessage = config.retryMessage || '正在重试播放…';
  const playingMessage = config.playingMessage || `正在播放 · ${config.artist}《${config.title}》`;
  const pausedMessage = config.pausedMessage || '已暂停 · 点击继续播放';
  const errorMessage = config.errorMessage || '音乐暂时没播放 · 点击重试';

  let retryCount = 0;
  let retryTimer = null;
  let manualPaused = false;
  let started = false;
  let failureReported = false;

  const state = {
    status: 'idle', // idle | loading | playing | paused | missing
    message: idleMessage,
    loop: true,
    manualPaused: false,
    retryCount: 0,
    ended: false,
  };

  function finite(value) {
    return Number.isFinite(value) ? Number(value.toFixed(3)) : 0;
  }

  function emit() {
    handlers.onChange?.({
      ...state,
      playing: state.status === 'playing',
      manualPaused,
      retryCount,
      duration: finite(audio.duration),
      currentTime: finite(audio.currentTime),
      readyState: audio.readyState,
    });
  }

  function setStatus(status, message) {
    state.status = status;
    if (message !== undefined) state.message = message;
    emit();
  }

  function clearRetryTimer() {
    if (retryTimer) {
      window.clearTimeout(retryTimer);
      retryTimer = null;
    }
  }

  function handleFailure() {
    if (retryTimer) return;
    if (retryCount < retryLimit) {
      retryCount += 1;
      state.retryCount = retryCount;
      setStatus('loading', retryMessage);
      retryTimer = window.setTimeout(() => {
        retryTimer = null;
        // 只有媒体元素自身报错时才重新 load；普通自动播放受限不重置进度。
        if (audio.error) {
          try {
            audio.load();
          } catch {
            /* noop */
          }
        }
        startAttempt();
      }, retryDelay);
      return;
    }

    if (failureReported) return;
    failureReported = true;
    state.status = 'paused';
    state.ended = audio.ended;
    setStatus('paused', errorMessage);
    handlers.onError?.({ message: errorMessage, retryCount });
  }

  function attachPlayPromise(playResult) {
    if (!playResult || typeof playResult.then !== 'function') return;
    playResult.then(
      () => {
        // 'playing' 事件负责更新 UI；这里只处理浏览器提前消音的极端情况。
        if (state.status === 'loading') setStatus('playing', playingMessage);
      },
      () => {
        handleFailure();
      }
    );
  }

  function startAttempt() {
    clearRetryTimer();
    audio.loop = true;
    audio.volume = volume;
    failureReported = false;
    if (audio.ended || (audio.currentTime >= audio.duration && Number.isFinite(audio.duration))) {
      try {
        audio.currentTime = 0;
      } catch {
        /* noop */
      }
    }
    setStatus('loading', retryCount > 0 ? retryMessage : loadingMessage);
    let result;
    try {
      result = audio.play();
    } catch {
      handleFailure();
      return;
    }
    attachPlayPromise(result);
  }

  /**
   * 暗号解锁 / 再拆一次时调用。
   * 用户手动暂停后保持暂停；其余情况确保音乐在播，切阶段不会停。
   */
  function autoPlay() {
    started = true;
    if (manualPaused) {
      emit();
      return;
    }
    if (!audio.paused && !audio.ended) {
      if (state.status !== 'playing' && state.status !== 'loading') {
        setStatus('playing', playingMessage);
      }
      return;
    }
    retryCount = 0;
    state.retryCount = 0;
    failureReported = false;
    clearRetryTimer();
    startAttempt();
  }

  function toggle() {
    if (!audio.paused && !audio.ended) {
      manualPaused = true;
      state.manualPaused = true;
      clearRetryTimer();
      audio.pause();
      setStatus('paused', pausedMessage);
      return;
    }

    manualPaused = false;
    state.manualPaused = false;
    started = true;
    retryCount = 0;
    state.retryCount = 0;
    failureReported = false;
    clearRetryTimer();
    startAttempt();
  }

  function reset() {
    clearRetryTimer();
    manualPaused = false;
    state.manualPaused = false;
    started = false;
    failureReported = false;
    retryCount = 0;
    state.retryCount = 0;
    try {
      audio.pause();
      audio.currentTime = 0;
    } catch {
      /* noop */
    }
    setStatus('idle', idleMessage);
  }

  function getState() {
    return {
      ...state,
      status: state.status,
      playing: !audio.paused && !audio.ended && state.status === 'playing',
      loop: true,
      manualPaused,
      started,
      retryCount,
      duration: finite(audio.duration),
      currentTime: finite(audio.currentTime),
      readyState: audio.readyState,
      errorCode: audio.error?.code ?? null,
      source: audio.currentSrc || audio.src,
      mode: 'html-audio',
    };
  }

  audio.preload = 'auto';
  audio.loop = true;
  audio.volume = volume;
  audio.playsInline = true;
  audio.setAttribute('playsinline', '');
  audio.setAttribute('webkit-playsinline', '');
  if (!audio.getAttribute('src') && config.src) audio.src = config.src;

  audio.addEventListener('loadedmetadata', () => {
    if (state.status === 'idle') emit();
  });
  audio.addEventListener('playing', () => {
    state.ended = false;
    if (!manualPaused) setStatus('playing', playingMessage);
  });
  audio.addEventListener('waiting', () => {
    if (!audio.paused && !manualPaused) setStatus('loading', loadingMessage);
  });
  audio.addEventListener('stalled', () => {
    if (!audio.paused && !manualPaused) setStatus('loading', loadingMessage);
  });
  audio.addEventListener('pause', () => {
    if (audio.ended) return;
    setStatus('paused', manualPaused ? pausedMessage : '已暂停 · 点击继续播放');
  });
  audio.addEventListener('ended', () => {
    state.ended = true;
    if (!manualPaused) {
      // loop 正常时不会走到这里；万一浏览器忽略了 loop，从 0 秒接上。
      try {
        audio.currentTime = 0;
      } catch {
        /* noop */
      }
      startAttempt();
    } else {
      setStatus('paused', pausedMessage);
    }
  });
  audio.addEventListener('error', () => {
    if (started && !manualPaused) handleFailure();
  });

  emit();

  return {
    autoPlay,
    toggle,
    reset,
    getState,
    get isMissing() {
      return Boolean(audio.error);
    },
  };
}
