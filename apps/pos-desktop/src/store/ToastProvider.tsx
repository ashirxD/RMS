import { useCallback, useMemo, useState, type ReactElement, type ReactNode } from 'react';

import { createId } from '@rms/shared-utils';

import { ToastHost } from '@/components/common/ToastHost';

import {
  ToastContext,
  TOAST_TONES,
  type ToastApi,
  type ToastMessage,
  type ToastTone,
} from './toast-context';

interface ToastProviderProps {
  readonly children: ReactNode;
}

/**
 * Owns the toast queue and renders the host alongside the tree.
 *
 * A provider rather than a module-level singleton so that toasts raised by one
 * window belong to that window, and so a component can be rendered in
 * isolation — in a test, or a workbench — without a global queue following it.
 *
 * Ids come from `createId()` (UUIDv7) rather than an incrementing counter:
 * React needs a key that is stable across re-renders and unique across the
 * whole session, and a counter reset by a remount would collide.
 */
export function ToastProvider({ children }: ToastProviderProps): ReactElement {
  const [toasts, setToasts] = useState<readonly ToastMessage[]>([]);

  const dismiss = useCallback((id: string): void => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const show = useCallback((message: string, tone: ToastTone = TOAST_TONES.INFO): void => {
    setToasts((current) => [...current, { id: createId(), tone, message }]);
  }, []);

  const api = useMemo<ToastApi>(() => ({ show, dismiss }), [show, dismiss]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <ToastHost toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}
