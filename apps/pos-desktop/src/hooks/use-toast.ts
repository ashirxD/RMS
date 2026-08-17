import { useContext } from 'react';

import { ToastContext, type ToastApi } from '@/store/toast-context';

/**
 * Raise transient notices.
 *
 * Throws outside the provider, matching {@link useServices} and
 * {@link useSession}: a `show()` that quietly went nowhere would leave the
 * operator with no feedback and the developer with no error.
 */
export function useToast(): ToastApi {
  const toast = useContext(ToastContext);

  if (toast === null) {
    throw new Error('useToast() was called outside of <ToastProvider>.');
  }

  return toast;
}
