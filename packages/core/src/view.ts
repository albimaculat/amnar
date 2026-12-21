import { findModel, floorOf } from './domain/catalog';
import { formatTtl, fraction, SCALE_FLOOR, stopScale, wattSeconds } from './domain/power';
import type { Action, Group, GroupId, Session } from './domain/session';

// View-model helpers shared by the desktop and mobile UIs: what to show for a group, and how a
// control position maps back to an action. No rendering here.

/** Fader position for a group's current value (0 bottom, 1 top). */
export const levelOf = (g: Group) =>
  g.mode === 'ttl' ? (g.ttl + 30) / 60 : (SCALE_FLOOR - g.power) / SCALE_FLOOR;

/** Turns a fader position back into the matching action. */
export const actionForLevel = (g: Group, level: number): Action =>
  g.mode === 'ttl'
    ? { type: 'setTtl', id: g.id, ttl: level * 60 - 30 }
    : { type: 'setPower', id: g.id, power: SCALE_FLOOR - level * SCALE_FLOOR };

export const bigValue = (g: Group) =>
  g.mode === 'ttl' ? formatTtl(g.ttl) : g.mode === 'off' ? '--' : stopScale(g.power);

/** What the edit field starts with. */
export const editText = (g: Group) =>
  g.mode === 'ttl' ? (g.ttl / 10).toFixed(1) : fraction(g.power).replace(' ', '');

export const energy = (g: Group) => {
  const ws = findModel(g.model)?.ws;
  return g.mode === 'manual' && ws ? Math.round(wattSeconds(g.power, ws)) : null;
};

/** Share of the rail below the head's minimum power. */
export const belowFloor = (g: Group) =>
  (SCALE_FLOOR - Math.min(floorOf(g.model), SCALE_FLOOR)) / SCALE_FLOOR;

export const iconState = (groupOn: boolean, masterOn: boolean) =>
  groupOn ? (masterOn ? 'on' : 'held') : 'off';

export function linkBadge(s: Session, id: GroupId) {
  const i = s.links.findIndex((l) => l.includes(id));
  const link = s.links[i];
  return link ? { number: i + 1, partners: link.filter((x) => x !== id) } : null;
}
