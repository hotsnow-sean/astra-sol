# 阿星与小太阳 · Lexora 主题

> Four illustrated themes for [Lexora](https://lexora.app) — plus a chibi mascot who sits on the edge of your composer.

阿星（Astra）与小太阳（Sol）两个角色，各有浅色与深色一版。画面铺满整个客户端窗口，人物待在右侧，左侧留白供文字呼吸；只有那只 Q 版助手是贴在输入框上的，不占整窗。

<table>
  <tr>
    <td width="50%"><img src="package/assets/astra-light.png" alt="阿星 · 温室午后"></td>
    <td width="50%"><img src="package/assets/astra-dark.png" alt="阿星 · 星空夜"></td>
  </tr>
  <tr>
    <td align="center"><sub>阿星 · 温室午后（浅色）</sub></td>
    <td align="center"><sub>阿星 · 星空夜（深色）</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="package/assets/sol-light.png" alt="小太阳 · 书架晨光"></td>
    <td width="50%"><img src="package/assets/sol-dark.png" alt="小太阳 · 灯下夜读"></td>
  </tr>
  <tr>
    <td align="center"><sub>小太阳 · 书架晨光（浅色）</sub></td>
    <td align="center"><sub>小太阳 · 灯下夜读（深色）</sub></td>
  </tr>
</table>

## 装

1. 从 [Releases](../../releases) 下载 `astra-sol-<版本>.lexora-extension`
2. 双击安装（或在 Lexora 的插件管理里导入）
3. **设置 → 外观 → 主题**，在浅色 / 深色分组里选一套

纯主题部分不需要任何权限。Q 版助手需要 `windowEffects`，安装时会单独列出。

## 四套主题

| id | 主题 | 角色 | 明暗 | 欢迎语 |
| --- | --- | --- | --- | --- |
| `astra-light` | 阿星 · 温室午后 | 阿星 | 浅色 | 温室里想事情，答案会自己长出来。 |
| `astra-dark` | 阿星 · 星空夜 | 阿星 | 深色 | 星图铺开了，我们把这一题啃到底。 |
| `sol-light` | 小太阳 · 书架晨光 | 小太阳 | 浅色 | 书翻到第一页，今天的事一件件来。 |
| `sol-dark` | 小太阳 · 灯下夜读 | 小太阳 | 深色 | 灯留着呢，读完这一页就收工。 |

欢迎语只替换新建任务页那句大字，上方的「下午好，某某」仍是宿主自己的时段问候。

## 名字

| 原名 | 昵称 | 由来 |
| --- | --- | --- |
| Astra | 阿星 | `astra` 拉丁语「星辰」 |
| Sol | 小太阳 | `Sol` 是拉丁/北欧语里的「太阳」 |

主题 id 保留英文原名，所以改昵称不会让已选中的主题失效。

## Q 版助手

一只 Q 版的小太阳趴在输入框右上沿，双手撑在那条顶边上——跟着输入框走，窗口缩放、右栏开合都不会错位。新任务页（输入框浮到中间、宿主自带形象）她自动让开。

素材是透明的“探头张望”贴件（`art/sol-peek.png`，2000×1500）。`tools/pet.mjs` 先按 alpha 裁掉四周留白，再用**预乘**双线性缩到 256px 宽，最后内嵌成 data URL 写进 `src/pet-image.ts`；真实宽高比一并写出（`PET_ASPECT`），CSS 的宽度就是从它算的，换图重跑即可，不用手改比例。

**设置 → 阿星与小太阳 → Q 版助手**：显示开关、形象高度、压线深度、深色主题下的亮度。

实现上没用挂载或装饰视图，而是由入口注入一份窗口级 CSS：

```css
[data-lexora-page="lexora.tasks"] .desktop-chat-composer::after {
  position: absolute;
  right: calc(14px + var(--as-pet-width) * 0.5);
  bottom: 100%;
}
```

`.desktop-chat-composer` 就是输入框本身，宿主已给它 `position: relative`，所以位置由浏览器算。走这条路的原因写在 [`package/README.md`](package/README.md)，一句话：装饰视图的 iframe 就是锚点本身，画不出界，也拿不到屏幕坐标。

## 配色是量出来的

不像描摹类主题那样手填色值，纸色和强调色都从画面里**采样**再推导：

- **纸色**：画面左侧空带（x < 14%）的平均色——界面就压在这个色上
- **强调色**：人物一侧最饱和的一批绿色像素的平均色相；水彩饱和度只有 15% 左右，直接当按钮色会发灰，所以保留色相、重新指定饱和度与明度
- **文字色**：纸色与同色相深墨按比例混合，让正文、次要、弱化文字成一族

四套主题各覆盖宿主公布的 **111 个 `ThemeColor` 键**，键集完全一致（`node tools/theme-check.mjs` 会校）。

## 图挂在哪里

四套的图都挂在 **`window`** 锚点上：1672×941 的画面铺满整个客户端窗口，连标题栏、两侧栏和设置页一起，走的是 xiaoke-look 那套做法。唯一例外是 Q 版助手——她不是材质，而是注入在输入框上的伪元素，永远只站在输入框那条边上。

挂整窗不是换一个 `anchor` 就完事，配套改动有两处：

- **每层遮罩的透明度**。图挂到窗口以后，它就在侧栏和标题栏底下了，工作面如果还是 92% 不透明的纸色，画面等于被重新盖死。所以 `gen.mjs` 里统一用整窗档：canvas 8%、侧栏 88%、surface 60%、输入框 78%、气泡 88%、`raised` 全不透。这些数值是量出来的：把真实画面按 `cover` 合成到各层底下再算 WCAG 对比度，四套里最低的次要文字对比度出现在人物那一带（正文有 5 以上），侧栏与输入框都在 4.3–4.6。
- **标题栏没有额外垫色**。xiaoke 要注入一条 `.desktop-title-bar` 的垫色，是因为它的水彩画在顶栏位置偏亮；这四张的顶栏位置实测正文对比度 10.7–12.0（浅色三张 10.7 左右，深色两张更高），垫一层反而会在纯色纸面上切出一条带，所以这里不注入。

## 仓库结构

```
package/            插件包（构建与安装都以这层为根）
  extension.json      清单：主题、命令、菜单、设置
  themes/<id>.json    四套主题外观（生成物）
  assets/<id>.png     插画，与 art/ 逐字节相同（由 gen.mjs 复制）
  src/entry.ts        入口：注入 Q 版助手的样式
  src/pet-image.ts    内嵌的角色素材与宽高比（生成物）
  lexora.d.ts         宿主 API 类型（从宿主复制，供编译用）
art/                原始生成图（四套插画素材与 Q 版助手贴件）
  astra-light.png     午后温室窗边 · 轻触垂蔓
  astra-dark.png      星夜天文台 · 静候
  sol-light.png       晴日书架畔 · 抱书驻足
  sol-dark.png        深夜灯下书桌 · 伏案静读
  sol-peek.png        Q 版助手贴件（透明底）
tools/              生成器与校验脚本，故意放在包外
```

`themes/`、`extension.json`、`src/pet-image.ts` 都是生成物，不要手改。

## 开发

```bash
# 从 art/ 的原始图生成主题与清单（素材被逐字节复制进包）
node tools/gen.mjs          # 生成主题与清单
node tools/gen.mjs --hist   # 顺带打印画面色相分布，调色时用

# Q 版助手：裁边 + 内嵌（换 art/sol-peek.png 后重跑）
node tools/pet.mjs

# 主题文档自检：键集一致、色值合法、材质指向真实存在的图
node tools/theme-check.mjs

# 打包前自检（需 Node 22+）
node --experimental-strip-types tools/entry-check.mjs light   # 用桩上下文真跑一遍入口，检查注入的 CSS
node --experimental-strip-types tools/entry-check.mjs dark    # 顺带验证深色压暗分支
```

一条命令就能得到与仓库一致的产物：`gen.mjs` 把 `art/` 里的图**逐字节**复制到 `package/assets/`，再从图里采样配色。改图只需换 `art/` 再重跑。

改清单要改 `tools/gen.mjs`——它负责生成 `extension.json`，手改会被覆盖。

`tools/` 必须在包外：`format: source` 的包会扫描包内所有 `.ts`/`.mjs`，生成器放进去会被当成源码入口而拒绝构建。

构建产物用 `dist/`，不入库；发版时把 `.lexora-extension` 挂到 GitHub Release。

## 已知限制

- 四套的图都挂在 `window` 锚点上，所以画面也出现在设置页、标题栏和两侧栏底下；标题栏不垫色（实测正文对比度 10.7–12.0）。
- 插画按 `cover` 铺满：四张都是 1672×941（≈16:9，`sol-dark` 是 1671×941）。窗口比它更宽时按宽铺满、上下裁切，更窄时按高铺满、横向裁掉两侧留白。想救就调 `materials` 里那个材质的 `position`。
- Q 版助手在浅色主题下是白发贴米色纸，轮廓靠一层柔和投影区分，比原来的绿发素材淡一些；默认 118px 高时五官仍清楚，再调小就会糊。
- 曾经用过左侧补白的加宽素材（想把人物推得更靠右），但在不同窗口尺寸与四套主题下实测都看不出区别，而每张图多花约 0.4MB，已移除。
- 没有自动切换：四套主题需要手动选择。

## 许可

代码与插画均为本项目原创，按 **MIT** 分发，见 [LICENSE](LICENSE)。插画由作者使用 AI 生图模型生成，授权说明见 [`package/CREDITS.md`](package/CREDITS.md)。

主题 id、清单结构与 `package/lexora.d.ts` 来自 Lexora 宿主，不属于本项目产物。

---

角色设定与插画为原创，未使用任何第三方作品。如果你要基于本仓库换自己的角色，只需替换 `art/` 里的四张原始图并重跑生成器，配色会自动跟着新画面重算。