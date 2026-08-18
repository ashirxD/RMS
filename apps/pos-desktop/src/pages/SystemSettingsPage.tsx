import { useCallback, useState, type ReactElement, type SyntheticEvent } from 'react';
import { Button, Card, Col, Form, Row } from 'react-bootstrap';
import { FiSave } from 'react-icons/fi';

import {
  ORDER_TYPES,
  PAYMENT_METHODS,
  UI_THEMES,
  type OrderType,
  type PaymentMethod,
  type SystemSettingsDto,
  type UiTheme,
} from '@rms/shared-types';

import { ErrorState } from '@/components/common/ErrorState';
import { LoadingState } from '@/components/common/LoadingState';
import { PageHeader } from '@/components/common/PageHeader';
import { useRemoteResource } from '@/hooks/use-remote-resource';
import { useServices } from '@/hooks/use-services';
import { useToast } from '@/hooks/use-toast';

const ORDER_TYPE_LABELS: Readonly<Record<OrderType, string>> = {
  [ORDER_TYPES.DINE_IN]: 'Dine in',
  [ORDER_TYPES.TAKEAWAY]: 'Takeaway',
  [ORDER_TYPES.DELIVERY]: 'Delivery',
};

const ORDER_TYPE_OPTIONS: readonly OrderType[] = [
  ORDER_TYPES.DINE_IN,
  ORDER_TYPES.TAKEAWAY,
  ORDER_TYPES.DELIVERY,
];

const PAYMENT_METHOD_LABELS: Readonly<Record<PaymentMethod, string>> = {
  [PAYMENT_METHODS.CASH]: 'Cash',
  [PAYMENT_METHODS.CARD]: 'Card',
  [PAYMENT_METHODS.HOUSE_USE]: 'House use',
};

const PAYMENT_METHOD_OPTIONS: readonly PaymentMethod[] = [
  PAYMENT_METHODS.CASH,
  PAYMENT_METHODS.CARD,
  PAYMENT_METHODS.HOUSE_USE,
];

const THEME_LABELS: Readonly<Record<UiTheme, string>> = {
  [UI_THEMES.SYSTEM]: 'Match the operating system',
  [UI_THEMES.LIGHT]: 'Light',
  [UI_THEMES.DARK]: 'Dark',
};

const THEME_OPTIONS: readonly UiTheme[] = [UI_THEMES.SYSTEM, UI_THEMES.LIGHT, UI_THEMES.DARK];

const MIN_RECEIPT_COPIES = 1;
const MAX_RECEIPT_COPIES = 9;

/**
 * The editable half of `SystemSettingsDto`.
 *
 * `keyboardShortcuts` is deliberately absent. It is a free-form
 * action-to-key map with no defined vocabulary of actions yet — nothing binds
 * a key, and inventing the action names here would be inventing product
 * design. Because `update` is a partial patch, omitting the field leaves
 * whatever is stored completely untouched.
 */
interface FormState {
  defaultOrderType: OrderType;
  defaultPaymentMethod: PaymentMethod;
  autoPrint: boolean;
  askBeforePrint: boolean;
  /** Kept as typed text so the box can be empty mid-edit. */
  receiptCopies: string;
  openCashDrawer: boolean;
  allowDiscounts: boolean;
  allowNegativeInventory: boolean;
  theme: UiTheme;
  language: string;
}

function toFormState(settings: SystemSettingsDto): FormState {
  return {
    defaultOrderType: settings.defaultOrderType,
    defaultPaymentMethod: settings.defaultPaymentMethod,
    autoPrint: settings.autoPrint,
    askBeforePrint: settings.askBeforePrint,
    receiptCopies: String(settings.receiptCopies),
    openCashDrawer: settings.openCashDrawer,
    allowDiscounts: settings.allowDiscounts,
    allowNegativeInventory: settings.allowNegativeInventory,
    theme: settings.theme,
    language: settings.language,
  };
}

/** `NaN` when present but unusable, which blocks submission. */
function parseCopies(input: string): number {
  const trimmed = input.trim();
  return /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN;
}

/**
 * Operational preferences for this till.
 *
 * Every value here is *recorded*, not applied. There is no sale screen to read
 * a default order type, no print engine to honour auto-print, no theme switcher
 * and no inventory to go negative — those subsystems read these settings when
 * they are built. This is the same pattern `printers.is_active` shipped under:
 * configuration captured once, consumed later, rather than a screen that has to
 * be revisited the day the consumer lands.
 *
 * Saving sends only the fields on this form. `SystemSettingsService.update` is
 * a partial patch, so the one setting this page does not offer — the keyboard
 * shortcut map — survives every save untouched.
 */
export function SystemSettingsPage(): ReactElement {
  const { systemSettings } = useServices();
  const toast = useToast();

  const load = useCallback(() => systemSettings.getAll(), [systemSettings]);
  const resource = useRemoteResource<SystemSettingsDto>(load);

  const [form, setForm] = useState<FormState | null>(null);
  const [adopted, setAdopted] = useState<SystemSettingsDto | null>(null);

  /*
   * Adopt server state during render rather than in an effect, matching
   * Restaurant Settings: the component re-runs immediately with the new state
   * before anything is committed, so a stale form is never painted.
   */
  if (resource.data !== null && resource.data !== adopted) {
    setAdopted(resource.data);
    setForm(toFormState(resource.data));
  }

  function update<TKey extends keyof FormState>(key: TKey, value: FormState[TKey]): void {
    setForm((current) => (current === null ? current : { ...current, [key]: value }));
  }

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (form === null) {
      return;
    }
    const receiptCopies = parseCopies(form.receiptCopies);
    if (Number.isNaN(receiptCopies)) {
      return;
    }

    const ok = await resource.mutate(async () =>
      systemSettings.update({
        defaultOrderType: form.defaultOrderType,
        defaultPaymentMethod: form.defaultPaymentMethod,
        autoPrint: form.autoPrint,
        askBeforePrint: form.askBeforePrint,
        receiptCopies,
        openCashDrawer: form.openCashDrawer,
        allowDiscounts: form.allowDiscounts,
        allowNegativeInventory: form.allowNegativeInventory,
        theme: form.theme,
        language: form.language.trim(),
      }),
    );

    if (ok) {
      toast.show('System settings saved.', 'success');
    }
  }

  if (resource.loading) {
    return <LoadingState label="Loading system settings" />;
  }

  if (resource.data === null || form === null) {
    return (
      <ErrorState
        message={
          resource.errorMessage ?? 'System settings could not be loaded from the local database.'
        }
        onRetry={resource.reload}
      />
    );
  }

  const copiesInvalid = Number.isNaN(parseCopies(form.receiptCopies));

  return (
    <>
      <PageHeader
        title="System settings"
        description="How this till should behave once the sale screen and print engine are in use."
      />

      {resource.errorMessage !== null && (
        <ErrorState message={resource.errorMessage} onDismiss={resource.clearError} />
      )}

      <Form onSubmit={(event) => void handleSubmit(event)} noValidate>
        <Row className="g-4">
          <Col xl={6}>
            <Card className="mb-4">
              <Card.Header as="h2" className="h6 mb-0">
                Sale defaults
              </Card.Header>
              <Card.Body>
                <Form.Group className="mb-3" controlId="defaultOrderType">
                  <Form.Label>Default order type</Form.Label>
                  <Form.Select
                    value={form.defaultOrderType}
                    onChange={(event) => {
                      update('defaultOrderType', event.currentTarget.value as OrderType);
                    }}
                  >
                    {ORDER_TYPE_OPTIONS.map((type) => (
                      <option key={type} value={type}>
                        {ORDER_TYPE_LABELS[type]}
                      </option>
                    ))}
                  </Form.Select>
                  <Form.Text className="text-muted">
                    What a new order starts as, unless the operator changes it.
                  </Form.Text>
                </Form.Group>

                <Form.Group className="mb-3" controlId="defaultPaymentMethod">
                  <Form.Label>Default payment method</Form.Label>
                  <Form.Select
                    value={form.defaultPaymentMethod}
                    onChange={(event) => {
                      update('defaultPaymentMethod', event.currentTarget.value as PaymentMethod);
                    }}
                  >
                    {PAYMENT_METHOD_OPTIONS.map((method) => (
                      <option key={method} value={method}>
                        {PAYMENT_METHOD_LABELS[method]}
                      </option>
                    ))}
                  </Form.Select>
                </Form.Group>

                <Form.Check
                  type="switch"
                  id="allowDiscounts"
                  label="Allow discounts on an order"
                  checked={form.allowDiscounts}
                  onChange={(event) => {
                    update('allowDiscounts', event.currentTarget.checked);
                  }}
                />
              </Card.Body>
              <Card.Footer className="text-muted small">
                Recorded now, read by the sale screen when it is built.
              </Card.Footer>
            </Card>

            <Card>
              <Card.Header as="h2" className="h6 mb-0">
                Stock
              </Card.Header>
              <Card.Body>
                <Form.Check
                  type="switch"
                  id="allowNegativeInventory"
                  label="Allow selling an item that is out of stock"
                  checked={form.allowNegativeInventory}
                  onChange={(event) => {
                    update('allowNegativeInventory', event.currentTarget.checked);
                  }}
                />
                <Form.Text className="text-muted">
                  Has no effect until stock tracking exists. Captured now so the setting is already
                  answered when it does.
                </Form.Text>
              </Card.Body>
            </Card>
          </Col>

          <Col xl={6}>
            <Card className="mb-4">
              <Card.Header as="h2" className="h6 mb-0">
                Receipt printing
              </Card.Header>
              <Card.Body>
                <Form.Check
                  type="switch"
                  id="autoPrint"
                  className="mb-3"
                  label="Print a receipt automatically when an order is paid"
                  checked={form.autoPrint}
                  onChange={(event) => {
                    update('autoPrint', event.currentTarget.checked);
                  }}
                />
                <Form.Check
                  type="switch"
                  id="askBeforePrint"
                  className="mb-3"
                  label="Ask before printing"
                  checked={form.askBeforePrint}
                  onChange={(event) => {
                    update('askBeforePrint', event.currentTarget.checked);
                  }}
                />
                <Form.Check
                  type="switch"
                  id="openCashDrawer"
                  className="mb-3"
                  label="Open the cash drawer when a receipt prints"
                  checked={form.openCashDrawer}
                  onChange={(event) => {
                    update('openCashDrawer', event.currentTarget.checked);
                  }}
                />
                <Form.Group controlId="receiptCopies">
                  <Form.Label>Receipt copies</Form.Label>
                  <Form.Control
                    type="number"
                    min={MIN_RECEIPT_COPIES}
                    max={MAX_RECEIPT_COPIES}
                    step={1}
                    inputMode="numeric"
                    isInvalid={copiesInvalid}
                    value={form.receiptCopies}
                    onChange={(event) => {
                      update('receiptCopies', event.currentTarget.value);
                    }}
                  />
                  <Form.Control.Feedback type="invalid">
                    Enter a whole number between {MIN_RECEIPT_COPIES} and {MAX_RECEIPT_COPIES}.
                  </Form.Control.Feedback>
                  <Form.Text className="text-muted">
                    The default for the till. An individual printer can be configured to print a
                    different number of copies on the Printers screen.
                  </Form.Text>
                </Form.Group>
              </Card.Body>
              <Card.Footer className="text-muted small">
                These describe what should happen once the print engine exists. Nothing on this
                screen prints, and no printer is contacted.
              </Card.Footer>
            </Card>

            <Card>
              <Card.Header as="h2" className="h6 mb-0">
                Appearance
              </Card.Header>
              <Card.Body>
                <Form.Group className="mb-3" controlId="theme">
                  <Form.Label>Theme</Form.Label>
                  <Form.Select
                    value={form.theme}
                    onChange={(event) => {
                      update('theme', event.currentTarget.value as UiTheme);
                    }}
                  >
                    {THEME_OPTIONS.map((theme) => (
                      <option key={theme} value={theme}>
                        {THEME_LABELS[theme]}
                      </option>
                    ))}
                  </Form.Select>
                  <Form.Text className="text-muted">
                    Stored as a preference. The application does not switch theme yet.
                  </Form.Text>
                </Form.Group>

                <Form.Group controlId="language">
                  <Form.Label>Language</Form.Label>
                  <Form.Control
                    value={form.language}
                    maxLength={35}
                    required
                    onChange={(event) => {
                      update('language', event.currentTarget.value);
                    }}
                  />
                  <Form.Text className="text-muted">
                    A language tag such as en or ur. Stored as a preference; the interface is not
                    translated yet.
                  </Form.Text>
                </Form.Group>
              </Card.Body>
            </Card>
          </Col>
        </Row>

        <div className="mt-4">
          <Button type="submit" variant="primary" disabled={resource.busy || copiesInvalid}>
            <FiSave aria-hidden /> {resource.busy ? 'Saving…' : 'Save system settings'}
          </Button>
        </div>
      </Form>
    </>
  );
}
