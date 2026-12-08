import type { ExtensionContext, SettingValue } from './lexora'

import { PET_ASPECT, PET_IMAGE } from './pet-image'

/**
 * The mascot is placed with an injected stylesheet, not a decoration view.
 *
 * Decorations are clipped to their anchor's box: the anchor becomes the iframe,
 * so anything drawn above `task.history` or outside `composer.input` is cut
 * away, and their viewports carry no screen coordinates at all. That is why
 * every earlier attempt had to guess the composer's position.
 *
 * The host does allow a plugin to inject app-wide CSS. `.desktop-chat-composer`
 * is the input box itself and is already `position: relative`, so a pseudo
 * element anchored with `bottom: 100%` lands on its top edge — the browser
 * resolves the position natively at every window size, right-panel state and
 * composer width. The welcome screen is a class on the same subtree
 * (`.desktop-chat-page.is-empty`, `.desktop-chat-composer__header.has-welcome`),
 * so standing the figure down there needs no geometry either.
 */

const STYLE_ID = 'mascot'

const DEFAULTS = {
  height: 118,
  sink: 5,
  darkDim: 0.85,
}

// 她不是贴在输入框最右侧齐边，而是整体往左让开半个自身宽度：这样她的中线落在输入框右边界上，
// 看起来是“扒在边上”，而不是“挂在边框之外”。数值单位是自身宽度的倍数。
const LEFT_SHIFT = 0.5

type Settings = {
  enabled: boolean
  height: number
  sink: number
  darkDim: number
  dark: boolean
}

function number(value: SettingValue | undefined, fallback: number, min: number, max: number) {
  const parsed = typeof value === 'string' ? Number.parseFloat(value) : value
  return typeof parsed === 'number' && Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback
}

export function activate(context: ExtensionContext) {
  const pluginId = context.extension.id

  const read = async (): Promise<Settings> => {
    const configuration = await context.configuration.get()

    // Appearance comes from the theme API: this plugin already depends on it,
    // and it stays correct when the user switches themes at runtime.
    let dark = false
    try {
      const snapshot = await context.themes.getActive()
      dark = snapshot.active.descriptor.appearance === 'dark'
    }
    catch {
      dark = false
    }

    return {
      enabled: configuration.perchEnabled !== false,
      height: number(configuration.mascotHeight, DEFAULTS.height, 40, 400),
      sink: number(configuration.mascotSink, DEFAULTS.sink, -60, 120),
      darkDim: number(configuration.mascotDarkDim, DEFAULTS.darkDim, 0.3, 1),
      dark,
    }
  }

  const stylesheet = (settings: Settings) => {
    const filter = settings.dark
      // The artwork is high-key: on a dark paper it reads like a lamp, so it
      // gets dimmed — with only a touch of desaturation, to keep the watercolour.
      ? `drop-shadow(0 2px 4px rgb(0 0 0 / 0.35)) brightness(${settings.darkDim}) saturate(0.94)`
      : 'drop-shadow(0 2px 4px rgb(0 0 0 / 0.2))'

    return `
/* Astra & Sol — Q 版助手，趴在输入框右上沿。
   位置全部交给浏览器：相对输入框定位，窗口宽度、右栏开合、输入框居中与否都不需要插件计算。 */
[data-lexora-page="lexora.tasks"] .desktop-chat-composer::after {
  --as-pet-height: ${settings.height}px;
  /* 宽度就是高度乘裁边后的真实比例，比例由 tools/pet.mjs 量出来写进 pet-image.ts。 */
  --as-pet-width: calc(var(--as-pet-height) * ${PET_ASPECT.toFixed(4)});
  content: "";
  position: absolute;
  right: calc(14px + var(--as-pet-width) * ${LEFT_SHIFT});
  bottom: 100%;
  width: var(--as-pet-width);
  height: var(--as-pet-height);
  margin-bottom: ${-settings.sink}px;
  background-image: url("${PET_IMAGE}");
  background-repeat: no-repeat;
  background-position: center bottom;
  background-size: contain;
  filter: ${filter};
  pointer-events: none;
  user-select: none;
  z-index: 3;
}

/* 新任务页：输入框浮在中间，宿主自己也在那里放了一个形象，我们让开。 */
[data-lexora-page="lexora.tasks"] .desktop-chat-page.is-empty .desktop-chat-composer::after,
[data-lexora-page="lexora.tasks"] .desktop-chat-composer-frame:has(.desktop-chat-composer__header.has-welcome) .desktop-chat-composer::after {
  display: none;
}
`
  }

  const apply = async () => {
    const settings = await read()
    if (!settings.enabled) {
      await context.window.styles.remove(STYLE_ID)
      return
    }
    await context.window.styles.set(STYLE_ID, stylesheet(settings))
  }

  // Inject now; the host drops injected styles when the window reloads, so this
  // runs again on every activation.
  void apply()

  context.subscriptions.add(context.configuration.onChange(() => {
    void apply()
  }))
  context.subscriptions.add(context.themes.onDidChange(() => {
    void apply()
  }))

  // Hidden command: no slash candidate in the composer. It exists so the
  // `extension.actions` menu has something to call — that menu is also the
  // trigger that activates this plugin in the first place.
  context.subscriptions.add(context.commands.register(`${pluginId}.reapply`, async () => {
    await apply()
    return { ok: true }
  }))
}