// Datos del gráfico de ingresos del reporte. Hasta 31 días, un punto por día; un periodo más largo
// (un trimestre) se agrupa por semana para que se vea completo y cuadre con los totales.
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DAY_MS = 86400000;

/** «2026-12-05» → «5 dic». La misma forma en el gráfico y en el detalle, para no confundir día y mes. */
export function shortDay(day: string): string {
  const [, month, date] = day.split('-').map(Number);
  return `${date} ${MONTHS[month - 1]}`;
}

const toTime = (day: string) => Date.parse(`${day}T00:00:00Z`);
const toDay = (time: number) => new Date(time).toISOString().slice(0, 10);

/** Lunes de la semana de ese día. */
function weekStart(day: string): string {
  const time = toTime(day);
  const weekday = (new Date(time).getUTCDay() + 6) % 7; // lunes = 0
  return toDay(time - weekday * DAY_MS);
}

export interface ReportChartRow {
  date: string;
  label: string;
  sales: number;
  revenue: number;
}

export function revenueChart(sales: { day: string; revenue: number }[]): {
  grouping: 'day' | 'week';
  rows: ReportChartRow[];
} {
  const days = sales.map(sale => sale.day).sort();
  const span = days.length ? (toTime(days[days.length - 1]) - toTime(days[0])) / DAY_MS : 0;
  const grouping = span > 31 ? 'week' : 'day';
  const grouped = new Map<string, ReportChartRow>();
  for (const sale of sales) {
    const date = grouping === 'week' ? weekStart(sale.day) : sale.day;
    const row = grouped.get(date) ?? {
      date,
      label: grouping === 'week' ? `Sem. ${shortDay(date)}` : shortDay(date),
      sales: 0,
      revenue: 0,
    };
    row.sales += 1;
    row.revenue += sale.revenue;
    grouped.set(date, row);
  }
  return { grouping, rows: [...grouped.values()].sort((a, b) => a.date.localeCompare(b.date)) };
}
