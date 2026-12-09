import type { Product, Supplier } from '../utils/types';
import { noteSessionExpiry } from '../utils/sessionExpiry';
import { savedRead, saveRead } from './savedReads';

export type SaleStatus = 'completed' | 'pending' | 'cancelled';
export type PaymentMethod = 'cash' | 'card' | 'digital' | 'split' | 'transfer' | 'credit';
/** 'credit' is fiado: charged to a registered customer's balance, never cash in the drawer. */
export type PaymentPartMethod = 'cash' | 'card' | 'digital' | 'transfer' | 'credit';
/** Result of reading a product spreadsheet; `row` is the spreadsheet row number (header = 1). */
export type ImportReport = {
  toCreate: { row: number; sku: string; name: string; category: string }[];
  skipped: { row: number; sku: string; name: string; archived?: boolean }[];
  errors: { row: number; message: string }[];
  newCategories: string[];
  created: number;
};
export type DigitalProvider = 'nequi' | 'daviplata' | 'breb' | 'other';
export const DIGITAL_PROVIDERS: { id: DigitalProvider; label: string }[] = [
  { id: 'nequi', label: 'Nequi' },
  { id: 'daviplata', label: 'Daviplata' },
  { id: 'breb', label: 'Bre-B' },
  { id: 'other', label: 'Otro' },
];
export interface PaymentPartRecord {
  method: PaymentPartMethod;
  amount: number;
  /** Required by the server when method is 'digital'. */
  provider?: DigitalProvider | null;
  reference?: string;
}
export interface CashSessionRecord {
  openedByUserId?: string;
  id: string;
  openedBy: string;
  openingAmount: number;
  closingAmount?: number | null;
  expectedAmount?: number | null;
  difference?: number | null;
  status: 'open' | 'closed';
  openedAt: string;
  closedAt?: string | null;
  /** Sales of this till by method and digital provider (Nequi, Daviplata...). */
  breakdown?: { method: string; provider: string | null; amount: number }[];
}

export interface SaleItemInput {
  productId: string;
  quantity: number;
  discountPercent?: number;
  /** Chosen menu options (ids); the server prices and validates them. */
  options?: string[];
}

/** A chosen option as stored with an order or sale line (snapshot of its name and price at that moment). */
export interface LineOption {
  id: string;
  group: string;
  name: string;
  priceDelta: number;
}

export interface SaleItemRecord {
  id?: number;
  productId: string;
  productName: string;
  sku?: string;
  quantity: number;
  price: number;
  unitCost?: number;
  discountPercent: number;
  subtotal: number;
  options?: LineOption[];
}

export interface SaleRecord {
  returns?: import('../components/SaleReturnsPanel').SaleReturnRecord[];
  returnedTotal?: number;
  returnableServiceAmount?: number;
  netTotal?: number;
  customerId?: string | null;
  customerSnapshot?: import('./commerce').Customer | null;
  id: string;
  date: string;
  status: SaleStatus;
  customer: string;
  paymentMethod: PaymentMethod;
  currency: string;
  subtotal: number;
  lineDiscount: number;
  globalDiscount: number;
  taxRate: number;
  tax: number;
  totalPrice: number;
  productId: string;
  productName: string;
  quantity: number;
  items: SaleItemRecord[];
  idempotencyKey?: string;
  cashSessionId?: string | null;
  payments?: PaymentPartRecord[];
  inventoryEffects?: { productId: string; quantityDelta: number }[];
}

export interface CreateSaleInput {
  /** Order lines are resolved by the server; items contains only extras. */
  orderIds?: string[];
  /** Attended appointments, charged by the server at their booked price. */
  appointmentIds?: string[];
  items: SaleItemInput[];
  customer?: string;
  customerId?: string;
  paymentMethod?: PaymentMethod;
  globalDiscountPercent?: number;
  taxRate?: number;
  status?: 'completed' | 'pending';
  idempotencyKey?: string;
  cashSessionId?: string | null;
  payments?: PaymentPartRecord[];
  paymentProvider?: DigitalProvider | null;
  paymentReference?: string;
  /** Hora real de una venta hecha sin conexión (la pone la cola de ventas sin conexión). */
  offlineCreatedAt?: string;
}

export interface RecipeIngredientRecord {
  ingredientId: string;
  name: string;
  quantity: number;
  unit: string;
  stock?: number;
}

export interface RecipeRecord {
  id: string;
  productId: string;
  productName: string;
  yieldQuantity: number;
  instructions: string;
  ingredients: RecipeIngredientRecord[];
}

export interface RecipeInput {
  productId: string;
  yieldQuantity: number;
  instructions?: string;
  ingredients: { ingredientId: string; quantity: number; unit?: string }[];
}

export type OrderChannel = 'counter' | 'takeaway' | 'delivery' | 'table';
export type OrderStatus = 'received' | 'preparing' | 'ready' | 'delivered' | 'cancelled';

export interface OrderItemRecord {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  notes?: string;
  options?: LineOption[];
}

export interface OrderRecord {
  restaurantMetadata?: Record<string, any>;
  saleId?: string;
  id: string;
  channel: OrderChannel;
  customer: string;
  phone: string;
  address: string;
  status: OrderStatus;
  notes: string;
  total: number;
  created_at: string;
  items: OrderItemRecord[];
  tableId?: string | null;
  tableNumber?: number | null;
  waiter?: string;
}

export interface CreateOrderInput {
  restaurantMetadata?: Record<string, any>;
  channel: OrderChannel;
  customer?: string;
  phone?: string;
  address?: string;
  notes?: string;
  items: { productId: string; quantity: number; notes?: string; options?: string[] }[];
  tableId?: string | null;
  tableNumber?: number | null;
  waiter?: string;
}

// Mesas del salón. Se administran desde /restaurant/tables y viven en SQLite
// cuando hay backend; en modo escritorio usan el paquete local.
export interface RestaurantTableRecord {
  id: string;
  number: number;
  zone: string;
  capacity: number;
  status: 'active' | 'inactive';
  openOrders: number;
  openTotal: number;
  waiter: string;
  since: string | null;
}

export interface CreateTableInput {
  number: number;
  zone?: string;
  capacity?: number;
}

export interface UpdateTableInput {
  number?: number;
  zone?: string;
  capacity?: number;
  status?: 'active' | 'inactive';
}

export interface AuditLogRecord {
  id: number;
  action: string;
  entityType: string;
  entityId: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export type InventoryMovementType =
  | 'opening'
  | 'purchase'
  | 'customer_return'
  | 'donation'
  | 'sale'
  | 'sale_cancelled'
  | 'recipe_consumption'
  | 'consumption'
  | 'adjustment'
  | 'transfer_in'
  | 'transfer_out'
  | 'waste'
  | 'count_adjustment'
  | 'production';
export interface InventoryMovementRecord {
  id: number | string;
  productId: string;
  productName: string;
  saleId?: string | null;
  movementType: InventoryMovementType;
  quantityDelta: number;
  stockBefore: number;
  stockAfter: number;
  note: string;
  createdAt: string;
  sku?: string;
  productUnit?: string;
  reason?: string;
  createdByName?: string;
  createdById?: string | null;
  lotId?: string | null;
  lotCode?: string | null;
  locationId?: string | null;
  locationCode?: string | null;
  referenceType?: string;
  referenceId?: string;
  unitCost?: number;
}

export interface InventoryLocationRecord {
  id: string;
  code: string;
  name: string;
  zone: string;
  aisle: string;
  rack: string;
  level: number;
  capacity: number;
  active: boolean;
  productCount: number;
  lotUnits: number;
  label: string;
  createdAt: string;
}

export interface InventoryLotRecord {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  productUnit: string;
  lotCode: string;
  quantity: number;
  expiryDate: string | null;
  daysLeft: number | null;
  status: 'vencido' | 'por_vencer' | 'vigente' | 'sin_vencimiento';
  unitCost: number;
  locationId: string | null;
  locationCode: string | null;
  locationName: string | null;
  receivedAt: string;
  value: number;
}

export interface InventoryAlertRecord {
  type: 'low_stock' | 'out_of_stock' | 'negative_stock' | 'expired_lot' | 'expiring_lot';
  severity: 'high' | 'medium' | 'low';
  productId: string;
  productName: string;
  sku: string;
  stock?: number;
  minStock?: number;
  unit?: string;
  lotCode?: string;
  expiryDate?: string | null;
  daysLeft?: number | null;
  quantity?: number;
  message: string;
}

export interface InventoryOperationRecord {
  id: string;
  operationType: string;
  supplierId: string | null;
  reference: string;
  reason: string;
  reasonCode: string;
  invoiceRef: string;
  attachmentUrl: string;
  notes: string;
  createdBy: string | null;
  createdByName: string;
  createdAt: string;
  items: Array<{
    movementId: number;
    productId: string;
    productName: string;
    productUnit: string;
    movementType: InventoryMovementType;
    quantity: number;
    stockBefore: number;
    stockAfter: number;
    unitCost: number;
    lotId: string | null;
    locationId: string | null;
    locationCode: string | null;
    reason: string;
  }>;
  reasonLabel?: string;
}

export interface InventoryOverviewRecord {
  totalValue: number;
  totalRetailValue: number;
  totalUnits: number;
  productCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  negativeStockCount: number;
  expiringCount: number;
  expiredCount: number;
  wasteCost: number;
  lowStockProducts: Product[];
  expiringLots: InventoryLotRecord[];
  recentMovements: InventoryMovementRecord[];
  generatedAt: string;
  settings: InventorySettingsRecord;
}

export interface InventorySettingsRecord {
  allowNegativeStock: boolean;
  expiryAlertDays: number;
  lowStockAlerts: boolean;
  defaultLocationId: string | null;
  defaultLocationName?: string | null;
  negativeStockPermission?: boolean;
}

export interface EntryItemInput {
  productId: string;
  quantity: number;
  unit?: string;
  unitCost?: number;
  lotCode?: string;
  expiryDate?: string | null;
  locationId?: string | null;
}
export interface EntryInput {
  entryType: 'purchase' | 'customer_return' | 'donation' | 'opening';
  supplierId?: string | null;
  reference?: string;
  invoiceRef?: string;
  notes?: string;
  attachmentUrl?: string;
  items: EntryItemInput[];
}
export interface ExitInput {
  exitType: 'consumption' | 'direct_sale' | 'other';
  reason?: string;
  notes?: string;
  items: Array<{ productId: string; quantity: number; unit?: string; lotId?: string | null }>;
}
export interface WasteInput {
  reasonCode: string;
  reason: string;
  notes?: string;
  items: Array<{ productId: string; quantity: number; unit?: string; lotId?: string | null }>;
}
export interface AdjustmentInput {
  reason: string;
  notes?: string;
  items: Array<{ productId: string; quantityDelta: number; unit?: string; lotId?: string | null }>;
}

export interface PurchaseOrderItemRecord {
  id: number;
  productId: string;
  productName: string;
  sku: string;
  productUnit: string;
  unit: string;
  quantityOrdered: number;
  quantityReceived: number;
  pendingQuantity: number;
  unitCost: number;
  lineTotal: number;
}
export interface PurchaseOrderRecord {
  id: string;
  supplierId: string;
  supplierName: string;
  supplierContact: string;
  status: 'draft' | 'sent' | 'partial' | 'received' | 'cancelled';
  expectedDate: string | null;
  notes: string;
  createdBy: string | null;
  createdByName: string;
  approvedBy: string | null;
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  total: number;
  items: PurchaseOrderItemRecord[];
  pendingLines: number;
  operationId?: string;
}
export interface PurchaseOrderInput {
  supplierId: string;
  expectedDate?: string | null;
  notes?: string;
  items: Array<{ productId: string; quantity: number; unitCost: number; unit?: string }>;
}
export interface ReceivePurchaseOrderInput {
  invoiceRef?: string;
  notes?: string;
  items: Array<{
    itemId: number;
    quantity: number;
    unit?: string;
    unitCost?: number | null;
    lotCode?: string;
    expiryDate?: string | null;
    locationId?: string | null;
  }>;
}

export interface TransferRecord {
  id: string;
  status: 'draft' | 'pending' | 'in_transit' | 'received' | 'cancelled';
  notes: string;
  originLocationId: string | null;
  originCode: string | null;
  originName: string | null;
  destinationLocationId: string | null;
  destinationCode: string | null;
  destinationName: string | null;
  createdBy: string | null;
  createdByName: string;
  createdAt: string;
  sentAt: string | null;
  receivedAt: string | null;
  items: Array<{
    id: number;
    productId: string;
    productName: string;
    sku: string;
    productUnit: string;
    quantity: number;
    lotId: string | null;
    lotCode: string;
    expiryDate: string | null;
    unitCost: number;
    allocations: Array<{ id: number; lotCode: string; expiryDate: string | null; quantity: number; unitCost: number }>;
  }>;
  totalUnits: number;
  totalCost: number;
  operationId?: string;
}

export interface SupplierPriceHistoryRecord {
  id: number;
  productId: string;
  productName: string;
  sku: string;
  productUnit: string;
  supplierId: string | null;
  supplierName: string | null;
  unitCost: number;
  source: string;
  referenceType: string;
  referenceId: string;
  createdBy: string | null;
  createdAt: string;
}

export interface InventoryReportsRecord {
  totalValue: number;
  totalUnits: number;
  productCount: number;
  criticalStock: Product[];
  criticalStockCount: number;
  expiringItems: InventoryLotRecord[];
  expiringCount: number;
  wasteCost: number;
  wasteByReason: Array<{ reasonCode: string; reasonLabel: string; quantity: number; cost: number }>;
  rotation: Array<{
    productId: string;
    productName: string;
    sku: string;
    unit: string;
    quantity: number;
    cost: number;
    movements: number;
  }>;
  noMovement: Array<{
    productId: string;
    productName: string;
    sku: string;
    stock: number;
    unit: string;
    lastMovementAt: string | null;
  }>;
  countDifferences: Array<{
    countId: string;
    productId: string;
    productName: string;
    sku: string;
    systemQuantity: number;
    countedQuantity: number;
    difference: number;
    unit: string;
    createdAt: string;
  }>;
  periodDays: number;
  noMovementDays: number;
  generatedAt: string;
}

export interface DishCostingRecord {
  recipeId: string;
  productId: string;
  productName: string;
  yieldQuantity: number;
  cost: number;
  price: number;
  margin: number;
  marginPercent: number;
  ingredients: Array<{
    ingredientId: string;
    name: string;
    quantity: number;
    unit: string;
    baseQuantity: number;
    productUnit: string;
    unitCost: number;
    cost: number;
  }>;
}

export interface ProductSubstitutionRecord {
  productId: string;
  productName: string;
  substituteId: string;
  substituteName: string;
  substituteStock: number;
  substituteUnit: string;
  priority: number;
  notes: string;
}

const API_BASE = (
  import.meta.env.VITE_API_URL ||
  (typeof window !== 'undefined' &&
  window.location.hostname &&
  window.location.hostname !== 'localhost' &&
  window.location.hostname !== '[::1]'
    ? `${window.location.protocol}//${window.location.hostname}:8000/api`
    : 'http://127.0.0.1:8000/api')
).replace(/\/$/, '');
/** Server origin without `/api`, for files served outside the API (product photos). */
export const API_ORIGIN = API_BASE.replace(/\/api$/, '');
const CURRENCY = 'COP';
const DEFAULT_TAX_RATE = 0.19;

export function colombiaDateKey(value: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(value);
  const part = (type: string) => parts.find(item => item.type === type)?.value || '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

function defaultHttpErrorMessage(status: number): string {
  if (status === 400) return 'La solicitud no es válida. Revisa los datos e inténtalo de nuevo.';
  if (status === 401) return 'La sesión no es válida o venció. Inicia sesión nuevamente.';
  if (status === 403) return 'No tienes permisos para realizar esta acción.';
  if (status === 404) return 'El recurso solicitado no existe o fue eliminado.';
  if (status === 409) return 'La operación choca con el estado actual de los datos. Actualiza e inténtalo de nuevo.';
  if (status === 422) return 'El servidor rechazó los datos enviados. Revisa los campos e inténtalo de nuevo.';
  if (status === 429) return 'Se hicieron demasiadas solicitudes. Espera un momento e inténtalo de nuevo.';
  if (status >= 500)
    return `El servidor no pudo completar la solicitud (HTTP ${status}). Inténtalo de nuevo en unos segundos.`;
  return `La solicitud falló con el código HTTP ${status}.`;
}

function extractApiErrorMessage(body: any, status: number, rawBody = ''): string {
  const detail = body?.detail ?? body?.message ?? body?.error ?? body?.msg;
  if (typeof detail === 'string' && detail.trim()) return detail;
  if (Array.isArray(detail)) {
    const parts = detail
      .map((item: any) => {
        const field = Array.isArray(item?.loc)
          ? item.loc.filter((part: any) => part !== 'body' && part !== 'query' && part !== 'path').join('.')
          : '';
        const message = item?.msg || item?.message || item?.detail || (typeof item === 'string' ? item : '');
        return field && message ? `${field}: ${message}` : message || JSON.stringify(item);
      })
      .filter(Boolean);
    if (parts.length) return parts.join('; ');
  }
  if (detail && typeof detail === 'object') {
    if (typeof detail.message === 'string') return detail.message;
    try {
      return JSON.stringify(detail);
    } catch {
      /* ignore */
    }
  }
  if (typeof body?.message === 'string' && body.message.trim()) return body.message;
  if (typeof body === 'string' && body.trim() && !body.trim().startsWith('<')) return body.trim().slice(0, 400);
  if (rawBody.trim() && !rawBody.trim().startsWith('<') && rawBody.length <= 400) return rawBody.trim();
  return defaultHttpErrorMessage(status);
}

/** Sin red. Sigue siendo un TypeError (como el de fetch) para que quien encola ventas lo reconozca. */
export class NoConnectionError extends TypeError {
  name = 'NoConnectionError';
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const isRead = !init.method || init.method.toUpperCase() === 'GET';
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(localStorage.getItem('manager_stock_auth_token')
          ? { Authorization: `Bearer ${localStorage.getItem('manager_stock_auth_token')}` }
          : {}),
        ...(init.headers || {}),
      },
    });
  } catch (error) {
    if (!(error instanceof TypeError)) throw error; // p. ej. una solicitud cancelada
    // Sin conexión: una lectura responde con la última copia guardada en este equipo.
    const saved = isRead ? await savedRead(path) : null;
    if (saved !== null) return JSON.parse(saved) as T;
    throw new NoConnectionError(
      isRead
        ? 'Sin conexión: todavía no hay datos guardados de esta pantalla en este equipo.'
        : 'Sin conexión: esta acción necesita internet. Inténtalo cuando vuelva la conexión.',
    );
  }
  noteSessionExpiry(response.headers.get('X-Session-Expires'));
  const rawBody = await response.text().catch(() => '');
  if (isRead && response.ok && rawBody) saveRead(path, rawBody);
  let body: any = null;
  if (rawBody) {
    try {
      body = JSON.parse(rawBody);
    } catch {
      body = rawBody;
    }
  }
  if (response.status === 401 && localStorage.getItem('manager_stock_auth_token')) {
    localStorage.removeItem('manager_stock_auth_token');
    localStorage.removeItem('businessConfig');
    if (window.location.pathname !== '/login' && window.location.pathname !== '/register')
      window.location.assign('/login');
  }
  if (!response.ok) throw new ApiError(response.status, extractApiErrorMessage(body, response.status, rawBody));
  return body as T;
}

export interface AuthUser {
  id: string;
  termsAcceptedAt?: string | null;
  termsVersion?: string | null;
  email: string;
  name: string;
  role: 'superadmin' | 'owner' | 'business_admin' | 'cashier';
  businessId: string | null;
  active?: boolean;
  businessActive?: boolean;
  suspensionReason?: string;
  suspensionDescription?: string;
  suspendedAt?: string | null;
  /** Sin prueba ni plan vigente: el negocio solo puede consultar. */
  readOnly?: boolean;
  /** Fin de la prueba gratis de 30 días; null si el negocio ya tiene un plan pagado. */
  trialEndsAt?: string | null;
  customRoleId?: string | null;
  customRoleName?: string | null;
  permissions?: string[];
  subscription: 'basic' | 'premium';
  /** Sidebar paths this user chose to hide (visual only). */
  hiddenNav?: string[];
  /** Qué ve: la app completa o solo la pantalla de mesero (celular propio o compartido). */
  screen?: UserScreen;
}

export interface AuthResponse {
  access_token: string;
  token_type: 'bearer';
  user: AuthUser;
}

export const authService = {
  login(email: string, password: string, remember = false) {
    return api<AuthResponse>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password, remember }) });
  },
  register(name: string, email: string, password: string, acceptTerms = false) {
    return api<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password, acceptTerms }),
    });
  },
  me() {
    return api<AuthUser>('/auth/me');
  },
  saveHiddenNav(hiddenNav: string[]): Promise<AuthUser> {
    return api<AuthUser>('/auth/me/preferences', { method: 'PUT', body: JSON.stringify({ hiddenNav }) });
  },
  logout() {
    return api<{ ok: boolean }>('/auth/logout', { method: 'POST' });
  },
  /** Keeps this device signed in and closes the others. */
  changePassword(currentPassword: string, newPassword: string) {
    return api<{ ok: boolean; closedSessions: number }>('/auth/me/password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  },
  /** Cuentas sin aceptación registrada (creadas antes de los términos): aceptan la versión vigente. */
  acceptTerms(version: string) {
    return api<AuthUser>('/auth/me/accept-terms', { method: 'POST', body: JSON.stringify({ version }) });
  },
  logoutAll() {
    return api<{ ok: boolean; closedSessions: number }>('/auth/logout-all', { method: 'POST' });
  },
};

export async function getBusinessConfig<T>(): Promise<T | null> {
  return api<T | null>('/business/config');
}

export async function saveBusinessConfig<T>(config: T): Promise<T> {
  return api<T>('/business/config', { method: 'PUT', body: JSON.stringify(config) });
}

export interface ProductCategoryRecord {
  id: string;
  name: string;
  description: string;
  active: boolean;
  custom: boolean;
  createdAt?: string | null;
}
export async function getProductCategories() {
  return api<ProductCategoryRecord[]>('/product-categories');
}
export async function createProductCategory(payload: { name: string; description?: string; active?: boolean }) {
  return api<ProductCategoryRecord>('/product-categories', { method: 'POST', body: JSON.stringify(payload) });
}

export interface BusinessTypeTransitionRecord {
  id: string;
  businessId: string;
  oldType: string;
  newType: string;
  oldBusinessName: string;
  createdAt: string;
  expiresAt: string;
  status: 'pending';
  pendingModules: string[];
  message: string;
}
export async function getBusinessTypeTransitions() {
  return api<BusinessTypeTransitionRecord[]>('/business/type-transitions');
}
export async function restoreBusinessTypeTransition(id: string) {
  return api<{ ok: boolean; config: import('../context/BusinessContext').BusinessConfig }>(
    `/business/type-transitions/${encodeURIComponent(id)}/restore`,
    { method: 'POST' },
  );
}

export type HotelRoomStatus = 'available' | 'occupied' | 'reserved' | 'maintenance' | 'cleaning';
export type CleaningStatus = 'sucia' | 'en_limpieza' | 'lista' | 'inspeccionada';
export interface HotelRoomRecord {
  cleaningStatus?: CleaningStatus;
  cleaningAssignee?: string;
  id: string;
  number: string;
  roomNumber: string;
  type: string;
  roomType: string;
  floor: number;
  capacity: number;
  pricePerNight: number;
  status: HotelRoomStatus;
  amenities: string[];
  createdAt?: string | null;
  updatedAt?: string | null;
}
export type HotelReservationStatus = 'confirmed' | 'checkin' | 'checkout' | 'cancelled';
export interface HotelReservationRecord {
  id: string;
  roomId: string;
  roomNumber: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  checkIn: string;
  checkOut: string;
  status: HotelReservationStatus;
  advance: number;
  totalCharges: number;
  nights: number;
  createdAt: string;
}
export async function getHotelRooms() {
  return api<HotelRoomRecord[]>('/hotel/rooms');
}
export async function createHotelRoom(
  input: Omit<HotelRoomRecord, 'id' | 'number' | 'roomNumber' | 'createdAt' | 'updatedAt'> & { roomNumber: string },
) {
  return api<HotelRoomRecord>('/hotel/rooms', { method: 'POST', body: JSON.stringify(input) });
}
export async function updateHousekeeping(
  id: string,
  input: { cleaningStatus: CleaningStatus; cleaningAssignee: string; expectedStatus?: string },
) {
  return api<HotelRoomRecord>(`/hotel/rooms/${encodeURIComponent(id)}/housekeeping`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}
export async function getHotelReservations() {
  return api<HotelReservationRecord[]>('/hotel/reservations');
}
export async function createHotelReservation(input: {
  roomId: string;
  guestName: string;
  guestEmail?: string;
  guestPhone?: string;
  checkIn: string;
  checkOut: string;
  advance?: number;
}) {
  return api<HotelReservationRecord>('/hotel/reservations', { method: 'POST', body: JSON.stringify(input) });
}
export async function updateHotelReservationStatus(id: string, status: HotelReservationStatus) {
  return api<HotelReservationRecord>(`/hotel/reservations/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export interface HotelChargeRecord {
  id: string;
  reservationId: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  total: number;
  status: 'active' | 'cancelled';
  note: string;
  createdAt: string;
  cancelledAt?: string | null;
  idempotencyKey: string;
}
export interface HotelPaymentRecord {
  id: string;
  amount: number;
  method: PaymentPartMethod;
  reference: string;
  cashSessionId: string;
  createdAt: string;
  idempotencyKey: string;
  reservationId?: string;
}
export interface HotelScheduleInput {
  roomId: string;
  checkIn: string;
  expectedRoomId: string;
  expectedCheckIn: string;
  expectedCheckOut: string;
}
export interface HotelRefundInput {
  paymentId: string;
  cashSessionId: string;
  amount: number;
  reason: string;
  idempotencyKey: string;
}
export interface HotelRefundRecord extends HotelRefundInput {
  id: string;
  reservationId: string;
  method: PaymentPartMethod;
  createdAt: string;
}
export interface HotelIncomeTransaction {
  id: string;
  reservationId: string;
  guestName: string;
  roomNumber: string;
  kind: 'payment' | 'refund';
  method: PaymentPartMethod;
  amount: number;
  createdAt: string;
  reference: string;
}
export interface HotelIncomeReport {
  start: string;
  end: string;
  gross: number;
  refunded: number;
  net: number;
  methods: Array<{ method: PaymentPartMethod; gross: number; refunded: number; net: number }>;
  transactions: HotelIncomeTransaction[];
}
export async function moveHotelReservation(id: string, input: HotelScheduleInput) {
  return api<HotelReservationRecord>(`/hotel/reservations/${encodeURIComponent(id)}/schedule`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}
export interface HotelReceipt extends Omit<HotelAccount, 'receipt'> {
  businessName: string;
  currency: string;
}
export interface HotelPaymentInput {
  amount: number;
  method: PaymentPartMethod;
  reference: string;
  cashSessionId: string;
  idempotencyKey: string;
}
export interface HotelAccount {
  refunds: HotelRefundRecord[];
  refundedTotal: number;
  netPaidTotal: number;
  payments: HotelPaymentRecord[];
  paidTotal: number;
  closedAt?: string | null;
  receiptId?: string | null;
  receipt?: HotelReceipt | null;
  reservation: HotelReservationRecord;
  charges: HotelChargeRecord[];
  accommodationTotal: number;
  consumptionTotal: number;
  total: number;
  advance: number;
  balance: number;
}
export interface HotelChargeInput {
  productId: string;
  quantity: number;
  note?: string;
  idempotencyKey: string;
}
export async function getHotelProducts(): Promise<Product[]> {
  return api<Product[]>('/hotel/products');
}
export async function getHotelAccount(id: string): Promise<HotelAccount> {
  return api<HotelAccount>(`/hotel/reservations/${encodeURIComponent(id)}/account`);
}
export async function addHotelCharge(id: string, input: HotelChargeInput): Promise<HotelAccount> {
  return api<HotelAccount>(`/hotel/reservations/${encodeURIComponent(id)}/charges`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
export async function cancelHotelCharge(id: string, chargeId: string): Promise<HotelAccount> {
  return api<HotelAccount>(
    `/hotel/reservations/${encodeURIComponent(id)}/charges/${encodeURIComponent(chargeId)}/cancel`,
    { method: 'POST' },
  );
}
export async function addHotelPayment(id: string, input: HotelPaymentInput): Promise<HotelAccount> {
  return api<HotelAccount>(`/hotel/reservations/${encodeURIComponent(id)}/payments`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
export async function closeHotelAccount(id: string): Promise<HotelAccount> {
  return api<HotelAccount>(`/hotel/reservations/${encodeURIComponent(id)}/close`, { method: 'POST' });
}

export async function refundHotelPayment(id: string, input: HotelRefundInput): Promise<HotelAccount> {
  return api<HotelAccount>(`/hotel/reservations/${encodeURIComponent(id)}/refunds`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
export async function getHotelIncomeReport(start: string, end: string): Promise<HotelIncomeReport> {
  return api<HotelIncomeReport>(
    `/hotel/reports/income?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`,
  );
}

export interface ServiceCatalogRecord {
  id: string;
  nombre: string;
  name: string;
  duracion: number;
  durationMinutes: number;
  precio: number;
  price: number;
  categoria: string;
  category: string;
  color: string;
  active: boolean;
}
export interface ServiceProfessionalRecord {
  bufferMinutes?: number;
  daysOff?: string[];
  scheduleRevision?: number;
  id: string;
  nombre: string;
  name: string;
  especialidad: string;
  specialty: string;
  color: string;
  horario: { dia?: number; inicio?: string; fin?: string }[];
  availability: { dia?: number; inicio?: string; fin?: string }[];
  active: boolean;
}
export interface ServiceAppointmentRecord {
  saleId?: string | null;
  id: string;
  clienteId?: string | null;
  clienteNombre: string;
  clienteTelefono: string;
  clienteEmail: string;
  servicioId: string;
  servicioNombre: string;
  profesionalId: string;
  profesionalNombre: string;
  fecha: string;
  horaInicio: string;
  horaFin: string;
  estado: 'reserved' | 'confirmed' | 'attended' | 'cancelled' | 'no_show';
  notes: string;
  durationMinutes: number;
  price: number;
  createdAt: string;
}
export interface AppointmentMoveInput {
  professionalId: string;
  appointmentDate: string;
  startTime: string;
  expectedProfessionalId: string;
  expectedDate: string;
  expectedStartTime: string;
  expectedEndTime: string;
}
export async function moveServiceAppointment(id: string, input: AppointmentMoveInput) {
  return api<ServiceAppointmentRecord>(`/services/appointments/${encodeURIComponent(id)}/schedule`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}
export async function saveProfessionalSchedule(
  id: string,
  input: import('../utils/serviceSchedule').ProfessionalSchedule,
) {
  return api<ServiceProfessionalRecord>(`/services/professionals/${encodeURIComponent(id)}/schedule`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}
export async function getServicesCatalog() {
  return api<ServiceCatalogRecord[]>('/services/catalog');
}
export async function createServiceCatalogItem(input: {
  name: string;
  durationMinutes: number;
  price: number;
  category?: string;
  color?: string;
}) {
  return api<ServiceCatalogRecord>('/services/catalog', { method: 'POST', body: JSON.stringify(input) });
}
export async function getServiceProfessionals() {
  return api<ServiceProfessionalRecord[]>('/services/professionals');
}
export async function updateHotelRoom(
  id: string,
  input: Omit<HotelRoomRecord, 'id' | 'number' | 'roomNumber' | 'createdAt' | 'updatedAt'> & { roomNumber: string },
) {
  return api<HotelRoomRecord>(`/hotel/rooms/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(input) });
}
export async function updateServiceCatalogItem(
  id: string,
  input: { name: string; durationMinutes: number; price: number; category?: string; color?: string },
) {
  return api<ServiceCatalogRecord>(`/services/catalog/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}
export async function updateServiceProfessional(
  id: string,
  input: { name: string; specialty?: string; color?: string },
) {
  return api<ServiceProfessionalRecord>(`/services/professionals/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}
export async function createServiceProfessional(input: {
  name: string;
  specialty?: string;
  color?: string;
  availability?: { dia?: number; inicio?: string; fin?: string }[];
}) {
  return api<ServiceProfessionalRecord>('/services/professionals', { method: 'POST', body: JSON.stringify(input) });
}
export async function getServiceAppointments(from?: string, to?: string) {
  const query = new URLSearchParams();
  if (from) query.set('from', from);
  if (to) query.set('to', to);
  return api<ServiceAppointmentRecord[]>(`/services/appointments${query.size ? `?${query.toString()}` : ''}`);
}
export async function createServiceAppointment(input: {
  serviceId: string;
  professionalId: string;
  clientName: string;
  clientEmail?: string;
  clientPhone?: string;
  appointmentDate: string;
  startTime: string;
  notes?: string;
}) {
  return api<ServiceAppointmentRecord>('/services/appointments', { method: 'POST', body: JSON.stringify(input) });
}
export async function editServiceAppointment(
  id: string,
  input: {
    serviceId: string;
    professionalId: string;
    clientName: string;
    clientEmail?: string;
    clientPhone?: string;
    appointmentDate: string;
    startTime: string;
    notes?: string;
  },
) {
  return api<ServiceAppointmentRecord>(`/services/appointments/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}
export async function deleteServiceAppointment(id: string) {
  return api<void>(`/services/appointments/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function updateServiceAppointmentStatus(id: string, status: ServiceAppointmentRecord['estado']) {
  return api<ServiceAppointmentRecord>(`/services/appointments/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

/** paymentUrl: link de suscripción del proveedor (Mercado Pago); null mientras no esté configurado. */
export interface SubscriptionPlanRecord {
  /** free = sin plan vigente (solo consulta); trial = prueba gratis de 30 días. */
  id: 'free' | 'trial' | 'entrepreneur' | 'business' | 'enterprise';
  name: string;
  priceCOP: number;
  maxUsers: number;
  maxProducts: number;
  paymentUrl?: string | null;
}
export interface BusinessSubscriptionRecord {
  businessId: string;
  plan: SubscriptionPlanRecord;
  status: 'active' | 'pending_payment' | 'expired' | 'cancelled';
  pendingPlan: SubscriptionPlanRecord | null;
  readOnly?: boolean;
  startedAt: string | null;
  expiresAt: string | null;
  updatedAt: string | null;
}
export async function getSubscriptionPlans() {
  return api<SubscriptionPlanRecord[]>('/subscription/plans');
}
export async function getBusinessSubscription() {
  return api<BusinessSubscriptionRecord>('/subscription');
}
export async function selectSubscriptionPlan(planId: SubscriptionPlanRecord['id']) {
  return api<BusinessSubscriptionRecord>('/subscription', { method: 'PUT', body: JSON.stringify({ planId }) });
}

export interface SubscriptionPaymentRecord {
  planId: SubscriptionPlanRecord['id'];
  amountCOP: number;
  paymentReference: string;
  periodStart: string;
  periodEnd: string;
  createdAt: string | null;
}
export interface PlatformSubscriptionRecord extends BusinessSubscriptionRecord {
  businessName: string;
  lastPayment?: SubscriptionPaymentRecord | null;
}
/** confirm_payment: activa la solicitud pendiente. renew: registra el cobro de un periodo sin solicitud. */
export type PlatformSubscriptionAction = 'confirm_payment' | 'renew' | 'cancel_request';
export type PaidPlanId = Exclude<SubscriptionPlanRecord['id'], 'free' | 'trial'>;
export async function getPlatformSubscriptions() {
  return api<PlatformSubscriptionRecord[]>('/platform/subscriptions');
}
export async function updatePlatformSubscription(
  businessId: string,
  action: PlatformSubscriptionAction,
  paymentReference?: string,
  planId?: PaidPlanId,
) {
  return api<BusinessSubscriptionRecord>(`/platform/subscriptions/${encodeURIComponent(businessId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ action, paymentReference, planId }),
  });
}

export async function getPlatformStats() {
  return api<{
    businesses: number;
    activeBusinesses: number;
    users: number;
    activeUsers: number;
    completedSales: number;
    salesVolumeCOP: number;
  }>('/platform/stats');
}

export async function getPlatformBusinesses() {
  return api<
    {
      id: string;
      name: string;
      type: string;
      currency: string;
      active: boolean;
      createdAt: string;
      users: number;
      suspensionReason?: string;
      suspensionDescription?: string;
      suspendedAt?: string;
    }[]
  >('/platform/businesses');
}

export async function setPlatformBusinessStatus(id: string, active: boolean, reason = '', description = '') {
  const params = new URLSearchParams({ active: String(active) });
  if (!active) {
    params.set('reason', reason);
    params.set('description', description);
  }
  return api<{ id: string; active: boolean; caseId?: string | null }>(
    `/platform/businesses/${encodeURIComponent(id)}/status?${params.toString()}`,
    { method: 'PATCH' },
  );
}
export interface PlatformUserRecord {
  id: string;
  businessId: string | null;
  businessName: string | null;
  name: string;
  email: string;
  role: 'superadmin' | 'owner' | 'business_admin' | 'cashier';
  active: boolean;
  createdAt: string;
}
export async function getPlatformUsers(search = '') {
  return api<PlatformUserRecord[]>(`/platform/users${search ? `?search=${encodeURIComponent(search)}` : ''}`);
}
export interface PlatformAuditRecord {
  id: number;
  actorId: string;
  actorName: string;
  action: string;
  entityId: string;
  details: Record<string, unknown>;
  createdAt: string;
}
export async function getPlatformAudit(limit = 50) {
  return api<PlatformAuditRecord[]>(`/platform/audit?limit=${Math.min(200, Math.max(1, limit))}`);
}
export async function createPlatformUser(input: {
  name: string;
  email: string;
  password: string;
  role: 'superadmin' | 'owner' | 'business_admin' | 'cashier';
  businessId?: string | null;
}) {
  return api<PlatformUserRecord>('/platform/users', { method: 'POST', body: JSON.stringify(input) });
}

export async function setPlatformUserStatus(id: string, active: boolean) {
  return api<{ id: string; active: boolean }>(`/platform/users/${encodeURIComponent(id)}/status?active=${active}`, {
    method: 'PATCH',
  });
}

export interface BusinessUserRecord {
  id: string;
  businessId: string;
  name: string;
  email: string;
  role: 'owner' | 'business_admin' | 'cashier';
  customRoleId?: string | null;
  customRoleName?: string | null;
  active: boolean;
  createdAt: string;
  screen?: UserScreen;
}
/** Qué ve el usuario: la app completa o solo la pantalla de mesero (celular propio o compartido). */
export type UserScreen = 'full' | 'waiter' | 'waiter_shared';
export interface CustomRoleRecord {
  id: string;
  name: string;
  permissions: string[];
  createdAt: string;
  /** 'waiter': el rol Mesero que crea el sistema; no se puede borrar. */
  preset?: 'waiter' | null;
}
export async function getBusinessUsers() {
  return api<BusinessUserRecord[]>('/users');
}
export async function getCustomRoles() {
  return api<CustomRoleRecord[]>('/custom-roles');
}
export async function createCustomRole(payload: { name: string; permissions: string[] }) {
  return api<CustomRoleRecord>('/custom-roles', { method: 'POST', body: JSON.stringify(payload) });
}
export async function updateCustomRole(id: string, payload: { name: string; permissions: string[] }) {
  return api<CustomRoleRecord>(`/custom-roles/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}
export async function deleteCustomRole(id: string) {
  await api<void>(`/custom-roles/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
export async function createBusinessUser(payload: {
  name: string;
  email: string;
  password: string;
  role: 'business_admin' | 'cashier';
  customRoleId?: string | null;
  screen?: UserScreen;
}) {
  return api<BusinessUserRecord>('/users', { method: 'POST', body: JSON.stringify(payload) });
}
export async function updateBusinessUser(
  id: string,
  patch: { role?: 'business_admin' | 'cashier'; customRoleId?: string | null; active?: boolean; screen?: UserScreen },
) {
  return api<BusinessUserRecord>(`/users/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) });
}

/** The owner (or an admin, for cashiers) sets a new password for an employee; their sessions close. */
export async function resetBusinessUserPassword(id: string, newPassword: string) {
  return api<{ ok: boolean }>(`/users/${encodeURIComponent(id)}/password`, {
    method: 'POST',
    body: JSON.stringify({ newPassword }),
  });
}

export interface SupportMessageRecord {
  id: number;
  senderId: string;
  senderRole: string;
  senderName: string;
  message: string;
  createdAt: string;
  readAt?: string | null;
}
export interface SupportCaseRecord {
  id: string;
  businessId: string;
  businessName?: string | null;
  reason: string;
  description: string;
  status: 'open' | 'in_review' | 'awaiting_business' | 'resolved' | 'closed';
  createdAt: string;
  updatedAt: string;
  unreadCount: number;
}
export interface SuspensionStatusRecord {
  businessId: string;
  businessName: string;
  active: boolean;
  reason: string;
  description: string;
  suspendedAt?: string | null;
  case: SupportCaseRecord | null;
  messages: SupportMessageRecord[];
}
export async function getSuspensionStatus() {
  return api<SuspensionStatusRecord>('/suspension/status');
}
export async function getOwnerSupportCase() {
  return api<SupportCaseRecord | null>('/support/case');
}
export async function getOwnerSupportMessages() {
  return api<SupportMessageRecord[]>('/support/messages');
}
export async function sendOwnerSupportMessage(message: string) {
  return api<SupportMessageRecord>('/support/messages', { method: 'POST', body: JSON.stringify({ message }) });
}
export async function getPlatformSupportCases() {
  return api<SupportCaseRecord[]>('/platform/support/cases');
}
export async function getPlatformSupportMessages(caseId: string) {
  return api<SupportMessageRecord[]>(`/platform/support/cases/${encodeURIComponent(caseId)}/messages`);
}
export async function sendPlatformSupportMessage(caseId: string, message: string) {
  return api<SupportMessageRecord>(`/platform/support/cases/${encodeURIComponent(caseId)}/messages`, {
    method: 'POST',
    body: JSON.stringify({ message }),
  });
}
export async function updatePlatformSupportCase(caseId: string, status: SupportCaseRecord['status']) {
  return api<{ id: string; status: SupportCaseRecord['status'] }>(
    `/platform/support/cases/${encodeURIComponent(caseId)}`,
    { method: 'PATCH', body: JSON.stringify({ status }) },
  );
}

const NO_CONNECTION = 'No hay conexión con el servidor. Revisa internet e inténtalo de nuevo.';
function networkError(error: unknown): boolean {
  return error instanceof TypeError;
}
/** La venta no llegó (o no se pudo confirmar) por falta de conexión; reenviarla con la misma clave es seguro. */
export class OfflineError extends Error {
  name = 'OfflineError';
}
/** Última copia conocida del catálogo y de la caja abierta, para vender si se cae internet. Se borra al iniciar sesión. */
export const OFFLINE_CACHE_KEYS = { products: 'manager_stock_offline_products', cash: 'manager_stock_offline_cash' };
async function withOfflineCopy<T>(key: string, load: () => Promise<T>): Promise<T> {
  try {
    const value = await load();
    localStorage.setItem(key, JSON.stringify(value));
    return value;
  } catch (error) {
    const copy = localStorage.getItem(key);
    if (networkError(error) && copy !== null) return JSON.parse(copy) as T;
    throw error;
  }
}
function uniqueId(prefix: string) {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
}

// --- Restaurante: personal con PIN y ajustes compartidos entre el PC y los celulares ---
export interface RestaurantStaffRecord {
  id: string;
  name: string;
  role: 'mesero' | 'cocina' | 'admin';
  active: boolean;
  hasPin: boolean;
  createdAt: string;
}

export function getRestaurantStaff(): Promise<RestaurantStaffRecord[]> {
  return api<RestaurantStaffRecord[]>('/restaurant/staff');
}

export function createRestaurantStaff(input: {
  name: string;
  role: RestaurantStaffRecord['role'];
  active?: boolean;
  pin?: string;
}): Promise<RestaurantStaffRecord> {
  return api<RestaurantStaffRecord>('/restaurant/staff', { method: 'POST', body: JSON.stringify(input) });
}

export function updateRestaurantStaff(
  id: string,
  input: { name?: string; role?: RestaurantStaffRecord['role']; active?: boolean; pin?: string },
): Promise<RestaurantStaffRecord> {
  return api<RestaurantStaffRecord>(`/restaurant/staff/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function deleteRestaurantStaff(id: string): Promise<void> {
  await api<null>(`/restaurant/staff/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

/** true si el PIN es correcto (o la persona no tiene PIN); false si es incorrecto. Un bloqueo (429) lanza el error. */
export async function verifyRestaurantStaffPin(id: string, pin: string): Promise<boolean> {
  try {
    await api<null>(`/restaurant/staff/${encodeURIComponent(id)}/verify-pin`, {
      method: 'POST',
      body: JSON.stringify({ pin }),
    });
    return true;
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) return false;
    throw error;
  }
}

export function getRestaurantPrefs(): Promise<{ settings: unknown | null; catalog: unknown | null }> {
  return api<{ settings: unknown | null; catalog: unknown | null }>('/restaurant/prefs');
}

export async function saveRestaurantPrefs(key: 'settings' | 'catalog', value: unknown): Promise<void> {
  await api<{ value: unknown }>(`/restaurant/prefs/${key}`, { method: 'PUT', body: JSON.stringify({ value }) });
}

export const dataService = {
  currency: CURRENCY,
  defaultTaxRate: DEFAULT_TAX_RATE,
  /** False when the server cannot be reached (no internet or server down). */
  async apiIsAvailable(): Promise<boolean> {
    try {
      await api('/health');
      return true;
    } catch (error) {
      if (networkError(error)) return false;
      throw error;
    }
  },
  getProducts(): Promise<Product[]> {
    return withOfflineCopy(OFFLINE_CACHE_KEYS.products, () => api<Product[]>('/products'));
  },
  async getProduct(id: string): Promise<Product | undefined> {
    const products = await this.getProducts();
    return products.find(product => product.id === id);
  },
  async createProduct(
    input: Omit<Product, 'id'> & {
      id?: string;
      cost?: number;
      productType?: 'sale_item' | 'ingredient' | 'supplies';
      unit?: string;
    },
  ): Promise<Product> {
    const payload = {
      ...input,
      productType: input.productType || 'sale_item',
      unit: input.unit || 'unidad',
      cost: input.cost || 0,
    };
    const created = await api<Product>('/products', { method: 'POST', body: JSON.stringify(payload) });
    return created;
  },
  getProductImportTemplate(): Promise<{ fileName: string; dataUrl: string }> {
    return api('/products/import/template');
  },
  previewProductImport(fileName: string, dataUrl: string): Promise<ImportReport> {
    return api<ImportReport>('/products/import/preview', {
      method: 'POST',
      body: JSON.stringify({ fileName, dataUrl }),
    });
  },
  importProducts(fileName: string, dataUrl: string): Promise<ImportReport> {
    return api<ImportReport>('/products/import', { method: 'POST', body: JSON.stringify({ fileName, dataUrl }) });
  },
  uploadProductImage(id: string, dataUrl: string): Promise<Product> {
    return api<Product>(`/products/${encodeURIComponent(id)}/image`, {
      method: 'PUT',
      body: JSON.stringify({ dataUrl }),
    });
  },
  removeProductImage(id: string): Promise<Product> {
    return api<Product>(`/products/${encodeURIComponent(id)}/image`, { method: 'DELETE' });
  },
  async updateProduct(
    id: string,
    input: Omit<Product, 'id'> & {
      cost?: number;
      productType?: 'sale_item' | 'ingredient' | 'supplies';
      unit?: string;
    },
  ): Promise<Product> {
    const payload = {
      ...input,
      productType: input.productType || 'sale_item',
      unit: input.unit || 'unidad',
      cost: input.cost || 0,
    };
    const updated = await api<Product>(`/products/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return updated;
  },
  async deleteProduct(id: string): Promise<void> {
    await api(`/products/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  async getSales(): Promise<SaleRecord[]> {
    const pageSize = 500;
    const data: SaleRecord[] = [];
    let offset = 0;
    while (true) {
      const page = await api<SaleRecord[]>(`/sales?limit=${pageSize}&offset=${offset}`);
      data.push(...page);
      if (page.length < pageSize) break;
      offset += page.length;
    }
    return data;
  },
  async getSale(id: string): Promise<SaleRecord | undefined> {
    try {
      const sale = await api<SaleRecord>(`/sales/${encodeURIComponent(id)}`);
      return sale;
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return undefined;
      throw error;
    }
  },
  async createSale(input: CreateSaleInput): Promise<SaleRecord> {
    const request = {
      ...input,
      idempotencyKey: input.idempotencyKey || (globalThis.crypto?.randomUUID?.() ?? uniqueId('REQ')),
      customer: input.customer || 'Cliente general',
      paymentMethod: input.paymentMethod || 'cash',
      globalDiscountPercent: input.globalDiscountPercent || 0,
      taxRate: input.taxRate ?? DEFAULT_TAX_RATE,
      status: input.status || 'completed',
    };
    // Check the connection first: a network failure after POST is ambiguous (the sale may exist).
    if (!(await this.apiIsAvailable())) throw new OfflineError(NO_CONNECTION);
    try {
      return await api<SaleRecord>('/sales', { method: 'POST', body: JSON.stringify(request) });
    } catch (error) {
      if (!networkError(error)) throw error;
      try {
        return await api<SaleRecord>(`/sales/by-key/${encodeURIComponent(request.idempotencyKey)}`);
      } catch (lookupError) {
        if (lookupError instanceof ApiError && lookupError.status === 404) {
          try {
            return await api<SaleRecord>('/sales', { method: 'POST', body: JSON.stringify(request) });
          } catch {
            throw new OfflineError(
              'No se pudo confirmar la venta por un problema de conexión. Consulta el historial antes de volver a intentarlo.',
            );
          }
        }
        const message =
          'No se pudo confirmar si la venta quedó registrada. Consulta el historial antes de volver a intentarlo.';
        throw networkError(lookupError) ? new OfflineError(message) : new Error(message);
      }
    }
  },
  cancelSale(id: string): Promise<SaleRecord> {
    return api<SaleRecord>(`/sales/${encodeURIComponent(id)}/cancel`, { method: 'POST' });
  },
  getCurrentCashSession(): Promise<CashSessionRecord | null> {
    return withOfflineCopy(OFFLINE_CACHE_KEYS.cash, () => api<CashSessionRecord | null>('/cash/sessions/current'));
  },
  async openCashSession(openingAmount: number, openedBy: string): Promise<CashSessionRecord> {
    if (!Number.isFinite(openingAmount) || openingAmount < 0)
      throw new Error('El monto inicial no puede ser negativo.');
    if (!(await this.apiIsAvailable())) throw new Error(NO_CONNECTION);
    try {
      return await api<CashSessionRecord>('/cash/sessions', {
        method: 'POST',
        body: JSON.stringify({ openingAmount, openedBy }),
      });
    } catch (error) {
      if (!networkError(error)) throw error;
      try {
        const current = await api<CashSessionRecord | null>('/cash/sessions/current');
        if (current && current.openingAmount === openingAmount && current.openedBy === openedBy) return current;
      } catch {
        /* Report the ambiguous result instead of opening a duplicate turn. */
      }
      throw new Error(
        'No se pudo confirmar la apertura de caja. Actualiza el estado de caja antes de volver a intentarlo.',
      );
    }
  },
  async closeCashSession(id: string, closingAmount: number): Promise<CashSessionRecord> {
    if (!Number.isFinite(closingAmount) || closingAmount < 0)
      throw new Error('El efectivo contado no puede ser negativo.');
    if (!(await this.apiIsAvailable())) throw new Error(NO_CONNECTION);
    try {
      return await api<CashSessionRecord>(`/cash/sessions/${encodeURIComponent(id)}/close`, {
        method: 'POST',
        body: JSON.stringify({ closingAmount }),
      });
    } catch (error) {
      if (!networkError(error)) throw error;
      try {
        const session = await api<CashSessionRecord>(`/cash/sessions/${encodeURIComponent(id)}`);
        if (session.status === 'closed') return session;
      } catch {
        /* Keep the current state if the server cannot confirm closure. */
      }
      throw new Error('No se pudo confirmar el cierre de caja. Consulta el estado del turno antes de repetirlo.');
    }
  },
  async getSuppliers(): Promise<Supplier[]> {
    const data = await api<Supplier[]>('/suppliers');
    return data;
  },
  async updateSupplier(id: string, input: Omit<Supplier, 'id'>): Promise<Supplier> {
    const updated = await api<Supplier>(`/suppliers/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
    return updated;
  },
  async createSupplier(input: Omit<Supplier, 'id'>): Promise<Supplier> {
    const created = await api<Supplier>('/suppliers', { method: 'POST', body: JSON.stringify(input) });
    return created;
  },
  async deleteSupplier(id: string): Promise<void> {
    await api(`/suppliers/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  async getRecipes(): Promise<RecipeRecord[]> {
    const data = await api<RecipeRecord[]>('/recipes');
    return data;
  },
  async saveRecipe(input: RecipeInput): Promise<RecipeRecord> {
    const data = await api<RecipeRecord>('/recipes', {
      method: 'POST',
      body: JSON.stringify({
        ...input,
        ingredients: input.ingredients.map(item => ({
          ingredientId: item.ingredientId,
          quantity: item.quantity,
          unit: item.unit || '',
        })),
      }),
    });
    return data;
  },
  async deleteRecipe(id: string): Promise<void> {
    await api(`/recipes/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  // ── Mesas del salón ──────────────────────────────────────────────────────
  async getTables(): Promise<RestaurantTableRecord[]> {
    const data = await api<RestaurantTableRecord[]>('/tables');
    return data;
  },
  async createTable(input: CreateTableInput): Promise<RestaurantTableRecord> {
    const payload = { number: input.number, zone: input.zone || '', capacity: input.capacity || 4 };
    let table: RestaurantTableRecord;
    table = await api<RestaurantTableRecord>('/tables', { method: 'POST', body: JSON.stringify(payload) });

    return table;
  },
  async updateTable(id: string, input: UpdateTableInput): Promise<RestaurantTableRecord> {
    let table: RestaurantTableRecord;
    table = await api<RestaurantTableRecord>(`/tables/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });

    return table;
  },
  async deleteTable(id: string): Promise<void> {
    await api(`/tables/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  // ── Pedidos por mesa (compatibilidad con la vista de mesero) ────────────
  async getOrder(id: string): Promise<OrderRecord | undefined> {
    return (await this.getOrders()).find(o => o.id === id);
  },
  async getOrdersByTable(tableNumber: number): Promise<OrderRecord[]> {
    return (await this.getOrders()).filter(o => Number(o.tableNumber) === tableNumber);
  },
  async getOpenOrders(): Promise<OrderRecord[]> {
    return (await this.getOrders()).filter(o => o.status !== 'delivered' && o.status !== 'cancelled');
  },
  async addOrderItems(
    orderId: string,
    items: { productId: string; quantity: number; notes?: string; options?: string[] }[],
  ): Promise<OrderRecord> {
    await api(`/orders/${encodeURIComponent(orderId)}/items`, { method: 'POST', body: JSON.stringify({ items }) });

    const updated = await this.getOrder(orderId);
    if (!updated) throw new Error('Pedido no encontrado.');
    return updated;
  },
  async getOrders(): Promise<OrderRecord[]> {
    const data = await api<any[]>('/orders');
    const normalized = data.map(row => ({
      id: row.id,
      saleId: row.sale_id || undefined,
      restaurantMetadata: typeof row.restaurant_metadata === 'string' ? JSON.parse(row.restaurant_metadata) : {},
      channel: row.channel,
      customer: row.customer,
      phone: row.phone,
      address: row.address,
      status: row.status,
      notes: row.notes,
      total: row.total,
      created_at: row.created_at,
      tableId: row.table_id || row.tableId || null,
      tableNumber: row.table_number || row.tableNumber || null,
      waiter: row.waiter || '',
      items: (row.items || []).map((item: any) => ({
        productId: item.product_id || item.productId,
        productName: item.product_name || item.productName,
        quantity: item.quantity,
        unitPrice: item.unit_price || item.unitPrice,
        notes: item.notes,
        options: item.options || [],
      })),
    })) as OrderRecord[];
    return normalized;
  },
  async createOrder(input: CreateOrderInput): Promise<OrderRecord> {
    const { id } = await api<{ id: string }>('/orders', { method: 'POST', body: JSON.stringify(input) });
    const created = await this.getOrder(id);
    if (!created) throw new Error('Pedido no encontrado.');
    return created;
  },
  async updateOrderStatus(
    id: string,
    status: OrderRecord['status'],
    options: { expectedStatus?: string; actorId?: string; actorName?: string; reason?: string } = {},
  ): Promise<void> {
    const params = new URLSearchParams({ status, ...options });
    await api(`/orders/${encodeURIComponent(id)}/status?${params}`, { method: 'PATCH' });
  },
  async getInventoryMovements(
    limit = 10000,
    productId?: string,
    filters?: { types?: string; search?: string; dateFrom?: string; dateTo?: string; locationId?: string },
  ): Promise<InventoryMovementRecord[]> {
    const pageSize = 500;
    const rows: any[] = [];
    let offset = 0;
    while (rows.length < limit) {
      const params = new URLSearchParams({
        limit: String(Math.min(pageSize, limit - rows.length)),
        offset: String(offset),
      });
      if (productId) params.set('productId', productId);
      if (filters?.types) params.set('movementType', filters.types);
      if (filters?.search) params.set('search', filters.search);
      if (filters?.dateFrom) params.set('dateFrom', filters.dateFrom);
      if (filters?.dateTo) params.set('dateTo', filters.dateTo);
      if (filters?.locationId) params.set('locationId', filters.locationId);
      const page = await api<any[]>(`/inventory/movements?${params.toString()}`);
      rows.push(...page);
      if (page.length < Math.min(pageSize, limit - (rows.length - page.length))) break;
      offset += page.length;
    }
    const normalized: InventoryMovementRecord[] = rows.map(row => ({
      id: row.id,
      productId: row.product_id,
      productName: row.product_name,
      saleId: row.sale_id,
      movementType: row.movement_type,
      quantityDelta: row.quantity_delta,
      stockBefore: row.stock_before,
      stockAfter: row.stock_after,
      note: row.note,
      createdAt: row.created_at,
      sku: row.sku,
      productUnit: row.product_unit,
      reason: row.reason,
      createdByName: row.created_by_name || '',
      createdById: row.created_by,
      lotId: row.lot_id,
      lotCode: row.lot_code || '',
      locationId: row.location_id,
      locationCode: row.location_code,
      referenceType: row.reference_type,
      referenceId: row.reference_id,
      unitCost: row.unit_cost,
    }));
    return normalized;
  },
  async getInventoryOverview(): Promise<InventoryOverviewRecord> {
    return await api<InventoryOverviewRecord>('/inventory/overview');
  },
  async getInventoryAlerts(): Promise<{ generatedAt: string; alerts: InventoryAlertRecord[] }> {
    return await api<{ generatedAt: string; alerts: InventoryAlertRecord[] }>('/inventory/alerts');
  },
  async getInventorySettings(): Promise<InventorySettingsRecord> {
    return await api<InventorySettingsRecord>('/inventory/settings');
  },
  async updateInventorySettings(input: InventorySettingsRecord): Promise<InventorySettingsRecord> {
    return api<InventorySettingsRecord>('/inventory/settings', { method: 'PUT', body: JSON.stringify(input) });
  },
  async getInventoryLocations(includeInactive = false): Promise<InventoryLocationRecord[]> {
    return await api<InventoryLocationRecord[]>(
      `/inventory/locations?includeInactive=${includeInactive ? 'true' : 'false'}`,
    );
  },
  async createInventoryLocation(
    input: Omit<InventoryLocationRecord, 'id' | 'productCount' | 'lotUnits' | 'label' | 'createdAt'>,
  ): Promise<InventoryLocationRecord> {
    return api<InventoryLocationRecord>('/inventory/locations', { method: 'POST', body: JSON.stringify(input) });
  },
  async updateInventoryLocation(
    id: string,
    input: Omit<InventoryLocationRecord, 'id' | 'productCount' | 'lotUnits' | 'label' | 'createdAt'>,
  ): Promise<InventoryLocationRecord> {
    return api<InventoryLocationRecord>(`/inventory/locations/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },
  async deleteInventoryLocation(id: string): Promise<{ ok: boolean; id: string }> {
    return api<{ ok: boolean; id: string }>(`/inventory/locations/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  async getInventoryLots(filters?: {
    productId?: string;
    locationId?: string;
    status?: string;
    search?: string;
    includeEmpty?: boolean;
  }): Promise<InventoryLotRecord[]> {
    const params = new URLSearchParams();
    if (filters?.productId) params.set('productId', filters.productId);
    if (filters?.locationId) params.set('locationId', filters.locationId);
    if (filters?.status) params.set('status', filters.status);
    if (filters?.search) params.set('search', filters.search);
    if (filters?.includeEmpty) params.set('includeEmpty', 'true');
    return await api<InventoryLotRecord[]>(`/inventory/lots?${params.toString()}`);
  },
  async lookupInventoryBarcode(code: string): Promise<{ products: Product[]; lots: InventoryLotRecord[] }> {
    return api<{ products: Product[]; lots: InventoryLotRecord[] }>(`/inventory/barcode/${encodeURIComponent(code)}`);
  },
  async createInventoryEntry(input: EntryInput): Promise<InventoryOperationRecord> {
    return api<InventoryOperationRecord>('/inventory/entries', { method: 'POST', body: JSON.stringify(input) });
  },
  async createInventoryExit(input: ExitInput): Promise<InventoryOperationRecord> {
    return api<InventoryOperationRecord>('/inventory/exits', { method: 'POST', body: JSON.stringify(input) });
  },
  async createInventoryWaste(input: WasteInput): Promise<InventoryOperationRecord> {
    return api<InventoryOperationRecord>('/inventory/waste', { method: 'POST', body: JSON.stringify(input) });
  },
  async createInventoryAdjustment(input: AdjustmentInput): Promise<InventoryOperationRecord> {
    return api<InventoryOperationRecord>('/inventory/adjustments', { method: 'POST', body: JSON.stringify(input) });
  },
  async getPurchaseOrders(filters?: {
    status?: string;
    supplierId?: string;
    search?: string;
  }): Promise<PurchaseOrderRecord[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.set('status', filters.status);
    if (filters?.supplierId) params.set('supplierId', filters.supplierId);
    if (filters?.search) params.set('search', filters.search);
    return await api<PurchaseOrderRecord[]>(`/inventory/purchase-orders?${params.toString()}`);
  },
  async createPurchaseOrder(input: PurchaseOrderInput): Promise<PurchaseOrderRecord> {
    return api<PurchaseOrderRecord>('/inventory/purchase-orders', { method: 'POST', body: JSON.stringify(input) });
  },
  async approvePurchaseOrder(id: string): Promise<PurchaseOrderRecord> {
    return api<PurchaseOrderRecord>(`/inventory/purchase-orders/${encodeURIComponent(id)}/approve`, { method: 'POST' });
  },
  async sendPurchaseOrder(id: string): Promise<PurchaseOrderRecord> {
    return api<PurchaseOrderRecord>(`/inventory/purchase-orders/${encodeURIComponent(id)}/send`, { method: 'POST' });
  },
  async receivePurchaseOrder(id: string, input: ReceivePurchaseOrderInput): Promise<PurchaseOrderRecord> {
    return api<PurchaseOrderRecord>(`/inventory/purchase-orders/${encodeURIComponent(id)}/receive`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  async cancelPurchaseOrder(id: string): Promise<PurchaseOrderRecord> {
    return api<PurchaseOrderRecord>(`/inventory/purchase-orders/${encodeURIComponent(id)}/cancel`, { method: 'POST' });
  },
  async getTransfers(status?: string): Promise<TransferRecord[]> {
    const params = status ? `?status=${encodeURIComponent(status)}` : '';
    return await api<TransferRecord[]>(`/inventory/transfers${params}`);
  },
  async createTransfer(input: {
    originLocationId: string;
    destinationLocationId: string;
    notes?: string;
    items: Array<{ productId: string; quantity: number; unit?: string; lotId?: string | null }>;
  }): Promise<TransferRecord> {
    return api<TransferRecord>('/inventory/transfers', { method: 'POST', body: JSON.stringify(input) });
  },
  async sendTransfer(id: string): Promise<TransferRecord> {
    return api<TransferRecord>(`/inventory/transfers/${encodeURIComponent(id)}/send`, { method: 'POST' });
  },
  async receiveTransfer(id: string): Promise<TransferRecord> {
    return api<TransferRecord>(`/inventory/transfers/${encodeURIComponent(id)}/receive`, { method: 'POST' });
  },
  async cancelTransfer(id: string): Promise<TransferRecord> {
    return api<TransferRecord>(`/inventory/transfers/${encodeURIComponent(id)}/cancel`, { method: 'POST' });
  },
  async getPriceHistory(filters?: {
    productId?: string;
    supplierId?: string;
    limit?: number;
  }): Promise<SupplierPriceHistoryRecord[]> {
    const params = new URLSearchParams();
    if (filters?.productId) params.set('productId', filters.productId);
    if (filters?.supplierId) params.set('supplierId', filters.supplierId);
    if (filters?.limit) params.set('limit', String(filters.limit));
    return await api<SupplierPriceHistoryRecord[]>(`/inventory/price-history?${params.toString()}`);
  },
  async getInventoryReports(days = 30, noMovementDays = 60): Promise<InventoryReportsRecord> {
    return await api<InventoryReportsRecord>(`/inventory/reports?days=${days}&noMovementDays=${noMovementDays}`);
  },
  async getReplenishment(): Promise<
    Array<Product & { suggestedQuantity: number; lastCost: number; estimatedCost: number }>
  > {
    return await api<Array<Product & { suggestedQuantity: number; lastCost: number; estimatedCost: number }>>(
      '/inventory/replenishment',
    );
  },
  async getDishCosting(): Promise<DishCostingRecord[]> {
    return await api<DishCostingRecord[]>('/inventory/dish-costing');
  },
  async getSubstitutions(productId?: string): Promise<ProductSubstitutionRecord[]> {
    const params = productId ? `?productId=${encodeURIComponent(productId)}` : '';
    return await api<ProductSubstitutionRecord[]>(`/inventory/substitutions${params}`);
  },
  async saveSubstitution(input: {
    productId: string;
    substituteId: string;
    priority?: number;
    notes?: string;
  }): Promise<{ ok: boolean }> {
    return api<{ ok: boolean }>('/inventory/substitutions', { method: 'POST', body: JSON.stringify(input) });
  },
  async deleteSubstitution(productId: string, substituteId: string): Promise<void> {
    await api(`/inventory/substitutions/${encodeURIComponent(productId)}/${encodeURIComponent(substituteId)}`, {
      method: 'DELETE',
    });
  },
  async getAuditLog(limit = 300): Promise<AuditLogRecord[]> {
    const rows = await api<AuditLogRecord[]>(`/audit?limit=${Math.min(500, limit)}`);
    return rows;
  },
  async getDashboard() {
    return await api<{
      salesToday: number;
      revenueToday: number;
      revenueLast7Days: number;
      activeProducts: number;
      lowStockProducts: number;
    }>('/dashboard');
  },
};
