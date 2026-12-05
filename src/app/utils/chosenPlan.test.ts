import { beforeEach, describe, expect, it } from 'vitest';
import { asPaidPlan, chosenPlan, forgetChosenPlan, homeAfterSetup, rememberChosenPlan } from './chosenPlan';

describe('plan elegido en la página de inicio', () => {
  beforeEach(() => sessionStorage.clear());

  it('solo acepta planes de pago conocidos', () => {
    expect(asPaidPlan('business')).toBe('business');
    expect(asPaidPlan('free')).toBeNull();
    expect(asPaidPlan('toString')).toBeNull();
    expect(asPaidPlan(null)).toBeNull();
  });

  it('lleva a Suscripción hasta que se olvida', () => {
    expect(homeAfterSetup()).toBe('/dashboard');
    rememberChosenPlan('enterprise');
    expect(homeAfterSetup()).toBe('/subscription?plan=enterprise');
    forgetChosenPlan();
    expect(homeAfterSetup()).toBe('/dashboard');
  });

  it('elegir Gratis o un valor raro borra lo recordado', () => {
    rememberChosenPlan('business');
    rememberChosenPlan('free');
    expect(chosenPlan()).toBeNull();
  });
});
