import type { AuthUser } from '@payani/api';

/** Role names from Identity Service's tokens (PayaniRoles in the backend). */
export const roles = { owner: 'Owner', driver: 'Driver' } as const;

export function isOwner(user: AuthUser | null): boolean {
  return user?.roles.includes(roles.owner) ?? false;
}

/** The driver app is for approved owners and their drivers: both carry the owner_id claim. */
export function canUseDriverApp(user: AuthUser | null): boolean {
  return (
    user !== null &&
    (user.roles.includes(roles.owner) || user.roles.includes(roles.driver)) &&
    (user.ownerId ?? null) !== null
  );
}
