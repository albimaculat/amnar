import type { en } from './en';

/** Same keys as the English catalog, any string values. */
type Strings<T> = { readonly [K in keyof T]: T[K] extends string ? string : Strings<T[K]> };

export type Messages = Strings<typeof en>;
