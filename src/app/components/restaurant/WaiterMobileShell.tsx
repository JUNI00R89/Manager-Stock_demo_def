import type { ReactNode } from 'react';
import { Bell, ClipboardList, LogOut, UsersRound, UtensilsCrossed } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getInitials } from '../../utils/restaurantFormat';

export type WaiterMobileTab = 'mesas' | 'mios' | 'listos';

interface WaiterMobileShellProps {
  name: string;
  shared?: boolean;
  onSwitch?: () => void;
  tab: WaiterMobileTab;
  onTab: (tab: WaiterMobileTab) => void;
  readyCount: number;
  children: ReactNode;
}

/** Marco de la pantalla de mesero en el celular: sin menú lateral, con pestañas abajo al alcance del pulgar. */
export function WaiterMobileShell({
  name,
  shared,
  onSwitch,
  tab,
  onTab,
  readyCount,
  children,
}: WaiterMobileShellProps) {
  const { logout } = useAuth();
  const tabs: Array<{ id: WaiterMobileTab; label: string; icon: ReactNode }> = [
    { id: 'mesas', label: 'Mesas', icon: <UtensilsCrossed size={19} /> },
    { id: 'mios', label: 'Mis pedidos', icon: <ClipboardList size={19} /> },
    { id: 'listos', label: `Listos (${readyCount})`, icon: <Bell size={19} /> },
  ];
  return (
    <div className="flex h-[100dvh] flex-col bg-background">
      <header className="flex shrink-0 items-center gap-2 border-b border-border bg-card px-4 pb-2 pt-[calc(env(safe-area-inset-top)+0.5rem)]">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/12 text-xs font-bold text-primary">
          {getInitials(name)}
        </span>
        <span className="min-w-0 flex-1 truncate text-base font-semibold text-foreground">{name}</span>
        {shared && onSwitch && (
          <button
            type="button"
            onClick={onSwitch}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-primary hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <UsersRound size={16} /> Cambiar
          </button>
        )}
        <button
          type="button"
          onClick={logout}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <LogOut size={16} /> Salir
        </button>
      </header>
      <main className="flex min-h-0 flex-1 flex-col overflow-clip px-4 pt-3">{children}</main>
      <nav
        aria-label="Pantalla de mesero"
        className="grid shrink-0 grid-cols-3 gap-1 border-t border-border bg-card px-2 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] pt-1.5"
      >
        {tabs.map(item => (
          <button
            key={item.id}
            type="button"
            onClick={() => onTab(item.id)}
            aria-current={tab === item.id ? 'page' : undefined}
            className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${tab === item.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent'} ${item.id === 'listos' && readyCount > 0 && tab !== 'listos' ? 'text-emerald-600 dark:text-emerald-300' : ''}`}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
