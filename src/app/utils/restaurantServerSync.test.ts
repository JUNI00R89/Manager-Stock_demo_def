import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/dataService', () => ({
  getRestaurantStaff: vi.fn(),
  createRestaurantStaff: vi.fn(),
  updateRestaurantStaff: vi.fn(),
  deleteRestaurantStaff: vi.fn(),
  verifyRestaurantStaffPin: vi.fn(),
  getRestaurantPrefs: vi.fn(),
  saveRestaurantPrefs: vi.fn(),
  dataService: { getProducts: vi.fn(async () => []) },
}));

import * as data from '../services/dataService';
import { useRestaurantStaff } from './restaurantStaffStore';
import { useRestaurantSettings } from './restaurantSettingsStore';
import { useCatalogOverrides } from './restaurantCatalogStore';
import { resetRestaurantSyncForTests } from './restaurantServerSync';

const mocked = vi.mocked(data);
const ana = { id: 'stf-ana', name: 'Ana', role: 'mesero' as const, active: true, hasPin: true, createdAt: '' };

let scopeCounter = 0;
const nextScope = () => `negocio-${++scopeCounter}`;

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  resetRestaurantSyncForTests();
  mocked.getRestaurantStaff.mockResolvedValue([ana]);
  mocked.createRestaurantStaff.mockImplementation(async input => ({
    id: `stf-${input.name}-${input.role}`,
    name: input.name,
    role: input.role,
    active: true,
    hasPin: !!input.pin,
    createdAt: '',
  }));
  mocked.getRestaurantPrefs.mockResolvedValue({ settings: null, catalog: null });
  mocked.saveRestaurantPrefs.mockResolvedValue(undefined);
});

describe('personal del restaurante desde el servidor', () => {
  it('trae la lista del servidor y comprueba el PIN allí', async () => {
    mocked.verifyRestaurantStaffPin.mockResolvedValue(true);
    const scope1 = nextScope();
    const { result } = renderHook(() => useRestaurantStaff(scope1, 'Dueña', true));
    await waitFor(() => expect(result.current.staff.map(person => person.name)).toEqual(['Ana']));
    const person = result.current.staff[0];
    expect(result.current.requiresPin(person)).toBe(true);
    await expect(result.current.checkPin(person, '1234')).resolves.toBe(true);
    expect(mocked.verifyRestaurantStaffPin).toHaveBeenCalledWith('stf-ana', '1234');
  });

  it('agregar una persona la crea en el servidor', async () => {
    const scope2 = nextScope();
    const { result } = renderHook(() => useRestaurantStaff(scope2, 'Dueña', true));
    await waitFor(() => expect(result.current.staff).toHaveLength(1));
    await act(async () => {
      await result.current.addStaff({ name: 'Luis', role: 'mesero' });
    });
    expect(mocked.createRestaurantStaff).toHaveBeenCalledWith({ name: 'Luis', role: 'mesero', pin: undefined });
  });

  it('crea el personal inicial solo si quien entra administra el equipo', async () => {
    mocked.getRestaurantStaff.mockResolvedValue([]);
    const scope3 = nextScope();
    const owner = renderHook(() => useRestaurantStaff(scope3, 'Dueña', true));
    await waitFor(() => expect(mocked.createRestaurantStaff).toHaveBeenCalledTimes(3));
    await waitFor(() => expect(owner.result.current.staff).toHaveLength(3));

    mocked.createRestaurantStaff.mockClear();
    const scope4 = nextScope();
    renderHook(() => useRestaurantStaff(scope4, 'Cajero', false));
    await waitFor(() => expect(mocked.getRestaurantStaff).toHaveBeenCalledTimes(2));
    expect(mocked.createRestaurantStaff).not.toHaveBeenCalled();
  });
});

describe('ajustes del restaurante desde el servidor', () => {
  it('usa los nombres de mesa del servidor y envía los cambios', async () => {
    mocked.getRestaurantPrefs.mockResolvedValue({
      settings: { startTime: '07:00', expectedMinutes: 20, tableNames: { t1: 'Terraza 1' } },
      catalog: { p1: { active: false } },
    });
    const scope = nextScope();
    const { result } = renderHook(() => ({
      settings: useRestaurantSettings(scope),
      catalog: useCatalogOverrides(scope),
    }));
    await waitFor(() => expect(result.current.settings.settings.tableNames.t1).toBe('Terraza 1'));
    expect(result.current.catalog.overrides.p1).toEqual({ active: false });

    act(() => result.current.settings.setTableName('t2', 'Barra'));
    expect(mocked.saveRestaurantPrefs).toHaveBeenCalledWith(
      'settings',
      expect.objectContaining({ tableNames: { t1: 'Terraza 1', t2: 'Barra' } }),
    );
    act(() => result.current.catalog.setDirectSale('p2', true));
    expect(mocked.saveRestaurantPrefs).toHaveBeenCalledWith('catalog', {
      p1: { active: false },
      p2: { directSale: true },
    });
  });
});
