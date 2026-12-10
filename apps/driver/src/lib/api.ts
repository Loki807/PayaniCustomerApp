import { createPayaniApi } from '@payani/api';
import { i18next } from '@payani/i18n';

import { useSession } from '../stores/session';
import { apiUrl } from './config';

/** The one API client of the app; tokens live in the session store. */
export const api = createPayaniApi({
  baseUrl: apiUrl,
  language: () => i18next.language || 'en',
  tokens: {
    get: () => useSession.getState().tokens,
    set: (tokens) => useSession.getState().setTokens(tokens),
  },
  onRefreshed: (response) => useSession.getState().setUser(response.user),
  onSignedOut: () => useSession.getState().signOut(),
});
