import type { ReactElement, ReactNode } from 'react';
import { Button, Form, Modal } from 'react-bootstrap';

interface FormModalProps {
  readonly show: boolean;
  readonly title: string;
  /**
   * Called after the modal has already cancelled the browser's native submit.
   *
   * The modal owns the form mechanics; the caller owns the action, and never
   * sees the event. A caller running an async save wraps it — `onSubmit={() =>
   * void save()}` — so the floating-promise rule stays satisfied at the call
   * site rather than being swallowed here.
   */
  readonly onSubmit: () => void;
  readonly onCancel: () => void;
  /** The form fields. This component supplies the shell, never the fields. */
  readonly children: ReactNode;
  /** Disables submit and swaps its label while the save is in flight. */
  readonly submitting?: boolean;
  /** Blocks submission for a reason only the caller knows, e.g. a bad field. */
  readonly submitDisabled?: boolean;
  readonly submitLabel?: string;
  readonly submittingLabel?: string;
  readonly cancelLabel?: string;
}

/**
 * The modal shell every admin form shares: header, scrollable body, and a
 * cancel/submit footer wired to a real `<form>`.
 *
 * A real `<form>` rather than a click handler on the submit button, because
 * that is what makes Enter submit from any field — which is how the entry is
 * actually done at speed, and which a button-only modal silently loses.
 *
 * Presentation only. It knows nothing about clients, IPC, services or domain
 * entities, so a caller can render it against any state it likes.
 */
export function FormModal({
  show,
  title,
  onSubmit,
  onCancel,
  children,
  submitting = false,
  submitDisabled = false,
  submitLabel = 'Save',
  submittingLabel = 'Saving…',
  cancelLabel = 'Cancel',
}: FormModalProps): ReactElement {
  return (
    <Modal show={show} onHide={onCancel} centered>
      <Form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        <Modal.Header closeButton>
          <Modal.Title className="h6">{title}</Modal.Title>
        </Modal.Header>
        <Modal.Body>{children}</Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button type="submit" variant="primary" disabled={submitting || submitDisabled}>
            {submitting ? submittingLabel : submitLabel}
          </Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
}
