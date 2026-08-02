import { useEffect, useState } from 'react';

import { isAppError } from '@rms/shared-utils';

export const ASYNC_STATUS = {
  LOADING: 'loading',
  READY: 'ready',
  ERROR: 'error',
} as const;

export type AsyncStatus = (typeof ASYNC_STATUS)[keyof typeof ASYNC_STATUS];

export type AsyncValue<TValue> =
  | { readonly status: typeof ASYNC_STATUS.LOADING }
  | { readonly status: typeof ASYNC_STATUS.READY; readonly value: TValue }
  | { readonly status: typeof ASYNC_STATUS.ERROR; readonly message: string };

const GENERIC_FAILURE_MESSAGE = 'Something went wrong while loading this information.';

function areDependenciesEqual(left: readonly unknown[], right: readonly unknown[]): boolean {
  return (
    left.length === right.length && left.every((value, index) => Object.is(value, right[index]))
  );
}

/**
 * Run an async producer once per dependency change and expose it as a
 * discriminated union.
 *
 * A union rather than `{ data, loading, error }` because the latter permits
 * impossible states — `loading: true` alongside populated `data` — which is how
 * "flash of stale content" bugs get written. Here a component cannot read
 * `value` without having narrowed to `ready`.
 *
 * Deliberately minimal: no cache, no retry, no deduplication. A data-fetching
 * library is the right answer once there is server state to manage; today the
 * only async source is a local IPC call, and adding one now would be a
 * dependency carried for no benefit.
 */
export function useAsyncValue<TValue>(
  produce: () => Promise<TValue>,
  dependencies: readonly unknown[],
): AsyncValue<TValue> {
  const [state, setState] = useState<AsyncValue<TValue>>({ status: ASYNC_STATUS.LOADING });
  const [settledFor, setSettledFor] = useState(dependencies);

  /*
   * Reset during render, not inside the effect.
   *
   * React's documented way to adjust state in response to changed inputs: the
   * component re-runs immediately with the new state before anything is
   * committed, so the stale value is never painted. Calling `setState` from an
   * effect body would instead commit the old value first and then trigger a
   * second render pass to replace it.
   */
  if (!areDependenciesEqual(settledFor, dependencies)) {
    setSettledFor(dependencies);
    setState({ status: ASYNC_STATUS.LOADING });
  }

  useEffect(() => {
    let active = true;

    produce()
      .then((value) => {
        if (active) {
          setState({ status: ASYNC_STATUS.READY, value });
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setState({
            status: ASYNC_STATUS.ERROR,
            message: isAppError(error) ? error.message : GENERIC_FAILURE_MESSAGE,
          });
        }
      });

    // Guards against setting state after unmount, and against a slow first
    // request overwriting the result of a faster second one.
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the caller owns the dependency list
  }, dependencies);

  return state;
}
