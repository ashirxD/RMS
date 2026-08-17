import type { ReactElement } from 'react';
import { Button, Modal } from 'react-bootstrap';

interface ConfirmDialogProps {
  readonly show: boolean;
  readonly title: string;
  /** What is about to happen, in the operator's terms. Name the record. */
  readonly message: string;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
  /** Disables the confirm button and swaps its label while the action runs. */
  readonly busy?: boolean;
  readonly confirmLabel?: string;
  readonly busyLabel?: string;
  readonly cancelLabel?: string;
  /**
   * Renders the confirm button in Bootstrap's `danger` variant.
   *
   * Opt-in rather than the default, so a future "discard unsaved changes?"
   * prompt does not inherit a red button it has not asked for.
   */
  readonly destructive?: boolean;
}

/**
 * A single-question confirmation prompt.
 *
 * Exists because deleting a category or an item was a one-tap, unconfirmed,
 * un-undoable action on a touchscreen a manager uses during service, with the
 * delete control sitting directly beside the "add item" control.
 *
 * Deliberately not a global dialog manager and not an imperative
 * `confirm()`-style promise. The caller owns "what is pending" as ordinary
 * component state, which keeps the pending record visible in React DevTools
 * and makes the busy state the caller already tracks the one this dialog
 * shows.
 */
export function ConfirmDialog({
  show,
  title,
  message,
  onConfirm,
  onCancel,
  busy = false,
  confirmLabel = 'Confirm',
  busyLabel = 'Working…',
  cancelLabel = 'Cancel',
  destructive = false,
}: ConfirmDialogProps): ReactElement {
  return (
    <Modal show={show} onHide={onCancel} centered>
      <Modal.Header closeButton>
        <Modal.Title className="h6">{title}</Modal.Title>
      </Modal.Header>
      <Modal.Body>{message}</Modal.Body>
      <Modal.Footer>
        <Button variant="secondary" onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button variant={destructive ? 'danger' : 'primary'} onClick={onConfirm} disabled={busy}>
          {busy ? busyLabel : confirmLabel}
        </Button>
      </Modal.Footer>
    </Modal>
  );
}
