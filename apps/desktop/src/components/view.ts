import type { Action, GroupId } from '@amnar/core';

export type Dispatch = (action: Action) => void;

/** Which inline editor is open, if any. */
export type Editing = { field: 'value' | 'name'; place: 'strip' | 'focus'; id: GroupId } | null;

export const isEditing = (
  e: Editing,
  field: 'value' | 'name',
  place: 'strip' | 'focus',
  id: GroupId,
) => e !== null && e.field === field && e.place === place && e.id === id;
