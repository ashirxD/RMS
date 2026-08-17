import type { ReactElement } from 'react';

import type { MoneyDto } from '@rms/shared-types';

import { Money } from '@/domain/money/money';

interface MoneyDisplayProps {
  /** An amount that has already been decided. This component never computes one. */
  readonly amount: MoneyDto;
  /** BCP-47 tag from restaurant settings. Passed in, never read from a global. */
  readonly locale: string;
}

/**
 * Render a monetary amount in the restaurant's locale and currency.
 *
 * A component rather than a bare helper so that every price on screen goes
 * through one place — a locale threaded to some call sites and defaulted at
 * others is how two prices on the same screen end up formatted differently.
 *
 * All it does is format. `Money` remains the authority on arithmetic; nothing
 * here adds, scales, or rounds, so there is no second implementation of the
 * rules ADR 0005 exists to protect.
 */
export function MoneyDisplay({ amount, locale }: MoneyDisplayProps): ReactElement {
  return <>{Money.fromDto(amount).format(locale)}</>;
}
