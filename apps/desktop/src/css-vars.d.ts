import 'react';

// Lets components set CSS custom properties (e.g. `--fader-color`) without casts.
declare module 'react' {
  interface CSSProperties {
    [key: `--${string}`]: string | number | undefined;
  }
}
