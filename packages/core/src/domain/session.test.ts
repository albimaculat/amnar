import { describe, expect, it } from 'vitest';
import { fraction, parsePower, parseTtl, power, stepThird, stopScale } from './power';
import {
  brightest,
  groupOf,
  initialSession,
  parseSession,
  reduce,
  type Action,
  type Session,
} from './session';

const run = (s: Session, ...actions: Action[]) => actions.reduce(reduce, s);
const pw = (s: Session, id: Parameters<typeof groupOf>[1]) => groupOf(s, id).power;

describe('power notation', () => {
  it('matches the trigger LCD and the 10-stop scale', () => {
    expect(fraction(power(27))).toBe('1/8 +0.3');
    expect(fraction(power(1))).toBe('1/2 +0.9');
    expect(stopScale(power(27))).toBe('7.3');
    expect(parsePower('1/8+0.3')).toBe(27);
    expect(parsePower('1/8 +.3')).toBe(27);
    expect(parsePower('7.3')).toBe(27);
    expect(parsePower('1/3')).toBeNull();
    expect(parsePower('1/512', power(80))).toBe(80);
    expect(parseTtl('−0.7')).toBe(-7);
  });

  it('steps like the trigger dial', () => {
    const seen: string[] = [];
    let p = power(30);
    for (let i = 0; i < 3; i++) seen.push(fraction((p = stepThird(p, true, power(80)))));
    expect(seen).toEqual(['1/8 +0.3', '1/8 +0.7', '1/4']);
  });
});

describe('session', () => {
  const base = run(
    initialSession(),
    { type: 'setPower', id: 'A', power: 20 },
    { type: 'setPower', id: 'B', power: 50 },
    { type: 'setMode', id: 'C', mode: 'off' },
  );

  it('shifts all manual groups without breaking their ratio', () => {
    const s = run(base, { type: 'shiftAll', tenths: 30 });
    // A can only gain 2 stops before full power, so everyone gains 2.
    expect([pw(s, 'A'), pw(s, 'B')]).toEqual([0, 30]);
    expect(brightest(s)).toBe(0);
  });

  it('moves the brightest group to a target and keeps the others in step', () => {
    const s = run(base, { type: 'setBrightest', power: 40 });
    expect([pw(s, 'A'), pw(s, 'B')]).toEqual([40, 70]);
  });

  it('replays edits on linked groups and stops at the first limit', () => {
    let s = run(
      base,
      { type: 'toggleLink', a: 'A', b: 'B' },
      { type: 'nudge', id: 'B', tenths: -10 },
    );
    expect([pw(s, 'A'), pw(s, 'B')]).toEqual([30, 60]);
    s = run(s, { type: 'setPower', id: 'B', power: 0 });
    // A hits full power after 3 stops, so B stops 3 stops brighter too.
    expect([pw(s, 'A'), pw(s, 'B')]).toEqual([0, 30]);
    s = run(s, { type: 'toggleLink', a: 'A', b: 'B' });
    expect(s.links).toEqual([]);
  });

  it('respects the floor of the chosen head', () => {
    const s = run(
      base,
      { type: 'setModel', id: 'B', model: 'ad200' },
      { type: 'setPower', id: 'B', power: 80 },
    );
    expect(pw(s, 'B')).toBe(70);
  });

  it('moves only the visible groups', () => {
    const s = run(
      base,
      { type: 'setPower', id: 'E', power: 10 },
      { type: 'setVisibleCount', count: 2 },
      { type: 'shiftAll', tenths: -10 },
    );
    expect([pw(s, 'A'), pw(s, 'B'), pw(s, 'E')]).toEqual([30, 60, 10]);
    expect(run(s, { type: 'setVisibleCount', count: 40 }).visibleCount).toBe(16);
  });

  it('reads sessions stored before visible count and language existed', () => {
    const { visibleCount: _, language: __, ...old } = initialSession();
    const restored = parseSession(JSON.parse(JSON.stringify(old)));
    expect([restored.visibleCount, restored.language]).toEqual([6, 'en']);
    expect(reduce(restored, { type: 'setLanguage', language: 'ro' }).language).toBe('ro');
  });

  it('forgets a head removed from the studio', () => {
    const s = run(
      base,
      { type: 'toggleOwned', model: 'ad600pro2' },
      { type: 'setModel', id: 'A', model: 'ad600pro2' },
      { type: 'toggleOwned', model: 'ad600pro2' },
    );
    expect(groupOf(s, 'A').model).toBeNull();
    expect(s.studio).toEqual([]);
  });
});
