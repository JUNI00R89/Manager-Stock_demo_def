import { describe, expect, it } from 'vitest';
import { subscriptionNotice } from './SubscriptionNotice';

const now = new Date('2026-12-06T15:00:00Z');
const owner = { role: 'owner' as const, readOnly: false, trialEndsAt: '2027-01-05T15:00:00+00:00' };

describe('subscriptionNotice', () => {
  it('during the trial tells how many days are left and until when', () => {
    const notice = subscriptionNotice(owner, now);
    expect(notice?.tone).toBe('info');
    expect(notice?.text).toContain('Te quedan 30 días de prueba gratis');
    expect(notice?.text).toContain('5 de enero');
    expect(notice?.shortText).toBe('Prueba gratis: 30 días (hasta el 5 de enero)');
    expect(notice?.canChoosePlan).toBe(true);
  });

  it('gets urgent in the last 7 days and says «1 día» on the last one', () => {
    expect(subscriptionNotice({ ...owner, trialEndsAt: '2026-12-12T15:00:00Z' }, now)?.tone).toBe('warning');
    expect(subscriptionNotice({ ...owner, trialEndsAt: '2026-12-07T10:00:00Z' }, now)?.text).toContain(
      'Te queda 1 día',
    );
  });

  it('when the trial or plan ended, the business can only look', () => {
    const notice = subscriptionNotice({ ...owner, readOnly: true }, now);
    expect(notice?.tone).toBe('blocked');
    expect(notice?.text).toContain('solo puedes consultar');
    expect(notice?.canChoosePlan).toBe(true);
  });

  it('employees are told to ask the owner, without the plan button', () => {
    const notice = subscriptionNotice({ role: 'cashier', readOnly: true, trialEndsAt: null }, now);
    expect(notice?.text).toContain('propietario');
    expect(notice?.canChoosePlan).toBe(false);
  });

  it('says nothing on a paid plan in force or to the platform admin', () => {
    expect(subscriptionNotice({ role: 'owner', readOnly: false, trialEndsAt: null }, now)).toBeNull();
    expect(subscriptionNotice({ role: 'superadmin', readOnly: true, trialEndsAt: null }, now)).toBeNull();
  });
});
