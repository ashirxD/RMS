import type { ReactElement } from 'react';
import { Button } from 'react-bootstrap';
import { useNavigate } from 'react-router';

import { ROUTES } from '@/routes/paths';

export function NotFoundPage(): ReactElement {
  const navigate = useNavigate();

  return (
    <div className="centered-message">
      <p className="centered-message__code">404</p>
      <h1 className="centered-message__title">Screen not found</h1>
      <p className="centered-message__body">
        This screen does not exist, or belongs to a module that has not been released yet.
      </p>
      <Button
        variant="primary"
        onClick={() => {
          void navigate(ROUTES.DASHBOARD, { replace: true });
        }}
      >
        Return to dashboard
      </Button>
    </div>
  );
}
