import { power, type Power } from './power';

// Godox heads the app knows about (mount variants merged), with their minimum power. `ws` is null where Godox
// sells several ratings under one name.

/** Translation keys live under `settings.categories` in @amnar/i18n. */
export type Category = 'portable' | 'studio' | 'speedlite';

const model = <const Id extends string>(
  id: Id,
  name: string,
  category: Category,
  ws: number | null,
  minDenominator: number,
) => ({ id, name, category, ws, floor: power(Math.log2(minDenominator) * 10) });

export const CATALOG = [
  model('ad100pro', 'AD100 Pro', 'portable', 100, 256),
  model('ad200', 'AD200', 'portable', 200, 128),
  model('ad200pro', 'AD200 Pro', 'portable', 200, 256),
  model('ad300pro', 'AD300 Pro', 'portable', 300, 256),
  model('ad360', 'AD360 II', 'portable', 360, 128),
  model('ad400pro', 'AD400 Pro', 'portable', 400, 256),
  model('ad600', 'AD600', 'portable', 600, 256),
  model('ad600b', 'AD600B', 'portable', 600, 256),
  model('ad600bm', 'AD600BM', 'portable', 600, 256),
  model('ad600m', 'AD600M', 'portable', 600, 256),
  model('ad600e', 'AD600E', 'portable', 600, 256),
  model('ad600pro', 'AD600 Pro', 'portable', 600, 256),
  model('ad600pro2', 'AD600 Pro II', 'portable', 600, 256),
  model('ad1200pro', 'AD1200 Pro', 'portable', 1200, 256),
  model('p2400', 'P2400', 'studio', 2400, 512),
  model('q400', 'Quicker 400II M', 'studio', 400, 128),
  model('q600', 'Quicker 600II M', 'studio', 600, 128),
  model('qt1200', 'QT1200II M', 'studio', 1200, 128),
  model('dp3', 'DP III', 'studio', null, 64),
  model('dp2', 'DP II', 'studio', null, 16),
  model('sk2', 'SK II', 'studio', null, 16),
  model('qh2', 'QH II', 'studio', null, 128),
  model('qs2', 'QS II', 'studio', null, 32),
  model('de2', 'DE II', 'studio', null, 32),
  model('ds2', 'DS II', 'studio', null, 32),
  model('se2', 'SE II', 'studio', null, 16),
  model('ms300', 'MS300', 'studio', 300, 32),
  model('gs2', 'GS II', 'studio', null, 32),
  model('v1', 'V1', 'speedlite', 76, 256),
  model('v1pro', 'V1 Pro', 'speedlite', 76, 256),
  model('v350', 'V350', 'speedlite', null, 128),
  model('v860ii', 'V860 II', 'speedlite', null, 256),
  model('v860iii', 'V860 III', 'speedlite', null, 256),
  model('tt685', 'TT685', 'speedlite', null, 128),
  model('tt685ii', 'TT685 II', 'speedlite', null, 256),
  model('tt350', 'TT350', 'speedlite', null, 128),
] as const;

export type FlashModel = (typeof CATALOG)[number];
export type FlashModelId = FlashModel['id'];
export const CATEGORIES: readonly Category[] = ['portable', 'studio', 'speedlite'];

export const isModelId = (v: unknown): v is FlashModelId => CATALOG.some((m) => m.id === v);

export function findModel(id: FlashModelId | null): FlashModel | null {
  return CATALOG.find((m) => m.id === id) ?? null;
}

/** Lowest power a group may be set to: the head's minimum, or 1/256 when unknown. */
export function floorOf(id: FlashModelId | null): Power {
  return findModel(id)?.floor ?? power(80);
}
