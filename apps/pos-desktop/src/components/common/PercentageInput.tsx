import type { ReactElement } from 'react';
import { Form } from 'react-bootstrap';

import { parsePercentToPpm, PERCENT_DECIMAL_PLACES } from '@/utils/format';

interface PercentageInputProps {
  /** Becomes the `controlId`, so the label and the control stay associated. */
  readonly id: string;
  /** Label text without the unit; the control appends it. */
  readonly label: string;
  /**
   * The percentage exactly as typed, e.g. `"8.875"` — not the stored ppm value.
   *
   * A string for the same reason {@link MoneyInput} uses one: a
   * partially-typed rate has no numeric representation, and a float round-trip
   * on a tax rate puts the wrong tax on every line of every receipt. The owner
   * converts with {@link parsePercentToPpm} on submit.
   */
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly required?: boolean;
  readonly disabled?: boolean;
  readonly className?: string;
  readonly helpText?: string;
}

/**
 * A text field for entering a tax or service-charge rate as a percentage.
 *
 * Operators think in percent; the database stores parts per million. This
 * control owns only the display half of that gap — validity comes from the
 * same {@link parsePercentToPpm} the owner calls on submit, so the red outline
 * and the refusal to save cannot disagree.
 */
export function PercentageInput({
  id,
  label,
  value,
  onChange,
  required = false,
  disabled = false,
  className,
  helpText,
}: PercentageInputProps): ReactElement {
  const isInvalid = value !== '' && parsePercentToPpm(value) === null;

  return (
    <Form.Group className={className} controlId={id}>
      <Form.Label>{label} (%)</Form.Label>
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
        Enter a percentage from 0 to 100, with at most {PERCENT_DECIMAL_PLACES} decimal places.
      </Form.Control.Feedback>
      {helpText !== undefined && <Form.Text className="text-muted">{helpText}</Form.Text>}
    </Form.Group>
  );
}
