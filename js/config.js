/**
 * ═══════════════════════════════════════════════════════════════════════════
 *  ⚠️  发布前必须修改 · MUST CHANGE BEFORE PUBLISHING
 *  ───────────────────────────────────────────────────────────────────────────
 *  【临时预览暗号】20130807（仅用于预览，不是最终暗号）
 *  【发布前必须改为】玉米蛋糕的生日，YYYYMMDD 八位数字
 *  示例：如果玉米蛋糕的生日是 2000 年 1 月 1 日 → "20000101"
 *
 *  修改位置：本文件下方 CONFIG.gate.passcode
 *  同时请检查 README.md 顶部提示与 index.html 顶部注释。
 *  ═══════════════════════════════════════════════════════════════════════════
 */

export const CONFIG = {
  meta: {
    title: '第三百五十封信 · 给玉糕',
    author: '生姜',
    year: '2027',
    themeColor: '#140812',
  },

  /* ─────────────────────────── 阶段 1 · 门禁 ─────────────────────────── */
  gate: {
    /**
     * ⚠️ 临时预览暗号 = "20130807"
     * ⚠️ 发布前必须改为：玉米蛋糕的生日，YYYYMMDD 八位数字（例如 "20000101"）
     */
    passcode: '20130807',
    length: 8,
    hint: '提示 · 一个被好好记住的日子，八位数字',
    messages: {
      incomplete: '还差一点 · 请输入完整的八位数字',
      wrong: '暗号未对上 · 再想想看',
      welcome: '暗号已对上 · 正在为你拆开这封信',
    },
  },

  /* ───────────────────── 阶段 2 · 音乐入口 + 记忆 ───────────────────── */
  audio: {
    /** 后续把音频放到 assets/shuangxing.mp3 即可，无需修改代码 */
    src: 'assets/shuangxing.mp3',
    title: '双星',
    artist: 'BY2',
    /** 文件不存在时页面显示的原样文案 */
    missingMessage: '音乐待放入：assets/shuangxing.mp3',
    fadeInMs: 1600,
    fadeOutMs: 700,
    volume: 0.82,
    loop: true,
  },

  memories: [
    {
      date: '2026.01.16',
      label: '第一次认识',
      en: 'THE FIRST HELLO',
      note: '故事从这一天起笔。',
      ghost: '01',
    },
    {
      date: '2026.08.04',
      label: '认识第200天',
      en: 'DAY 200',
      note: '两百个日夜，慢慢变成习惯。',
      ghost: '200',
    },
    {
      date: '2026.11.12',
      label: '认识第300天',
      en: 'DAY 300',
      note: '离新年很近，离你也很近。',
      ghost: '300',
    },
    {
      date: '2027.01.01',
      label: '认识第350天',
      en: 'DAY 350',
      note: '第三百五十天，把信交给你。',
      ghost: '350',
    },
  ],

  /* ─────────────────────────── 阶段 3 · 信笺 ─────────────────────────── */
  letter: {
    /**
     * TODO（生姜）：正文提供后，替换下方 pages；把 placeholder 改为 false。
     * 每页一个对象，lines 里的每一项会被单独、逐段/逐行淡入。
     * 建议每页 2–4 段，保证手机竖屏一屏可读。
     */
    placeholder: true,
    eyebrow: 'CHAPTER 03 · 见字如面',
    title: '写给你的小作文',
    subtitle: '小作文 · 正在等生姜落笔',
    salutation: '致 同样爱着 BY2 的你：',
    pages: [
      {
        kicker: '信笺 · 壹',
        lines: [
          '展信佳。',
          '这是一封还在途中的小作文。',
          '生姜正在把想说的话，一句一句放进字里行间。',
        ],
      },
      {
        kicker: '信笺 · 贰',
        lines: [
          '这里会写下第一次认识的那一天。',
          '也会写下第 200 天、第 300 天，',
          '以及第 350 天里，想对你说的话。',
        ],
      },
      {
        kicker: '信笺 · 叁',
        lines: [
          '正文尚未抵达，但位置已为你留好。',
          '等信写成的那个晚上，',
          '这些留白会被真正的字句一寸一寸填满。',
        ],
      },
      {
        kicker: '信笺 · 肆',
        lines: [
          '在那之前，请先收下这一小段占位。',
          '像拆信前屏住的呼吸，',
          '也像见到你之前，悄悄数过的心跳。',
        ],
      },
      {
        kicker: '信笺 · 伍',
        lines: [
          '信末未至，星先亮起。',
          '翻过这一页，去看看为你准备的星光。',
        ],
      },
    ],
    placeholderBadge: '正文占位 · 待生姜补全',
    signature: '—— 生姜',
    lastPageNextLabel: '收下这封信',
  },

  /* ─────────────────────────── 阶段 4 · 彩蛋 ─────────────────────────── */
  fireworks: {
    /** 每次点击后的星光停留时长（毫秒），5–8 秒内自动收敛 */
    durationMs: 6800,
    /** 发射器寿命（秒）：桌面/手机/低端；减少火箭与分裂粒子数，保住 60fps */
    emitterDuration: { desktop: 0.8, mobile: 0.7, low: 0.6 },
    /** 相邻两发火箭的间隔（秒） */
    emitterDelay: { desktop: 0.5, mobile: 0.55, low: 0.6 },
    /** 同时保留的点击层级上限，手机更低 */
    maxLayers: { desktop: 2, mobile: 2, low: 1 },
    notesPerClick: { desktop: 5, mobile: 3, low: 2 },
    sparksPerClick: { desktop: 12, mobile: 8, low: 4 },
    palette: ['#ffb3d3', '#ffd7e6', '#f6c97a', '#e3c4ff'],
    tip: '轻触星幕任意处 · 可连续点亮',
    tipAfter: '星光会在大约 7 秒后落定 · 再点一次也可以',
  },

  /* ─────────────────────── 阶段 5 · 落款与祝福 ─────────────────────── */
  finale: {
    eyebrow: 'CHAPTER 05 · 落款 · 新年',
    wishes: ['2027新年快乐', '快乐健康', '和BY2见面'],
    signatureLabel: '落款',
    signature: '生姜',
    seal: '姜',
    mark: 'BY2 / 350 DAYS',
    foot: '2026.01.16 — 2027.01.01',
    replayLabel: '再拆一次',
  },
};

export default CONFIG;
