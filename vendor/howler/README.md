# Howler.js 2.2.4（本地最小修补）

- 上游：<https://github.com/goldfire/howler.js>
- 许可：MIT，见 [`../licenses/howler.LICENSE.md`](../licenses/howler.LICENSE.md)
- 文件：`howler.min.js`
- 原始文件 SHA-256：`736c339444c88baad593e24afdf1d6e8f574019b4e37a110ecb453ff745ffd41`
- 修补后 SHA-256：`b1f6c33df0af81e7645c69d8bada5a969da4f9ca7be4d316d2af40f653f20afb`

## 修补内容

HTML5 模式下移除 `playHtml5()` 中重复的 `node.currentTime = seek;` 赋值。

原因：Howler 2.2.4 在部分 Chromium 中暂停后再次调用 `play(id)` 时，会在 `node.play()`
前重设 `currentTime` 并导致音轨跳回 0 秒。保留 `seek()` 方法自身的定位赋值，仅删除
`playHtml5()` 中这一处重复赋值；暂停恢复由原生 Audio 元素保留当前位置。

参考：[howler.js discussion #1571](https://github.com/goldfire/howler.js/discussions/1571)。

该修补仅在首次点击音乐后加载的 `howler.min.js` 中生效，不影响首屏；若升级 Howler，
需重新验证暂停/继续行为或迁移修补。
