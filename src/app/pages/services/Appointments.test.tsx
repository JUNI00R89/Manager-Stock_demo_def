import type { ReactNode } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

function bogotaDate(offsetDays: number) {
  const base = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(base);
}

const nextWeek = bogotaDate(7);

vi.mock('../../components/Layout', () => ({ Layout: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'U1', name: 'Dueña', email: 'duena@negocio.co', role: 'owner' } }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('../../services/dataService', () => ({
  DIGITAL_PROVIDERS: [],
  dataService: {},
  moveServiceAppointment: vi.fn(),
  deleteServiceAppointment: vi.fn(),
  editServiceAppointment: vi.fn(),
  updateServiceAppointmentStatus: vi.fn(),
  getServicesCatalog: async () => [
    { id: 'S1', nombre: 'Corte', duracion: 30, precio: 20000, categoria: 'Cabello', color: '#f97316' },
  ],
  getServiceProfessionals: async () => [
    { id: 'P1', name: 'Ana', nombre: 'Ana', especialidad: 'Estilista', color: '#0ea5e9', horario: [] },
  ],
  getServiceAppointments: async () => [
    {
      id: 'A1',
      clienteId: '',
      clienteNombre: 'Laura Gómez',
      clienteTelefono: '',
      clienteEmail: '',
      servicioId: 'S1',
      servicioNombre: 'Corte',
      profesionalId: 'P1',
      profesionalNombre: 'Ana',
      fecha: nextWeek,
      horaInicio: '10:00',
      horaFin: '10:30',
      estado: 'reserved',
      notes: '',
      saleId: null,
    },
  ],
}));

const { Appointments } = await import('./Appointments');

describe('Agenda de citas', () => {
  it('deja ir a la semana siguiente y abrir una cita con el teclado', async () => {
    render(<Appointments />);
    await screen.findByRole('button', { name: 'Semana siguiente' });
    expect(screen.queryByText('Laura Gómez')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Semana siguiente' }));
    const card = await screen.findByRole('button', { name: /^Cita de Laura Gómez/ });
    fireEvent.keyDown(card, { key: 'Enter' });

    const dialog = screen.getByRole('dialog', { name: 'Detalles de cita' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Hoy' }));
    expect(screen.queryByText('Laura Gómez')).not.toBeInTheDocument();
  });
});
