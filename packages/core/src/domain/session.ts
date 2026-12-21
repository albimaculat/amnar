import { z } from 'zod';
import { floorOf, isModelId, type FlashModelId } from './catalog';
import { power, PowerSchema, stepThird, ttl, TtlSchema, type Power } from './power';

// Everything the user sets up in the app. The trigger stores mode / power / lamp per group and a
// single beep switch for all flashes; names, models, links and the studio inventory live here
// alone.

export const GROUP_IDS = [
  'A',
  'B',
  'C',
  'D',
  'E',
  'F',
  '0',
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
] as const;
export const GroupIdSchema = z.enum(GROUP_IDS);
export type GroupId = z.infer<typeof GroupIdSchema>;

const ModelIdSchema = z.custom<FlashModelId>(isModelId, 'unknown flash model');

export const LampSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('off') }),
  /** Brightness follows flash power. */
  z.object({ kind: z.literal('prop') }),
  z.object({ kind: z.literal('fixed'), percent: z.union([z.literal(25), z.literal(100)]) }),
]);
export type Lamp = z.infer<typeof LampSchema>;

export const ModeSchema = z.enum(['manual', 'ttl', 'off']);
export type Mode = z.infer<typeof ModeSchema>;

const GroupSchema = z.object({
  id: GroupIdSchema,
  name: z.string().max(24),
  model: ModelIdSchema.nullable(),
  mode: ModeSchema,
  /** Kept while in TTL or off, so switching back restores it. */
  power: PowerSchema,
  ttl: TtlSchema,
  lamp: LampSchema,
});
export type Group = z.infer<typeof GroupSchema>;

export const SessionSchema = z.object({
  groups: z.array(GroupSchema).length(GROUP_IDS.length),
  /** Disjoint sets of groups that move together. */
  links: z.array(z.array(GroupIdSchema).min(2)),
  /** Heads the user owns; the model picker only offers these. */
  studio: z.array(ModelIdSchema),
  /** Trigger-wide switches. `beep` is the only beep control the hardware honours (tested on a
   *  GDBH trigger): the per-group beep byte is ignored, as Godox documents a single beeper. */
  master: z.object({ lamp: z.boolean(), beep: z.boolean(), standby: z.boolean() }),
  /** How many groups the UI shows (A first, then B ... 9). Hidden groups go to the trigger as
   *  off, like the Godox app does. Defaults keep older stored sessions readable. */
  visibleCount: z.number().int().min(1).max(16).default(6),
  /** UI language; English unless the user picks Romanian in settings. */
  language: z.enum(['en', 'ro']).default('en'),
});
export type Session = z.infer<typeof SessionSchema>;

export function initialSession(): Session {
  return {
    groups: GROUP_IDS.map((id, i) => ({
      id,
      name: '',
      model: null,
      mode: i < 3 ? 'manual' : 'off',
      power: power(40),
      ttl: ttl(0),
      lamp: { kind: 'off' },
    })),
    links: [],
    studio: [],
    master: { lamp: true, beep: true, standby: false },
    visibleCount: 6,
    language: 'en',
  };
}

export type Action =
  | { type: 'setPower'; id: GroupId; power: number }
  | { type: 'setTtl'; id: GroupId; ttl: number }
  | { type: 'nudge'; id: GroupId; tenths: number }
  | { type: 'stepThird'; id: GroupId; up: boolean }
  | { type: 'shiftAll'; tenths: number }
  | { type: 'setBrightest'; power: number }
  | { type: 'setMode'; id: GroupId; mode: Mode }
  | { type: 'setLamp'; id: GroupId; lamp: Lamp }
  | { type: 'cycleLamp'; id: GroupId }
  | { type: 'rename'; id: GroupId; name: string }
  | { type: 'setModel'; id: GroupId; model: FlashModelId | null }
  | { type: 'toggleLink'; a: GroupId; b: GroupId }
  | { type: 'toggleOwned'; model: FlashModelId }
  | { type: 'setMaster'; patch: Partial<Session['master']> }
  | { type: 'setVisibleCount'; count: number }
  | { type: 'setLanguage'; language: Session['language'] };

export const LAMP_CYCLE: readonly Lamp[] = [
  { kind: 'off' },
  { kind: 'prop' },
  { kind: 'fixed', percent: 25 },
  { kind: 'fixed', percent: 100 },
];

export const sameLamp = (a: Lamp, b: Lamp) =>
  a.kind === b.kind && (a.kind !== 'fixed' || (b.kind === 'fixed' && a.percent === b.percent));

export const groupOf = (s: Session, id: GroupId): Group => {
  const g = s.groups.find((x) => x.id === id);
  if (!g) throw new Error(`missing group ${id}`);
  return g;
};

export const linkOf = (s: Session, id: GroupId): GroupId[] | null =>
  s.links.find((l) => l.includes(id)) ?? null;

/** Groups shown in the UI, in display order. */
export const visibleGroups = (s: Session): Group[] => s.groups.slice(0, s.visibleCount);

export const isVisible = (s: Session, id: GroupId) => GROUP_IDS.indexOf(id) < s.visibleCount;

/** Brightest visible manual group's power, or null when none is in manual. */
export function brightest(s: Session): Power | null {
  const manual = visibleGroups(s).filter((g) => g.mode === 'manual');
  return manual.length ? power(Math.min(...manual.map((g) => g.power))) : null;
}

/** Signed brightness in tenths of a stop, comparable before and after an edit. */
const brightness = (g: Group) => (g.mode === 'ttl' ? g.ttl : -g.power);

/** Moves groups by `tenths` (positive = brighter) without breaking their ratio: the move is
 *  clamped so no manual group passes full power or its head's floor. */
function shift(groups: Group[], tenths: number) {
  const manual = groups.filter((g) => g.mode === 'manual');
  if (manual.length) {
    const up = Math.min(...manual.map((g) => g.power));
    const down = Math.min(...manual.map((g) => floorOf(g.model) - g.power));
    tenths = Math.max(-down, Math.min(up, tenths));
  }
  for (const g of groups) {
    if (g.mode === 'manual') g.power = power(g.power - tenths);
    else if (g.mode === 'ttl') g.ttl = ttl(g.ttl + tenths);
  }
}

/** Applies a brightness edit to one group, then replays the same delta on its linked partners. */
function edit(s: Session, id: GroupId, mutate: (g: Group) => void) {
  const g = groupOf(s, id);
  const before = brightness(g);
  const mode = g.mode;
  mutate(g);
  const link = linkOf(s, id);
  const delta = brightness(g) - before;
  if (!link || g.mode !== mode || delta === 0) return;
  // Undo, then move the whole link together so the clamp sees every member.
  if (g.mode === 'manual') g.power = power(g.power + delta);
  else g.ttl = ttl(g.ttl - delta);
  shift(
    link.map((x) => groupOf(s, x)),
    delta,
  );
}

function toggleLink(s: Session, a: GroupId, b: GroupId) {
  const la = linkOf(s, a);
  const lb = linkOf(s, b);
  if (la && la === lb) {
    la.splice(la.indexOf(b), 1);
    if (la.length < 2) s.links.splice(s.links.indexOf(la), 1);
  } else if (la && lb) {
    la.push(...lb);
    s.links.splice(s.links.indexOf(lb), 1);
  } else if (la) la.push(b);
  else if (lb) lb.push(a);
  else s.links.push([a, b]);
}

/** Deep copy without structuredClone, which Hermes lacks. */
const clone = (s: Session): Session => ({
  groups: s.groups.map((g) => ({ ...g, lamp: { ...g.lamp } })),
  links: s.links.map((l) => [...l]),
  studio: [...s.studio],
  master: { ...s.master },
  visibleCount: s.visibleCount,
  language: s.language,
});

/** Pure reducer: returns a new session. Cheap enough to clone on every fader move. */
export function reduce(prev: Session, action: Action): Session {
  const s = clone(prev);
  switch (action.type) {
    case 'setPower':
      edit(s, action.id, (g) => {
        if (g.mode === 'off') g.mode = 'manual';
        g.power = power(Math.min(action.power, floorOf(g.model)));
      });
      break;
    case 'setTtl':
      edit(s, action.id, (g) => (g.ttl = ttl(action.ttl)));
      break;
    case 'nudge':
      edit(s, action.id, (g) => {
        if (g.mode === 'manual')
          g.power = power(Math.min(g.power - action.tenths, floorOf(g.model)));
        else if (g.mode === 'ttl') g.ttl = ttl(g.ttl + action.tenths);
      });
      break;
    case 'stepThird':
      edit(s, action.id, (g) => {
        if (g.mode === 'manual') g.power = stepThird(g.power, action.up, floorOf(g.model));
        else if (g.mode === 'ttl') g.ttl = ttl(g.ttl + (action.up ? 3 : -3));
      });
      break;
    case 'shiftAll':
      shift(visibleGroups(s), action.tenths);
      break;
    case 'setBrightest': {
      const current = brightest(s);
      if (current !== null) shift(visibleGroups(s), current - action.power);
      break;
    }
    case 'setMode':
      groupOf(s, action.id).mode = action.mode;
      break;
    case 'setLamp':
      groupOf(s, action.id).lamp = action.lamp;
      break;
    case 'cycleLamp': {
      const g = groupOf(s, action.id);
      const i = LAMP_CYCLE.findIndex((l) => sameLamp(l, g.lamp));
      g.lamp = LAMP_CYCLE[(i + 1) % LAMP_CYCLE.length] ?? { kind: 'off' };
      break;
    }
    case 'rename':
      groupOf(s, action.id).name = action.name.trim().slice(0, 24);
      break;
    case 'setModel': {
      const g = groupOf(s, action.id);
      g.model = action.model;
      g.power = power(Math.min(g.power, floorOf(g.model)));
      break;
    }
    case 'toggleLink':
      if (action.a !== action.b) toggleLink(s, action.a, action.b);
      break;
    case 'toggleOwned': {
      const i = s.studio.indexOf(action.model);
      if (i >= 0) {
        s.studio.splice(i, 1);
        for (const g of s.groups) if (g.model === action.model) g.model = null;
      } else s.studio.push(action.model);
      break;
    }
    case 'setMaster':
      s.master = { ...s.master, ...action.patch };
      break;
    case 'setVisibleCount':
      s.visibleCount = Math.min(16, Math.max(1, Math.round(action.count)));
      break;
    case 'setLanguage':
      s.language = action.language;
      break;
    default: {
      const _exhaustive: never = action;
      return _exhaustive;
    }
  }
  return s;
}

/** Restores a stored session; anything unreadable falls back to a fresh one.
 *  Storage itself is the app's job (localStorage on desktop, MMKV on mobile). */
export function parseSession(raw: unknown): Session {
  const parsed = SessionSchema.safeParse(raw);
  return parsed.success ? parsed.data : initialSession();
}
