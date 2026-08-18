import { useCallback, useMemo, useState, type ReactElement } from 'react';
import { Badge, Button, Card, Form, Table } from 'react-bootstrap';
import { FiEdit2, FiKey, FiPlus } from 'react-icons/fi';

import type { CreateUserInput, RoleDto, UserDto } from '@rms/shared-types';

import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { FormModal } from '@/components/common/FormModal';
import { LoadingState } from '@/components/common/LoadingState';
import { PageHeader } from '@/components/common/PageHeader';
import { useRemoteResource } from '@/hooks/use-remote-resource';
import { useServices } from '@/hooks/use-services';
import { useToast } from '@/hooks/use-toast';

/** Mirrors `Pin`'s rule so the operator is told before a round trip, not after. */
const PIN_PATTERN = /^[0-9]{4,6}$/;

interface UserFormState {
  readonly id: string | null;
  roleId: string;
  employeeCode: string;
  fullName: string;
  displayName: string;
  isActive: boolean;
  /**
   * Only ever populated on the create form.
   *
   * `UpdateUserInput` carries no PIN — changing one is `resetPin`, a separate
   * operation with its own dialog — so an edit never holds credential material
   * in component state at all.
   */
  pin: string;
  confirmPin: string;
}

/** Held only while the reset dialog is open, and cleared the moment it closes. */
interface PinResetState {
  readonly id: string;
  readonly name: string;
  pin: string;
  confirmPin: string;
}

const EMPTY_USER: UserFormState = {
  id: null,
  roleId: '',
  employeeCode: '',
  fullName: '',
  displayName: '',
  isActive: true,
  pin: '',
  confirmPin: '',
};

function emptyToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

/** What staff are called on screen — `displayName` when set, else the full name. */
function shownName(user: UserDto): string {
  return user.displayName ?? user.fullName;
}

/**
 * Staff administration.
 *
 * Administration, not authentication. This screen manages the staff *records* —
 * who exists, what they are called, which role they hold, and whether their
 * account is usable. It does not sign anyone in: there is no session to speak
 * of while `AUTH_ENABLED` is false, and building sign-in is the authentication
 * milestone's job.
 *
 * There is deliberately no delete. `UserService.softDelete` exists but is not
 * exposed over IPC, because a cashier who leaves must still resolve to a name
 * on the orders they rang up. Deactivating is the removal mechanism, and it is
 * reversible.
 *
 * Roles are read, never written: the IPC contract exposes exactly one role
 * channel, and a role/permission editor is an explicit non-goal.
 */
export function UserManagementPage(): ReactElement {
  const { user: userClient, role: roleClient } = useServices();
  const toast = useToast();

  const loadUsers = useCallback(() => userClient.list(), [userClient]);
  const users = useRemoteResource<readonly UserDto[]>(loadUsers);

  const loadRoles = useCallback(() => roleClient.list(), [roleClient]);
  const roles = useRemoteResource<readonly RoleDto[]>(loadRoles);

  const [form, setForm] = useState<UserFormState | null>(null);
  const [pinReset, setPinReset] = useState<PinResetState | null>(null);
  /** Which row's activation is in flight, so only that switch shows the wait. */
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const rolesById = useMemo(() => {
    const map = new Map<string, RoleDto>();
    for (const role of roles.data ?? []) {
      map.set(role.id, role);
    }
    return map;
  }, [roles.data]);

  /*
   * Every mutation re-reads the whole list.
   *
   * The user channels each return only the row they changed, and `resetPin`
   * returns nothing at all. Re-reading rather than splicing keeps the table
   * honest — and it is the only way the screen learns that a change was
   * refused, for instance when the service protects the last administrator.
   */
  function persist(action: () => Promise<unknown>): Promise<boolean> {
    return users.mutate(async () => {
      await action();
      return userClient.list();
    });
  }

  function openNew(): void {
    users.clearError();
    setForm({ ...EMPTY_USER });
  }

  function openEdit(record: UserDto): void {
    users.clearError();
    setForm({
      id: record.id,
      roleId: record.roleId,
      employeeCode: record.employeeCode,
      fullName: record.fullName,
      displayName: record.displayName ?? '',
      isActive: record.isActive,
      // Never populated for an edit — see `UserFormState.pin`.
      pin: '',
      confirmPin: '',
    });
  }

  async function submit(): Promise<void> {
    if (form === null) {
      return;
    }
    const id = form.id;
    const displayName = emptyToNull(form.displayName);

    const ok = await persist(async () => {
      if (id === null) {
        const input: CreateUserInput = {
          roleId: form.roleId,
          employeeCode: form.employeeCode,
          fullName: form.fullName,
          displayName,
          pin: form.pin,
        };
        return userClient.create(input);
      }
      return userClient.update({
        id,
        roleId: form.roleId,
        employeeCode: form.employeeCode,
        fullName: form.fullName,
        displayName,
        isActive: form.isActive,
      });
    });

    if (ok) {
      // Drops the draft, and with it the plaintext PIN, as soon as it is no
      // longer needed. A failure keeps the form so the operator can correct it.
      setForm(null);
      toast.show(id === null ? 'Staff account created.' : 'Staff account saved.', 'success');
    }
  }

  async function setActive(record: UserDto, isActive: boolean): Promise<void> {
    setTogglingId(record.id);
    try {
      const ok = await persist(async () =>
        isActive ? userClient.activate(record.id) : userClient.deactivate(record.id),
      );
      if (ok) {
        toast.show(
          isActive
            ? `${shownName(record)} can use the till again.`
            : `${shownName(record)} is now deactivated.`,
          'info',
        );
      }
    } finally {
      setTogglingId(null);
    }
  }

  async function submitPinReset(): Promise<void> {
    if (pinReset === null) {
      return;
    }
    const { id, name, pin } = pinReset;
    // `resetPin` returns nothing, so there is no list change to re-read; the
    // mutation is still routed through `persist` so failures land in the same
    // place as every other error on this screen.
    const ok = await persist(async () => {
      await userClient.resetPin({ id, pin });
    });

    if (ok) {
      // Clears both PIN fields with the dialog state — the plaintext lives no
      // longer than the dialog that collected it.
      setPinReset(null);
      toast.show(`PIN reset for ${name}.`, 'success');
    }
  }

  if (users.loading || roles.loading) {
    return <LoadingState label="Loading staff" />;
  }

  if (users.data === null) {
    return (
      <ErrorState
        message={users.errorMessage ?? 'Staff could not be loaded from the local database.'}
        onRetry={users.reload}
      />
    );
  }

  /*
   * Roles failing is not the same as staff failing.
   *
   * The list still renders — a role that cannot be resolved simply shows as
   * unknown — but creating or editing is withheld, because both require
   * choosing a role and there is nothing truthful to choose from. Fabricating
   * a fallback role list would let an operator assign a role that does not
   * exist.
   */
  const roleList = roles.data;
  const rolesUnavailable = roleList === null;

  const staff = users.data;
  const busy = users.busy;

  /*
   * A PIN belongs only to the create form. `UpdateUserInput` carries no PIN
   * field, so an edit has nothing here to validate — hence the narrowing to
   * the draft rather than a guard repeated on every line.
   */
  const draft = form !== null && form.id === null ? form : null;
  const pinValid = draft === null || PIN_PATTERN.test(draft.pin);
  const pinsMatch = draft === null || draft.pin === draft.confirmPin;
  const roleChosen = form?.roleId !== '';
  const formInvalid = !pinValid || !pinsMatch || !roleChosen;

  const resetPinValid = pinReset === null || PIN_PATTERN.test(pinReset.pin);
  const resetPinsMatch = pinReset === null || pinReset.pin === pinReset.confirmPin;

  return (
    <>
      <PageHeader
        title="Staff"
        description="Who may use this till, and what each of them is allowed to do."
        actions={
          <Button variant="primary" disabled={rolesUnavailable} onClick={openNew}>
            <FiPlus aria-hidden /> Add staff
          </Button>
        }
      />

      {rolesUnavailable && (
        <ErrorState
          message={
            roles.errorMessage ??
            'Roles could not be loaded, so staff cannot be created or edited right now.'
          }
          onRetry={roles.reload}
        />
      )}

      {/*
        A save failure is rendered inside whichever dialog is open, because a
        page-level alert would sit behind the backdrop where it cannot be read.
      */}
      {form === null && pinReset === null && users.errorMessage !== null && (
        <ErrorState message={users.errorMessage} onDismiss={users.clearError} />
      )}

      <Card>
        <Table hover size="sm" className="mb-0 align-middle">
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Employee code</th>
              <th scope="col">Role</th>
              <th scope="col">Active</th>
              <th scope="col" aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {staff.length === 0 && (
              <tr>
                <td colSpan={5} className="py-3">
                  <EmptyState message="No staff accounts exist yet.">
                    <Button
                      size="sm"
                      variant="outline-primary"
                      disabled={rolesUnavailable}
                      onClick={openNew}
                    >
                      <FiPlus aria-hidden /> Add staff
                    </Button>
                  </EmptyState>
                </td>
              </tr>
            )}
            {staff.map((record) => {
              const role = rolesById.get(record.roleId);
              return (
                <tr key={record.id}>
                  <td>
                    {shownName(record)}
                    {record.displayName !== null && (
                      <div className="text-muted small">{record.fullName}</div>
                    )}
                  </td>
                  <td>{record.employeeCode}</td>
                  <td>
                    {role === undefined ? (
                      <Badge bg="warning" text="dark">
                        Unknown role
                      </Badge>
                    ) : (
                      <Badge bg="light" text="dark">
                        {role.name}
                      </Badge>
                    )}
                  </td>
                  <td>
                    <Form.Check
                      type="switch"
                      id={`user-active-${record.id}`}
                      checked={record.isActive}
                      disabled={busy}
                      aria-label={`${shownName(record)} active`}
                      onChange={(event) => void setActive(record, event.currentTarget.checked)}
                    />
                    {togglingId === record.id && <span className="visually-hidden">Saving</span>}
                  </td>
                  <td className="text-end">
                    <Button
                      size="sm"
                      variant="link"
                      disabled={busy}
                      aria-label={`Reset PIN for ${shownName(record)}`}
                      onClick={() => {
                        users.clearError();
                        setPinReset({
                          id: record.id,
                          name: shownName(record),
                          pin: '',
                          confirmPin: '',
                        });
                      }}
                    >
                      <FiKey aria-hidden />
                    </Button>
                    <Button
                      size="sm"
                      variant="link"
                      disabled={rolesUnavailable}
                      aria-label={`Edit ${shownName(record)}`}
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
        </Table>
        <Card.Footer className="text-muted small">
          A staff account is never deleted — deactivate it instead, so past orders keep resolving to
          the person who rang them up. The till refuses to deactivate or demote its last
          administrator, so there is always someone who can manage staff.
        </Card.Footer>
      </Card>

      {/* --- Staff editor --- */}
      <FormModal
        show={form !== null}
        title={form?.id === null ? 'Add staff' : 'Edit staff'}
        submitLabel="Save staff"
        submitting={busy}
        submitDisabled={formInvalid}
        onSubmit={() => void submit()}
        onCancel={() => {
          setForm(null);
        }}
      >
        {users.errorMessage !== null && (
          <ErrorState message={users.errorMessage} className="mb-3" />
        )}

        <Form.Group className="mb-3" controlId="userFullName">
          <Form.Label>Full name</Form.Label>
          <Form.Control
            value={form?.fullName ?? ''}
            maxLength={120}
            required
            autoFocus
            onChange={(event) => {
              const { value } = event.currentTarget;
              setForm((current) => (current === null ? current : { ...current, fullName: value }));
            }}
          />
        </Form.Group>

        <Form.Group className="mb-3" controlId="userDisplayName">
          <Form.Label>Display name</Form.Label>
          <Form.Control
            value={form?.displayName ?? ''}
            maxLength={60}
            onChange={(event) => {
              const { value } = event.currentTarget;
              setForm((current) =>
                current === null ? current : { ...current, displayName: value },
              );
            }}
          />
          <Form.Text className="text-muted">
            Optional. The shorter name shown on screen — leave blank to use the full name.
          </Form.Text>
        </Form.Group>

        <Form.Group className="mb-3" controlId="userEmployeeCode">
          <Form.Label>Employee code</Form.Label>
          <Form.Control
            value={form?.employeeCode ?? ''}
            maxLength={20}
            required
            onChange={(event) => {
              const { value } = event.currentTarget;
              setForm((current) =>
                current === null ? current : { ...current, employeeCode: value },
              );
            }}
          />
          <Form.Text className="text-muted">
            How this person identifies themselves at the till. Must be unique.
          </Form.Text>
        </Form.Group>

        <Form.Group className="mb-3" controlId="userRole">
          <Form.Label>Role</Form.Label>
          <Form.Select
            value={form?.roleId ?? ''}
            required
            isInvalid={!roleChosen}
            onChange={(event) => {
              const roleId = event.currentTarget.value;
              setForm((current) => (current === null ? current : { ...current, roleId }));
            }}
          >
            <option value="">Choose a role…</option>
            {(roleList ?? []).map((role) => (
              <option key={role.id} value={role.id}>
                {role.name}
              </option>
            ))}
          </Form.Select>
          <Form.Control.Feedback type="invalid">Choose a role.</Form.Control.Feedback>
          <Form.Text className="text-muted">
            What this person may do is decided by their role. Roles are defined by the system and
            are not edited here.
          </Form.Text>
        </Form.Group>

        {/*
          A PIN is set once, at creation, and afterwards only ever replaced
          through Reset PIN. `UpdateUserInput` carries no PIN field, so showing
          one on the edit form would be offering something that cannot be saved.
        */}
        {form?.id === null && (
          <>
            <Form.Group className="mb-3" controlId="userPin">
              <Form.Label>PIN</Form.Label>
              <Form.Control
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                maxLength={6}
                required
                isInvalid={form.pin !== '' && !PIN_PATTERN.test(form.pin)}
                value={form.pin}
                onChange={(event) => {
                  const { value } = event.currentTarget;
                  setForm((current) => (current === null ? current : { ...current, pin: value }));
                }}
              />
              <Form.Control.Feedback type="invalid">
                A PIN must be 4 to 6 digits.
              </Form.Control.Feedback>
            </Form.Group>

            <Form.Group className="mb-3" controlId="userConfirmPin">
              <Form.Label>Confirm PIN</Form.Label>
              <Form.Control
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                maxLength={6}
                required
                isInvalid={form.confirmPin !== '' && form.pin !== form.confirmPin}
                value={form.confirmPin}
                onChange={(event) => {
                  const { value } = event.currentTarget;
                  setForm((current) =>
                    current === null ? current : { ...current, confirmPin: value },
                  );
                }}
              />
              <Form.Control.Feedback type="invalid">Both PINs must match.</Form.Control.Feedback>
              <Form.Text className="text-muted">
                The PIN is hashed before it is stored and can never be read back — only replaced.
              </Form.Text>
            </Form.Group>
          </>
        )}

        {/*
          Active is offered only when editing. A new account is created active
          by the service, matching the treatment on Tax &amp; Charges and
          Printers.
        */}
        {form?.id != null && (
          <Form.Check
            type="switch"
            id="userActive"
            label="Active"
            checked={form.isActive}
            onChange={(event) => {
              const isActive = event.currentTarget.checked;
              setForm((current) => (current === null ? current : { ...current, isActive }));
            }}
          />
        )}
      </FormModal>

      {/* --- PIN reset --- */}
      <FormModal
        show={pinReset !== null}
        title={pinReset === null ? 'Reset PIN' : `Reset PIN for ${pinReset.name}`}
        submitLabel="Reset PIN"
        submittingLabel="Resetting…"
        submitting={busy}
        submitDisabled={!resetPinValid || !resetPinsMatch}
        onSubmit={() => void submitPinReset()}
        onCancel={() => {
          // Discards both PIN fields along with the dialog.
          setPinReset(null);
        }}
      >
        {users.errorMessage !== null && (
          <ErrorState message={users.errorMessage} className="mb-3" />
        )}

        <Form.Group className="mb-3" controlId="resetPin">
          <Form.Label>New PIN</Form.Label>
          <Form.Control
            type="password"
            inputMode="numeric"
            autoComplete="new-password"
            maxLength={6}
            required
            autoFocus
            isInvalid={pinReset !== null && pinReset.pin !== '' && !resetPinValid}
            value={pinReset?.pin ?? ''}
            onChange={(event) => {
              const { value } = event.currentTarget;
              setPinReset((current) => (current === null ? current : { ...current, pin: value }));
            }}
          />
          <Form.Control.Feedback type="invalid">A PIN must be 4 to 6 digits.</Form.Control.Feedback>
        </Form.Group>

        <Form.Group controlId="resetConfirmPin">
          <Form.Label>Confirm new PIN</Form.Label>
          <Form.Control
            type="password"
            inputMode="numeric"
            autoComplete="new-password"
            maxLength={6}
            required
            isInvalid={pinReset !== null && pinReset.confirmPin !== '' && !resetPinsMatch}
            value={pinReset?.confirmPin ?? ''}
            onChange={(event) => {
              const { value } = event.currentTarget;
              setPinReset((current) =>
                current === null ? current : { ...current, confirmPin: value },
              );
            }}
          />
          <Form.Control.Feedback type="invalid">Both PINs must match.</Form.Control.Feedback>
          <Form.Text className="text-muted">
            The previous PIN is replaced immediately. It is not shown here and cannot be recovered.
          </Form.Text>
        </Form.Group>
      </FormModal>
    </>
  );
}
