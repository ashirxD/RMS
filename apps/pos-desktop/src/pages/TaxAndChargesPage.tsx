import { useCallback, useState, type ReactElement } from 'react';
import { Badge, Button, Card, Col, Form, Row, Table } from 'react-bootstrap';
import { FiEdit2, FiPlus } from 'react-icons/fi';

import {
  CHARGE_SCOPES,
  type ChargeScope,
  type CurrencyCode,
  type ServiceChargeSettingDto,
  type TaxSettingDto,
} from '@rms/shared-types';

import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { FormModal } from '@/components/common/FormModal';
import { LoadingState } from '@/components/common/LoadingState';
import { MoneyDisplay } from '@/components/common/MoneyDisplay';
import { MoneyInput } from '@/components/common/MoneyInput';
import { PageHeader } from '@/components/common/PageHeader';
import { PercentageInput } from '@/components/common/PercentageInput';
import { Money } from '@/domain/money/money';
import { useRemoteResource } from '@/hooks/use-remote-resource';
import { useServices } from '@/hooks/use-services';
import { useToast } from '@/hooks/use-toast';
import {
  formatRatePpm,
  parsePercentToPpm,
  parsePriceToMinor,
  ratePpmToPercentString,
} from '@/utils/format';

/** Operator-facing wording for each scope. The raw value is a database enum. */
const SCOPE_LABELS: Readonly<Record<ChargeScope, string>> = {
  [CHARGE_SCOPES.ALL]: 'All orders',
  [CHARGE_SCOPES.DINE_IN]: 'Dine in',
  [CHARGE_SCOPES.TAKEAWAY]: 'Takeaway',
  [CHARGE_SCOPES.DELIVERY]: 'Delivery',
};

const SCOPE_OPTIONS: readonly ChargeScope[] = [
  CHARGE_SCOPES.ALL,
  CHARGE_SCOPES.DINE_IN,
  CHARGE_SCOPES.TAKEAWAY,
  CHARGE_SCOPES.DELIVERY,
];

/**
 * How a service charge is calculated.
 *
 * A UI concept, not a stored column. The domain refuses a charge that has both
 * a percentage rate and a fixed amount (`ServiceChargeSetting.create`), so the
 * form makes the operator pick one and writes zero / `null` to the other. A
 * form with both fields enabled would let someone build a record the domain
 * then rejects on save, which is a worse experience than not offering it.
 */
const CHARGE_BASIS = {
  PERCENTAGE: 'percentage',
  FIXED: 'fixed',
} as const;

type ChargeBasis = (typeof CHARGE_BASIS)[keyof typeof CHARGE_BASIS];

interface TaxFormState {
  readonly id: string | null;
  code: string;
  name: string;
  /** Percentage as typed, e.g. "8.875". Converted to ppm on submit. */
  ratePercent: string;
  isInclusive: boolean;
  scope: ChargeScope;
  isActive: boolean;
}

interface ChargeFormState {
  readonly id: string | null;
  code: string;
  name: string;
  basis: ChargeBasis;
  ratePercent: string;
  /** Decimal amount as typed, e.g. "150.00". Converted to minor units on submit. */
  fixedAmount: string;
  scope: ChargeScope;
  isTaxable: boolean;
  /** Empty string means "always applies". */
  minimumGuests: string;
  isActive: boolean;
}

const EMPTY_TAX: TaxFormState = {
  id: null,
  code: '',
  name: '',
  ratePercent: '',
  isInclusive: false,
  scope: CHARGE_SCOPES.ALL,
  isActive: true,
};

const EMPTY_CHARGE: ChargeFormState = {
  id: null,
  code: '',
  name: '',
  basis: CHARGE_BASIS.PERCENTAGE,
  ratePercent: '',
  fixedAmount: '',
  scope: CHARGE_SCOPES.ALL,
  isTaxable: true,
  minimumGuests: '',
  isActive: true,
};

/** `null` when the field is blank; `NaN` when it is present but unusable. */
function parseMinimumGuests(input: string): number | null {
  const trimmed = input.trim();
  if (trimmed === '') {
    return null;
  }
  return /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN;
}

/**
 * Tax rates and service charges.
 *
 * Configuration only. This screen decides what the rates *are*; nothing here
 * applies one to an order. Tax and charge arithmetic lives in the domain
 * (`TaxSetting.split`, `ServiceChargeSetting.chargeOn`) and is driven by the
 * Order Engine, which does not exist yet.
 *
 * There is deliberately no delete. A rate applied to a historical sale must
 * stay resolvable from that sale forever, so removal is `isActive: false` —
 * the same rule the service layer enforces by exposing no delete method.
 */
export function TaxAndChargesPage(): ReactElement {
  const { settings } = useServices();
  const toast = useToast();

  const load = useCallback(() => settings.getSnapshot(), [settings]);
  const resource = useRemoteResource(load);

  const [taxForm, setTaxForm] = useState<TaxFormState | null>(null);
  const [chargeForm, setChargeForm] = useState<ChargeFormState | null>(null);

  const currency: CurrencyCode = resource.data?.restaurant.currency ?? 'GBP';
  const locale = resource.data?.restaurant.locale ?? 'en-GB';
  const isEditing = taxForm !== null || chargeForm !== null;

  /*
   * Every mutation re-reads the whole snapshot.
   *
   * The four settings channels each return only the row they changed, unlike
   * the menu channels which return the entire menu. Re-reading rather than
   * splicing the returned row into local state means the table can never
   * disagree with what was actually stored — the same reason `useRemoteResource`
   * has no cache.
   */
  function persist(action: () => Promise<unknown>): Promise<boolean> {
    return resource.mutate(async () => {
      await action();
      return settings.getSnapshot();
    });
  }

  function openNewTax(): void {
    resource.clearError();
    setTaxForm({ ...EMPTY_TAX });
  }

  function openEditTax(tax: TaxSettingDto): void {
    resource.clearError();
    setTaxForm({
      id: tax.id,
      code: tax.code,
      name: tax.name,
      ratePercent: ratePpmToPercentString(tax.ratePpm),
      isInclusive: tax.isInclusive,
      scope: tax.scope,
      isActive: tax.isActive,
    });
  }

  function openNewCharge(): void {
    resource.clearError();
    setChargeForm({ ...EMPTY_CHARGE });
  }

  function openEditCharge(charge: ServiceChargeSettingDto): void {
    resource.clearError();
    setChargeForm({
      id: charge.id,
      code: charge.code,
      name: charge.name,
      basis: charge.fixedAmountMinor === null ? CHARGE_BASIS.PERCENTAGE : CHARGE_BASIS.FIXED,
      ratePercent: ratePpmToPercentString(charge.ratePpm),
      fixedAmount:
        charge.fixedAmountMinor === null
          ? ''
          : Money.of(charge.fixedAmountMinor, currency).toDecimalString(),
      scope: charge.scope,
      isTaxable: charge.isTaxable,
      minimumGuests: charge.minimumGuests === null ? '' : String(charge.minimumGuests),
      isActive: charge.isActive,
    });
  }

  async function submitTax(): Promise<void> {
    if (taxForm === null) {
      return;
    }
    const ratePpm = parsePercentToPpm(taxForm.ratePercent);
    if (ratePpm === null) {
      return;
    }

    const base = {
      code: taxForm.code,
      name: taxForm.name,
      ratePpm,
      isInclusive: taxForm.isInclusive,
      scope: taxForm.scope,
    };
    const id = taxForm.id;

    const ok = await persist(async () =>
      id === null
        ? settings.createTaxSetting(base)
        : settings.updateTaxSetting({ ...base, id, isActive: taxForm.isActive }),
    );

    if (ok) {
      setTaxForm(null);
      toast.show(id === null ? 'Tax rate created.' : 'Tax rate saved.', 'success');
    }
  }

  async function submitCharge(): Promise<void> {
    if (chargeForm === null) {
      return;
    }

    // Exactly one of the two is set; the domain rejects a record with both.
    let ratePpm: number;
    let fixedAmountMinor: number | null;
    if (chargeForm.basis === CHARGE_BASIS.PERCENTAGE) {
      const parsed = parsePercentToPpm(chargeForm.ratePercent);
      if (parsed === null) {
        return;
      }
      ratePpm = parsed;
      fixedAmountMinor = null;
    } else {
      const parsed = parsePriceToMinor(chargeForm.fixedAmount, currency);
      if (parsed === null) {
        return;
      }
      ratePpm = 0;
      fixedAmountMinor = parsed;
    }

    const minimumGuests = parseMinimumGuests(chargeForm.minimumGuests);
    if (minimumGuests !== null && !Number.isSafeInteger(minimumGuests)) {
      return;
    }

    const base = {
      code: chargeForm.code,
      name: chargeForm.name,
      ratePpm,
      fixedAmountMinor,
      scope: chargeForm.scope,
      isTaxable: chargeForm.isTaxable,
      minimumGuests,
    };
    const id = chargeForm.id;

    const ok = await persist(async () =>
      id === null
        ? settings.createServiceCharge(base)
        : settings.updateServiceCharge({ ...base, id, isActive: chargeForm.isActive }),
    );

    if (ok) {
      setChargeForm(null);
      toast.show(id === null ? 'Service charge created.' : 'Service charge saved.', 'success');
    }
  }

  async function setTaxActive(tax: TaxSettingDto, isActive: boolean): Promise<void> {
    const ok = await persist(async () =>
      settings.updateTaxSetting({
        id: tax.id,
        code: tax.code,
        name: tax.name,
        ratePpm: tax.ratePpm,
        isInclusive: tax.isInclusive,
        scope: tax.scope,
        sortOrder: tax.sortOrder,
        isActive,
      }),
    );
    if (ok) {
      toast.show(isActive ? `${tax.code} is now active.` : `${tax.code} is now inactive.`, 'info');
    }
  }

  async function setChargeActive(
    charge: ServiceChargeSettingDto,
    isActive: boolean,
  ): Promise<void> {
    const ok = await persist(async () =>
      settings.updateServiceCharge({
        id: charge.id,
        code: charge.code,
        name: charge.name,
        ratePpm: charge.ratePpm,
        fixedAmountMinor: charge.fixedAmountMinor,
        scope: charge.scope,
        isTaxable: charge.isTaxable,
        minimumGuests: charge.minimumGuests,
        sortOrder: charge.sortOrder,
        isActive,
      }),
    );
    if (ok) {
      toast.show(
        isActive ? `${charge.code} is now active.` : `${charge.code} is now inactive.`,
        'info',
      );
    }
  }

  if (resource.loading) {
    return <LoadingState label="Loading tax and service charges" />;
  }

  if (resource.data === null) {
    return (
      <ErrorState
        message={
          resource.errorMessage ??
          'Tax and service charges could not be loaded from the local database.'
        }
        onRetry={resource.reload}
      />
    );
  }

  const { taxes, serviceCharges } = resource.data;

  const taxRateInvalid =
    taxForm !== null &&
    taxForm.ratePercent !== '' &&
    parsePercentToPpm(taxForm.ratePercent) === null;
  const chargeRateInvalid =
    chargeForm !== null &&
    chargeForm.basis === CHARGE_BASIS.PERCENTAGE &&
    chargeForm.ratePercent !== '' &&
    parsePercentToPpm(chargeForm.ratePercent) === null;
  const chargeAmountInvalid =
    chargeForm !== null &&
    chargeForm.basis === CHARGE_BASIS.FIXED &&
    chargeForm.fixedAmount !== '' &&
    parsePriceToMinor(chargeForm.fixedAmount, currency) === null;
  const minimumGuestsInvalid =
    chargeForm !== null && Number.isNaN(parseMinimumGuests(chargeForm.minimumGuests));

  return (
    <>
      <PageHeader
        title="Tax and service charges"
        description="The rates this till applies. Configuration only — nothing here is charged until an order uses it."
      />

      {/*
        A save failure is rendered inside whichever modal is open, because the
        page-level alert would sit behind the backdrop where the operator cannot
        read it. One error, shown once, always somewhere visible.
      */}
      {!isEditing && resource.errorMessage !== null && (
        <ErrorState message={resource.errorMessage} onDismiss={resource.clearError} />
      )}

      <Row className="g-4">
        <Col xl={6}>
          <Card className="h-100">
            <Card.Header className="d-flex align-items-center justify-content-between">
              <span className="h6 mb-0">Tax rates</span>
              <Button size="sm" variant="outline-primary" onClick={openNewTax}>
                <FiPlus aria-hidden /> New tax rate
              </Button>
            </Card.Header>
            <Table hover size="sm" className="mb-0 align-middle">
              <thead>
                <tr>
                  <th scope="col">Code</th>
                  <th scope="col">Tax rate</th>
                  <th scope="col">Pricing</th>
                  <th scope="col">Applies to</th>
                  <th scope="col">Active</th>
                  <th scope="col" aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {taxes.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-3">
                      <EmptyState message="No tax rates are configured yet." />
                    </td>
                  </tr>
                )}
                {taxes.map((tax) => (
                  <tr key={tax.id}>
                    <td>
                      {tax.code}
                      <div className="text-muted small">{tax.name}</div>
                    </td>
                    <td>{formatRatePpm(tax.ratePpm)}</td>
                    <td>
                      {/*
                        Two branches rather than a conditional `text` prop:
                        react-bootstrap declares `text` without `| undefined`,
                        which `exactOptionalPropertyTypes` rejects. A light
                        badge needs dark text; a secondary one already has
                        white. Same reasoning as `ErrorState` and `ToastHost`.
                      */}
                      {tax.isInclusive ? (
                        <Badge bg="secondary">Included in price</Badge>
                      ) : (
                        <Badge bg="light" text="dark">
                          Added on top
                        </Badge>
                      )}
                    </td>
                    <td>{SCOPE_LABELS[tax.scope]}</td>
                    <td>
                      <Form.Check
                        type="switch"
                        id={`tax-active-${tax.id}`}
                        checked={tax.isActive}
                        disabled={resource.busy}
                        aria-label={`${tax.code} active`}
                        onChange={(event) => void setTaxActive(tax, event.currentTarget.checked)}
                      />
                    </td>
                    <td className="text-end">
                      <Button
                        size="sm"
                        variant="link"
                        aria-label={`Edit ${tax.code}`}
                        onClick={() => {
                          openEditTax(tax);
                        }}
                      >
                        <FiEdit2 aria-hidden />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Card.Footer className="text-muted small">
              Rates are stored in parts per million, so 8.875% is exact. A rate is never deleted —
              switch it off instead, so past sales keep resolving to the rate they were charged.
            </Card.Footer>
          </Card>
        </Col>

        <Col xl={6}>
          <Card className="h-100">
            <Card.Header className="d-flex align-items-center justify-content-between">
              <span className="h6 mb-0">Service charges</span>
              <Button size="sm" variant="outline-primary" onClick={openNewCharge}>
                <FiPlus aria-hidden /> New service charge
              </Button>
            </Card.Header>
            <Table hover size="sm" className="mb-0 align-middle">
              <thead>
                <tr>
                  <th scope="col">Code</th>
                  <th scope="col">Service charge rate</th>
                  <th scope="col">Applies to</th>
                  <th scope="col">Taxable</th>
                  <th scope="col">Active</th>
                  <th scope="col" aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {serviceCharges.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-3">
                      <EmptyState message="No service charges are configured yet." />
                    </td>
                  </tr>
                )}
                {serviceCharges.map((charge) => (
                  <tr key={charge.id}>
                    <td>
                      {charge.code}
                      <div className="text-muted small">{charge.name}</div>
                    </td>
                    <td>
                      {charge.fixedAmountMinor === null ? (
                        formatRatePpm(charge.ratePpm)
                      ) : (
                        <MoneyDisplay
                          amount={{ amountMinor: charge.fixedAmountMinor, currency }}
                          locale={locale}
                        />
                      )}
                      {charge.minimumGuests !== null && (
                        <div className="text-muted small">Parties of {charge.minimumGuests}+</div>
                      )}
                    </td>
                    <td>{SCOPE_LABELS[charge.scope]}</td>
                    <td>{charge.isTaxable ? 'Yes' : 'No'}</td>
                    <td>
                      <Form.Check
                        type="switch"
                        id={`charge-active-${charge.id}`}
                        checked={charge.isActive}
                        disabled={resource.busy}
                        aria-label={`${charge.code} active`}
                        onChange={(event) =>
                          void setChargeActive(charge, event.currentTarget.checked)
                        }
                      />
                    </td>
                    <td className="text-end">
                      <Button
                        size="sm"
                        variant="link"
                        aria-label={`Edit ${charge.code}`}
                        onClick={() => {
                          openEditCharge(charge);
                        }}
                      >
                        <FiEdit2 aria-hidden />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Card.Footer className="text-muted small">
              A charge is either a percentage of the order or a flat amount, never both.
            </Card.Footer>
          </Card>
        </Col>
      </Row>

      {/* --- Tax editor --- */}
      <FormModal
        show={taxForm !== null}
        title={taxForm?.id === null ? 'New tax rate' : 'Edit tax rate'}
        submitLabel="Save tax rate"
        submitting={resource.busy}
        submitDisabled={taxRateInvalid}
        onSubmit={() => void submitTax()}
        onCancel={() => {
          setTaxForm(null);
        }}
      >
        {resource.errorMessage !== null && (
          <ErrorState message={resource.errorMessage} className="mb-3" />
        )}
        <Form.Group className="mb-3" controlId="taxCode">
          <Form.Label>Code</Form.Label>
          <Form.Control
            value={taxForm?.code ?? ''}
            maxLength={32}
            required
            autoFocus
            onChange={(event) => {
              const { value } = event.currentTarget;
              setTaxForm((current) => (current === null ? current : { ...current, code: value }));
            }}
          />
          <Form.Text className="text-muted">
            A short identifier, e.g. GST. Must be unique.
          </Form.Text>
        </Form.Group>
        <Form.Group className="mb-3" controlId="taxName">
          <Form.Label>Name</Form.Label>
          <Form.Control
            value={taxForm?.name ?? ''}
            maxLength={80}
            required
            onChange={(event) => {
              const { value } = event.currentTarget;
              setTaxForm((current) => (current === null ? current : { ...current, name: value }));
            }}
          />
        </Form.Group>
        <PercentageInput
          id="taxRate"
          label="Tax rate"
          className="mb-3"
          value={taxForm?.ratePercent ?? ''}
          required
          onChange={(ratePercent) => {
            setTaxForm((current) => (current === null ? current : { ...current, ratePercent }));
          }}
        />
        <Form.Group className="mb-3" controlId="taxScope">
          <Form.Label>Applies to</Form.Label>
          <Form.Select
            value={taxForm?.scope ?? CHARGE_SCOPES.ALL}
            onChange={(event) => {
              const scope = event.currentTarget.value as ChargeScope;
              setTaxForm((current) => (current === null ? current : { ...current, scope }));
            }}
          >
            {SCOPE_OPTIONS.map((scope) => (
              <option key={scope} value={scope}>
                {SCOPE_LABELS[scope]}
              </option>
            ))}
          </Form.Select>
        </Form.Group>
        <Form.Check
          type="switch"
          id="taxInclusive"
          className="mb-3"
          label="Menu prices already include this tax"
          checked={taxForm?.isInclusive ?? false}
          onChange={(event) => {
            const isInclusive = event.currentTarget.checked;
            setTaxForm((current) => (current === null ? current : { ...current, isInclusive }));
          }}
        />
        {taxForm?.id !== null && taxForm !== null && (
          <Form.Check
            type="switch"
            id="taxActive"
            label="Active"
            checked={taxForm.isActive}
            onChange={(event) => {
              const isActive = event.currentTarget.checked;
              setTaxForm((current) => (current === null ? current : { ...current, isActive }));
            }}
          />
        )}
      </FormModal>

      {/* --- Service charge editor --- */}
      <FormModal
        show={chargeForm !== null}
        title={chargeForm?.id === null ? 'New service charge' : 'Edit service charge'}
        submitLabel="Save service charge"
        submitting={resource.busy}
        submitDisabled={chargeRateInvalid || chargeAmountInvalid || minimumGuestsInvalid}
        onSubmit={() => void submitCharge()}
        onCancel={() => {
          setChargeForm(null);
        }}
      >
        {resource.errorMessage !== null && (
          <ErrorState message={resource.errorMessage} className="mb-3" />
        )}
        <Form.Group className="mb-3" controlId="chargeCode">
          <Form.Label>Code</Form.Label>
          <Form.Control
            value={chargeForm?.code ?? ''}
            maxLength={32}
            required
            autoFocus
            onChange={(event) => {
              const { value } = event.currentTarget;
              setChargeForm((current) =>
                current === null ? current : { ...current, code: value },
              );
            }}
          />
          <Form.Text className="text-muted">
            A short identifier, e.g. SRVC. Must be unique.
          </Form.Text>
        </Form.Group>
        <Form.Group className="mb-3" controlId="chargeName">
          <Form.Label>Name</Form.Label>
          <Form.Control
            value={chargeForm?.name ?? ''}
            maxLength={80}
            required
            onChange={(event) => {
              const { value } = event.currentTarget;
              setChargeForm((current) =>
                current === null ? current : { ...current, name: value },
              );
            }}
          />
        </Form.Group>
        <Form.Group className="mb-3" controlId="chargeBasis">
          <Form.Label>Charged as</Form.Label>
          <Form.Select
            value={chargeForm?.basis ?? CHARGE_BASIS.PERCENTAGE}
            onChange={(event) => {
              const basis = event.currentTarget.value as ChargeBasis;
              setChargeForm((current) => (current === null ? current : { ...current, basis }));
            }}
          >
            <option value={CHARGE_BASIS.PERCENTAGE}>A percentage of the order</option>
            <option value={CHARGE_BASIS.FIXED}>A flat amount</option>
          </Form.Select>
          <Form.Text className="text-muted">
            A charge uses one or the other. Switching clears the unused value on save.
          </Form.Text>
        </Form.Group>
        {chargeForm?.basis === CHARGE_BASIS.FIXED ? (
          <MoneyInput
            id="chargeFixedAmount"
            label="Service charge amount"
            className="mb-3"
            currency={currency}
            value={chargeForm.fixedAmount}
            required
            onChange={(fixedAmount) => {
              setChargeForm((current) =>
                current === null ? current : { ...current, fixedAmount },
              );
            }}
          />
        ) : (
          <PercentageInput
            id="chargeRate"
            label="Service charge rate"
            className="mb-3"
            value={chargeForm?.ratePercent ?? ''}
            required
            onChange={(ratePercent) => {
              setChargeForm((current) =>
                current === null ? current : { ...current, ratePercent },
              );
            }}
          />
        )}
        <Form.Group className="mb-3" controlId="chargeScope">
          <Form.Label>Applies to</Form.Label>
          <Form.Select
            value={chargeForm?.scope ?? CHARGE_SCOPES.ALL}
            onChange={(event) => {
              const scope = event.currentTarget.value as ChargeScope;
              setChargeForm((current) => (current === null ? current : { ...current, scope }));
            }}
          >
            {SCOPE_OPTIONS.map((scope) => (
              <option key={scope} value={scope}>
                {SCOPE_LABELS[scope]}
              </option>
            ))}
          </Form.Select>
        </Form.Group>
        <Form.Group className="mb-3" controlId="chargeMinimumGuests">
          <Form.Label>Minimum party size</Form.Label>
          <Form.Control
            type="number"
            min={1}
            step={1}
            inputMode="numeric"
            isInvalid={minimumGuestsInvalid}
            value={chargeForm?.minimumGuests ?? ''}
            onChange={(event) => {
              const { value } = event.currentTarget;
              setChargeForm((current) =>
                current === null ? current : { ...current, minimumGuests: value },
              );
            }}
          />
          <Form.Control.Feedback type="invalid">
            Enter a whole number of one or more, or leave blank.
          </Form.Control.Feedback>
          <Form.Text className="text-muted">
            Leave blank to apply to every order in scope.
          </Form.Text>
        </Form.Group>
        <Form.Check
          type="switch"
          id="chargeTaxable"
          className="mb-3"
          label="This charge is itself taxable"
          checked={chargeForm?.isTaxable ?? true}
          onChange={(event) => {
            const isTaxable = event.currentTarget.checked;
            setChargeForm((current) => (current === null ? current : { ...current, isTaxable }));
          }}
        />
        {chargeForm?.id !== null && chargeForm !== null && (
          <Form.Check
            type="switch"
            id="chargeActive"
            label="Active"
            checked={chargeForm.isActive}
            onChange={(event) => {
              const isActive = event.currentTarget.checked;
              setChargeForm((current) => (current === null ? current : { ...current, isActive }));
            }}
          />
        )}
      </FormModal>
    </>
  );
}
