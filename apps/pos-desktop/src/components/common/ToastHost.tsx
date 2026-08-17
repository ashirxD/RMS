import type { ReactElement } from 'react';
import { CloseButton, Toast, ToastContainer } from 'react-bootstrap';

import { TOAST_TONES, type ToastMessage } from '@/store/toast-context';

/** Long enough to read a short sentence without watching for it. */
const AUTOHIDE_MS = 5000;

interface ToastHostProps {
  readonly toasts: readonly ToastMessage[];
  readonly onDismiss: (id: string) => void;
}

/**
 * Renders the stack of active toasts.
 *
 * Presentation only — it owns no state and knows nothing about who raised a
 * message. {@link ToastProvider} holds the queue; this draws it.
 *
 * Bottom-right, fixed: the top of a till screen is navigation and the middle is
 * the work, so the bottom corner is the only place a notice can appear without
 * covering something the operator is using.
 *
 * Danger toasts do not auto-hide. A success message the operator misses costs
 * nothing; a failure notice that vanishes before it is read is worse than no
 * notice, because it leaves them believing the action succeeded.
 */
export function ToastHost({ toasts, onDismiss }: ToastHostProps): ReactElement {
  return (
    /*
     * `pe-none` on the container, `pe-auto` on each toast.
     *
     * The container is fixed and always mounted, so with an empty queue its
     * padding alone leaves a ~32px transparent box pinned over the bottom-right
     * corner of the screen. That box would silently swallow clicks on whatever
     * sits under it — which on a till is exactly where a confirm button tends
     * to end up. Disabling pointer events on the container and restoring them
     * per toast means only a visible toast is ever clickable.
     */
    <ToastContainer position="bottom-end" containerPosition="fixed" className="p-3 pe-none">
      {toasts.map(({ id, tone, message }) => {
        const onDark = tone !== TOAST_TONES.INFO;
        return (
          <Toast
            key={id}
            bg={tone}
            className="pe-auto"
            show
            autohide={tone !== TOAST_TONES.DANGER}
            delay={AUTOHIDE_MS}
            onClose={() => {
              onDismiss(id);
            }}
          >
            <div className="d-flex align-items-center">
              <Toast.Body className={onDark ? 'text-white' : undefined}>{message}</Toast.Body>
              {/*
                Two branches rather than `variant={onDark ? 'white' : undefined}`:
                react-bootstrap declares `variant` without `| undefined`, and
                `exactOptionalPropertyTypes` rejects an explicitly-undefined
                optional prop. Same reasoning as `ErrorState`.
              */}
              {onDark ? (
                <CloseButton
                  variant="white"
                  className="me-2 m-auto"
                  aria-label="Dismiss notification"
                  onClick={() => {
                    onDismiss(id);
                  }}
                />
              ) : (
                <CloseButton
                  className="me-2 m-auto"
                  aria-label="Dismiss notification"
                  onClick={() => {
                    onDismiss(id);
                  }}
                />
              )}
            </div>
          </Toast>
        );
      })}
    </ToastContainer>
  );
}
