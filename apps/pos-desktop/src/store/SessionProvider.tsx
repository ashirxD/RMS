import { useCallback, useMemo, useState, type ReactElement, type ReactNode } from 'react';

import type { UserDto } from '@rms/shared-types';

import type { Permission } from '@/domain/user/permissions';

import { SessionContext, type Session } from './session-context';

interface SessionProviderProps {
  readonly children: ReactNode;
}

/**
 * Holds the operator's session for the lifetime of the window.
 *
 * Nothing sets a user yet — there is no sign-in flow, and building one is the
 * authentication milestone's job, not this one. What exists here is the
 * *shape*: state in the right place, a memoised value so consumers do not
 * re-render on unrelated updates, and one obvious seam.
 *
 * That seam is deliberate. When `auth:sign-in` lands, it adds a `signIn` that
 * calls the channel and fills these two pieces of state from the response.
 * Every guard, every navigation filter and every `usePermission` call site
 * starts working at that moment without being touched — which is why they are
 * all being written now, against a session that is always empty, rather than
 * retrofitted onto a shell that never had one.
 *
 * State is not persisted, on purpose. A till that restores a shift across a
 * restart has decided that whoever restarts the machine is whoever was signed
 * in, which is exactly wrong for a shared terminal.
 */
export function SessionProvider({ children }: SessionProviderProps): ReactElement {
  const [user, setUser] = useState<UserDto | null>(null);
  const [permissions, setPermissions] = useState<readonly Permission[]>([]);

  const signOut = useCallback((): void => {
    setUser(null);
    setPermissions([]);
  }, []);

  const session = useMemo<Session>(
    () => ({
      user,
      permissions,
      isAuthenticated: user !== null,
      signOut,
    }),
    [user, permissions, signOut],
  );

  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}
