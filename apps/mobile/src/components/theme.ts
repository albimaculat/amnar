// Colors for props that cannot take a className (SVG strokes, native header options).
// Values mirror packages/tokens/theme.css, the source of truth.
export const color = {
  bg: '#000',
  fg: '#fff',
  mid: '#9a9a9a',
  dim: '#5c5c5c',
  held: '#6b6b6b',
  off: '#444',
  line: '#1c1c1c',
  line2: '#2a2a2a',
  raised: '#0d0d0d',
  sheet: '#0b0b0b',
  ttl: '#5ad08a',
} as const;

/** Lit, muted by a master switch (held), or off. */
export const iconColor = (state: 'on' | 'held' | 'off') =>
  state === 'on' ? color.fg : state === 'held' ? color.held : color.dim;

export const tabular = { fontVariant: ['tabular-nums' as const] };
