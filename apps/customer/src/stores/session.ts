import { createSessionStore } from '@payani/core';

import { storage, storageKeys } from '../lib/storage';

export type { SessionStatus } from '@payani/core';

/** The signed-in customer and their tokens, kept in the secure store. */
export const useSession = createSessionStore(storage, storageKeys.session);
