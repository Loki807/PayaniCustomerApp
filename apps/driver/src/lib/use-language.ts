import { useLanguageSwitch } from '@payani/core';

import { useSession } from '../stores/session';
import { api } from './api';
import { storage, storageKeys } from './storage';

/** Switches the app language, and the profile language when signed in. */
export function useLanguage() {
  return useLanguageSwitch({ api, session: useSession, storage, storageKey: storageKeys.language });
}
