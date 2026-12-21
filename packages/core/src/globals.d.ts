// The core runs in browsers, Tauri webviews and React Native (Hermes), so it compiles without
// DOM or Node typings. These are the only host globals it relies on.
declare function setTimeout(callback: () => void, ms: number): unknown;
declare function clearTimeout(id: unknown): void;
declare function queueMicrotask(callback: () => void): void;
