import { z } from 'zod';

// Flash output in Godox terms. Mirrors `amnar_protocol::Power` / `TtlComp` in Rust.

/** Manual power in tenths of a stop below full: 0 = 1/1, 30 = 1/8, 80 = 1/256, 90 = 1/512. */
export const PowerSchema = z.number().int().min(0).max(90).brand<'Power'>();
export type Power = z.infer<typeof PowerSchema>;

/** TTL compensation in tenths of a stop, -30..30. */
export const TtlSchema = z.number().int().min(-30).max(30).brand<'Ttl'>();
export type Ttl = z.infer<typeof TtlSchema>;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const FULL = PowerSchema.parse(0);
/** Bottom of the fader scale (1/256); a few studio heads go to 1/512. */
export const SCALE_FLOOR = PowerSchema.parse(80);

export const power = (tenths: number): Power => PowerSchema.parse(clamp(Math.round(tenths), 0, 90));
export const ttl = (tenths: number): Ttl => TtlSchema.parse(clamp(Math.round(tenths), -30, 30));

/** `1/8 +0.3`, as on the trigger LCD. */
export function fraction(p: Power): string {
  const den = 2 ** Math.ceil(p / 10);
  const plus = (10 - (p % 10)) % 10;
  return plus ? `1/${den} +0.${plus}` : `1/${den}`;
}

/** 10-stop scale: 10.0 = full power, 2.0 = 1/256. */
export const stopScale = (p: Power): string => (10 - p / 10).toFixed(1);

export const formatTtl = (t: Ttl): string =>
  `${t > 0 ? '+' : t < 0 ? '−' : ''}${Math.abs(t / 10).toFixed(1)}`;

/** Energy actually released, given the head's full-power rating. */
export const wattSeconds = (p: Power, fullWs: number): number => fullWs * 2 ** (-p / 10);

/** Accepts `1/8`, `1/8+0.3`, `1/8 +.3` or a stop-scale value such as `7.3`. */
export function parsePower(text: string, floor: Power = power(90)): Power | null {
  const s = text.replace(/\s/g, '');
  const m = /^1\/(\d+)(?:\+0?\.(\d))?$/.exec(s);
  if (m) {
    const den = Number(m[1]);
    const stops = Math.round(Math.log2(den));
    if (den < 1 || 2 ** stops !== den) return null;
    return power(Math.min(stops * 10 - Number(m[2] ?? 0), floor));
  }
  const v = Number(s);
  if (!s || Number.isNaN(v) || v < 1 || v > 10) return null;
  return power(Math.min((10 - v) * 10, floor));
}

export function parseTtl(text: string): Ttl | null {
  const v = Number(text.replace(/\s/g, '').replace('−', '-'));
  return Number.isNaN(v) || v < -3 || v > 3 ? null : ttl(v * 10);
}

/** One click of the trigger dial: 0.0 → 0.3 → 0.7 → 1.0 within each stop. */
export function stepThird(p: Power, up: boolean, floor: Power): Power {
  const plus = (10 - (p % 10)) % 10;
  const delta = (up && plus === 3) || (!up && plus === 7) ? 4 : 3;
  return power(clamp(p + (up ? -delta : delta), 0, floor));
}
