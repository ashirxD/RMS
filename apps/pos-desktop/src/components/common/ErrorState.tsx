import type { ReactElement } from 'react';
import { Alert, Button } from 'react-bootstrap';

interface ErrorStateProps {
  /**
   * Operator-facing copy, already resolved.
   *
   * The caller passes a string rather than an `AppError` on purpose: deciding
   * what an operator should be told about a failure is a screen's judgement,
   * and `useRemoteResource` / `useAsyncValue` have already made it by the time
   * they hand over an `errorMessage`.
   */
  readonly message: string;
  /**
   * Renders the dismiss control.
   *
   * Omit for a failure the operator cannot clear — a screen that could not load
   * at all has nothing to reveal underneath the alert.
   */
  readonly onDismiss?: () => void;
  /** Renders a retry action beneath the message. */
  readonly onRetry?: () => void;
  readonly retryLabel?: string;
  readonly className?: string;
}

/**
 * The standard failure presentation: a Bootstrap danger alert, optionally
 * dismissible, optionally offering a retry.
 *
 * Extracted from the eight near-identical alerts spread across the four
 * existing screens. The two shapes they used — a blocking alert that replaces
 * the page, and a dismissible one above content that still rendered — are the
 * same component with and without `onDismiss`.
 */
export function ErrorState({
  message,
  onDismiss,
  onRetry,
  retryLabel = 'Try again',
  className,
}: ErrorStateProps): ReactElement {
  /*
   * Spread, rather than `onClose={onDismiss}` directly.
   *
   * react-bootstrap declares `onClose` without `| undefined`, so under
   * `exactOptionalPropertyTypes` passing an explicitly-undefined handler is a
   * compile error. Omitting both props together is the honest expression of
   * "this alert is not dismissible", and it keeps the strict setting intact.
   */
  const dismissProps = onDismiss === undefined ? {} : { dismissible: true, onClose: onDismiss };

  return (
    <Alert variant="danger" className={className} {...dismissProps}>
      {message}
      {onRetry !== undefined && (
        <div className="mt-2">
          <Button variant="outline-danger" size="sm" onClick={onRetry}>
            {retryLabel}
          </Button>
        </div>
      )}
    </Alert>
  );
}
