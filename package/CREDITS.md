# 致谢与授权 / Credits

## 插画

`art/` 与 `package/assets/` 里的画面由本项目作者用 AI 生图模型生成，**未使用任何第三方画作或既有角色作为素材**。

- 生成模型：**qwen-image-3.0**（作者自配的 Provider）
- 角色设定：本项目原创
  - **阿星（Astra）**：绿长发、花冠、成人比例；场景为午后温室窗边与星夜天文台
  - **小太阳（Sol）**：Q 版、白发配绿蝴蝶结、开衫；场景为晴日书架畔与深夜灯下书桌
- 原始尺寸：四张均为 1672×941（`sol-dark` 为 1671×941）；`package/assets/` 里是 `art/` 的**逐字节副本**，由 `tools/gen.mjs` 复制，不重新编码

`art/sol-peek.png`（2000×1500，透明底）是 Q 版助手的贴件素材：`tools/pet.mjs` 按 alpha 裁边后用预乘双线性缩到 256px 宽，再内嵌进 `package/src/pet-image.ts`。原图保留在 `art/` 是为了整条处理链可重跑。

## 代码

生成器（`tools/*.mjs`）、主题文档与入口代码为本项目原创，MIT 协议，全文见 `LICENSE`。

其中 PNG 解码与色彩采样的实现思路，与本项目另一套主题 [xiaoke-look](https://github.com/bananaeat/xiaoke-look) 共用；那套主题的代码部分是 MIT（Copyright (c) 2026 bananaeat），本项目只借鉴了思路，没有复制其文件。

## 宿主

主题 id 的命名空间、清单结构与 `package/lexora.d.ts` 来自 Lexora 宿主，不属于本项目产物；`lexora.d.ts` 从宿主复制而来，仅用于编译期类型检查。

## 许可

- **代码**：MIT
- **插画**：MIT，与代码同协议（作者自产，生成服务的条款允许再分发）

即：任何人都可以自由使用、修改、再分发这个主题，包括商用，只需保留版权声明与 MIT 全文。

`LICENSE` 保持 MIT 纯净文本，以便 GitHub 正确识别；插画的授权说明放在本节，与代码同协议但单独陈述，避免修改 MIT 正文。