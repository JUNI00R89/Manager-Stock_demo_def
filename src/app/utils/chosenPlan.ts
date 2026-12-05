// Plan de pago que la persona eligió en la página de inicio: se recuerda durante el
// registro y la configuración del negocio para llevarla luego a Suscripción.
const KEY = 'manager_stock_plan_elegido';

export const PAID_PLAN_NAMES = { entrepreneur: 'Emprendedor', business: 'Negocio', enterprise: 'Empresarial' } as const;
export type PaidPlanId = keyof typeof PAID_PLAN_NAMES;

export function asPaidPlan(value: string | null | undefined): PaidPlanId | null {
  return value && Object.prototype.hasOwnProperty.call(PAID_PLAN_NAMES, value) ? (value as PaidPlanId) : null;
}

export function rememberChosenPlan(value: string | null) {
  const plan = asPaidPlan(value);
  if (plan) sessionStorage.setItem(KEY, plan);
  else sessionStorage.removeItem(KEY);
}

export function chosenPlan(): PaidPlanId | null {
  return asPaidPlan(sessionStorage.getItem(KEY));
}

export function forgetChosenPlan() {
  sessionStorage.removeItem(KEY);
}

/** A dónde va el propietario al terminar de configurar su negocio. */
export function homeAfterSetup() {
  const plan = chosenPlan();
  return plan ? `/subscription?plan=${plan}` : '/dashboard';
}
