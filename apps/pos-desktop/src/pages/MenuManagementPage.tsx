import { useCallback, useMemo, useState, type ReactElement, type SyntheticEvent } from 'react';
import { Alert, Badge, Button, Card, Col, Form, Modal, Row, Spinner, Table } from 'react-bootstrap';
import { FiEdit2, FiFolderPlus, FiPlus, FiTrash2 } from 'react-icons/fi';

import type { CategoryDto, CurrencyCode, MenuDto, MenuItemDto } from '@rms/shared-types';

import { PageHeader } from '@/components/common/PageHeader';
import { Money } from '@/domain/money/money';
import { useRemoteResource } from '@/hooks/use-remote-resource';
import { useServices } from '@/hooks/use-services';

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
 * Parse an operator-typed price into integer minor units.
 *
 * Deliberately string-based: `Math.round(parseFloat(x) * 100)` is the exact
 * float round-trip ADR 0005 bans, and it is wrong for 3-decimal currencies.
 * Splitting on the decimal point and padding keeps the whole path integral.
 */
function parsePriceToMinor(input: string, exponent: number): number | null {
  const trimmed = input.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    return null;
  }
  const [whole = '0', fraction = ''] = trimmed.split('.');
  if (fraction.length > exponent) {
    return null;
  }
  const padded = fraction.padEnd(exponent, '0');
  const combined = `${whole}${padded}`;
  const value = Number(combined);
  return Number.isSafeInteger(value) ? value : null;
}

function formatPrice(item: MenuItemDto, locale: string): string {
  return Money.fromDto(item.price).format(locale);
}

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

  const locale = settingsResource.data?.restaurant.locale ?? 'en-GB';
  const currency: CurrencyCode = settingsResource.data?.restaurant.currency ?? 'GBP';
  const exponent = useMemo(() => Money.zero(currency).exponent, [currency]);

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

  async function submitItem(event: SyntheticEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (itemForm === null) {
      return;
    }
    const priceMinor = parsePriceToMinor(itemForm.price, exponent);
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

  async function submitCategory(event: SyntheticEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const ok = await menuResource.mutate(() => menu.createCategory({ name: categoryName }));
    if (ok) {
      setCategoryName('');
      setShowCategory(false);
    }
  }

  if (menuResource.loading || settingsResource.loading) {
    return (
      <div className="d-flex justify-content-center py-5">
        <Spinner animation="border" role="status" aria-label="Loading menu" />
      </div>
    );
  }

  if (menuResource.data === null) {
    return (
      <Alert variant="danger">
        {menuResource.errorMessage ?? 'The menu could not be loaded from the local database.'}
      </Alert>
    );
  }

  const { categories, items } = menuResource.data;
  const priceInvalid =
    itemForm !== null &&
    itemForm.price !== '' &&
    parsePriceToMinor(itemForm.price, exponent) === null;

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
        <Alert variant="danger" dismissible onClose={menuResource.clearError}>
          {menuResource.errorMessage}
        </Alert>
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
                      disabled={menuResource.busy}
                      onClick={() =>
                        void menuResource.mutate(() => menu.deleteCategory(category.id))
                      }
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
                        <td colSpan={4} className="text-muted small py-3">
                          No items in this category.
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
                        <td className="text-end">{formatPrice(item, locale)}</td>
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
                            onClick={() => void menuResource.mutate(() => menu.deleteItem(item.id))}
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
      <Modal
        show={itemForm !== null}
        onHide={() => {
          setItemForm(null);
        }}
        centered
      >
        <Form onSubmit={(event) => void submitItem(event)} noValidate>
          <Modal.Header closeButton>
            <Modal.Title className="h6">
              {itemForm?.id === null ? 'New item' : 'Edit item'}
            </Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Form.Group className="mb-3" controlId="itemName">
              <Form.Label>Name</Form.Label>
              <Form.Control
                value={itemForm?.name ?? ''}
                onChange={(event) => {
                  const { value } = event.currentTarget;
                  setItemForm((current) =>
                    current === null ? current : { ...current, name: value },
                  );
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
            <Form.Group className="mb-3" controlId="itemPrice">
              <Form.Label>Price ({currency})</Form.Label>
              <Form.Control
                value={itemForm?.price ?? ''}
                inputMode="decimal"
                isInvalid={priceInvalid}
                onChange={(event) => {
                  const { value } = event.currentTarget;
                  setItemForm((current) =>
                    current === null ? current : { ...current, price: value },
                  );
                }}
                required
              />
              <Form.Control.Feedback type="invalid">
                Enter an amount with at most {exponent} decimal place(s).
              </Form.Control.Feedback>
            </Form.Group>
            <Form.Group controlId="itemSku">
              <Form.Label>SKU / barcode</Form.Label>
              <Form.Control
                value={itemForm?.sku ?? ''}
                onChange={(event) => {
                  const { value } = event.currentTarget;
                  setItemForm((current) =>
                    current === null ? current : { ...current, sku: value },
                  );
                }}
              />
              <Form.Text className="text-muted">
                Optional. Must be unique among live items.
              </Form.Text>
            </Form.Group>
          </Modal.Body>
          <Modal.Footer>
            <Button
              variant="secondary"
              onClick={() => {
                setItemForm(null);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={menuResource.busy || priceInvalid}>
              {menuResource.busy ? 'Saving…' : 'Save item'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* --- Category editor --- */}
      <Modal
        show={showCategory}
        onHide={() => {
          setShowCategory(false);
        }}
        centered
      >
        <Form onSubmit={(event) => void submitCategory(event)} noValidate>
          <Modal.Header closeButton>
            <Modal.Title className="h6">New category</Modal.Title>
          </Modal.Header>
          <Modal.Body>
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
          </Modal.Body>
          <Modal.Footer>
            <Button
              variant="secondary"
              onClick={() => {
                setShowCategory(false);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={menuResource.busy}>
              {menuResource.busy ? 'Saving…' : 'Create category'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </>
  );
}
