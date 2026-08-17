import { createContext } from 'react';

/**
 * How loud a toast is.
 *
 * Three tones, not five. A till operator glancing at a corner of the screen
 * mid-service distinguishes "it worked", "it did not" and "here is something";
 * finer gradations are a distinction the reader does not make.
 */
export const TOAST_TONES = {
  SUCCESS: 'success',
  DANGER: 'danger',
  INFO: 'info',
} as const;

export type ToastTone = (typeof TOAST_TONES)[keyof typeof TOAST_TONES];

export interface ToastMessage {
  readonly id: string;
  readonly tone: ToastTone;
  readonly message: string;
}

export interface ToastApi {
  /**
   * Raise a transient notice.
   *
   * For confirmation of something that already succeeded, never for something
   * the operator must act on. An error that blocks the task belongs inline on
   * the screen through `ErrorState`, where it stays put and can be read — a
   * toast that auto-hides is the wrong home for "the order did not save".
   */
  show: (message: string, tone?: ToastTone) => void;
  dismiss: (id: string) => void;
}

/**
 * `null` rather than a no-op implementation, so a `show()` that silently went
 * nowhere is a loud wiring error instead of a message the operator never sees.
 */
export const ToastContext = createContext<ToastApi | null>(null);
