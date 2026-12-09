import {
  createRestaurantStaff,
  deleteRestaurantStaff,
  getRestaurantStaff,
  updateRestaurantStaff,
  verifyRestaurantStaffPin,
  type AuthUser,
  type RestaurantStaffRecord,
} from '../services/dataService';
import type { EmpleadoRef, EmpleadoRol } from './restaurantTypes';
import { createScopedLocalStore, useScopedLocalStore } from './restaurantStorage';
import { runOnce, usePeriodicSync } from './restaurantServerSync';

export interface RestaurantStaff {
  id: string;
  name: string;
  role: EmpleadoRol;
  active: boolean;
  /** El PIN vive cifrado en el servidor; aquí solo se sabe si la persona tiene uno. */
  hasPin?: boolean;
}

export interface RestaurantStaffState {
  staff: RestaurantStaff[];
  activeByRole: Record<EmpleadoRol, string | null>;
}

export const RESTAURANT_ROLE_LABELS: Record<EmpleadoRol, string> = {
  mesero: 'Mesero',
  cocina: 'Cocina',
  admin: 'Administración',
};

const EMPTY_STATE: RestaurantStaffState = {
  staff: [],
  activeByRole: { mesero: null, cocina: null, admin: null },
};

function normalizeStaff(value: unknown): RestaurantStaffState {
  const input = value && typeof value === 'object' ? (value as Partial<RestaurantStaffState>) : {};
  const staff: RestaurantStaff[] = [];
  if (Array.isArray(input.staff)) {
    input.staff.forEach(candidate => {
      if (!candidate || typeof candidate !== 'object') return;
      const item = candidate as Partial<RestaurantStaff>;
      if (!item.id || !item.name || !item.role) return;
      if (!['mesero', 'cocina', 'admin'].includes(item.role)) return;
      staff.push({
        id: String(item.id),
        name: String(item.name).trim(),
        role: item.role,
        active: item.active !== false,
        hasPin: item.hasPin === true,
      });
    });
  }
  const activeByRole: Record<EmpleadoRol, string | null> = {
    mesero: input.activeByRole?.mesero ?? null,
    cocina: input.activeByRole?.cocina ?? null,
    admin: input.activeByRole?.admin ?? null,
  };
  (['mesero', 'cocina', 'admin'] as EmpleadoRol[]).forEach(role => {
    const selected = staff.find(item => item.id === activeByRole[role] && item.active);
    if (!selected) {
      const fallback = staff.find(item => item.role === role && item.active);
      activeByRole[role] = fallback?.id ?? null;
    }
  });
  return { staff, activeByRole };
}

const staffStore = createScopedLocalStore<RestaurantStaffState>(
  'manager_stock_restaurant_staff_v1_',
  () => ({ ...EMPTY_STATE, activeByRole: { ...EMPTY_STATE.activeByRole } }),
  normalizeStaff,
);

/** Quien puede crear, editar y borrar el equipo del restaurante (igual que en el servidor). */
export function canManageRestaurantTeam(user: Pick<AuthUser, 'role' | 'customRoleId'> | null | undefined): boolean {
  return !!user && (user.role === 'owner' || user.role === 'business_admin') && !user.customRoleId;
}

function fromServer(record: RestaurantStaffRecord): RestaurantStaff {
  return { id: record.id, name: record.name, role: record.role, active: record.active, hasPin: record.hasPin };
}

/** Trae el equipo del servidor; si está vacío y quien entra lo administra, crea el personal inicial con su nombre. */
export function syncRestaurantStaff(scope: string, currentUserName: string, canSeed: boolean): Promise<void> {
  return runOnce(`staff:${scope}`, async () => {
    let records = await getRestaurantStaff();
    if (records.length === 0 && canSeed) {
      const name = currentUserName.trim() || 'Administración';
      records = [];
      for (const role of ['admin', 'mesero', 'cocina'] as const) {
        records.push(await createRestaurantStaff({ name, role }));
      }
    }
    staffStore.update(scope, current => normalizeStaff({ ...current, staff: records.map(fromServer) }));
  });
}

export function useRestaurantStaff(scope: string, currentUserName: string, canSeed = false) {
  const state = useScopedLocalStore(staffStore, scope);
  const sync = () => syncRestaurantStaff(scope, currentUserName, canSeed);
  usePeriodicSync(`staff:${scope}:${canSeed}`, sync);

  const getActive = (role: EmpleadoRol): RestaurantStaff | null => {
    const selected = state.staff.find(
      item => item.id === state.activeByRole[role] && item.active && item.role === role,
    );
    if (selected) return selected;
    return state.staff.find(item => item.role === role && item.active) ?? null;
  };

  const setActive = (role: EmpleadoRol, staffId: string) => {
    staffStore.update(scope, current => ({
      ...current,
      activeByRole: { ...current.activeByRole, [role]: staffId },
    }));
  };

  const replaceOne = (record: RestaurantStaffRecord) =>
    staffStore.update(scope, current => {
      const exists = current.staff.some(item => item.id === record.id);
      const staff = exists
        ? current.staff.map(item => (item.id === record.id ? fromServer(record) : item))
        : [...current.staff, fromServer(record)];
      return normalizeStaff({ ...current, staff });
    });

  const addStaff = async (input: { name: string; role: EmpleadoRol; pin?: string }) => {
    const record = await createRestaurantStaff({
      name: input.name.trim(),
      role: input.role,
      pin: input.pin?.trim() || undefined,
    });
    replaceOne(record);
    return fromServer(record);
  };

  /** `pin: ''` quita el PIN; sin `pin` se conserva el que tenga. */
  const updateStaff = async (
    staffId: string,
    patch: Partial<Pick<RestaurantStaff, 'name' | 'role' | 'active'>> & { pin?: string },
  ) => {
    const record = await updateRestaurantStaff(staffId, {
      ...patch,
      name: patch.name !== undefined ? patch.name.trim() : undefined,
      pin: patch.pin !== undefined ? patch.pin.trim() : undefined,
    });
    replaceOne(record);
  };

  const removeStaff = async (staffId: string) => {
    await deleteRestaurantStaff(staffId);
    staffStore.update(scope, current =>
      normalizeStaff({ ...current, staff: current.staff.filter(item => item.id !== staffId) }),
    );
  };

  const requiresPin = (person: RestaurantStaff) => person.hasPin === true;
  const checkPin = (person: RestaurantStaff, pin: string) =>
    person.hasPin ? verifyRestaurantStaffPin(person.id, pin) : Promise.resolve(true);

  const toEmployee = (staff: RestaurantStaff): EmpleadoRef => ({
    id: staff.id,
    nombre: staff.name,
    rol: staff.role,
  });

  return {
    staff: state.staff,
    activeByRole: state.activeByRole,
    activeStaff: getActive,
    setActive,
    addStaff,
    updateStaff,
    removeStaff,
    requiresPin,
    checkPin,
    refresh: sync,
    toEmployee,
  };
}
