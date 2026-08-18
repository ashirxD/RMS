import { useCallback, useState, type ReactElement } from 'react';
import { Badge, Button, Card, Form, Table } from 'react-bootstrap';
import { FiEdit2, FiPlus, FiStar } from 'react-icons/fi';

import {
  PRINTER_CONNECTION_TYPES,
  PRINTER_ROLES,
  type CreatePrinterInput,
  type PrinterConnectionType,
  type PrinterDto,
  type PrinterRole,
} from '@rms/shared-types';

import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { FormModal } from '@/components/common/FormModal';
import { LoadingState } from '@/components/common/LoadingState';
import { PageHeader } from '@/components/common/PageHeader';
import { useRemoteResource } from '@/hooks/use-remote-resource';
import { useServices } from '@/hooks/use-services';
import { useToast } from '@/hooks/use-toast';

/** Operator-facing wording. The raw values are database enums. */
const ROLE_LABELS: Readonly<Record<PrinterRole, string>> = {
  [PRINTER_ROLES.RECEIPT]: 'Receipt',
  [PRINTER_ROLES.KITCHEN]: 'Kitchen',
  [PRINTER_ROLES.BAR]: 'Bar',
  [PRINTER_ROLES.LABEL]: 'Label',
};

/** The heading above each group in the table. */
const ROLE_GROUP_LABELS: Readonly<Record<PrinterRole, string>> = {
  [PRINTER_ROLES.RECEIPT]: 'Receipt printers',
  [PRINTER_ROLES.KITCHEN]: 'Kitchen printers',
  [PRINTER_ROLES.BAR]: 'Bar printers',
  [PRINTER_ROLES.LABEL]: 'Label printers',
};

/**
 * Fixed display order, rather than the order rows arrive in.
 *
 * The repository already sorts by `role, name`, but that is alphabetical —
 * "bar, kitchen, label, receipt" — which buries the receipt printer, the one
 * every till has, at the bottom. This lists them in the order a restaurant
 * actually sets them up.
 */
const ROLE_ORDER: readonly PrinterRole[] = [
  PRINTER_ROLES.RECEIPT,
  PRINTER_ROLES.KITCHEN,
  PRINTER_ROLES.BAR,
  PRINTER_ROLES.LABEL,
];

const CONNECTION_LABELS: Readonly<Record<PrinterConnectionType, string>> = {
  [PRINTER_CONNECTION_TYPES.USB]: 'USB',
  [PRINTER_CONNECTION_TYPES.SERIAL]: 'Serial',
  [PRINTER_CONNECTION_TYPES.NETWORK]: 'Network',
  [PRINTER_CONNECTION_TYPES.WINDOWS_SPOOLER]: 'Windows spooler',
};

const CONNECTION_ORDER: readonly PrinterConnectionType[] = [
  PRINTER_CONNECTION_TYPES.WINDOWS_SPOOLER,
  PRINTER_CONNECTION_TYPES.NETWORK,
  PRINTER_CONNECTION_TYPES.USB,
  PRINTER_CONNECTION_TYPES.SERIAL,
];

/**
 * What the single `devicePath` column is called for each non-network
 * connection. One stored column, three very different things an operator
 * types into it — a label of "Device path" would be meaningless next to a
 * Windows queue name.
 */
const DEVICE_PATH_LABELS: Readonly<Record<PrinterConnectionType, string>> = {
  [PRINTER_CONNECTION_TYPES.USB]: 'Device path',
  [PRINTER_CONNECTION_TYPES.SERIAL]: 'Serial port',
  [PRINTER_CONNECTION_TYPES.WINDOWS_SPOOLER]: 'Windows printer name',
  // Never rendered — a network printer is addressed by host and port.
  [PRINTER_CONNECTION_TYPES.NETWORK]: 'Device path',
};

const DEVICE_PATH_HINTS: Readonly<Record<PrinterConnectionType, string>> = {
  [PRINTER_CONNECTION_TYPES.USB]: 'The operating system path to the USB device.',
  [PRINTER_CONNECTION_TYPES.SERIAL]: 'The serial port the printer is wired to, e.g. COM3.',
  [PRINTER_CONNECTION_TYPES.WINDOWS_SPOOLER]:
    'The printer name exactly as Windows shows it under Printers & scanners.',
  [PRINTER_CONNECTION_TYPES.NETWORK]: '',
};

interface PrinterFormState {
  readonly id: string | null;
  name: string;
  role: PrinterRole;
  connectionType: PrinterConnectionType;
  devicePath: string;
  host: string;
  /** Kept as typed text; converted to a number, or `null` when blank, on submit. */
  port: string;
  paperWidthMm: string;
  charactersPerLine: string;
  copies: string;
  codepage: string;
  location: string;
  autoCut: boolean;
  cashDrawerPulse: boolean;
  isActive: boolean;
}

/**
 * A blank create form.
 *
 * The numeric fields start empty on purpose: `PrinterService.create()` applies
 * its own documented defaults for anything omitted, and an empty box is the
 * only honest way for the renderer to say "the service decides" without
 * hard-coding a copy of that decision here.
 *
 * The two behaviour switches cannot express "omitted" — a switch is on or off,
 * and whichever way it starts is what gets stored. Leaving them off while the
 * service would have written `autoCut: true` would show the operator a setting
 * the database disagrees with, which is worse than mirroring the service's
 * defaults here and saying so. That asymmetry is the reason the numbers and the
 * switches are treated differently.
 */
const EMPTY_PRINTER: PrinterFormState = {
  id: null,
  name: '',
  role: PRINTER_ROLES.RECEIPT,
  connectionType: PRINTER_CONNECTION_TYPES.WINDOWS_SPOOLER,
  devicePath: '',
  host: '',
  port: '',
  paperWidthMm: '',
  charactersPerLine: '',
  copies: '',
  codepage: '',
  location: '',
  autoCut: true,
  cashDrawerPulse: false,
  isActive: true,
};

function emptyToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

/**
 * `undefined` when blank, so the field is omitted and the service applies its
 * own default (create) or keeps the stored value (update). `NaN` when the text
 * is present but unusable, which blocks submission.
 */
function parseOptionalInteger(input: string): number | undefined {
  const trimmed = input.trim();
  if (trimmed === '') {
    return undefined;
  }
  return /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN;
}

/** `null` when blank — a network printer may use the device's own port. */
function parsePort(input: string): number | null {
  const trimmed = input.trim();
  if (trimmed === '') {
    return null;
  }
  return /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN;
}

function isUnusable(value: number | undefined | null): boolean {
  return typeof value === 'number' && Number.isNaN(value);
}

function toFormState(printer: PrinterDto): PrinterFormState {
  return {
    id: printer.id,
    name: printer.name,
    role: printer.role,
    connectionType: printer.connectionType,
    devicePath: printer.devicePath ?? '',
    host: printer.host ?? '',
    port: printer.port === null ? '' : String(printer.port),
    paperWidthMm: String(printer.paperWidthMm),
    charactersPerLine: String(printer.charactersPerLine),
    copies: String(printer.copies),
    codepage: printer.codepage ?? '',
    location: printer.location ?? '',
    autoCut: printer.autoCut,
    cashDrawerPulse: printer.cashDrawerPulse,
    isActive: printer.isActive,
  };
}

/**
 * Turn the draft into a create payload.
 *
 * The fields belonging to the connection shape the operator did *not* choose
 * are sent as explicit `null`, never omitted. `PrinterService.update()` keeps
 * any field it receives as `undefined`, so omitting them would leave a stale
 * `192.168.1.50` on a printer that was just switched to USB — invisible in this
 * screen, and waiting to confuse whoever reads the row next.
 */
function toCreateInput(form: PrinterFormState): CreatePrinterInput {
  const isNetwork = form.connectionType === PRINTER_CONNECTION_TYPES.NETWORK;

  return {
    name: form.name,
    role: form.role,
    connectionType: form.connectionType,
    devicePath: isNetwork ? null : emptyToNull(form.devicePath),
    host: isNetwork ? emptyToNull(form.host) : null,
    port: isNetwork ? parsePort(form.port) : null,
    paperWidthMm: parseOptionalInteger(form.paperWidthMm),
    charactersPerLine: parseOptionalInteger(form.charactersPerLine),
    copies: parseOptionalInteger(form.copies),
    codepage: emptyToNull(form.codepage),
    location: emptyToNull(form.location),
    autoCut: form.autoCut,
    cashDrawerPulse: form.cashDrawerPulse,
  };
}

/** How a printer is addressed, for the list. */
function describeAddress(printer: PrinterDto): string {
  if (printer.connectionType === PRINTER_CONNECTION_TYPES.NETWORK) {
    const host = printer.host ?? '';
    return printer.port === null ? host : `${host}:${String(printer.port)}`;
  }
  return printer.devicePath ?? '';
}

/**
 * Printer configuration.
 *
 * Configuration only. This screen records which printers exist, how each one is
 * addressed, and which is the default for its station. Nothing here opens a
 * device, encodes ESC/POS or prints — there is deliberately no Test Print
 * (sprint-3a-design.md §9): the button would have nothing behind it until the
 * transport layer described in `services/printer/README.md` is built, and a
 * button that silently does nothing is worse than an absent one.
 *
 * There is no delete, matching every other master-data screen and the client
 * itself, which exposes none. A printer is removed by switching it off, so a
 * historical order that routed to it stays resolvable.
 */
export function PrinterManagementPage(): ReactElement {
  const { printer } = useServices();
  const toast = useToast();

  const load = useCallback(() => printer.list(), [printer]);
  const resource = useRemoteResource<readonly PrinterDto[]>(load);

  const [form, setForm] = useState<PrinterFormState | null>(null);
  /** Which row's promotion is in flight, so only that button shows the wait. */
  const [promotingId, setPromotingId] = useState<string | null>(null);

  /*
   * Every mutation re-reads the whole list.
   *
   * The printer channels each return only the row they changed, but a change
   * can move state the response does not describe: `setDefault` demotes the
   * previous holder, and deactivating a default clears its flag. Re-reading
   * rather than splicing the response into local state means the table can
   * never show two defaults for one role.
   */
  function persist(action: () => Promise<unknown>): Promise<boolean> {
    return resource.mutate(async () => {
      await action();
      return printer.list();
    });
  }

  function openNew(): void {
    resource.clearError();
    setForm({ ...EMPTY_PRINTER });
  }

  function openEdit(record: PrinterDto): void {
    resource.clearError();
    setForm(toFormState(record));
  }

  async function submit(): Promise<void> {
    if (form === null) {
      return;
    }
    const input = toCreateInput(form);
    const id = form.id;

    const ok = await persist(async () =>
      id === null
        ? printer.create(input)
        : printer.update({ ...input, id, isActive: form.isActive }),
    );

    if (ok) {
      setForm(null);
      toast.show(id === null ? 'Printer created.' : 'Printer saved.', 'success');
    }
  }

  async function setActive(record: PrinterDto, isActive: boolean): Promise<void> {
    /*
     * The whole record goes back, not a partial patch: `UpdatePrinterInput`
     * requires name, role and connection type, and anything sent as `undefined`
     * would be preserved rather than cleared. Echoing the stored values keeps
     * this toggle to exactly the one field it claims to change.
     */
    const ok = await persist(async () =>
      printer.update({
        id: record.id,
        name: record.name,
        role: record.role,
        connectionType: record.connectionType,
        devicePath: record.devicePath,
        host: record.host,
        port: record.port,
        paperWidthMm: record.paperWidthMm,
        charactersPerLine: record.charactersPerLine,
        codepage: record.codepage,
        location: record.location,
        autoCut: record.autoCut,
        cashDrawerPulse: record.cashDrawerPulse,
        copies: record.copies,
        isActive,
      }),
    );

    if (ok) {
      toast.show(
        isActive
          ? `${record.name} is now active.`
          : // Switching a default off also gives up the default, in the domain.
            `${record.name} is now inactive.`,
        'info',
      );
    }
  }

  async function promote(record: PrinterDto): Promise<void> {
    setPromotingId(record.id);
    try {
      const ok = await persist(async () => printer.setDefault(record.id));
      if (ok) {
        toast.show(
          `${record.name} is now the default ${ROLE_LABELS[record.role].toLowerCase()} printer.`,
          'success',
        );
      }
    } finally {
      setPromotingId(null);
    }
  }

  if (resource.loading) {
    return <LoadingState label="Loading printers" />;
  }

  if (resource.data === null) {
    return (
      <ErrorState
        message={resource.errorMessage ?? 'Printers could not be loaded from the local database.'}
        onRetry={resource.reload}
      />
    );
  }

  const printers = resource.data;
  const groups = ROLE_ORDER.map((role) => ({
    role,
    printers: printers.filter((record) => record.role === role),
  })).filter((group) => group.printers.length > 0);

  const isNetwork = form?.connectionType === PRINTER_CONNECTION_TYPES.NETWORK;
  const hostMissing = form !== null && isNetwork && form.host.trim() === '';
  const portInvalid = form !== null && isNetwork && isUnusable(parsePort(form.port));
  const paperWidthInvalid = form !== null && isUnusable(parseOptionalInteger(form.paperWidthMm));
  const charactersInvalid =
    form !== null && isUnusable(parseOptionalInteger(form.charactersPerLine));
  const copiesInvalid = form !== null && isUnusable(parseOptionalInteger(form.copies));

  return (
    <>
      <PageHeader
        title="Printers"
        description="The printers this till is configured to use. Configuration only — nothing here prints."
        actions={
          <Button variant="primary" onClick={openNew}>
            <FiPlus aria-hidden /> Add printer
          </Button>
        }
      />

      {/*
        A save failure is rendered inside the modal, because a page-level alert
        would sit behind the backdrop where the operator cannot read it. One
        error, shown once, always somewhere visible.
      */}
      {form === null && resource.errorMessage !== null && (
        <ErrorState message={resource.errorMessage} onDismiss={resource.clearError} />
      )}

      <Card>
        <Table hover size="sm" className="mb-0 align-middle">
          <thead>
            <tr>
              <th scope="col">Printer</th>
              <th scope="col">Connection</th>
              <th scope="col">Paper</th>
              <th scope="col">Output</th>
              <th scope="col">Active</th>
              <th scope="col">Default</th>
              <th scope="col" aria-label="Actions" />
            </tr>
          </thead>

          {printers.length === 0 && (
            <tbody>
              <tr>
                <td colSpan={7} className="py-3">
                  <EmptyState message="No printers are configured yet.">
                    <Button size="sm" variant="outline-primary" onClick={openNew}>
                      <FiPlus aria-hidden /> Add printer
                    </Button>
                  </EmptyState>
                </td>
              </tr>
            </tbody>
          )}

          {/*
            One `<tbody>` per station rather than a Role column.
            The default is held per role, not per till, so "which is the
            default" is only a meaningful question inside a group — and a flat
            list with four rows badged "Default" reads like a bug.
          */}
          {groups.map((group) => (
            <tbody key={group.role}>
              <tr className="table-light">
                <th scope="colgroup" colSpan={7} className="small fw-semibold">
                  {ROLE_GROUP_LABELS[group.role]}
                </th>
              </tr>
              {group.printers.map((record) => {
                const address = describeAddress(record);
                return (
                  <tr key={record.id}>
                    <td>
                      {record.name}
                      {record.location !== null && (
                        <div className="text-muted small">{record.location}</div>
                      )}
                    </td>
                    <td>
                      <Badge bg="light" text="dark">
                        {CONNECTION_LABELS[record.connectionType]}
                      </Badge>
                      <div className="text-muted small">
                        {address === '' ? 'Not addressed yet' : address}
                      </div>
                    </td>
                    <td>
                      {record.paperWidthMm} mm
                      <div className="text-muted small">{record.charactersPerLine} chars</div>
                    </td>
                    <td>
                      {record.copies === 1 ? '1 copy' : `${String(record.copies)} copies`}
                      <div className="text-muted small">
                        {record.autoCut ? 'Auto-cut' : 'No auto-cut'}
                        {record.cashDrawerPulse && ' · Opens drawer'}
                      </div>
                    </td>
                    <td>
                      <Form.Check
                        type="switch"
                        id={`printer-active-${record.id}`}
                        checked={record.isActive}
                        disabled={resource.busy}
                        aria-label={`${record.name} active`}
                        onChange={(event) => void setActive(record, event.currentTarget.checked)}
                      />
                    </td>
                    <td>
                      {record.isDefault ? (
                        <Badge bg="success">Default</Badge>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline-secondary"
                          disabled={resource.busy || !record.isActive}
                          title={
                            record.isActive
                              ? undefined
                              : 'An inactive printer cannot be made the default.'
                          }
                          aria-label={`Set ${record.name} as the default ${ROLE_LABELS[
                            record.role
                          ].toLowerCase()} printer`}
                          onClick={() => void promote(record)}
                        >
                          <FiStar aria-hidden />{' '}
                          {promotingId === record.id ? 'Setting…' : 'Set default'}
                        </Button>
                      )}
                    </td>
                    <td className="text-end">
                      <Button
                        size="sm"
                        variant="link"
                        aria-label={`Edit ${record.name}`}
                        onClick={() => {
                          openEdit(record);
                        }}
                      >
                        <FiEdit2 aria-hidden />
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          ))}
        </Table>
        <Card.Footer className="text-muted small">
          Each station keeps its own default, so a receipt printer and a kitchen printer are both
          defaults at the same time. Only an active printer can hold one. A printer is never deleted
          — switch it off instead, so past orders keep resolving to the printer they were sent to.
        </Card.Footer>
      </Card>

      <FormModal
        show={form !== null}
        title={form?.id === null ? 'Add printer' : 'Edit printer'}
        submitLabel="Save printer"
        submitting={resource.busy}
        submitDisabled={
          hostMissing || portInvalid || paperWidthInvalid || charactersInvalid || copiesInvalid
        }
        onSubmit={() => void submit()}
        onCancel={() => {
          setForm(null);
        }}
      >
        {resource.errorMessage !== null && (
          <ErrorState message={resource.errorMessage} className="mb-3" />
        )}

        <Form.Group className="mb-3" controlId="printerName">
          <Form.Label>Name</Form.Label>
          <Form.Control
            value={form?.name ?? ''}
            maxLength={60}
            required
            autoFocus
            onChange={(event) => {
              const { value } = event.currentTarget;
              setForm((current) => (current === null ? current : { ...current, name: value }));
            }}
          />
          <Form.Text className="text-muted">
            What staff call this printer, e.g. Front counter.
          </Form.Text>
        </Form.Group>

        <Form.Group className="mb-3" controlId="printerRole">
          <Form.Label>Station</Form.Label>
          <Form.Select
            value={form?.role ?? PRINTER_ROLES.RECEIPT}
            onChange={(event) => {
              const role = event.currentTarget.value as PrinterRole;
              setForm((current) => (current === null ? current : { ...current, role }));
            }}
          >
            {ROLE_ORDER.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </Form.Select>
          <Form.Text className="text-muted">
            Which station this printer serves. Moving a default printer to another station gives up
            its default — promote it again afterwards.
          </Form.Text>
        </Form.Group>

        <Form.Group className="mb-3" controlId="printerConnectionType">
          <Form.Label>Connection</Form.Label>
          <Form.Select
            value={form?.connectionType ?? PRINTER_CONNECTION_TYPES.WINDOWS_SPOOLER}
            onChange={(event) => {
              const connectionType = event.currentTarget.value as PrinterConnectionType;
              setForm((current) => (current === null ? current : { ...current, connectionType }));
            }}
          >
            {CONNECTION_ORDER.map((type) => (
              <option key={type} value={type}>
                {CONNECTION_LABELS[type]}
              </option>
            ))}
          </Form.Select>
          <Form.Text className="text-muted">
            How the till reaches the printer. The address below is cleared on save when it no longer
            applies.
          </Form.Text>
        </Form.Group>

        {/*
          The conditional half of the form. A network printer is addressed by
          host and port; every other connection by a single device string. Only
          the pair that applies is shown, and the other is written back as null
          on save so a switched printer never keeps an address it cannot use.
        */}
        {isNetwork ? (
          <>
            <Form.Group className="mb-3" controlId="printerHost">
              <Form.Label>Host</Form.Label>
              <Form.Control
                value={form.host}
                maxLength={200}
                required
                isInvalid={hostMissing}
                onChange={(event) => {
                  const { value } = event.currentTarget;
                  setForm((current) => (current === null ? current : { ...current, host: value }));
                }}
              />
              <Form.Control.Feedback type="invalid">
                A network printer needs a host address.
              </Form.Control.Feedback>
              <Form.Text className="text-muted">
                An IP address or a hostname — whichever the printer answers on.
              </Form.Text>
            </Form.Group>

            <Form.Group className="mb-3" controlId="printerPort">
              <Form.Label>Port</Form.Label>
              <Form.Control
                type="number"
                min={1}
                max={65535}
                step={1}
                inputMode="numeric"
                isInvalid={portInvalid}
                value={form.port}
                onChange={(event) => {
                  const { value } = event.currentTarget;
                  setForm((current) => (current === null ? current : { ...current, port: value }));
                }}
              />
              <Form.Control.Feedback type="invalid">
                Enter a whole number between 1 and 65535, or leave blank.
              </Form.Control.Feedback>
              <Form.Text className="text-muted">
                Leave blank to use whichever port the printer listens on by default.
              </Form.Text>
            </Form.Group>
          </>
        ) : (
          <Form.Group className="mb-3" controlId="printerDevicePath">
            <Form.Label>
              {DEVICE_PATH_LABELS[form?.connectionType ?? PRINTER_CONNECTION_TYPES.WINDOWS_SPOOLER]}
            </Form.Label>
            <Form.Control
              value={form?.devicePath ?? ''}
              maxLength={200}
              onChange={(event) => {
                const { value } = event.currentTarget;
                setForm((current) =>
                  current === null ? current : { ...current, devicePath: value },
                );
              }}
            />
            <Form.Text className="text-muted">
              {DEVICE_PATH_HINTS[form?.connectionType ?? PRINTER_CONNECTION_TYPES.WINDOWS_SPOOLER]}
            </Form.Text>
          </Form.Group>
        )}

        <Form.Group className="mb-3" controlId="printerLocation">
          <Form.Label>Location</Form.Label>
          <Form.Control
            value={form?.location ?? ''}
            maxLength={60}
            onChange={(event) => {
              const { value } = event.currentTarget;
              setForm((current) => (current === null ? current : { ...current, location: value }));
            }}
          />
          <Form.Text className="text-muted">
            Optional, e.g. Ground floor. Shown beside the printer name.
          </Form.Text>
        </Form.Group>

        <Form.Group className="mb-3" controlId="printerPaperWidth">
          <Form.Label>Paper width (mm)</Form.Label>
          <Form.Control
            type="number"
            min={20}
            max={300}
            step={1}
            inputMode="numeric"
            isInvalid={paperWidthInvalid}
            value={form?.paperWidthMm ?? ''}
            onChange={(event) => {
              const { value } = event.currentTarget;
              setForm((current) =>
                current === null ? current : { ...current, paperWidthMm: value },
              );
            }}
          />
          <Form.Control.Feedback type="invalid">
            Enter a whole number of millimetres, or leave blank.
          </Form.Control.Feedback>
          <Form.Text className="text-muted">
            Leave blank on a new printer to use the standard configuration.
          </Form.Text>
        </Form.Group>

        <Form.Group className="mb-3" controlId="printerCharactersPerLine">
          <Form.Label>Characters per line</Form.Label>
          <Form.Control
            type="number"
            min={1}
            step={1}
            inputMode="numeric"
            isInvalid={charactersInvalid}
            value={form?.charactersPerLine ?? ''}
            onChange={(event) => {
              const { value } = event.currentTarget;
              setForm((current) =>
                current === null ? current : { ...current, charactersPerLine: value },
              );
            }}
          />
          <Form.Control.Feedback type="invalid">
            Enter a whole number, or leave blank.
          </Form.Control.Feedback>
        </Form.Group>

        <Form.Group className="mb-3" controlId="printerCopies">
          <Form.Label>Copies</Form.Label>
          <Form.Control
            type="number"
            min={1}
            max={9}
            step={1}
            inputMode="numeric"
            isInvalid={copiesInvalid}
            value={form?.copies ?? ''}
            onChange={(event) => {
              const { value } = event.currentTarget;
              setForm((current) => (current === null ? current : { ...current, copies: value }));
            }}
          />
          <Form.Control.Feedback type="invalid">
            Enter a whole number, or leave blank.
          </Form.Control.Feedback>
          <Form.Text className="text-muted">
            How many times each ticket is printed, up to nine.
          </Form.Text>
        </Form.Group>

        <Form.Group className="mb-3" controlId="printerCodepage">
          <Form.Label>Codepage</Form.Label>
          <Form.Control
            value={form?.codepage ?? ''}
            maxLength={200}
            onChange={(event) => {
              const { value } = event.currentTarget;
              setForm((current) => (current === null ? current : { ...current, codepage: value }));
            }}
          />
          <Form.Text className="text-muted">
            Optional. The character set the printer expects — leave blank unless the manufacturer
            specifies one.
          </Form.Text>
        </Form.Group>

        <Form.Check
          type="switch"
          id="printerAutoCut"
          className="mb-3"
          label="Cut the paper after each ticket"
          checked={form?.autoCut ?? true}
          onChange={(event) => {
            const autoCut = event.currentTarget.checked;
            setForm((current) => (current === null ? current : { ...current, autoCut }));
          }}
        />

        <Form.Check
          type="switch"
          id="printerCashDrawerPulse"
          className="mb-3"
          label="Open the cash drawer when printing"
          checked={form?.cashDrawerPulse ?? false}
          onChange={(event) => {
            const cashDrawerPulse = event.currentTarget.checked;
            setForm((current) => (current === null ? current : { ...current, cashDrawerPulse }));
          }}
        />

        {/*
          Only when editing. A new printer is created active by the service, and
          a switch offering otherwise would be a second way to say the same
          thing — the same treatment Tax & Charges gives its Active toggle.
        */}
        {form?.id != null && (
          <Form.Check
            type="switch"
            id="printerActive"
            label="Active"
            checked={form.isActive}
            onChange={(event) => {
              const isActive = event.currentTarget.checked;
              setForm((current) => (current === null ? current : { ...current, isActive }));
            }}
          />
        )}
      </FormModal>
    </>
  );
}
