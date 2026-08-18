import { useCallback, useState, type ReactElement, type SyntheticEvent } from 'react';
import { Alert, Badge, Button, Card, Col, Form, Row, Table } from 'react-bootstrap';
import { FiSave } from 'react-icons/fi';

import type {
  RestaurantSettingsDto,
  SettingsSnapshotDto,
  UpdateRestaurantSettingsInput,
} from '@rms/shared-types';

import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { LoadingState } from '@/components/common/LoadingState';
import { PageHeader } from '@/components/common/PageHeader';
import { useServices } from '@/hooks/use-services';
import { useRemoteResource } from '@/hooks/use-remote-resource';
import { formatRatePpm } from '@/utils/format';

type FormState = UpdateRestaurantSettingsInput;

/** Drop the server-owned fields; the form only edits what the operator may. */
function toFormState(restaurant: RestaurantSettingsDto): FormState {
  const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...editable } = restaurant;
  return editable;
}

/**
 * Restaurant settings, backed entirely by SQLite.
 *
 * Nothing here is hard-coded: the currency, locale, timezone and every tax rate
 * come from the database and are written back through `SettingsService`.
 */
export function RestaurantSettingsPage(): ReactElement {
  const { settings } = useServices();
  const load = useCallback(() => settings.getSnapshot(), [settings]);
  const resource = useRemoteResource(load);

  const [form, setForm] = useState<FormState | null>(null);
  const [adopted, setAdopted] = useState<SettingsSnapshotDto | null>(null);
  const [saved, setSaved] = useState(false);

  /*
   * Adopt server state during render, not in an effect.
   *
   * React's documented way to reset state when an input changes: the component
   * re-runs immediately with the new state before anything is committed, so the
   * stale form is never painted. An effect would commit the old values first
   * and then trigger a second render pass to replace them.
   */
  if (resource.data !== null && resource.data !== adopted) {
    setAdopted(resource.data);
    setForm(toFormState(resource.data.restaurant));
  }

  function update<TKey extends keyof FormState>(key: TKey, value: FormState[TKey]): void {
    setSaved(false);
    setForm((current) => (current === null ? current : { ...current, [key]: value }));
  }

  function text(key: keyof FormState): string {
    const value = form?.[key];
    return typeof value === 'string' ? value : '';
  }

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (form === null) {
      return;
    }
    const ok = await resource.mutate(() => settings.updateRestaurant(form));
    setSaved(ok);
  }

  if (resource.loading) {
    return <LoadingState label="Loading settings" />;
  }

  if (resource.data === null || form === null) {
    return (
      <ErrorState
        message={resource.errorMessage ?? 'Settings could not be loaded from the local database.'}
      />
    );
  }

  const { taxes, serviceCharges } = resource.data;

  return (
    <>
      <PageHeader
        title="Restaurant settings"
        description="Business identity and trading configuration, stored locally in SQLite."
      />

      {resource.errorMessage !== null && (
        <ErrorState message={resource.errorMessage} onDismiss={resource.clearError} />
      )}
      {saved && (
        <Alert
          variant="success"
          dismissible
          onClose={() => {
            setSaved(false);
          }}
        >
          Settings saved.
        </Alert>
      )}

      <Form onSubmit={(event) => void handleSubmit(event)} noValidate>
        <Row className="g-4">
          <Col xl={7}>
            <Card className="mb-4">
              <Card.Header as="h2" className="h6 mb-0">
                Identity
              </Card.Header>
              <Card.Body>
                <Form.Group className="mb-3" controlId="restaurantName">
                  <Form.Label>Trading name</Form.Label>
                  <Form.Control
                    value={text('name')}
                    onChange={(event) => {
                      update('name', event.currentTarget.value);
                    }}
                    required
                    maxLength={120}
                  />
                </Form.Group>
                <Form.Group className="mb-3" controlId="legalName">
                  <Form.Label>Legal name</Form.Label>
                  <Form.Control
                    value={text('legalName')}
                    onChange={(event) => {
                      update('legalName', event.currentTarget.value);
                    }}
                  />
                </Form.Group>
                <Form.Group className="mb-3" controlId="branchName">
                  <Form.Label>Branch name</Form.Label>
                  <Form.Control
                    value={text('branchName')}
                    onChange={(event) => {
                      update('branchName', event.currentTarget.value);
                    }}
                  />
                  <Form.Text className="text-muted">
                    Optional. This schema holds one till per branch; the name distinguishes them on
                    a receipt.
                  </Form.Text>
                </Form.Group>
                <Row>
                  <Col sm={6}>
                    <Form.Group className="mb-3" controlId="taxRegistrationNumber">
                      <Form.Label>Tax registration number</Form.Label>
                      <Form.Control
                        value={text('taxRegistrationNumber')}
                        onChange={(event) => {
                          update('taxRegistrationNumber', event.currentTarget.value);
                        }}
                      />
                      <Form.Text className="text-muted">Printed on every receipt.</Form.Text>
                    </Form.Group>
                  </Col>
                  <Col sm={6}>
                    <Form.Group className="mb-3" controlId="ntn">
                      <Form.Label>NTN</Form.Label>
                      <Form.Control
                        value={text('ntn')}
                        onChange={(event) => {
                          update('ntn', event.currentTarget.value);
                        }}
                      />
                      <Form.Text className="text-muted">
                        National Tax Number, kept separate from the tax registration number.
                      </Form.Text>
                    </Form.Group>
                  </Col>
                </Row>
                <Form.Check
                  type="switch"
                  id="restaurantIsActive"
                  label="This business is currently trading"
                  checked={form.isActive ?? true}
                  onChange={(event) => {
                    update('isActive', event.currentTarget.checked);
                  }}
                />
              </Card.Body>
            </Card>

            <Card className="mb-4">
              <Card.Header as="h2" className="h6 mb-0">
                Address and contact
              </Card.Header>
              <Card.Body>
                <Form.Group className="mb-3" controlId="addressLine1">
                  <Form.Label>Address line 1</Form.Label>
                  <Form.Control
                    value={text('addressLine1')}
                    onChange={(event) => {
                      update('addressLine1', event.currentTarget.value);
                    }}
                  />
                </Form.Group>
                <Form.Group className="mb-3" controlId="addressLine2">
                  <Form.Label>Address line 2</Form.Label>
                  <Form.Control
                    value={text('addressLine2')}
                    onChange={(event) => {
                      update('addressLine2', event.currentTarget.value);
                    }}
                  />
                </Form.Group>
                <Row>
                  <Col sm={7}>
                    <Form.Group className="mb-3" controlId="city">
                      <Form.Label>City</Form.Label>
                      <Form.Control
                        value={text('city')}
                        onChange={(event) => {
                          update('city', event.currentTarget.value);
                        }}
                      />
                    </Form.Group>
                  </Col>
                  <Col sm={5}>
                    <Form.Group className="mb-3" controlId="postalCode">
                      <Form.Label>Postal code</Form.Label>
                      <Form.Control
                        value={text('postalCode')}
                        onChange={(event) => {
                          update('postalCode', event.currentTarget.value);
                        }}
                      />
                    </Form.Group>
                  </Col>
                </Row>
                <Row>
                  <Col sm={6}>
                    <Form.Group className="mb-3" controlId="phone">
                      <Form.Label>Phone</Form.Label>
                      <Form.Control
                        value={text('phone')}
                        onChange={(event) => {
                          update('phone', event.currentTarget.value);
                        }}
                      />
                    </Form.Group>
                  </Col>
                  <Col sm={6}>
                    <Form.Group className="mb-3" controlId="email">
                      <Form.Label>Email</Form.Label>
                      <Form.Control
                        type="email"
                        value={text('email')}
                        onChange={(event) => {
                          update('email', event.currentTarget.value);
                        }}
                      />
                    </Form.Group>
                  </Col>
                </Row>
                <Row>
                  <Col sm={6}>
                    <Form.Group className="mb-3" controlId="whatsappNumber">
                      <Form.Label>WhatsApp number</Form.Label>
                      <Form.Control
                        value={text('whatsappNumber')}
                        onChange={(event) => {
                          update('whatsappNumber', event.currentTarget.value);
                        }}
                      />
                    </Form.Group>
                  </Col>
                  <Col sm={6}>
                    <Form.Group className="mb-3" controlId="countryCode">
                      <Form.Label>Country code</Form.Label>
                      <Form.Control
                        value={text('countryCode')}
                        onChange={(event) => {
                          update('countryCode', event.currentTarget.value);
                        }}
                      />
                      <Form.Text className="text-muted">ISO 3166-1, e.g. PK.</Form.Text>
                    </Form.Group>
                  </Col>
                </Row>
              </Card.Body>
            </Card>

            <Card>
              <Card.Header as="h2" className="h6 mb-0">
                Receipt
              </Card.Header>
              <Card.Body>
                <Form.Group className="mb-3" controlId="receiptHeader">
                  <Form.Label>Header</Form.Label>
                  <Form.Control
                    as="textarea"
                    rows={2}
                    value={text('receiptHeader')}
                    onChange={(event) => {
                      update('receiptHeader', event.currentTarget.value);
                    }}
                  />
                </Form.Group>
                <Form.Group controlId="receiptFooter">
                  <Form.Label>Footer</Form.Label>
                  <Form.Control
                    as="textarea"
                    rows={2}
                    value={text('receiptFooter')}
                    onChange={(event) => {
                      update('receiptFooter', event.currentTarget.value);
                    }}
                  />
                </Form.Group>
              </Card.Body>
            </Card>
          </Col>

          <Col xl={5}>
            <Card className="mb-4">
              <Card.Header as="h2" className="h6 mb-0">
                Regional
              </Card.Header>
              <Card.Body>
                <Form.Group className="mb-3" controlId="currency">
                  <Form.Label>Currency</Form.Label>
                  <Form.Control value={form.currency} disabled readOnly />
                  <Form.Text className="text-muted">
                    Fixed after setup. Every stored price is an integer in this currency&apos;s
                    minor units, so changing it would reinterpret the whole menu.
                  </Form.Text>
                </Form.Group>
                <Form.Group className="mb-3" controlId="locale">
                  <Form.Label>Display locale</Form.Label>
                  <Form.Control
                    value={text('locale')}
                    onChange={(event) => {
                      update('locale', event.currentTarget.value);
                    }}
                    required
                  />
                  <Form.Text className="text-muted">BCP-47, e.g. en-GB.</Form.Text>
                </Form.Group>
                <Form.Group controlId="timezone">
                  <Form.Label>Time zone</Form.Label>
                  <Form.Control
                    value={text('timezone')}
                    onChange={(event) => {
                      update('timezone', event.currentTarget.value);
                    }}
                    required
                  />
                  <Form.Text className="text-muted">
                    IANA zone. Timestamps are stored in UTC and shown in this zone.
                  </Form.Text>
                </Form.Group>
              </Card.Body>
            </Card>

            <Card className="mb-4">
              <Card.Header as="h2" className="h6 mb-0">
                Tax rates
              </Card.Header>
              <Table borderless size="sm" className="mb-0">
                <thead>
                  <tr>
                    <th scope="col">Code</th>
                    <th scope="col">Rate</th>
                    <th scope="col">Pricing</th>
                  </tr>
                </thead>
                <tbody>
                  {taxes.length === 0 && (
                    <tr>
                      <td colSpan={3} className="py-3">
                        <EmptyState message="No tax rates are configured." />
                      </td>
                    </tr>
                  )}
                  {taxes.map((tax) => (
                    <tr key={tax.id}>
                      <td>
                        {tax.code}
                        {!tax.isActive && (
                          <Badge bg="secondary" className="ms-2">
                            Inactive
                          </Badge>
                        )}
                      </td>
                      <td>{formatRatePpm(tax.ratePpm)}</td>
                      <td>{tax.isInclusive ? 'Inclusive' : 'On top'}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              <Card.Footer className="text-muted small">
                Rates are stored in parts per million, so 8.875% is exact.
              </Card.Footer>
            </Card>

            <Card>
              <Card.Header as="h2" className="h6 mb-0">
                Service charges
              </Card.Header>
              <Table borderless size="sm" className="mb-0">
                <thead>
                  <tr>
                    <th scope="col">Code</th>
                    <th scope="col">Rate</th>
                    <th scope="col">Applies to</th>
                  </tr>
                </thead>
                <tbody>
                  {serviceCharges.length === 0 && (
                    <tr>
                      <td colSpan={3} className="py-3">
                        <EmptyState message="No service charges are configured." />
                      </td>
                    </tr>
                  )}
                  {serviceCharges.map((charge) => (
                    <tr key={charge.id}>
                      <td>
                        {charge.code}
                        {!charge.isActive && (
                          <Badge bg="secondary" className="ms-2">
                            Off
                          </Badge>
                        )}
                      </td>
                      <td>{formatRatePpm(charge.ratePpm)}</td>
                      <td>{charge.scope.replace('_', ' ')}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Card>
          </Col>
        </Row>

        <div className="d-flex justify-content-end mt-4">
          <Button type="submit" variant="primary" size="lg" disabled={resource.busy}>
            <FiSave aria-hidden className="me-2" />
            {resource.busy ? 'Saving…' : 'Save settings'}
          </Button>
        </div>
      </Form>
    </>
  );
}
