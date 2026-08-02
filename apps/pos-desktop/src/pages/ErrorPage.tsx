import type { ReactElement } from 'react';
import { Button } from 'react-bootstrap';
import { isRouteErrorResponse, useRouteError } from 'react-router';

import { isAppError } from '@rms/shared-utils';

/**
 * Route-level error boundary.
 *
 * A till that shows a blank white screen mid-service is indistinguishable from
 * a crashed machine, and staff will reboot it — losing whatever was in progress.
 * This boundary guarantees there is always something on screen, always an
 * action, and always a reference the operator can read out to support.
 *
 * `window.location.reload()` is a deliberate exception to the "no direct
 * browser API" convention: recovering from a corrupted React tree requires
 * discarding it entirely, which is precisely what a reload does. In a packaged
 * build this reloads local assets from disk, so it works offline.
 */
export function ErrorPage(): ReactElement {
  const error = useRouteError();

  const detail = isRouteErrorResponse(error)
    ? `${String(error.status)} ${error.statusText}`
    : isAppError(error)
      ? `${error.code}: ${error.message}`
      : error instanceof Error
        ? error.message
        : 'An unexpected error occurred.';

  return (
    <div className="centered-message">
      <h1 className="centered-message__title">Something went wrong</h1>
      <p className="centered-message__body">
        The screen could not be displayed. Orders already saved on this terminal are unaffected.
      </p>
      <pre className="centered-message__detail">{detail}</pre>
      <Button
        variant="primary"
        onClick={() => {
          window.location.reload();
        }}
      >
        Reload the terminal
      </Button>
    </div>
  );
}
