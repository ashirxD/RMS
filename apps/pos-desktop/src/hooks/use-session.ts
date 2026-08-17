import { useContext } from 'react';

import { SessionContext, type Session } from '@/store/session-context';

/**
 * Read the current operator's session.
 *
 * Throws rather than returning `null` so consumers get a non-nullable type,
 * matching {@link useServices}. A missing provider is a wiring bug, not a state
 * components should have to handle — and a hook that silently reported "signed
 * out" when the provider was absent would hide the bug behind an empty
 * navigation bar.
 */
export function useSession(): Session {
  const session = useContext(SessionContext);

  if (session === null) {
    throw new Error('useSession() was called outside of <SessionProvider>.');
  }

  return session;
}
