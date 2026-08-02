import { useState, type ReactElement, type SyntheticEvent } from 'react';
import { Alert, Button, Form } from 'react-bootstrap';
import { FiLogIn } from 'react-icons/fi';
import { useNavigate } from 'react-router';

import { ROUTES } from '@/routes/paths';

/**
 * Placeholder sign-in screen.
 *
 * Sprint 1 scope is the shell only: there is no credential check, no session
 * and no persistence, and the form deliberately does not pretend otherwise.
 *
 * When authentication lands it will follow the same path as every other
 * feature — an `AuthClient` obtained from `useServices()`, calling an
 * `auth:sign-in` channel backed by a main-process `AuthService` that verifies a
 * PIN against the local SQLite staff table. Offline sign-in is mandatory: a
 * cashier must be able to start a shift with the internet down.
 */
export function LoginPage(): ReactElement {
  const navigate = useNavigate();
  const [operatorId, setOperatorId] = useState('');

  function handleSubmit(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    void navigate(ROUTES.DASHBOARD);
  }

  return (
    <>
      <Alert variant="warning" className="mb-4">
        <strong>Placeholder screen.</strong> Credentials are not verified in Sprint 1 — any input
        opens the dashboard.
      </Alert>

      <Form onSubmit={handleSubmit} noValidate>
        <Form.Group className="mb-3" controlId="operatorId">
          <Form.Label>Operator ID</Form.Label>
          <Form.Control
            type="text"
            value={operatorId}
            onChange={(event) => {
              setOperatorId(event.currentTarget.value);
            }}
            placeholder="e.g. 1042"
            autoComplete="off"
            autoFocus
          />
        </Form.Group>

        <Form.Group className="mb-4" controlId="operatorPin">
          <Form.Label>PIN</Form.Label>
          <Form.Control type="password" placeholder="••••" autoComplete="off" />
          <Form.Text className="text-muted">
            A numeric PIN keeps sign-in fast on a touchscreen during service.
          </Form.Text>
        </Form.Group>

        <Button type="submit" variant="primary" size="lg" className="w-100">
          <FiLogIn aria-hidden className="me-2" />
          Start shift
        </Button>
      </Form>
    </>
  );
}
