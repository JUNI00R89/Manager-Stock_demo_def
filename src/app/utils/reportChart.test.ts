import { describe, expect, it } from 'vitest';
import { revenueChart, shortDay } from './reportChart';

describe('gráfico de ingresos del reporte', () => {
  it('escribe la fecha igual en todas partes: «5 dic»', () => {
    expect(shortDay('2026-12-05')).toBe('5 dic');
    expect(shortDay('2026-01-31')).toBe('31 ene');
  });

  it('hasta 31 días muestra un punto por día', () => {
    const chart = revenueChart([
      { day: '2026-12-05', revenue: 9000 },
      { day: '2026-12-05', revenue: 1000 },
      { day: '2026-12-01', revenue: 500 },
    ]);
    expect(chart.grouping).toBe('day');
    expect(chart.rows).toEqual([
      { date: '2026-12-01', label: '1 dic', sales: 1, revenue: 500 },
      { date: '2026-12-05', label: '5 dic', sales: 2, revenue: 10000 },
    ]);
  });

  it('un periodo largo se agrupa por semana y no pierde ventas antiguas', () => {
    const sales = Array.from({ length: 90 }, (_, i) => ({
      day: new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10),
      revenue: 100,
    }));
    const chart = revenueChart(sales);
    expect(chart.grouping).toBe('week');
    expect(chart.rows.reduce((sum, row) => sum + row.revenue, 0)).toBe(9000);
    expect(chart.rows.reduce((sum, row) => sum + row.sales, 0)).toBe(90);
    // Semanas de lunes a domingo: el 1 de septiembre de 2026 es martes, la primera semana empieza el lunes 31 ago.
    expect(chart.rows[0]).toMatchObject({ date: '2026-08-31', label: 'Sem. 31 ago' });
  });
});
