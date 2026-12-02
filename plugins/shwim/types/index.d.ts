export type Signal = { kind: 'none' | 'done' | 'ask'; at: number }

declare module 'claude-code' {
  interface PluginState {
    shwim: { signal: Signal }
  }
}
