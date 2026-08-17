import type { ReactElement, ReactNode } from 'react';

interface EmptyStateProps {
  /** The one line explaining why there is nothing here. */
  readonly message: string;
  /** Optional heading above the message, for a whole screen rather than a list. */
  readonly title?: string;
  /** Optional action area, e.g. a button that creates the first record. */
  readonly children?: ReactNode;
  readonly className?: string;
}

/**
 * The "nothing to show here" placeholder for a list, table or card body.
 *
 * Muted small text rather than an illustration or an alert: this is the
 * ordinary state of an empty table on a freshly installed till, not a problem,
 * and it should not compete with the content around it for attention.
 *
 * Extracted from the `text-muted small` blocks Menu Management and Database
 * Status each carried inline.
 */
export function EmptyState({ message, title, children, className }: EmptyStateProps): ReactElement {
  return (
    <div className={`text-muted small ${className ?? ''}`}>
      {title !== undefined && <p className="fw-semibold mb-1">{title}</p>}
      <p className="mb-0">{message}</p>
      {children !== undefined && <div className="mt-2">{children}</div>}
    </div>
  );
}
