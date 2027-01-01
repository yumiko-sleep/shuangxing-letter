# 第三百五十封信 · 给玉糕

> 写给玉糕 / BY2 / 350 天的一封可拆封信。粉晶液态玻璃 + 晨雾极光，五阶段沉浸式体验，纯静态、可部署 GitHub Pages。

> [!WARNING]
> ## 当前内容状态
>
> 1. **暗号已确定**：正式门禁暗号是 `20130807`，已写入 [js/config.js](js/config.js) → `CONFIG.gate.passcode`，无需再替换。
> 2. **音乐已放入**：[`assets/shuangxing.mp3`](assets/shuangxing.mp3) 已就位（4.71MB）。首次点击播放时才加载 Howler 与整首 MP3，不占首屏关键路径；文件缺失或加载失败时仍会自动降级。
> 3. **信笺正文已完成**：完整小作文按原文分为 5 页，抬头为 `To：玉米蛋糕🍰`，末尾落款为 `——生姜`。
> 4. 替换/新增文案后运行 `python scripts/subset-fonts.py`，让中文字体子集覆盖新字；修改 CSS 后运行 `node scripts/build.mjs` 重新内联 CSS。

线上预览：**https://yumiko-sleep.github.io/shuangxing-letter/**  
GitHub 仓库：**https://github.com/yumiko-sleep/shuangxing-letter**

> 说明：线上页面使用正式暗号 `20130807`（旧暗号 `19920323` 已失效并被拒绝）。页面保留 `noindex,nofollow` 与 [`robots.txt`](robots.txt)，避免被搜索引擎收录。

---

## 1. 本次专项返工：性能诊断与整改

### 1.1 诊断结论

1. **旧版为了保帧率把氛围层做成了静态**：没有动画的大面积 CSS 渐变 + 静止气泡，所以看起来像“死紫星空”。
2. **旧版的大面积动画/滤镜很贵**：在无 GPU 的 Edge 无头测试中，动画化的巨大 blur/渐变层会让页面跌到 **2–5fps**；实测把 `liquid-glass-svg` 的真实 SVG 折射叠在持续动态背景上时，桌面仅约 **4fps**。
3. **旧版首屏过重**：Noto Serif SC 两个完整字重约 **2.95MB**；GSAP/Howler/tsParticles 全部同步加载，其中 tsParticles 约 131KB；CSS 外链阻塞；字体未做子集。
4. **移动端瓶颈**：高 DPR、过多 `backdrop-filter`、SVG 折射、过多粒子和全站同步 JS 一起叠加。

### 1.2 整改内容

- **持续氛围引擎重写**：新增 [js/ambient.js](js/ambient.js)，用一块低分辨率 Canvas 绘制**流动极光/星云、玻璃气泡、星尘、花瓣、音符**；所有粒子使用离屏预渲染精灵（`drawImage`），由 GSAP ticker **统一驱动**，不新增独立 rAF；页面隐藏时移除 ticker 暂停。
- **分层调度**：极光层极慢（桌面 8fps / 手机 6fps），粒子层桌面/手机 16fps、低端 14fps；UI、文字逐段显现、转场仍由 GSAP 以 60fps 驱动。阶段转场与烟花期间自动把粒子层降到 12fps、极光降到 5fps（低端更低）。
- **首屏**：`css/fonts.css` + `css/style.css` 全部内联进 `index.html`；Noto Serif SC 由完整 2.95MB 裁成约 **209KB** 子集；`font-display: swap`；GSAP `defer`；应用启动推迟到首帧之后（`requestIdleCallback`）；环境氛围 Canvas 初始化在首屏后空闲时进行。
- **按需加载**：Howler 首次点击音乐才加载；tsParticles + Fireworks Preset 在首屏后约 1.2s 空闲预热、不阻塞门禁；真实 SVG 折射库按需加载（见下方说明，默认关闭）。
- **移动/低端降级**：手机档强制 `useSvgGlass = false`，所有玻璃卡片 `backdrop-filter: none`；时间轴卡去掉 backdrop；DPR 不参与粒子渲染，Canvas 内部按分辨率封顶；低端档进一步减少粒子、隐藏非必要氛围。
- **液态玻璃生命感**：由于真实 SVG 折射 + 动态背景实测仅约 4fps，线上改为**无滤镜玻璃**：多层渐变、边缘高光倒角、细噪点、玻璃高光 `glass-sheen` 扫过、流动背景透出、Canvas 气泡漂浮 + 鼠标视差。Phase 1 的液态玻璃不再是静止摆件。
- **转场与文字**：拆封保留光爆闪白、花瓣与星尘扩散（轻量 DOM + GSAP；去掉 980px SVG 路径重绘）；阶段切换用 GSAP 柔和透明度交叉淡入；信笺逐行 `opacity/transform` 显现；信纸翻页保留 3D `rotationY`。整屏位移/缩放已移除，优先保证 58fps 目标。
- **全屏/沉浸模式**：HUD 新增显眼的「沉浸」按钮；支持 Fullscreen API、快捷键 `F`、双击左上角印记。Fullscreen API 不可用或被拒绝时自动切换 CSS 沉浸模式（`body.is-immersive`），压缩 HUD/舞台边距并隐藏滚动条；再点按钮、再按 `F` 或 `Esc`（降级模式）退出并恢复。

### 1.3 实测性能（干净 Chromium 141，硬件加速 AMD Radeon HD 6800）

以下为此前专项返工的性能基线（当时未放入音频）；加入音频后的手机复测数据另见下方。

| 场景 | 时长 | 操作 | 平均帧率 | p50 / p95 | 长帧数量 |
|---|---|---:|---|---:|---:|
| 桌面 1440×900 | 30s | 连续鼠标视差 + 门禁 → 阶段2 → 阶段3 → 阶段4 烟花三连击 → 阶段5 → 重播 | **58.02 fps** | 16.7 / 16.8 ms | 10 帧 >34ms |
| 桌面 1920×1080 | 30s | 同上 | **57.98 fps** | 16.7 / 16.8 ms | 11 帧 >34ms |
| 手机 390×844（设备模拟） | 20s | 同上流程 | **57.65 fps** | 16.7 / 16.8 ms | 10 帧 >34ms |

- 桌面空闲/持续动态背景阶段约 **59–60fps**；以上为包含入场、转场与烟花的“整段操作”平均值；多轮 30 秒测试在 **57.7–58.3fps** 区间浮动（约 58fps），本机为较老的 i5-3570K + AMD HD 6800 平台，现代 GPU 上余量更大。
- 首屏传输（手机 4G 限速 1.6Mbps + 4× CPU 降速模拟）：约 **432KB**，FCP/LCP 约 **2.19s**（无扩展干净环境）；首屏加载资源数约 11–12 个，Howler 与 tsParticles 压缩包不阻塞首次绘制。
- 首屏字体：完整 Noto Serif SC 两个权重 2.95MB → 子集约 **209KB**；HTML 内联 CSS 后无需额外 CSS 阻塞请求；Howler 36KB、tsParticles 131KB 均延后加载。
- 全屏/功能回归：Chromium 桌面与手机模拟均通过原生 Fullscreen；移除 Fullscreen API 模拟 iOS Safari 时进入 `is-immersive` 并给出提示；按钮、`F`、双击左上角印记均可切换并恢复。全流程无未捕获 JS 异常；点击缺失音频时仅产生一次预期的 `assets/shuangxing.mp3` 404（降级路径本身通过）。
- **加入 4.71MB 音频后的手机复测（390×844，播放中）**：20s 全流程 **57.17fps**，p50 16.7ms / p95 16.9ms，12 帧 >34ms；结束时《双星》已连续播放 14.57s，仍是 playing，控制台 0 错误、0 警告。与放入音频前同机 57.65fps 基线相比处于正常波动范围。
- **音频首屏隔离复测**：4G + 4× CPU 降速下首屏约 447KB / 11 个资源（同轮 FCP/LCP 约 3.1s，机器负载会影响该数值）；初始阶段没有请求 `vendor/howler/howler.min.js` 或 `assets/shuangxing.mp3`，Howler 与整首音频只在首次点击播放后加载。

> 备注：SVG 折射能力仍在 `vendor/liquid-glass-svg/` 中并保留实验开关（`js/app.js` 的 `useSvgGlass`，默认 `false`）。在当前动态背景上启用它会使桌面帧率降到个位数，因此正式页面不加载；如未来接入纯 GPU 合成方案可重新启用。

---

## 2. 技术选型与开源库清单

| 能力 | 采用方案 | 版本 / 许可 | 在项目里负责什么 | 为什么不手搓 |
|---|---|---|---|---|
| 持续氛围 / 流体光 | 自研轻量 Canvas 2D 引擎（基于用户“可用轻量 Canvas/tsParticles”要求） | 项目代码 | 低分辨率流动极光、星云、玻璃气泡、星尘、花瓣、音符；离屏精灵缓存；GSAP ticker 驱动；视差 | 成熟粒子库在这里过重；单 Canvas + 离屏精灵可控帧率、可暂停、可降级 |
| 3D 烟花 / 粒子 | [`@tsparticles/preset-fireworks`](https://github.com/tsparticles/tsparticles) + `@tsparticles/engine` | 4.6.0 · MIT | 阶段 4 粉金主烟花、拖尾、分形爆裂；点击动态 `addEmitter()` | 自带 trail、emitters、split/destroy、life 等完整管线；懒得手写粒子物理 |
| 动画 / 转场 | [GSAP 3](https://gsap.com/) | 3.15.1 · GSAP Standard "No Charge" | 拆封、阶段淡入、信纸翻页、逐段显现、音符/星屑、HUD 动效 | 成熟时间轴、stagger、缓动、可中断/可重播 |
| 音乐播放 | [Howler.js](https://howlerjs.com/)（本地最小修补） | 2.2.4 · MIT | 首次点击音乐才加载；html5 流式播放、淡入淡出、暂停/继续、循环/重播、loaderror 降级 | 成熟音频封装，处理移动端自动播放与加载失败；修补见 [`vendor/howler/README.md`](vendor/howler/README.md) |
| 液态玻璃（实验保留） | [`liquid-glass-svg`](https://github.com/taiyuuki/liquid-glass-svg) | 0.1.0 · MIT | 真实 Snell 折射 + specular；当前仅保留实验入口，线上关闭 | 研究成熟方案后，因动态背景上实测约 4fps 而改用无滤镜玻璃；库仍保留 |
| 中文字体 | Noto Serif SC 300/400 子集 | OFL-1.1 | 标题、正文、按钮 | 开源高质量宋体，当前只加载用到的字形 |
| 拉丁字体/数字 | Cormorant Garamond 300 / 300 italic / 500 | OFL-1.1 | 日期、英文小标题、数字 | 细衬线搭配宋体的高级编辑感 |
| 字体加载 | `@fontsource/noto-serif-sc`、`@fontsource/cormorant-garamond` | 6.0.2 | 字体来源与授权 | 不依赖 Google Fonts 在线可用性 |

研究过但未在线上采用的方案：[Liquid Glass Studio](https://github.com/iyinchao/liquid-glass-studio)（WebGL2/WebGPU + React/Leva，编辑器过重且动态背景上无法保住 60fps）；烟花参考 [Jaxon1216/fireworks-wishes](https://github.com/Jaxon1216/fireworks-wishes)、[FronNian/newyear](https://github.com/FronNian/newyear)、[Annihilater/happynewyear](https://github.com/Annihilater/happynewyear)；贺卡骨架参考 [dish32/New-Year-Template](https://github.com/dish32/New-Year-Template)、[Cosaslearning/happy_new_year_2026](https://github.com/Cosaslearning/happy_new_year_2026)。本项目未原样照搬任何模板。

---

## 3. 五阶段体验

1. **门禁拆封（暗号 `20130807`）**：8 位数字输入；错误只做克制反馈、不进入正文；正确后触发闪白光爆、花瓣/星尘扩散结束门禁。
2. **音乐入口 + 同担记忆**：BY2《双星》在玻璃唱片卡；首次点击播放后才加载 Howler 与 MP3，流式播放、淡入并循环；文件缺失时仍显示 `音乐待放入：assets/shuangxing.mp3` 并可点击重试；四段记忆按 2026.01.16 / 2026.08.04 / 2026.11.12 / 2027.01.01 排成时间轴。
3. **小作文信笺**：完整正文按原文五个自然段分为 5 页，每页用 GSAP 淡入；手动「下一页」推进，可「上一页」回看；末页出现落款。
4. **彩蛋互动**：点击星幕或 LIGHT IT UP 玻璃球触发粉金烟花、漂浮音符、星屑爆裂；可连续叠加，约 6.8 秒后自动收敛并暂停粒子画布；烟花期间氛围层自动降频。
5. **落款 + 新年祝福**：2027新年快乐 / 快乐健康 / 和BY2见面；落款「生姜」与「姜」印章；`BY2 / 350 DAYS`；「再拆一次」重置到门禁。

---

## 4. 项目结构

```text
shuangxing-letter/
├── index.html                  # 五阶段结构、内联 CSS、HUD、脚本启动器
├── README.md
├── robots.txt / .nojekyll
├── assets/                     # shuangxing.mp3（4.71MB）+ 音频说明
├── css/
│   ├── fonts.css               # 自托管字体（子集）
│   └── style.css               # 源代码；由 scripts/build.mjs 内联进 index.html
├── js/
│   ├── config.js               # 暗号、音乐路径、信件正文、记忆、祝福
│   ├── app.js                  # 门禁、阶段、信笺、全屏、性能分级
│   ├── ambient.js              # 持续动态氛围 Canvas 引擎
│   ├── audio.js                # Howler 懒加载 + 缺失降级
│   └── fireworks.js            # tsParticles 懒加载 + 点击发射 + 自动收敛
├── scripts/
│   ├── build.mjs               # 内联 CSS
│   └── subset-fonts.py         # 字体子集生成
├── docs/screenshots/           # 最终自检截图
└── vendor/                     # 本地化开源库、字体、许可
```

---

## 5. 本地预览与配置

```powershell
cd shuangxing-letter
python -m http.server 4173 --bind 127.0.0.1
# 打开 http://127.0.0.1:4173/
```

### 5.1 暗号

编辑 [js/config.js](js/config.js) → `CONFIG.gate.passcode`。当前正式暗号：`20130807`。

### 5.2 音乐

当前已放入 `assets/shuangxing.mp3`（4,933,591 字节，约 4.71MB）。页面首屏不请求 Howler，也不请求音频；首次点击播放后才会加载 Howler 并以 `html5: true` 流式播放整首 MP3，支持淡入、暂停/继续、循环与重播。替换音频时保持同名即可；文件缺失或加载失败时会回到「音乐待放入：assets/shuangxing.mp3」并保持可重试。

本地回归（手机 390×844，干净 Chromium，硬件加速）：

- 首屏 0 次 Howler / MP3 请求；Howler 与 4.71MB 整首音频只在首次点击后下载，`html5: true` 流式播放。
- 淡入最终音量 0.82，时长 205.5s；播放进度正常推进；暂停后停在 5.447s，继续后从 5.447s 接着播放、未回跳。
- 循环开启时，跳至末尾后会回到开头继续播放；音频在阶段 3 → 4 → 5、全屏进入/退出与烟花期间均保持播放。
- 全流程控制台 0 错误、0 警告。

Howler 2.2.4 的 HTML5 模式在暂停恢复时存在跳回 0 秒的问题。本项目对本地 `vendor/howler/howler.min.js` 做了最小修补（移除 `playHtml5()` 中重复的 `currentTime` 赋值），原始哈希、修补哈希与原因记录在 [`vendor/howler/README.md`](vendor/howler/README.md)；不升级 Howler 无需重复处理。

### 5.3 小作文

编辑 `CONFIG.letter`：

```js
letter: {
  placeholder: false,
  salutation: 'To：玉米蛋糕🍰',
  pages: [
    { kicker: '信笺 · 壹', lines: ['第一段……'] },
    // 更多页……
  ],
}
```

当前按原文五个自然段分为 5 页，每页一段；`lines` 每一项会被单独淡入。修改正文后运行 `python scripts/subset-fonts.py` 更新字体子集。

### 5.4 改完 CSS 后

```powershell
node scripts/build.mjs
```

### 5.5 视频/界面验收截图

见 [docs/screenshots/](docs/screenshots/)（门禁、阶段 2、信笺、烟花、落款、手机/桌面全屏、iOS 无 API 的 CSS 沉浸降级）。画布连续两次采样（间隔 1.2s）变化像素约 4.3%（手机）/4.9%（桌面），说明背景与粒子持续在动。

---

## 6. 全屏 / 沉浸模式使用

- **按钮**：右上角「沉浸」/「退出」按钮。
- **快捷键**：`F`（电脑；输入暗号时不会误触）。
- **手势**：双击左上角 `S` 印记（手机/电脑通用）。
- **自动降级**：浏览器不支持或拒绝 Fullscreen API 时，自动进入 `body.is-immersive` 沉浸模式，并提示“已启用沉浸模式”；`Esc` 可退出。
- 进入后隐藏滚动条、压缩 HUD 与舞台边距；退出后恢复原布局。

---

## 7. GitHub Pages 部署

仓库：<https://github.com/yumiko-sleep/shuangxing-letter>  
线上：<https://yumiko-sleep.github.io/shuangxing-letter/>

更新方式：修改 `js/config.js`、正文或替换 `assets/shuangxing.mp3` 后提交并推送 `main`，Pages 自动重建。

```powershell
git add -A
git commit -m "Update"
git push
```

> 当前正式暗号：`20130807`。BY2《双星》音频已放入本地，等待下一次部署随站点上线。

---

## 8. 许可与致谢

- 项目代码可自由用于这份私人新年信；字体、库遵循各自许可。
- `liquid-glass-svg`、`@tsparticles/*`、`Howler.js`（MIT），`GSAP 3`（GSAP Standard "No Charge" License），`Noto Serif SC`、`Cormorant Garamond`（OFL-1.1）；许可文件见 `vendor/licenses/`。
- 未使用、未内嵌 BY2《双星》的音频、图片或任何未授权素材；音频文件由站点主人自行放入。
