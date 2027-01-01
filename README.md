# 新年快乐

> 写给玉米蛋糕的一封可拆开的信 · 五阶段 · 原生音频 · Canvas 2D · 微信 X5 兼容

- 线上：**https://yumiko-sleep.github.io/shuangxing-letter/**
- 仓库：**https://github.com/yumiko-sleep/shuangxing-letter**
- 正式暗号：`20130807`

## 页面内容

- 浏览器标题与首屏主标题：**新年快乐**。
- 信件抬头：`To：玉米蛋糕🍰`；小作文按原文五个自然段分为五页；落款：`——生姜`。
- 五阶段：门禁 → 音乐与四段记忆 → 小作文信笺 → 烟花 → 2027 祝福与「再拆一次」。
- 音频：`assets/shuangxing.mp3`（4,933,591 字节，约 4.71MB）。

## 微信 X5 修复

- **首屏轻量化**：首屏只显示内联 CSS 的门禁 UI。项目不再包含 three.js、tsParticles、Howler 或 liquid-glass-svg；背景和烟花都用 2D Canvas。低端 X5 不启动背景 Canvas，只保留 CSS 渐变极光。
- **延迟初始化**：非微信环境在首屏空闲后才启动轻量氛围 Canvas；微信环境等到暗号解锁后再启动；X5 低端完全不启动。烟花引擎只在进入阶段 4 后创建。
- **粒子预算**：背景粒子桌面 50 / 手机 23 / X5 14 / 低端 7，全部 ≤60；X5 低端为 0。烟花引擎硬上限 56，实测峰值桌面 28、X5 高端 20、X5 低端 12。所有 Canvas 的 DPR 固定为 1。
- **原生音频**：单个 `<audio id="bg-music" preload="auto" loop playsinline>`，不经过 Howler。暗号校验通过后，在用户手势中同步调用 `play()`，音量 0.7，自动循环；只在用户点暂停时停。重试逻辑为失败后自动重试一次。
- **微信全屏**：微信 / X5 路径不调用 `requestFullscreen()`，改为给 `html` 与 `body` 添加 `is-web-fullscreen`，固定 `#app`、压缩舞台边距并隐藏滚动条；按钮和底部提示都有明确反馈。桌面 Chrome 仍走原生 Fullscreen API，不支持或被拒绝时才进入 CSS 沉浸降级。
- **字体减负**：其他设备使用自托管字体子集；低端 X5 首屏使用系统衬线字体，避免同时下载多份中英文字体。
- **触摸响应**：门禁输入区域增加 `pointerdown`（无 PointerEvent 时回退 `touchstart`）直接聚焦，按钮和输入设置 `touch-action: manipulation`；启动器在第一帧后立即绑定逻辑。

## 文件结构

```text
shuangxing-letter/
├── index.html                  # 五阶段结构、内联 CSS、单 HTMLAudioElement、启动器
├── js/
│   ├── config.js               # 暗号、正文、音频与烟花参数
│   ├── app.js                  # 门禁、阶段、全屏、触摸与启动
│   ├── audio.js                # 原生 HTMLAudioElement 播放/重试/暂停恢复
│   ├── ambient.js              # Canvas 2D 氛围引擎（X5 降级）
│   └── fireworks.js            # Canvas 2D 烟花引擎（无第三方重库）
├── assets/
│   ├── shuangxing.mp3          # BY2《双星》，4.71MB
│   └── README.md
├── css/
│   ├── fonts.css
│   └── style.css               # 由 scripts/build.mjs 内联
├── scripts/
│   ├── build.mjs
│   └── subset-fonts.py
├── vendor/
│   ├── fonts/                  # 字体子集
│   ├── gsap/                   # 唯一保留的运行时第三方库
│   └── licenses/
└── docs/screenshots/
```

## 本地预览与修改

```powershell
cd shuangxing-letter
python -m http.server 4173 --bind 127.0.0.1
# http://127.0.0.1:4173/
```

- 修改文案：编辑 `js/config.js`。暗号在 `CONFIG.gate.passcode`，正文在 `CONFIG.letter.pages`，音乐在 `CONFIG.audio`。
- 替换小作文或新增汉字后：`python scripts/subset-fonts.py`。
- 修改 `css/style.css` 后：`node scripts/build.mjs`，重新内联 CSS 到 `index.html`。
- 替换音频时保持文件名为 `assets/shuangxing.mp3` 即可。

## 本地自动化验收

环境：Chromium 141（Playwright，硬件加速，390×844、2× 设备像素比），微信 X5 UA：

`Mozilla/5.0 (Linux; Android 11; M2004J7AC) ... MicroMessenger/8.0.47.2560 ... TBS/045812`

| 场景 | 结果 |
|---|---|
| X5 低端（4 核 / 4GB 参数） | 门禁触摸输入正常；错误暗号被拒；正确暗号解锁后约 30ms 自动开始播放；暂停/续播正常；原生 `loop` 回到开头；CSS 网页全屏无 `requestFullscreen` 调用；五页正文与落款正确；烟花引擎 Canvas 2D，峰值 12，6.9 秒收敛；0 错误、0 警告 |
| X5 高端（8 核 / 8GB 参数） | 暗号解锁后背景 Canvas 才启动，背景粒子 14；烟花峰值 20，约 6.9 秒收敛；0 错误、0 警告 |
| 桌面 Chromium 1440×900 | 暗号解锁自动播放；原生全屏进入/退出正常；烟花 Canvas 2D 峰值 28；0 错误、0 警告 |
| 首播失败重试 | 注入首次 `play()` 拒绝后自动重试一次，第 2 次成功并继续播放；0 错误、0 警告 |
| X5 低端 20 秒流程性能 | 平均约 58.1fps（58.09 / 58.13 两轮），p50 16.7ms / p95 17.0ms；音乐保持在播 |
| 首屏隔离 | 首屏不请求 Howler / tsParticles / three.js；低端 X5 不请求字体文件；MP3 在解锁前的初始化阶段预加载，不等待点击播放按钮 |

说明：当前工作环境没有可连接的 Android 设备或 Android 模拟器，因此以上为 **X5 UA + 对应硬件参数 + 手机视口的模拟验收**，不是真机微信实测。首屏在本地“1.6Mbps + 4× CPU 降速”的冷启动模拟中受浏览器启动耗时影响，FCP 约在 2.7–3.9 秒之间；真机微信打开后仍需由持有手机的人做最终确认。

## 截图

- [X5 门禁页](docs/screenshots/x5-mobile-gate.png)
- [解锁后自动播放](docs/screenshots/x5-mobile-autoplay.png)
- [CSS 网页全屏](docs/screenshots/x5-mobile-web-fullscreen.png)
- [小作文信笺](docs/screenshots/x5-mobile-letter.png)
- [Canvas 2D 烟花](docs/screenshots/x5-mobile-fireworks.png)
- [落款与祝福](docs/screenshots/x5-mobile-finale.png)
- [桌面 Chrome 原生全屏](docs/screenshots/desktop-native-fullscreen.png)
- [桌面门禁页](docs/screenshots/desktop-gate.png)

## 部署

推送到 `main` 后 GitHub Pages 自动重建。

```powershell
git add -A
git commit -m "Update"
git push
```

## 许可

- 动画：[GSAP 3](https://gsap.com/)（GSAP Standard "No Charge" License），许可文件在 `vendor/licenses/`。
- 字体：Noto Serif SC、Cormorant Garamond（OFL-1.1），许可文件在 `vendor/licenses/`。
- 不使用、不依赖 Howler.js、tsParticles、three.js 或液态玻璃库。
- 音频由站点主人提供，请确保对其拥有相应使用权。
