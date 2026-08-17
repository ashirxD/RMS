import { useCallback, useMemo, useState, type ReactElement } from 'react';
import { Alert, Badge, Button, Card, Col, Form, Row, Table } from 'react-bootstrap';
import { FiEdit2, FiFolderPlus, FiPlus, FiTrash2 } from 'react-icons/fi';

import type { CategoryDto, CurrencyCode, MenuDto, MenuItemDto } from '@rms/shared-types';

import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { FormModal } from '@/components/common/FormModal';
import { LoadingState } from '@/components/common/LoadingState';
import { MoneyDisplay } from '@/components/common/MoneyDisplay';
import { MoneyInput } from '@/components/common/MoneyInput';
import { PageHeader } from '@/components/common/PageHeader';
import { Money } from '@/domain/money/money';
import { useRemoteResource } from '@/hooks/use-remote-resource';
import { useServices } from '@/hooks/use-services';
import { parsePriceToMinor } from '@/utils/format';

interface ItemFormState {
  readonly id: string | null;
  categoryId: string;
  name: string;
  price: string;
  sku: string;
  isActive: boolean;
  isAvailable: boolean;
}

const EMPTY_ITEM: ItemFormState = {
  id: null,
  categoryId: '',
  name: '',
  price: '',
  sku: '',
  isActive: true,
  isAvailable: true,
};

/**
 * What the operator has asked to delete, held until they confirm.
 *
 * The name is captured alongside the id so the prompt can say which record is
 * about to go — "Delete this?" is exactly the dialog people learn to dismiss
 * without reading.
 */
type PendingDeletion =
  | { readonly kind: 'category'; readonly id: string; readonly name: string }
  | { readonly kind: 'item'; readonly id: string; readonly name: string };

/**
 * Menu management, reading and writing real SQLite data.
 *
 * There is no hard-coded menu here: categories and items come from the
 * database, and every mutation returns the whole menu so the screen can never
 * drift out of step with what was actually stored.
 */
export function MenuManagementPage(): ReactElement {
  const { menu, settings } = useServices();

  const loadMenu = useCallback(() => menu.getMenu(), [menu]);
  const menuResource = useRemoteResource<MenuDto>(loadMenu);

  const loadSettings = useCallback(() => settings.getSnapshot(), [settings]);
  const settingsResource = useRemoteResource(loadSettings);

  const [itemForm, setItemForm] = useState<ItemFormState | null>(null);
  const [categoryName, setCategoryName] = useState('');
  const [showCategory, setShowCategory] = useState(false);
  const [pendingDeletion, setPendingDeletion] = useState<PendingDeletion | null>(null);

  const locale = settingsResource.data?.restaurant.locale ?? 'en-GB';
  const currency: CurrencyCode = settingsResource.data?.restaurant.currency ?? 'GBP';

  const categoriesById = useMemo(() => {
    const map = new Map<string, CategoryDto>();
    for (const category of menuResource.data?.categories ?? []) {
      map.set(category.id, category);
    }
    return map;
  }, [menuResource.data]);

  function openNewItem(categoryId: string): void {
    setItemForm({ ...EMPTY_ITEM, categoryId });
  }

  function openEditItem(item: MenuItemDto): void {
    setItemForm({
      id: item.id,
      categoryId: item.categoryId,
      name: item.name,
      price: Money.fromDto(item.price).toDecimalString(),
      sku: item.sku ?? '',
      isActive: item.isActive,
      isAvailable: item.isAvailable,
    });
  }

  async function submitItem(): Promise<void> {
    if (itemForm === null) {
      return;
    }
    const priceMinor = parsePriceToMinor(itemForm.price, currency);
    if (priceMinor === null) {
      return;
    }

    const base = {
      categoryId: itemForm.categoryId,
      name: itemForm.name,
      priceMinor,
      sku: itemForm.sku.trim() === '' ? null : itemForm.sku.trim(),
    };

    const ok = await menuResource.mutate(() =>
      itemForm.id === null
        ? menu.createItem(base)
        : menu.updateItem({
            ...base,
            id: itemForm.id,
            isActive: itemForm.isActive,
            isAvailable: itemForm.isAvailable,
          }),
    );
    if (ok) {
      setItemForm(null);
    }
  }

  async function submitCategory(): Promise<void> {
    const ok = await menuResource.mutate(() => menu.createCategory({ name: categoryName }));
    if (ok) {
      setCategoryName('');
      setShowCategory(false);
    }
  }

  async function confirmDeletion(): Promise<void> {
    if (pendingDeletion === null) {
      return;
    }
    const target = pendingDeletion;
    await menuResource.mutate(() =>
      target.kind === 'category' ? menu.deleteCategory(target.id) : menu.deleteItem(target.id),
    );
    /*
     * Closed whether or not the delete succeeded.
     *
     * A refusal — deleting a category that still holds items is rejected by
     * `MenuService` — surfaces in the page-level alert, which sits behind this
     * dialog. Leaving the dialog open would hide the reason.
     */
    setPendingDeletion(null);
  }

  if (menuResource.loading || settingsResource.loading) {
    return <LoadingState label="Loading menu" />;
  }

  if (menuResource.data === null) {
    return (
      <ErrorState
        message={
          menuResource.errorMessage ?? 'The menu could not be loaded from the local database.'
        }
      />
    );
  }

  const { categories, items } = menuResource.data;
  const priceInvalid =
    itemForm !== null &&
    itemForm.price !== '' &&
    parsePriceToMinor(itemForm.price, currency) === null;

  return (
    <>
      <PageHeader
        title="Menu management"
        description="Categories and items, stored locally in SQLite."
        actions={
          <Button
            variant="outline-primary"
            onClick={() => {
              setShowCategory(true);
            }}
          >
            <FiFolderPlus aria-hidden className="me-2" />
            New category
          </Button>
        }
      />

      {menuResource.errorMessage !== null && (
        <ErrorState message={menuResource.errorMessage} onDismiss={menuResource.clearError} />
      )}

      {categories.length === 0 && (
        <Alert variant="info">
          There are no categories yet. Create one to start building the menu.
        </Alert>
      )}

      <Row className="g-4">
        {categories.map((category) => {
          const categoryItems = items.filter((item) => item.categoryId === category.id);
          return (
            <Col xl={6} key={category.id}>
              <Card className="h-100">
                <Card.Header className="d-flex align-items-center justify-content-between">
                  <span className="h6 mb-0">
                    {category.name}
                    <Badge bg="light" text="dark" className="ms-2">
                      {categoryItems.length}
                    </Badge>
                  </span>
                  <span className="d-flex gap-2">
                    <Button
                      size="sm"
                      variant="outline-primary"
                      onClick={() => {
                        openNewItem(category.id);
                      }}
                    >
                      <FiPlus aria-hidden /> Item
                    </Button>
                    <Button
                      size="sm"
                      variant="outline-danger"
                      aria-label={`Delete ${category.name}`}
                      disabled={menuResource.busy}
                      onClick={() => {
                        setPendingDeletion({
                          kind: 'category',
                          id: category.id,
                          name: category.name,
                        });
                      }}
                    >
                      <FiTrash2 aria-hidden />
                    </Button>
                  </span>
                </Card.Header>
                <Table hover size="sm" className="mb-0 align-middle">
                  <thead>
                    <tr>
                      <th scope="col">Item</th>
                      <th scope="col" className="text-end">
                        Price
                      </th>
                      <th scope="col">Available</th>
                      <th scope="col" aria-label="Actions" />
                    </tr>
                  </thead>
                  <tbody>
                    {categoryItems.length === 0 && (
                      <tr>
                        <td colSpan={4} className="py-3">
                          <EmptyState message="No items in this category." />
                        </td>
                      </tr>
                    )}
                    {categoryItems.map((item) => (
                      <tr key={item.id}>
                        <td>
                          {item.name}
                          {!item.isActive && (
                            <Badge bg="secondary" className="ms-2">
                              Off menu
                            </Badge>
                          )}
                          {item.sku !== null && (
                            <div className="text-muted small selectable">{item.sku}</div>
                          )}
                        </td>
                        <td className="text-end">
                          <MoneyDisplay amount={item.price} locale={locale} />
                        </td>
                        <td>
                          <Form.Check
                            type="switch"
                            id={`available-${item.id}`}
                            checked={item.isAvailable}
                            disabled={menuResource.busy}
                            aria-label={`${item.name} available today`}
                            onChange={(event) =>
                              void menuResource.mutate(() =>
                                menu.setItemAvailability({
                                  id: item.id,
                                  isAvailable: event.currentTarget.checked,
                                }),
                              )
                            }
                          />
                        </td>
                        <td className="text-end text-nowrap">
                          <Button
                            size="sm"
                            variant="link"
                            aria-label={`Edit ${item.name}`}
                            onClick={() => {
                              openEditItem(item);
                            }}
                          >
                            <FiEdit2 aria-hidden />
                          </Button>
                          <Button
                            size="sm"
                            variant="link"
                            className="text-danger"
                            aria-label={`Delete ${item.name}`}
                            disabled={menuResource.busy}
                            onClick={() => {
                              setPendingDeletion({
                                kind: 'item',
                                id: item.id,
                                name: item.name,
                              });
                            }}
                          >
                            <FiTrash2 aria-hidden />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </Card>
            </Col>
          );
        })}
      </Row>

      {/* --- Item editor --- */}
      <FormModal
        show={itemForm !== null}
        title={itemForm?.id === null ? 'New item' : 'Edit item'}
        submitLabel="Save item"
        submitting={menuResource.busy}
        submitDisabled={priceInvalid}
        onSubmit={() => void submitItem()}
        onCancel={() => {
          setItemForm(null);
        }}
      >
        <Form.Group className="mb-3" controlId="itemName">
          <Form.Label>Name</Form.Label>
          <Form.Control
            value={itemForm?.name ?? ''}
            onChange={(event) => {
              const { value } = event.currentTarget;
              setItemForm((current) => (current === null ? current : { ...current, name: value }));
            }}
            required
            autoFocus
          />
        </Form.Group>
        <Form.Group className="mb-3" controlId="itemCategory">
          <Form.Label>Category</Form.Label>
          <Form.Select
            value={itemForm?.categoryId ?? ''}
            onChange={(event) => {
              const { value } = event.currentTarget;
              setItemForm((current) =>
                current === null ? current : { ...current, categoryId: value },
              );
            }}
          >
            {[...categoriesById.values()].map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Form.Select>
        </Form.Group>
        <MoneyInput
          id="itemPrice"
          label="Price"
          className="mb-3"
          currency={currency}
          value={itemForm?.price ?? ''}
          required
          onChange={(price) => {
            setItemForm((current) => (current === null ? current : { ...current, price }));
          }}
        />
        <Form.Group controlId="itemSku">
          <Form.Label>SKU / barcode</Form.Label>
          <Form.Control
            value={itemForm?.sku ?? ''}
            onChange={(event) => {
              const { value } = event.currentTarget;
              setItemForm((current) => (current === null ? current : { ...current, sku: value }));
            }}
          />
          <Form.Text className="text-muted">Optional. Must be unique among live items.</Form.Text>
        </Form.Group>
      </FormModal>

      {/* --- Category editor --- */}
      <FormModal
        show={showCategory}
        title="New category"
        submitLabel="Create category"
        submitting={menuResource.busy}
        onSubmit={() => void submitCategory()}
        onCancel={() => {
          setShowCategory(false);
        }}
      >
        <Form.Group controlId="categoryName">
          <Form.Label>Name</Form.Label>
          <Form.Control
            value={categoryName}
            onChange={(event) => {
              setCategoryName(event.currentTarget.value);
            }}
            required
            autoFocus
          />
        </Form.Group>
      </FormModal>

      {/* --- Deletion confirmation --- */}
      {pendingDeletion !== null && (
        <ConfirmDialog
          show
          destructive
          busy={menuResource.busy}
          title={pendingDeletion.kind === 'category' ? 'Delete category' : 'Delete item'}
          message={
            pendingDeletion.kind === 'category'
              ? `“${pendingDeletion.name}” will be removed from the menu. A category that still holds items or sub-categories cannot be deleted.`
              : `“${pendingDeletion.name}” will be removed from the menu. This cannot be undone from this screen.`
          }
          confirmLabel={pendingDeletion.kind === 'category' ? 'Delete category' : 'Delete item'}
          busyLabel="Deleting…"
          onConfirm={() => void confirmDeletion()}
          onCancel={() => {
            setPendingDeletion(null);
          }}
        />
      )}
    </>
  );
}
