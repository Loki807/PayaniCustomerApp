import { ApiError } from '@payani/api';
import type { TFunction } from 'i18next';

/**
 * A message for the user. Known backend codes have their own translated text (errors.<code with _ for .>);
 * anything else shows the server's own message, which is in English.
 */
export function errorMessage(error: unknown, t: TFunction): string {
  if (error instanceof ApiError) {
    if (error.isNetwork) {
      return t('errors.network');
    }

    const key = `errors.${error.code.replace(/\./g, '_')}`;
    const translated = t(key, { defaultValue: '' });
    if (translated !== '') {
      return translated;
    }

    if (error.status >= 500) {
      return t('errors.server');
    }

    return error.message;
  }

  return t('errors.unknown');
}

export function isApiError(error: unknown, code: string): boolean {
  return error instanceof ApiError && error.code === code;
}
