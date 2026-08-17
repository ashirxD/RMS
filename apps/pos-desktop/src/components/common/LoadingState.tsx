import type { ReactElement } from 'react';
import { Spinner } from 'react-bootstrap';

interface LoadingStateProps {
  /**
   * What is being loaded, e.g. "Loading menu".
   *
   * Required, and always the spinner's accessible name. A bare spinner
   * announces nothing to a screen reader, and every existing caller already
   * supplied one — so there is no reason to let a caller omit it.
   */
  readonly label: string;
  /** Rendered beneath the spinner. Omit for the spinner alone. */
  readonly text?: string;
  readonly className?: string;
}

/**
 * The blocking "this screen has not loaded yet" indicator.
 *
 * Extracted from the identical block Menu Management, Restaurant Settings and
 * Database Status each carried inline.
 *
 * Deliberately not also a skeleton. The Dashboard's `<Placeholder>` card is a
 * different presentation for a different situation — one still-loading card on
 * an otherwise populated page — and folding both into one component would mean
 * a prop that switches the entire rendering, which is two components wearing
 * one name.
 */
export function LoadingState({ label, text, className }: LoadingStateProps): ReactElement {
  return (
    <div
      className={`d-flex flex-column align-items-center justify-content-center gap-2 py-5 ${className ?? ''}`}
    >
      <Spinner animation="border" role="status" aria-label={label} />
      {text !== undefined && <p className="text-muted small mb-0">{text}</p>}
    </div>
  );
}
