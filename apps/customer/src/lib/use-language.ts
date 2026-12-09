import { unwrap } from '@payani/api';
import { i18next, type LanguageCode } from '@payani/i18n';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useSession } from '../stores/session';
import { api } from './api';
import { storage, storageKeys } from './storage';

/**
 * Switches the app language. When signed in, the profile language changes too (stop names and SMS follow it), and
 * the token is refreshed so the services see the new language at once.
 */
export function useLanguage() {
  const { i18n } = useTranslation();
  const [saving, setSaving] = useState(false);

  async function change(language: LanguageCode): Promise<void> {
    setSaving(true);
    try {
      await i18next.changeLanguage(language);
      await storage.set(storageKeys.language, language);
      if (useSession.getState().status === 'signedIn') {
        const profile = await unwrap(api.identity.GET('/api/identity/me'));
        await unwrap(
          api.identity.PUT('/api/identity/me', {
            body: {
              fullName: profile.fullName ?? null,
              email: profile.email ?? null,
              languageCode: language,
            },
          }),
        );
        await api.refresh();
      }
    } finally {
      setSaving(false);
    }
  }

  return { language: i18n.language as LanguageCode, change, saving };
}
