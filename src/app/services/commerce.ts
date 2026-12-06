import { api, dataService } from './dataService';
import { PENDING_ID_PREFIX, sendOrQueue } from './offlineQueue';
import type { AbonoReceipt } from '../utils/abonoReceipt';

export interface Customer {
  id: string;
  name: string;
  documentType: 'CC' | 'NIT' | 'CE' | 'TI' | 'PP' | 'FOREIGN';
  documentNumber: string;
  email: string;
  phone: string;
  address: string;
  municipalityCode: string;
  personType: 'natural' | 'legal';
  taxResponsibilities: string;
  active: boolean;
  revision: number;
  /** Fiado limit set by the owner/admin; 0 means the customer cannot buy on credit. */
  creditLimit?: number;
  /** What the customer owes (only in lists from the server). */
  creditBalance?: number;
}
export interface CustomerCredit {
  customerId: string;
  creditLimit: number;
  balance: number;
  available: number;
  movements: {
    type: 'sale' | 'return' | 'payment';
    id: string;
    amount: number;
    createdAt: string;
    method?: string;
    provider?: string | null;
  }[];
}
export async function customerCredit(id: string): Promise<CustomerCredit> {
  return api(`/customers/${encodeURIComponent(id)}/credit`);
}
export async function setCreditLimit(id: string, creditLimit: number): Promise<Customer> {
  return api(`/customers/${encodeURIComponent(id)}/credit-limit`, {
    method: 'PUT',
    body: JSON.stringify({ creditLimit }),
  });
}
export async function receiveCreditPayment(
  id: string,
  input: {
    idempotencyKey: string;
    amount: number;
    method: 'cash' | 'card' | 'digital' | 'transfer';
    provider?: string;
    reference?: string;
    cashSessionId?: string;
  },
): Promise<{ balance: number; payment: AbonoReceipt['payment'] }> {
  return api(`/customers/${encodeURIComponent(id)}/credit-payments`, { method: 'POST', body: JSON.stringify(input) });
}
export const emptyCustomer: Omit<Customer, 'id'> = {
  name: '',
  documentType: 'CC',
  documentNumber: '',
  email: '',
  phone: '',
  address: '',
  municipalityCode: '',
  personType: 'natural',
  taxResponsibilities: '',
  active: true,
  revision: 1,
};

export async function listCustomers(search = '', includeInactive = false, offset = 0): Promise<Customer[]> {
  return api(`/customers?search=${encodeURIComponent(search)}&include_inactive=${includeInactive}&offset=${offset}`);
}

/** Crear un cliente funciona sin conexión (queda con id provisional hasta enviarse); editarlo necesita internet. */
export async function saveCustomer(
  input: Omit<Customer, 'id'> & { id?: string },
): Promise<Customer & { queued?: true }> {
  if (input.id)
    return api(`/customers/${encodeURIComponent(input.id)}`, { method: 'PUT', body: JSON.stringify(input) });
  const pendingId = PENDING_ID_PREFIX + (globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36));
  return sendOrQueue(
    { label: `Cliente nuevo: ${input.name}`, path: '/customers', method: 'POST', body: input, pendingId },
    { ...input, id: pendingId },
  );
}

export async function customerHistory(id: string) {
  return api<{ sales: Awaited<ReturnType<typeof dataService.getSales>> }>(
    `/customers/${encodeURIComponent(id)}/history`,
  );
}

export interface BillingProfile {
  legalName: string;
  nit: string;
  address: string;
  municipalityCode: string;
  taxResponsibilities: string;
  provider: 'undecided' | 'factus' | 'alegra' | 'siigo';
  revision: number;
}
export interface BillingDraft {
  id: string;
  sourceType: 'sale' | 'hotel';
  sourceId: string;
  createdAt: string;
  snapshotHash: string;
  snapshot: { customer: Customer; pendingChecks: string[]; notice: string; operation: unknown };
}
export const billingService = {
  profile: () => api<BillingProfile>('/billing/profile'),
  saveProfile: (input: BillingProfile) =>
    api<BillingProfile>('/billing/profile', { method: 'PUT', body: JSON.stringify(input) }),
  drafts: () => api<BillingDraft[]>('/billing/drafts'),
  prepare: (sourceType: 'sale' | 'hotel', sourceId: string, customerId: string) =>
    api<BillingDraft>('/billing/drafts', {
      method: 'POST',
      body: JSON.stringify({ sourceType, sourceId, customerId }),
    }),
};
