import {
  CHARGE_SCOPES,
  PRINTER_CONNECTION_TYPES,
  PRINTER_ROLES,
  UNITS_OF_MEASURE,
  type CategoryDto,
  type CurrencyCode,
  type MenuItemDto,
  type PrinterDto,
  type RestaurantSettingsDto,
  type ServiceChargeSettingDto,
  type TaxSettingDto,
  type UserDto,
} from '@rms/shared-types';

import { PERMISSIONS, SYSTEM_ROLE_CODES, type Permission } from '@/domain/user/permissions';
import type { RoleRecord } from '@/repositories/user.repository';

/**
 * The data a brand-new installation starts with.
 *
 * A pure function of its inputs — ids and timestamps are injected rather than
 * generated here, so the seed is deterministic under test and the service that
 * calls it owns all the I/O.
 *
 * Everything here is a *starting point a restaurant will edit*, not a
 * demonstration. The one exception is the sample category and items, which
 * exist so the Menu Management screen has something to show on first run and
 * are marked as such.
 */

export interface SeedIdentity {
  readonly newId: () => string;
  readonly now: string;
  readonly currency: CurrencyCode;
  readonly locale: string;
  readonly timezone: string;
  readonly restaurantName: string;
}

export interface SeedPayload {
  readonly roles: readonly RoleRecord[];
  readonly owner: { readonly record: UserDto; readonly pin: string };
  readonly settings: RestaurantSettingsDto;
  readonly taxes: readonly TaxSettingDto[];
  readonly serviceCharges: readonly ServiceChargeSettingDto[];
  readonly categories: readonly CategoryDto[];
  readonly items: readonly MenuItemDto[];
  readonly printers: readonly PrinterDto[];
}

const CASHIER_PERMISSIONS: readonly Permission[] = [
  PERMISSIONS.ORDER_CREATE,
  PERMISSIONS.ORDER_VOID_LINE,
  PERMISSIONS.PAYMENT_TAKE,
  PERMISSIONS.PAYMENT_OPEN_DRAWER,
  PERMISSIONS.RECEIPT_REPRINT,
];

const MANAGER_PERMISSIONS: readonly Permission[] = [
  ...CASHIER_PERMISSIONS,
  PERMISSIONS.ORDER_VOID,
  PERMISSIONS.ORDER_DISCOUNT,
  PERMISSIONS.ORDER_REFUND,
  PERMISSIONS.MENU_MANAGE,
  PERMISSIONS.REPORT_VIEW,
];

const OWNER_PERMISSIONS: readonly Permission[] = [
  ...MANAGER_PERMISSIONS,
  PERMISSIONS.SETTINGS_MANAGE,
  PERMISSIONS.USER_MANAGE,
  PERMISSIONS.DATABASE_MANAGE,
];

/**
 * The PIN the first owner account is created with.
 *
 * Deliberately a constant rather than a random value: a randomly generated PIN
 * that is never shown locks the operator out of their own till on first run.
 * The Sprint 3 sign-in flow must force a change on first successful login.
 */
export const INITIAL_OWNER_PIN = '1234';
export const INITIAL_OWNER_EMPLOYEE_CODE = '1001';

export function buildSeedPayload(identity: SeedIdentity): SeedPayload {
  const { newId, now, currency } = identity;

  const roleDefinitions = [
    { code: SYSTEM_ROLE_CODES.OWNER, name: 'Owner', permissions: OWNER_PERMISSIONS },
    { code: SYSTEM_ROLE_CODES.MANAGER, name: 'Manager', permissions: MANAGER_PERMISSIONS },
    { code: SYSTEM_ROLE_CODES.CASHIER, name: 'Cashier', permissions: CASHIER_PERMISSIONS },
  ];

  const roles: RoleRecord[] = roleDefinitions.map((definition) => ({
    id: newId(),
    code: definition.code,
    name: definition.name,
    permissions: definition.permissions,
    isSystem: true,
    createdAt: now,
    updatedAt: now,
  }));

  // Looked up by code rather than by index: the owner must genuinely be the
  // owner role, not "whichever definition happens to be listed first".
  const ownerRole = roles.find((role) => role.code === SYSTEM_ROLE_CODES.OWNER);
  if (ownerRole === undefined) {
    throw new Error('Seed definition is missing the owner role.');
  }

  const standardTax: TaxSettingDto = {
    id: newId(),
    code: 'STD',
    name: 'Standard rate',
    // 0 ppm by default: a wrong tax rate is worse than an obviously unset one,
    // and the owner must set this before trading anyway.
    ratePpm: 0,
    isInclusive: true,
    scope: CHARGE_SCOPES.ALL,
    isActive: true,
    sortOrder: 0,
    createdAt: now,
    updatedAt: now,
  };

  const zeroTax: TaxSettingDto = {
    id: newId(),
    code: 'ZERO',
    name: 'Zero rated',
    ratePpm: 0,
    isInclusive: true,
    scope: CHARGE_SCOPES.ALL,
    isActive: true,
    sortOrder: 1,
    createdAt: now,
    updatedAt: now,
  };

  const serviceCharge: ServiceChargeSettingDto = {
    id: newId(),
    code: 'SERVICE',
    name: 'Service charge',
    ratePpm: 0,
    scope: CHARGE_SCOPES.DINE_IN,
    isTaxable: true,
    minimumGuests: null,
    isActive: false,
    sortOrder: 0,
    createdAt: now,
    updatedAt: now,
    fixedAmountMinor: null,
  };

  const sampleCategory: CategoryDto = {
    id: newId(),
    parentId: null,
    name: 'Sample items',
    description: 'Replace these with your own menu.',
    colorHex: '#2563eb',
    sortOrder: 0,
    isActive: true,
    createdAt: now,
    updatedAt: now,
    imagePath: null,
    icon: null,
    isVisible: true,
  };

  const items: MenuItemDto[] = [
    { name: 'Sample coffee', priceMinor: 250, sku: 'SAMPLE-001' },
    { name: 'Sample sandwich', priceMinor: 595, sku: 'SAMPLE-002' },
  ].map((definition, index) => ({
    id: newId(),
    categoryId: sampleCategory.id,
    sku: definition.sku,
    name: definition.name,
    description: null,
    price: { amountMinor: definition.priceMinor, currency },
    taxSettingId: standardTax.id,
    unitOfMeasure: UNITS_OF_MEASURE.EACH,
    isSoldByWeight: false,
    isAvailable: true,
    isActive: true,
    preparationSeconds: null,
    sortOrder: index,
    colorHex: null,
    createdAt: now,
    updatedAt: now,
    barcode: null,
    costPriceMinor: null,
    kitchenPrinterId: null,
    isFeatured: false,
    imagePath: null,
    size: null,
  }));

  const receiptPrinter: PrinterDto = {
    id: newId(),
    name: 'Receipt printer',
    connectionType: PRINTER_CONNECTION_TYPES.WINDOWS_SPOOLER,
    devicePath: null,
    host: null,
    port: null,
    role: PRINTER_ROLES.RECEIPT,
    paperWidthMm: 80,
    charactersPerLine: 48,
    codepage: null,
    // Not the default yet, and inactive until an operator selects a real
    // device in Sprint 3 — a printer nothing can print through should not
    // be anyone's default (Printer.create() now enforces this outright; an
    // operator promotes it via setAsDefault() once it is activated).
    isDefault: false,
    isActive: false,
    createdAt: now,
    updatedAt: now,
    location: null,
    autoCut: true,
    cashDrawerPulse: false,
    copies: 1,
  };

  return {
    roles,
    owner: {
      record: {
        id: newId(),
        roleId: ownerRole.id,
        employeeCode: INITIAL_OWNER_EMPLOYEE_CODE,
        fullName: 'Owner',
        displayName: null,
        isActive: true,
        lastLoginAt: null,
        createdAt: now,
        updatedAt: now,
      },
      pin: INITIAL_OWNER_PIN,
    },
    settings: {
      id: newId(),
      name: identity.restaurantName,
      legalName: null,
      addressLine1: null,
      addressLine2: null,
      city: null,
      postalCode: null,
      countryCode: null,
      phone: null,
      email: null,
      taxRegistrationNumber: null,
      currency,
      locale: identity.locale,
      timezone: identity.timezone,
      receiptHeader: null,
      receiptFooter: null,
      createdAt: now,
      updatedAt: now,
      branchName: null,
      logoPath: null,
      whatsappNumber: null,
      ntn: null,
      isActive: true,
    },
    taxes: [standardTax, zeroTax],
    serviceCharges: [serviceCharge],
    categories: [sampleCategory],
    items,
    printers: [receiptPrinter],
  };
}
