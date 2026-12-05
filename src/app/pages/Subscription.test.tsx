import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BusinessSubscriptionRecord, SubscriptionPlanRecord } from '../services/dataService';

const plans: SubscriptionPlanRecord[] = [
  { id: 'free', name: 'Gratis', priceCOP: 0, maxUsers: 1, maxProducts: 100, paymentUrl: null },
  { id: 'business', name: 'Negocio', priceCOP: 79900, maxUsers: 10, maxProducts: 5000, paymentUrl: null },
];
const free = { plan: plans[0], status: 'active', pendingPlan: null } as unknown as BusinessSubscriptionRecord;
const pending = {
  plan: plans[0],
  status: 'pending_payment',
  pendingPlan: plans[1],
} as unknown as BusinessSubscriptionRecord;
const selectMock = vi.fn();
const currentMock = vi.fn();

vi.mock('../components/Layout', () => ({ Layout: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('../services/dataService', () => ({
  getSubscriptionPlans: () => Promise.resolve(plans),
  getBusinessSubscription: () => currentMock(),
  selectSubscriptionPlan: (id: string) => selectMock(id),
}));

import { Subscription } from './Subscription';

const renderPage = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Subscription />
    </MemoryRouter>,
  );

describe('Suscripción con el plan elegido al registrarse', () => {
  beforeEach(() => {
    selectMock.mockReset();
    currentMock.mockReset();
  });

  it('muestra el plan elegido y al solicitarlo pasa a pago pendiente', async () => {
    currentMock.mockResolvedValue(free);
    selectMock.mockResolvedValue(pending);
    sessionStorage.setItem('manager_stock_plan_elegido', 'business');
    const user = userEvent.setup();
    renderPage('/subscription?plan=business');

    expect(await screen.findByText('Plan que elegiste')).toBeInTheDocument();
    expect(sessionStorage.getItem('manager_stock_plan_elegido')).toBeNull();
    await user.click(screen.getAllByRole('button', { name: 'Solicitar Negocio' })[0]);

    expect(selectMock).toHaveBeenCalledWith('business');
    expect(await screen.findByText('Pago pendiente')).toBeInTheDocument();
    expect(screen.queryByText('Plan que elegiste')).not.toBeInTheDocument();
    expect(screen.getByText(/El link de pago de este plan aún no está disponible/)).toBeInTheDocument();
  });

  it('no insiste si ese plan ya está solicitado', async () => {
    currentMock.mockResolvedValue(pending);
    renderPage('/subscription?plan=business');

    expect(await screen.findByText('Pago pendiente')).toBeInTheDocument();
    expect(screen.queryByText('Plan que elegiste')).not.toBeInTheDocument();
  });

  it('se puede seguir con el plan Gratis', async () => {
    currentMock.mockResolvedValue(free);
    const user = userEvent.setup();
    renderPage('/subscription?plan=business');

    await user.click(await screen.findByRole('button', { name: 'Seguir con el plan Gratis por ahora' }));
    expect(screen.queryByText('Plan que elegiste')).not.toBeInTheDocument();
    expect(selectMock).not.toHaveBeenCalled();
  });
});
