# 第三百五十封信 · 给双星

> 写给同担 / BY2 / 350 天的一封可拆封信。粉晶液态玻璃 + 晨雾极光，五阶段沉浸式体验，纯静态、可部署 GitHub Pages。

> [!WARNING]
> ## ⚠️ 发布前必须修改（MUST CHANGE BEFORE PUBLISHING）
>
> 1. **把暗号换成玉米蛋糕的生日**：当前是临时预览暗号 `19920323`，**发布前必须改为「玉米蛋糕的生日，YYYYMMDD 八位数字」**（例如 `20000101`）。
>    修改位置：[js/config.js](js/config.js) → `CONFIG.gate.passcode`
> 2. **把音乐放进去**：把 BY2《双星》放到 [`assets/shuangxing.mp3`](assets/shuangxing.mp3)。当前不需要改代码；文件不存在时页面会自动优雅降级。
> 3. **把信笺正文替换掉**：正文目前是优雅占位；替换 [js/config.js](js/config.js) 中 `CONFIG.letter.pages` 后，把 `CONFIG.letter.placeholder` 改为 `false`。

线上预览地址：**https://yumiko-sleep.github.io/shuangxing-letter/**
仓库地址：**https://github.com/yumiko-sleep/shuangxing-letter**

> 说明：线上预览页仍使用临时暗号 `19920323`。在改成玉米蛋糕生日之前，请不要把链接对外分发。页面已加 `noindex,nofollow` 与 [`robots.txt`](robots.txt) 防止被搜索引擎收录。

---

## 1. 技术选型与开源库清单

本项目不是从零手写基础能力：液态折射、烟花引擎、动画、音频播放都使用成熟开源方案，再围绕「五阶段拆信」做深度定制与调教。

| 能力 | 采用方案 | 版本 / 许可 | 在项目里负责什么 | 为什么不手搓 |
|---|---|---|---|---|
| 液态玻璃 / 折射 | [`liquid-glass-svg`](https://github.com/taiyuuki/liquid-glass-svg) | 0.1.0 · MIT | 门禁卡、音乐卡、信笺玻璃框的真实边缘折射与轮廓高光；Chromium 用 SVG `feDisplacementMap`，Safari/Firefox 自动退回磨砂玻璃 | 斯涅尔定律 → 圆角矩形距离场 → RGB 位移图 → `backdrop-filter` 滤镜链，是实现成本很高的专业光学效果 |
| 3D 烟花 / 粒子 | [`@tsparticles/preset-fireworks`](https://github.com/tsparticles/tsparticles) + `@tsparticles/engine` | 4.6.0 · MIT | 阶段 4 的主烟花：拖尾、爆裂、分形粒子；点击时通过 `container.addEmitter()` 动态添加短寿命发射器，可连续叠加 | 自带 trail effect、emitters、split/destroy、life 等完整粒子管线，移动端可调 fps/retina |
| 动画 / 转场 | [`GSAP 3`](https://gsap.com/) | 3.15.1 · GSAP Standard "No Charge" License | 拆封光裂转场、花瓣/星尘扩散、阶段推进、信笺逐段显现、翻页、音符与星屑、进度条 | 成熟时间轴、stagger、缓动、可中断/可重播，比分写 `requestAnimationFrame` 稳定得多 |
| 音乐播放 | [`Howler.js`](https://howlerjs.com/) | 2.2.4 · MIT | 阶段 2 音乐入口：HTML5 流式加载、淡入淡出、循环/重播、加载失败回调 | 成熟音频封装，处理移动端自动播放限制、`loaderror`/`playerror`、fade/loop |
| 中文细衬线 | Noto Serif SC（思源宋体） | 300 / 400 · OFL-1.1 | 标题、正文、按钮的中文宋体气质 | 开源高质量宋体，避免 Windows 默认宋体廉价感 |
| 拉丁衬线 / 数字 | Cormorant Garamond | 300 / 300 italic / 500 · OFL-1.1 | 日期、英文小标题、数字、落款装饰 | 高对比细衬线，与宋体搭配有高级编辑感 |
| 本地字体加载 | `@fontsource/noto-serif-sc`、`@fontsource/cormorant-garamond` | 6.0.2 | 字体文件与授权来源 | 直接使用官方打包字体，不依赖 Google Fonts 在线可用性 |

所有库均已**本地化到 `vendor/`**（不使用运行时 CDN），GitHub Pages 打开时不会受 CDN 波动影响。`vendor/licenses/` 保留了各库/字体的许可文件。

### 1.1 调研过的开源方案与取舍

- **Liquid Glass Studio（[iyinchao/liquid-glass-studio](https://github.com/iyinchao/liquid-glass-studio)）**：WebGL2 / WebGPU 双后端，包含折射、色散、Fresnel 反射、形状融合（blob）、弹簧动画，MIT。它更接近「Liquid Glass 的参数化编辑器 / React + Leva 演示」，在 GitHub Pages 场景里引入整套 React/WebGL 编辑器过重，且 UI 内容放进玻璃形状依赖 WebGL 渲染。本项目研究其光学思路后，选择了轻量、零依赖、可直接作用于 DOM 内容的 `liquid-glass-svg`：它同样用 Snell 折射 / 圆角 SDF / RGB 位移图，且对 Safari、Firefox 自动降级。
- **glass-refraction 等 CSS + SVG 折射组件**：同样采用 `feDisplacementMap + specular rim` 思路；最终采用封装更完整、带自动降级和 Web Component 入口的 `liquid-glass-svg`。
- **Jaxon1216/fireworks-wishes**：Vite + TypeScript + tsParticles 3.9 的烟花祝福页，有三套文字主题与连续祝福轮播。我们吸收了「点击开始 → 烟花 + 文字 + 音效」的节奏设计，但改造成五阶段拆信彩蛋；音效未采用（本项目音乐为独立的《双星》占位）。
- **FronNian/newyear、Annihilater/happynewyear**：两者都使用 Three.js 渲染 3D 粒子场景；Annihilater 另含 UnrealBloomPass 辉光与约 23,000 粒子烟花，FronNian 还叠加了手势控制、音频频谱与 3D 倒计时。视觉冲击强，但 3D 粒子 + Bloom 后处理对老手机和 GitHub Pages 首屏不友好。本项目改用 tsParticles Fireworks 的可调发射器与 DOM 轻量音符/星屑，保留粉金光晕与拖尾；没有拷贝其源码。
- **dish32/New-Year-Template**：HTML/CSS/JS 可输入名字生成玻璃拟态新年祝福。我们借鉴了「个性化输入 → 生成祝福」的互动思路，将其改造为带暗号门禁的私人拆信流程。
- **Cosaslearning/happy_new_year_2026**：玻璃拟态 + 打字机 + 彩纸的轻量新年贺卡模板。我们保留其「逐段出现、用户点击爆发」的节奏感，但重写为 GSAP 时间轴驱动的逐段信笺与手动翻页，避免一屏硬砸。
- 参考项目仅用于交互模式与视觉语言研究；**本项目的五阶段流程、配置结构、样式、转场、文案与布局均为围绕本主题的原创组装**，未原样照搬任何模板。

---

## 2. 五阶段体验

1. **门禁拆封**：8 位数字暗号输入；错误只做轻微反馈、不进入正文；正确后触发光裂、花瓣、星尘与封印高光的拆封仪式。
2. **音乐入口 + 同担记忆**：BY2《双星》将显示在玻璃唱片卡；音频未放入时显示「音乐待放入：assets/shuangxing.mp3」并保持可点击重试。四段记忆按 2026.01.16 / 2026.08.04 / 2026.11.12 / 2027.01.01 排成时间轴。
3. **小作文信笺**：当前为占位正文，每段/每行用 GSAP 淡入；必须手动「下一页」推进，共 5 页，可「上一页」回看；末页按钮变为「收下这封信」。
4. **彩蛋互动**：点击星幕任意处或「LIGHT IT UP」玻璃球，触发粉金烟花、漂浮音符、星屑爆裂。每次点击添加一个短寿命发射器，可连续叠加；约 6.8 秒后自动收敛并暂停粒子画布。
5. **落款 + 新年祝福**：2027新年快乐 / 快乐健康 / 和BY2见面；落款「生姜」与「姜」印章；收尾元素 `BY2 / 350 DAYS`；「再拆一次」会重置到门禁并清空烟花、音乐与信笺状态。

---

## 3. 项目结构

```text
shuangxing-letter/
├── index.html                  # 五阶段结构、HUD、SVG 封印/光环、液态玻璃挂载点
├── README.md
├── robots.txt                  # 预览期防收录
├── assets/
│   └── README.md               # 只放音频占位说明，不放音频文件
├── css/
│   ├── fonts.css               # 自托管字体 @font-face
│   └── style.css               # 粉晶液态玻璃 / 晨雾极光 / 响应式 / 低性能降级
├── js/
│   ├── config.js               # 暗号、音乐路径、信件正文、记忆、祝福等全部内容
│   ├── app.js                  # 门禁、推进、信笺逐页、重播、性能分级
│   ├── audio.js                # Howler 播放器 + 缺失降级
│   ├── fireworks.js            # tsParticles 烟花 + 音符/星屑 + 自动收敛
│   └── scene.js                # 星点背景生成
├── docs/screenshots/           # 自检截图
└── vendor/                     # 本地化开源库、字体、许可
```

---

## 4. 本地预览

纯静态，无需构建：

```powershell
cd shuangxing-letter
python -m http.server 4173 --bind 127.0.0.1
# 打开 http://127.0.0.1:4173/
```

也可以直接用浏览器打开 `index.html`；建议使用本地服务器，保证字体/模块加载行为与线上一致。

---

## 5. 配置指南

### 5.1 暗号（发布前必改）

编辑 [js/config.js](js/config.js)：

```js
gate: {
  // ⚠️ 临时预览暗号：19920323
  // ⚠️ 发布前必须改为：玉米蛋糕的生日，YYYYMMDD 八位数字
  passcode: '19920323',
  length: 8,
}
```

修改后无需改动其他代码；输入框只接受数字并自动截取 8 位。提交给 GitHub Pages 后会自动重新发布。

### 5.2 放入《双星》

把音频文件命名为 `shuangxing.mp3`，放到：

```text
assets/shuangxing.mp3
```

无需改代码。首次点击播放时 Howler 会加载该文件，成功后淡入、循环；可点「循环」切换循环/单次，单次播放结束会显示「播放结束 · 点击重播」。

> 本仓库当前**没有任何音频文件**，这是有意为之。把音频加入前，点击播放按钮会先尝试请求该路径并在失败后回到「音乐待放入：assets/shuangxing.mp3」。浏览器网络面板可能记录一条该资源 404，这是占位降级路径的预期表现；页面没有未捕获脚本异常、不会卡住。

### 5.3 替换小作文

编辑 `CONFIG.letter`：

```js
letter: {
  placeholder: false, // 正文替换完后改为 false
  salutation: '致 同样爱着 BY2 的你：',
  pages: [
    {
      kicker: '信笺 · 壹',
      lines: [
        '第一段……',
        '第二段……',
        '第三段……',
      ],
    },
    // 更多页……
  ],
  lastPageNextLabel: '收下这封信',
}
```

`lines` 中每个字符串是**一个独立显现的段落/行**，使用 GSAP 依次淡入；建议每页 2–4 段，保证手机竖屏一屏可读。翻页节奏始终由用户手动点击「下一页」控制。

### 5.4 修改记忆 / 祝福

在 `CONFIG.memories` 中改日期、标题、英文小字、注释；在 `CONFIG.finale.wishes` 中改三句祝福。当前核心内容严格保持：

- 2026.01.16 第一次认识
- 2026.08.04 认识第200天
- 2026.11.12 认识第300天
- 2027.01.01 认识第350天
- 2027新年快乐、快乐健康、和BY2见面
- 落款：生姜
- BY2 / 350 DAYS

### 5.5 调整烟花性能

`CONFIG.fireworks` 中集中控制：

```js
durationMs: 6800,          // 星光停留时间（5–8 秒自动收敛）
emitterDuration: 1.4,      // 发射器寿命（秒）
emitterDelay: 0.24,        // 相邻火箭间隔
maxLayers: { desktop: 5, mobile: 4, low: 2 },
notesPerClick: { desktop: 9, mobile: 6, low: 4 },
sparksPerClick: { desktop: 24, mobile: 16, low: 10 },
palette: ['#ffb3d3', '#ffd7e6', '#ffe3bd', '#f6c97a', '#fff4e8', '#e3c4ff'],
```

性能分级由 `detectQuality()` 根据 `prefers-reduced-motion`、CPU 核数、设备内存、是否手机/窄屏自动决定：

- `desktop`：60fps、检测 retina、更多音符/星屑/发射层；
- `mobile`：45fps、关闭 retina 检测、减少数量；
- `low`：36fps、更少粒子/层数、隐藏非必要氛围层。

---

## 6. 视觉与性能说明

- **景深结构**：晨雾极光 / 星云底色 → 磨砂玻璃与光球中景 → 液态玻璃高光倒角、细噪点、边缘色散前景。
- **液态玻璃**：`liquid-glass-svg` 通过 `data-liquid-glass` 自动增强门禁卡、音乐卡、信笺框；动画只作用在外层容器，不逐帧修改玻璃元素的 style，避免滤镜位移图被反复重建。
- **极光与星空**：为了老设备与无 GPU 环境，晨雾极光使用多层静态 radial gradient（不再对大面积元素做 blur/transform 动画），星点也改为静态闪烁感；动态氛围交给 GSAP 分镜、玻璃高光与阶段 4 烟花。
- **烟花层级**：tsParticles 主烟花画布（粉/金/紫/珠光 palette，拖尾 + split）→ DOM 音乐符号层 → 星屑爆裂层 → 前景玻璃 HUD 与文字。
- **自动收敛**：每个点击发射器 `life.count=1, duration=1.4s`，约 6.8 秒后移除 `is-lit`、淡出画布并暂停引擎；音符/星屑最迟约 5.2 秒自然清理，且最多保留 `maxLayers` 层。
- **无障碍 / 兼容**：`prefers-reduced-motion` 下关闭大部分装饰动画与转场；所有按钮/输入可键盘操作；Safari、Firefox 的 SVG backdrop filter 不受支持时自动使用 CSS 磨砂回退；`100dvh` + `env(safe-area-inset-*)` 适配手机安全区。

本地无头 Edge 回归中，优化前桌面测试帧率约 2–5fps（大面积 blur/动画导致），移除大面积动画后约 57fps（1440×900）；移动端 390×844 全流程（含 13 张截图与交互）通过。

---

## 7. 自检记录

完整自检脚本与报告在本地开发目录（不进入发布仓库），发布版保留以下截图：

| 截图 | 说明 |
|---|---|
| ![门禁](docs/screenshots/mobile-01-gate.png) | 手机竖屏门禁：玻璃卡、星形封印、8 位暗号格、高光按钮 |
| ![拆封转场](docs/screenshots/mobile-03-unseal-transition.png) | 拆封仪式：花瓣与星尘从中心扩散（光裂层在更早帧显现） |
| ![音乐与记忆](docs/screenshots/mobile-04-memory-music.png) | 阶段 2：玻璃唱片卡 + 音乐占位提示 + 时间轴 |
| ![信笺](docs/screenshots/mobile-06-letter-page1.png) | 阶段 3：粉白玻璃信纸、逐段显现、手动「下一页」 |
| ![烟花](docs/screenshots/mobile-10-fireworks-burst.png) | 阶段 4：粉金烟花 + 漂浮音符 + 星屑 |
| ![落款](docs/screenshots/mobile-12-finale.png) | 阶段 5：2027 祝福、生姜落款、BY2 / 350 DAYS、再拆一次 |
| ![桌面](docs/screenshots/desktop-05-finale.png) | 桌面端收尾版式 |

已验证项：

- [x] 错误暗号 `12345678`：显示「暗号未对上 · 再想想看」，仍停留阶段 1
- [x] 正确暗号 `19920323`：拆封转场 → 阶段 2；输入框/按钮正确锁定，重播时恢复
- [x] 音乐初始状态与点击后状态均为「音乐待放入：assets/shuangxing.mp3」，无未捕获脚本异常
- [x] 四段记忆日期与标题正确
- [x] 信笺 5 页：逐行显现（opacity 0→1），逐页手动推进，末页落款出现
- [x] 烟花可点击、可连续叠加，约 6.8 秒后 `is-lit=false`、画布 opacity 归 0、音符/星屑清空
- [x] 落款「生姜」、祝福「2027新年快乐 / 快乐健康 / 和BY2见面」、`BY2 / 350 DAYS`
- [x] 点击「再拆一次」回到门禁，输入框重新可用，暗号已清空
- [x] 桌面 1440×900 五阶段可正常完成
- [x] 移动端 390×844 无横向滚动（阶段 5 的装饰光晕被舞台 `overflow-x:hidden` 裁切，不影响交互）
- [x] 线上 GitHub Pages 冒烟测试：页面、字体、三处 SVG 液态玻璃滤镜与阶段 2/3/4/5 均正常，控制台零错误

---

## 8. GitHub Pages 部署

仓库：<https://github.com/yumiko-sleep/shuangxing-letter>
线上预览：<https://yumiko-sleep.github.io/shuangxing-letter/>

更新方式：修改 `js/config.js`（暗号、信笺正文）或加入 `assets/shuangxing.mp3` 后提交并推送 `main`，GitHub Pages 会自动重新构建。

```powershell
git add -A
git commit -m "Update passcode / letter / audio"
git push
```

> 发布前再次提醒：`19920323` 只是预览暗号——请务必先改成**玉米蛋糕的生日（YYYYMMDD 八位数字）**，再把链接分享出去。

---

## 9. 许可与致谢

- 项目代码：可自由用于这份私人新年信；字体、库遵循各自许可。
- `liquid-glass-svg`（MIT）、`@tsparticles/*`（MIT）、`Howler.js`（MIT）：见 `vendor/licenses/`。
- `GSAP 3`：GSAP Standard "No Charge" License，见 <https://gsap.com/standard-license>；`vendor/licenses/gsap.LICENSE.txt` 有说明。
- `Noto Serif SC`、`Cormorant Garamond`：SIL Open Font License 1.1，见 `vendor/licenses/`。
- 感谢以上开源作者与新年模板/烟花项目提供的灵感。本项目未使用、也未内嵌 BY2《双星》的音频、图片或任何未授权素材；音频文件由站点主人自行放入。
