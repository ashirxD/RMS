import { useCallback, type ReactElement } from 'react';
import { Badge, Button, Card, Col, Row, Table } from 'react-bootstrap';
import { FiActivity, FiDownload, FiRefreshCw } from 'react-icons/fi';

import { HEALTH_STATUSES, type DatabaseStatusDto, type HealthStatus } from '@rms/shared-types';
import { formatLocal } from '@rms/shared-utils';

import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { LoadingState } from '@/components/common/LoadingState';
import { PageHeader } from '@/components/common/PageHeader';
import { useRemoteResource } from '@/hooks/use-remote-resource';
import { useServices } from '@/hooks/use-services';
import { formatBytes } from '@/utils/format';

const STATUS_VARIANT: Readonly<Record<HealthStatus, string>> = {
  [HEALTH_STATUSES.HEALTHY]: 'success',
  [HEALTH_STATUSES.DEGRADED]: 'warning',
  [HEALTH_STATUSES.UNHEALTHY]: 'danger',
};

/**
 * Database diagnostics.
 *
 * The one screen where a filesystem path is shown deliberately: a support
 * engineer on the phone needs to be able to direct someone to the data folder,
 * and this is an operator-initiated page rather than an error surface.
 */
export function DatabaseStatusPage(): ReactElement {
  const { diagnostics } = useServices();
  const load = useCallback(() => diagnostics.getStatus(), [diagnostics]);
  const status = useRemoteResource<DatabaseStatusDto>(load);

  const loadBackups = useCallback(() => diagnostics.listBackups(), [diagnostics]);
  const backups = useRemoteResource(loadBackups);

  if (status.loading) {
    return <LoadingState label="Checking the database" />;
  }

  if (status.data === null) {
    return <ErrorState message={status.errorMessage ?? 'The database status could not be read.'} />;
  }

  const report = status.data;

  return (
    <>
      <PageHeader
        title="Database status"
        description="Health, schema version, and local backups."
        actions={
          <>
            <Button
              variant="outline-secondary"
              disabled={status.busy}
              onClick={() => void status.mutate(() => diagnostics.runDeepCheck())}
            >
              <FiActivity aria-hidden className="me-2" />
              Full check
            </Button>
            <Button
              variant="outline-primary"
              disabled={backups.busy}
              onClick={() =>
                void backups.mutate(async () => {
                  await diagnostics.createBackup();
                  return diagnostics.listBackups();
                })
              }
            >
              <FiDownload aria-hidden className="me-2" />
              Back up now
            </Button>
            <Button variant="outline-secondary" onClick={status.reload} aria-label="Refresh">
              <FiRefreshCw aria-hidden />
            </Button>
          </>
        }
      />

      {status.errorMessage !== null && (
        <ErrorState message={status.errorMessage} onDismiss={status.clearError} />
      )}
      {backups.errorMessage !== null && (
        <ErrorState message={backups.errorMessage} onDismiss={backups.clearError} />
      )}

      <Row className="g-4">
        <Col xl={7}>
          <Card className="mb-4">
            <Card.Header className="d-flex align-items-center justify-content-between">
              <span className="h6 mb-0">Health checks</span>
              <Badge bg={STATUS_VARIANT[report.status]}>{report.status}</Badge>
            </Card.Header>
            <Table borderless size="sm" className="mb-0 align-middle">
              <tbody>
                {report.checks.map((check) => (
                  <tr key={check.id}>
                    <td style={{ width: '38%' }}>{check.label}</td>
                    <td>
                      <Badge bg={STATUS_VARIANT[check.status]}>{check.status}</Badge>
                    </td>
                    <td className="text-muted small">{check.detail}</td>
                    <td className="text-end text-muted small">{check.durationMs} ms</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>

          <Card>
            <Card.Header as="h2" className="h6 mb-0">
              Applied upgrades
            </Card.Header>
            <Table borderless size="sm" className="mb-0">
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">Name</th>
                  <th scope="col">Applied</th>
                  <th scope="col">By</th>
                </tr>
              </thead>
              <tbody>
                {report.migrations.map((migration) => (
                  <tr key={migration.version}>
                    <td>{migration.version}</td>
                    <td>
                      {migration.name}
                      {!migration.checksumMatches && (
                        <Badge bg="warning" text="dark" className="ms-2">
                          Differs from build
                        </Badge>
                      )}
                    </td>
                    <td className="text-muted small">{formatLocal(migration.appliedAt)}</td>
                    <td className="text-muted small">{migration.appVersion || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
        </Col>

        <Col xl={5}>
          <Card className="mb-4">
            <Card.Header as="h2" className="h6 mb-0">
              Storage
            </Card.Header>
            <Table borderless size="sm" className="mb-0 runtime-table">
              <tbody>
                <tr>
                  <th scope="row">Schema version</th>
                  <td>
                    {report.schemaVersion}
                    {report.schemaVersion !== report.expectedSchemaVersion && (
                      <Badge bg="warning" text="dark" className="ms-2">
                        expected {report.expectedSchemaVersion}
                      </Badge>
                    )}
                  </td>
                </tr>
                <tr>
                  <th scope="row">Journal mode</th>
                  <td>{report.journalMode}</td>
                </tr>
                <tr>
                  <th scope="row">Database size</th>
                  <td>{formatBytes(report.databaseSizeBytes)}</td>
                </tr>
                <tr>
                  <th scope="row">Write-ahead log</th>
                  <td>{formatBytes(report.walSizeBytes)}</td>
                </tr>
                <tr>
                  <th scope="row">Free disk</th>
                  <td>{formatBytes(report.freeDiskBytes)}</td>
                </tr>
                <tr>
                  <th scope="row">Checked</th>
                  <td>{formatLocal(report.lastCheckedAt)}</td>
                </tr>
                <tr>
                  <th scope="row">Data folder</th>
                  <td className="small selectable text-break">{report.dataDirectory}</td>
                </tr>
              </tbody>
            </Table>
          </Card>

          <Card className="mb-4">
            <Card.Header as="h2" className="h6 mb-0">
              Row counts
            </Card.Header>
            <Table borderless size="sm" className="mb-0">
              <tbody>
                {report.tables.map((table) => (
                  <tr key={table.table}>
                    <td>{table.table}</td>
                    <td className="text-end">{table.rowCount}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>

          <Card>
            <Card.Header as="h2" className="h6 mb-0">
              Backups
            </Card.Header>
            {backups.loading ? (
              <Card.Body className="text-muted small">Loading…</Card.Body>
            ) : backups.data === null || backups.data.backups.length === 0 ? (
              <Card.Body>
                <EmptyState message="No backups yet." />
              </Card.Body>
            ) : (
              <Table borderless size="sm" className="mb-0">
                <tbody>
                  {backups.data.backups.map((backup) => (
                    <tr key={backup.fileName}>
                      <td>
                        <div className="small">{formatLocal(backup.createdAt)}</div>
                        <div className="text-muted small">{backup.reason}</div>
                      </td>
                      <td className="text-end small">{formatBytes(backup.sizeBytes)}</td>
                      <td className="text-end">
                        <Badge bg={backup.verified ? 'success' : 'danger'}>
                          {backup.verified ? 'verified' : 'unusable'}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
            {backups.data !== null && (
              <Card.Footer className="text-muted small">
                Keeping the {backups.data.retentionCount} most recent, verified first.
              </Card.Footer>
            )}
          </Card>
        </Col>
      </Row>
    </>
  );
}
