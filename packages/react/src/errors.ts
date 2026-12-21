import { TransportError, WrongPasswordError } from '@amnar/core';
import { i18n } from '@amnar/i18n';

/** User-facing text for any error, in the current language. Errors from Tauri arrive as plain
 *  strings, from ble-plx as Error objects; known codes are translated. */
export function errorMessage(e: unknown): string {
  if (e instanceof WrongPasswordError) return i18n.t('errors.wrongPassword');
  if (e instanceof TransportError) {
    switch (e.code) {
      case 'bluetoothOff':
        return i18n.t('errors.bluetoothOff');
      case 'bluetoothTimeout':
        return i18n.t('errors.bluetoothTimeout');
      case 'noPermission':
        return i18n.t('errors.noPermission');
      case 'unsupported':
        return i18n.t('errors.unsupported');
      case 'triggerGone':
        return i18n.t('errors.triggerGone', { name: e.detail.name ?? '' });
      default: {
        const _exhaustive: never = e.code;
        return _exhaustive;
      }
    }
  }
  return typeof e === 'string' ? e : e instanceof Error ? e.message : String(e);
}
