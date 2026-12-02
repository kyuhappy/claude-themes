import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, ThemeSetArgs, ThemeSound, ThemeStyle } from 'claude-code'

import type { Signal } from '../types'
import { makeColors } from './make-colors.js'

// 쉼: a sage gray made for long hours. Text sits near 11:1, never pure black on white,
// accents are desaturated, and nothing moves until a turn ends.
const { theme, problems } = makeColors({
  label: '쉼',
  id: 'shwim',
  roles: { accent: '#4f7a99', danger: '#b0574a', success: '#5f8a5a', warning: '#a8813a', pro: '#7d6a96' },
  light: {
    gray: {
      anchors: {
        'surface-0': '#e6e5df',
        'surface-1': '#ecebe5',
        'surface-2': '#f1f0ea',
        'text-primary': '#2b2d2a',
        'text-secondary': '#4a4d48',
        'text-muted': '#636760',
      },
    },
  },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#1e2021',
        'surface-1': '#232627',
        'surface-2': '#292c2d',
        'surface-3': '#2e3132',
        'text-primary': '#d6d4cc',
        'text-secondary': '#b3b1a9',
        'text-muted': '#9e9c95',
      },
    },
  },
})

const STYLE: ThemeStyle = {
  Text: { fontFamily: ['sans'], fontSize: 15, lineHeight: 26, letterSpacing: 0.1 },
  Heading: { fontFamily: ['sans'], fontWeight: 'semibold' },
  UserMessage: { backgroundColor: 'surface-2', color: 'text-primary', radius: 8, paddingX: 14, paddingY: 10, shadow: 'none' },
  ToolUse: { fontFamily: ['code'], color: 'text-muted' },
}

// No ambience. Two soft cues, so eyes can rest elsewhere while Claude works.
const SOUND: ThemeSound = {
  cues: {
    done: { layers: [{ wave: 'sine', notes: ['E5', 'B5'], step: 0.14, gain: 0.18, attack: 0.02, release: 1.2 }], reverb: 0.25 },
    ask: { layers: [{ wave: 'sine', notes: ['A4', 'E5'], step: 0.12, gain: 0.16, attack: 0.02, release: 0.9 }], reverb: 0.2 },
  },
}

// A lighter veil than the default, so the signal shows through the panels.
const BASE: ThemeSetArgs = { colors: theme, backdrop: { scene: 'shwim', glass: { blur: 10, opacity: 0.4 } } }

// Set true to toast each signal while checking the glow on Desktop.
const DEBUG = false

const mark = (kind: Signal['kind']): Signal => ({ kind, at: Date.now() })

const signal = atom({ plugin: 'shwim', key: 'signal' } as const, { kind: 'none', at: 0 } as Signal)

// Done is a sage light, ask a warm amber. It glows in from every edge of the window
// and most from the lower third, so the message box can't hide it. It blooms,
// breathes three slow times (0.4 per second, far under any flash limit) and rests
// as a faint frame until the next turn starts. With reduced motion it simply shows
// at its resting strength.
function scene(kind: Signal['kind']): string {
  const glow =
    kind === 'none'
      ? ''
      : `<g class="glow"><rect width="1600" height="1000" fill="url(#v)"/>` +
        `<ellipse cx="800" cy="880" rx="1000" ry="420" fill="url(#g)"/></g>`

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" preserveAspectRatio="none">
<style>
.bg{fill:#e6e5df}
.c{stop-color:#6fa57a}
.c.ask{stop-color:#d39a3e}
@media (prefers-color-scheme: dark){
.bg{fill:#1e2021}
.c{stop-color:#6fa57a}
.c.ask{stop-color:#c4923f}
}
.glow{opacity:.55;animation:wake 10s ease-in-out both}
@keyframes wake{0%{opacity:0}18%{opacity:1}30%{opacity:.65}43%{opacity:1}55%{opacity:.65}68%{opacity:1}80%{opacity:.65}100%{opacity:.55}}
</style>
<defs>
<radialGradient id="v" cx=".5" cy=".5" r=".72"><stop offset=".55" class="c ${kind}" stop-opacity="0"/><stop offset=".85" class="c ${kind}" stop-opacity=".45"/><stop offset="1" class="c ${kind}" stop-opacity=".8"/></radialGradient>
<radialGradient id="g" cx=".5" cy=".5" r=".5"><stop offset="0" class="c ${kind}" stop-opacity=".6"/><stop offset=".6" class="c ${kind}" stop-opacity=".22"/><stop offset="1" class="c ${kind}" stop-opacity="0"/></radialGradient>
</defs>
<rect class="bg" width="1600" height="1000"/>${glow}
</svg>`.replace(/\n/g, '')
}

async function apply($: EngineInterface): Promise<void> {
  let set
  try {
    set = await $.theme.set({ ...BASE, style: STYLE, sound: SOUND })
  } catch (error) {
    $.ui.log(`shwim: full look refused, falling back: ${String(error)}`)
    set = await $.theme.set(BASE)
  }

  if (!set.isDrawn) {
    $.ui.status(set.reason)
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))

    if (unpainted !== undefined) {
      $.ui.toast(unpainted)
    }

    await $.command.register({ name: 'shwim', description: '쉼 테마로 바꾸기 (눈이 편한 세이지 그레이)' })
    await apply($)

    return next(e)
  })

  on('command.run', { command: 'shwim' }, async $ => {
    await apply($)

    return { text: '쉼 테마를 적용했어요.' }
  })

  // Done comes from the main loop's turn ending, so a reload mid-turn can't lose it.
  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      const kind = e.reason === 'aborted' ? 'none' : 'done'
      await update($, signal, () => mark(kind))
      if (DEBUG) {
        $.ui.toast(`쉼 디버그: turn.complete (${e.reason}) → ${kind}`)
      }
    }

    return next(e)
  })

  on('session.state', async ($, e, next) => {
    if (e.status === 'busy') {
      await update($, signal, s => (s.kind === 'none' ? s : mark('none')))
    } else if (e.status === 'waiting') {
      await update($, signal, () => mark('ask'))
      if (DEBUG) {
        $.ui.toast(`쉼 디버그: waiting (${e.waitingFor ?? '?'}) → ask`)
      }
    }

    return next(e)
  })

  // A click on the bare backdrop dismisses the glow.
  on('ui.pointer', async ($, e, next) => {
    await update($, signal, s => (s.kind === 'none' ? s : mark('none')))

    return next(e)
  })

  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    if ((e.surface !== 'desktop' && e.surface !== 'mobile') || e.props.scene !== 'shwim') {
      return next(e)
    }

    const { Svg } = $.ui.resolve(e)
    const { kind } = await read($, signal)
    const alt =
      kind === 'done' ? '작업 완료: 화면 가장자리에 은은한 초록빛이 번집니다' : kind === 'ask' ? '확인 요청: 화면 가장자리에 은은한 호박빛이 번집니다' : '차분한 단색 배경'

    return <Svg source={scene(kind)} alt={alt} isInteractive />
  })
}
