import type { ReactElement } from 'react';
import { Badge, Card, Col, Placeholder, Row, Table } from 'react-bootstrap';
import type { IconType } from 'react-icons';
import { FiCloud, FiDatabase, FiPrinter, FiShoppingBag } from 'react-icons/fi';

import { formatLocal } from '@rms/shared-utils';

import { ErrorState } from '@/components/common/ErrorState';
import { PageHeader } from '@/components/common/PageHeader';
import { useAppInfo } from '@/hooks/use-app-info';
import { ASYNC_STATUS } from '@/hooks/use-async-value';

interface ModuleStatus {
  readonly name: string;
  readonly icon: IconType;
  readonly sprint: number;
  readonly summary: string;
}

const PLATFORM_MODULES: readonly ModuleStatus[] = [
  {
    name: 'Order Taking',
    icon: FiShoppingBag,
    sprint: 2,
    summary: 'Menu browsing, ticket building and payment capture, entirely offline.',
  },
  {
    name: 'Local Storage',
    icon: FiDatabase,
    sprint: 2,
    summary: 'SQLite as the source of truth, with migrations and repository adapters.',
  },
  {
    name: 'Receipt Printing',
    icon: FiPrinter,
    sprint: 3,
    summary: 'ESC/POS output to the attached thermal printer, with a reprint queue.',
  },
  {
    name: 'Cloud Sync',
    icon: FiCloud,
    sprint: 4,
    summary: 'Outbox replication to the backend whenever connectivity returns.',
  },
];

/**
 * Placeholder dashboard.
 *
 * The application-information card is not decoration: it is the end-to-end
 * proof that the architecture is wired correctly. Rendering it exercises
 * component → hook → `SystemClient` → preload bridge → IPC router → schema
 * validation → `SystemService`, and back through the `Result` envelope. If any
 * link in that chain is broken, this card shows the error instead of the data.
 */
export function DashboardPage(): ReactElement {
  const appInfo = useAppInfo();

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Sprint 1 delivers the application foundation. Business modules follow."
      />

      <Row className="g-4">
        <Col xl={5} lg={6}>
          <Card className="h-100">
            <Card.Header as="h2" className="h6 mb-0">
              Runtime information
            </Card.Header>
            <Card.Body>
              {appInfo.status === ASYNC_STATUS.LOADING && (
                <Placeholder as="div" animation="glow" aria-busy="true">
                  <Placeholder xs={12} className="mb-2" />
                  <Placeholder xs={10} className="mb-2" />
                  <Placeholder xs={8} />
                </Placeholder>
              )}

              {appInfo.status === ASYNC_STATUS.ERROR && (
                <ErrorState message={appInfo.message} className="mb-0" />
              )}

              {appInfo.status === ASYNC_STATUS.READY && (
                <Table borderless size="sm" className="mb-0 runtime-table">
                  <tbody>
                    <tr>
                      <th scope="row">Application</th>
                      <td>
                        {appInfo.value.name} v{appInfo.value.version}
                      </td>
                    </tr>
                    <tr>
                      <th scope="row">Environment</th>
                      <td>
                        <Badge bg={appInfo.value.isPackaged ? 'success' : 'warning'}>
                          {appInfo.value.environment}
                        </Badge>
                      </td>
                    </tr>
                    <tr>
                      <th scope="row">Platform</th>
                      <td>
                        {appInfo.value.platform} / {appInfo.value.arch}
                      </td>
                    </tr>
                    <tr>
                      <th scope="row">Electron</th>
                      <td>{appInfo.value.versions.electron}</td>
                    </tr>
                    <tr>
                      <th scope="row">Chromium</th>
                      <td>{appInfo.value.versions.chrome}</td>
                    </tr>
                    <tr>
                      <th scope="row">Node</th>
                      <td>{appInfo.value.versions.node}</td>
                    </tr>
                    <tr>
                      <th scope="row">Started</th>
                      <td>{formatLocal(appInfo.value.startedAt)}</td>
                    </tr>
                  </tbody>
                </Table>
              )}
            </Card.Body>
            <Card.Footer className="text-muted small">
              Delivered over the typed IPC bridge — the renderer holds no privileged access.
            </Card.Footer>
          </Card>
        </Col>

        <Col xl={7} lg={6}>
          <Card className="h-100">
            <Card.Header as="h2" className="h6 mb-0">
              Module roadmap
            </Card.Header>
            <Card.Body className="d-flex flex-column gap-3">
              {PLATFORM_MODULES.map(({ name, icon: Icon, sprint, summary }) => (
                <div key={name} className="module-row">
                  <span className="module-row__icon" aria-hidden>
                    <Icon size={20} />
                  </span>
                  <div className="module-row__body">
                    <div className="module-row__heading">
                      <span className="fw-semibold">{name}</span>
                      <Badge bg="secondary">Sprint {sprint}</Badge>
                    </div>
                    <p className="module-row__summary">{summary}</p>
                  </div>
                </div>
              ))}
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </>
  );
}
