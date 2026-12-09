import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BusinessSubscriptionRecord, SubscriptionPlanRecord } from '../services/dataService';

const plans: SubscriptionPlanRecord[] = [
  { id: 'business', name: 'Negocio', priceCOP: 79900, maxUsers: 10, maxProducts: 5000, paymentUrl: null },
];
const trialPlan: SubscriptionPlanRecord = {
  id: 'trial',
  name: 'Prueba gratis',
  priceCOP: 0,
  maxUsers: 10,
  maxProducts: 5000,
};
const trial = {
  plan: trialPlan,
  status: 'active',
  pendingPlan: null,
  readOnly: false,
  expiresAt: '2027-01-05T15:00:00+00:00',
} as unknown as BusinessSubscriptionRecord;
const readOnly = {
  plan: { id: 'free', name: 'Solo consulta', priceCOP: 0, maxUsers: 1, maxProducts: 100 },
  status: 'expired',
  pendingPlan: null,
  readOnly: true,
  expiresAt: '2026-12-01T15:00:00+00:00',
} as unknown as BusinessSubscriptionRecord;
const pending = {
  plan: trialPlan,
  status: 'pending_payment',
  pendingPlan: plans[0],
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
    currentMock.mockResolvedValue(trial);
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

  it('se puede decidir más tarde y seguir con la prueba', async () => {
    currentMock.mockResolvedValue(trial);
    const user = userEvent.setup();
    renderPage('/subscription?plan=business');

    expect(await screen.findByText('Prueba gratis')).toBeInTheDocument();
    expect(screen.getByText(/Vigente hasta el 5 de enero/)).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Decidir más tarde' }));
    expect(screen.queryByText('Plan que elegiste')).not.toBeInTheDocument();
    expect(selectMock).not.toHaveBeenCalled();
  });

  it('al vencer sin pagar dice que solo puede consultar y que nada se borra', async () => {
    currentMock.mockResolvedValue(readOnly);
    renderPage('/subscription');

    expect(await screen.findByText('Solo consulta', { selector: 'h2' })).toBeInTheDocument();
    expect(screen.getByText(/Puedes consultar todos tus datos/)).toBeInTheDocument();
    expect(screen.queryByText(/Vigente hasta/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Solicitar Negocio' })).toBeEnabled();
  });
});
