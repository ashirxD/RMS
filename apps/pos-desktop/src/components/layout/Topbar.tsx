import type { ReactElement } from 'react';
import { Badge, Button } from 'react-bootstrap';
import { FiLogOut, FiWifiOff } from 'react-icons/fi';
import { useNavigate } from 'react-router';

import { env } from '@/config/env';
import { useSession } from '@/hooks/use-session';
import { ROUTES } from '@/routes/paths';

export function Topbar(): ReactElement {
  const navigate = useNavigate();
  const session = useSession();

  return (
    <header className="app-topbar">
      <div className="app-topbar__brand">
        <span className="app-topbar__title">{env.appName}</span>
        <Badge bg="dark" className="app-topbar__module">
          Point of Sale
        </Badge>
      </div>

      <div className="app-topbar__actions">
        {/*
          Static in Sprint 1. It is present from the start because "can this
          till still take orders?" is the single most important thing an
          operator needs to see, and the shell should have a home for it before
          there is a connectivity service to drive it.
        */}
        <span className="app-topbar__status" title="The till operates fully offline">
          <FiWifiOff aria-hidden size={16} />
          <span>Offline-capable</span>
        </span>

        {/*
          Renders nothing until there is a session to read — which is today,
          every time. It exists so the session is *consumed* somewhere in the
          shell rather than merely provided: an insertion point with no reader
          is one nobody notices has broken.
        */}
        {session.user !== null && (
          <span className="small text-white-50">
            {session.user.displayName ?? session.user.fullName}
          </span>
        )}

        <Button
          variant="outline-light"
          size="sm"
          onClick={() => {
            // Clears the session before leaving, so the operational area is
            // genuinely closed rather than merely navigated away from. A no-op
            // while nothing ever signs in.
            session.signOut();
            void navigate(ROUTES.LOGIN);
          }}
        >
          <FiLogOut aria-hidden size={16} className="me-1" />
          Sign out
        </Button>
      </div>
    </header>
  );
}
