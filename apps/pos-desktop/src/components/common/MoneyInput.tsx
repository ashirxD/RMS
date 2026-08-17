import type { ReactElement } from 'react';
import { Form } from 'react-bootstrap';

import type { CurrencyCode } from '@rms/shared-types';

import { decimalPlacesFor, parsePriceToMinor } from '@/utils/format';

interface MoneyInputProps {
  /** Becomes the `controlId`, so the label and the control stay associated. */
  readonly id: string;
  /** Label text without the currency; the control appends it. */
  readonly label: string;
  readonly currency: CurrencyCode;
  /**
   * The decimal string exactly as typed, e.g. `"12.50"`.
   *
   * A string, not a number, on purpose. Holding a partially-typed amount as a
   * number means "12." and "12.0" cannot be represented, so the caret jumps
   * while an operator types — and it reintroduces the float this application
   * spends real effort avoiding. The owner converts to minor units on submit
   * with {@link parsePriceToMinor}.
   */
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly required?: boolean;
  readonly disabled?: boolean;
  readonly className?: string;
}

/**
 * A text field for entering a monetary amount.
 *
 * Validity is derived here from the same {@link parsePriceToMinor} the owner
 * calls on submit, so the red outline and the refusal to save can never
 * disagree. An empty field is not marked invalid — a field not yet filled in
 * is not an error until the form is submitted.
 */
export function MoneyInput({
  id,
  label,
  currency,
  value,
  onChange,
  required = false,
  disabled = false,
  className,
}: MoneyInputProps): ReactElement {
  const decimalPlaces = decimalPlacesFor(currency);
  const isInvalid = value !== '' && parsePriceToMinor(value, currency) === null;

  return (
    <Form.Group className={className} controlId={id}>
      <Form.Label>
        {label} ({currency})
      </Form.Label>
      <Form.Control
        value={value}
        inputMode="decimal"
        isInvalid={isInvalid}
        required={required}
        disabled={disabled}
        onChange={(event) => {
          onChange(event.currentTarget.value);
        }}
      />
      <Form.Control.Feedback type="invalid">
        Enter an amount with at most {decimalPlaces} decimal place(s).
      </Form.Control.Feedback>
    </Form.Group>
  );
}
