import { useCallback, useEffect, useRef, useState } from 'react';

import { isAppError } from '@rms/shared-utils';

const GENERIC_FAILURE = 'Something went wrong. Please try again.';

export interface RemoteResource<TValue> {
  readonly data: TValue | null;
  readonly loading: boolean;
  /** True while a mutation is in flight. Reads and writes are tracked apart. */
  readonly busy: boolean;
  readonly errorMessage: string | null;
  reload: () => void;
  /**
   * Run a mutation that returns the new state of the resource.
   *
   * Returns whether it succeeded, so a form can decide whether to close.
   * The mutation's own result replaces local state — there is no optimistic
   * update, because for till data a screen that disagrees with the database is
   * worse than a screen that takes another 5 ms.
   */
  mutate: (action: () => Promise<TValue>) => Promise<boolean>;
  clearError: () => void;
}

function describe(error: unknown): string {
  return isAppError(error) ? error.message : GENERIC_FAILURE;
}

/**
 * Load a value once, then let mutations replace it.
 *
 * Deliberately small. There is no cache, no retry and no deduplication — the
 * only source is a local IPC call over a synchronous SQLite read, so the
 * machinery a data-fetching library brings would be carried for nothing.
 */
export function useRemoteResource<TValue>(load: () => Promise<TValue>): RemoteResource<TValue> {
  const [data, setData] = useState<TValue | null>(null);
  // Starts true and is only ever cleared by a completed load. `reload()` sets
  // it back before bumping the token, so the effect body never calls setState
  // synchronously — that would commit a render purely to schedule another.
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  // Guards against a resolved request writing state after unmount, and against
  // a slow first load overwriting a faster reload.
  const activeRef = useRef(true);
  useEffect(() => {
    activeRef.current = true;
    return () => {
      activeRef.current = false;
    };
  }, []);

  useEffect(() => {
    let current = true;

    load()
      .then((value) => {
        if (current && activeRef.current) {
          setData(value);
          setErrorMessage(null);
        }
      })
      .catch((error: unknown) => {
        if (current && activeRef.current) {
          setErrorMessage(describe(error));
        }
      })
      .finally(() => {
        if (current && activeRef.current) {
          setLoading(false);
        }
      });

    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- callers recreate `load` every render; the token is what drives reloads
  }, [reloadToken]);

  const reload = useCallback(() => {
    setLoading(true);
    setReloadToken((token) => token + 1);
  }, []);

  const clearError = useCallback(() => {
    setErrorMessage(null);
  }, []);

  const mutate = useCallback(async (action: () => Promise<TValue>): Promise<boolean> => {
    setBusy(true);
    setErrorMessage(null);
    try {
      const value = await action();
      if (activeRef.current) {
        setData(value);
      }
      return true;
    } catch (error) {
      if (activeRef.current) {
        setErrorMessage(describe(error));
      }
      return false;
    } finally {
      if (activeRef.current) {
        setBusy(false);
      }
    }
  }, []);

  return { data, loading, busy, errorMessage, reload, mutate, clearError };
}
