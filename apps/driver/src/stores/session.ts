import { createSessionStore } from '@payani/core';

import { storage, storageKeys } from '../lib/storage';

/** The signed-in owner or driver and their tokens, kept in the secure store. */
export const useSession = createSessionStore(storage, storageKeys.session);
