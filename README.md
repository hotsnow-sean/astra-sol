# 阿星与小太阳 · Lexora 主题

> Four illustrated themes for [Lexora](https://lexora.app) — plus a chibi mascot who sits on the edge of your composer.

阿星（Astra）与小太阳（Sol）两个角色，各有浅色与深色一版。整幅水彩画铺满窗口，界面用半透明纸色压在画上，人物待在画面右侧，左侧留白供文字呼吸。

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

一只 Q 版的小太阳坐在输入框右上沿，手压在那条顶边上——跟着输入框走，窗口缩放、右栏开合都不会错位。新任务页（输入框浮到中间、宿主自带形象）她自动让开。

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

四套主题各覆盖宿主公布的 **111 个 `ThemeColor` 键**（校验脚本见下）。

## 仓库结构

```
package/            插件包（构建与安装都以这层为根）
  extension.json      清单：主题、命令、菜单、设置
  themes/<id>.json    四套主题外观（生成物）
  assets/<id>.png     插画，与 art/ 逐字节相同（由 gen.mjs 复制）
  src/entry.ts        入口：注入 Q 版助手的样式
  src/pet-image.ts    内嵌的角色素材（生成物）
  lexora.d.ts         宿主 API 类型（从宿主复制，供编译用）
art/                原始生成图（四套插画素材与 Q 版助手素材）
tools/              生成器与校验脚本，故意放在包外
```

`themes/`、`extension.json`、`src/pet-image.ts` 都是生成物，不要手改。

## 开发

```bash
# 从 art/ 的原始图生成主题与清单（素材被逐字节复制进包）
node tools/gen.mjs          # 生成主题与清单
node tools/gen.mjs --hist   # 顺带打印画面色相分布，调色时用

# 打包前自检（需 Node 22+）
node --experimental-strip-types tools/entry-check.mjs light   # 用桩上下文真跑一遍入口，检查注入的 CSS
node --experimental-strip-types tools/entry-check.mjs dark    # 顺带验证深色压暗分支
```

一条命令就能得到与仓库一致的产物：`gen.mjs` 把 `art/` 里的图**逐字节**复制到 `package/assets/`，再从图里采样配色。改图只需换 `art/` 再重跑。

改清单要改 `tools/gen.mjs`——它负责生成 `extension.json`，手改会被覆盖。

`tools/` 必须在包外：`format: source` 的包会扫描包内所有 `.ts`/`.mjs`，生成器放进去会被当成源码入口而拒绝构建。

构建产物用 `dist/`，不入库；发版时把 `.lexora-extension` 挂到 GitHub Release。

## 已知限制

- 插画是 1536×1024（3:2）位图，作为 `workbench.workspace` 的 `cover` 材质：工作区比 3:2 **窄**时按高铺满、横向裁切（人物贴右）；比 3:2 **宽**时改按宽铺满，纵向会被裁掉一些（宽高比 1.9 时约 20%，上下各 10%），可能切到人物头顶或脚。想救就调 `materials` 里那个材质的 `position` 第二位。
- 曾经用过左侧补白的加宽素材（想把人物推得更靠右），但在不同窗口尺寸与四套主题下实测都看不出区别，而每张图多花约 0.4MB，已移除。
- 插画固定铺满工作区，不会随侧栏宽度移动人物位置。
- 没有自动切换：四套主题需要手动选择。

## 许可

代码与插画均为本项目原创，按 **MIT** 分发，见 [LICENSE](LICENSE)。插画由作者使用 AI 生图模型生成，授权说明见 [`package/CREDITS.md`](package/CREDITS.md)。

主题 id、清单结构与 `package/lexora.d.ts` 来自 Lexora 宿主，不属于本项目产物。

---

角色设定与插画为原创，未使用任何第三方作品。如果你要基于本仓库换自己的角色，只需替换 `art/` 里的四张原始图并重跑生成器，配色会自动跟着新画面重算。