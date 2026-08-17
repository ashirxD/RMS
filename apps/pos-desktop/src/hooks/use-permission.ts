import { useCallback } from 'react';

import type { Permission } from '@/domain/user/permissions';
import { AUTH_ENABLED } from '@/store/session-context';

import { useSession } from './use-session';

/**
 * May the current operator perform this action?
 *
 * Answers `true` for everything while {@link AUTH_ENABLED} is `false`, so the
 * call sites written today are inert rather than obstructive. They still run on
 * every render, which is what stops them rotting before authentication lands.
 *
 * This gates the *interface*, never the data. Hiding a button is a courtesy to
 * the operator, not a security control: the renderer is sandboxed but it is
 * still the client, and the enforcement that matters belongs in the IPC router
 * where every channel passes through one check. That gap is recorded as audit
 * finding V-2 and is not closed by this milestone.
 */
export function usePermission(permission: Permission): boolean {
  const session = useSession();

  if (!AUTH_ENABLED) {
    return true;
  }

  return session.permissions.includes(permission);
}

/**
 * The same question as a reusable predicate, for filtering a list.
 *
 * Necessary because a hook cannot be called in a loop: the navigation bar has
 * to test one permission per entry, which `usePermission` structurally cannot
 * do. An `undefined` permission means "unrestricted" so an entry every operator
 * may reach simply omits the field.
 */
export function usePermissionCheck(): (permission?: Permission) => boolean {
  const session = useSession();

  return useCallback(
    (permission?: Permission): boolean => {
      if (permission === undefined || !AUTH_ENABLED) {
        return true;
      }
      return session.permissions.includes(permission);
    },
    [session],
  );
}
