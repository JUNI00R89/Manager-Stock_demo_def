import {
  ReactNode,
  createContext,
  useContext,
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  type Context,
} from 'react';
import { InstallAppButton } from './InstallApp';
import { Link, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../context/AuthContext';
import { useBusiness, DEFAULT_BUSINESS_THEMES, applyTheme } from '../context/BusinessContext';
import { useTheme } from '../context/ThemeContext';
import { flushSync } from 'react-dom';
import { switchThemeWithWave } from '../utils/themeWave';
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  LogOut,
  Bell,
  UserRound,
  Barcode,
  Truck,
  Store,
  UtensilsCrossed,
  Bed,
  MapPin,
  Settings,
  Users,
  Moon,
  Sun,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  ChefHat,
  CalendarDays,
  Building2,
  MoreHorizontal,
  Warehouse,
  TrendingUp,
  FileBarChart,
  Scissors,
  ClipboardList,
  BookOpen,
  ArrowDownToLine,
  ArrowUpFromLine,
  AlertTriangle,
  Scale,
  ClipboardCheck,
  ArrowLeftRight,
  Boxes,
  SlidersHorizontal,
  Crown,
  WifiOff,
} from 'lucide-react';
import { NavCustomizeDialog, ALWAYS_VISIBLE_NAV } from './NavCustomizeDialog';

import { dataService } from '../services/dataService';
import { flushAllPending, pendingCount, sentMessage } from '../services/offlineQueue';
import { OfflinePending } from './OfflinePending';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'motion/react';
import { canAccessPath } from '../security/permissions';
import { toastError } from '../utils/notifications';
import { WelcomeTour } from './WelcomeTour';

// Continuidad visual entre navegaciones: en el shell persistente (AppShell) la
// interfaz no se vuelve a montar y el indicador guarda su posición en el estado.
// Si algún Layout se monta suelto (fuera del shell), la última posición de los
// indicadores se guarda en el módulo para poder deslizarlos desde donde estaban
// (spring 300/30).
let lastSidebarIndicator: { top: number; height: number } | null = null;
let lastBottomIndicatorIndex: number | null = null;

// Las páginas montan su propio <Layout>; dentro del shell este contexto hace que
// ese Layout sea transparente (solo devuelve el contenido), así la sidebar y el
// header se montan una única vez en toda la sesión.
// Kept on globalThis so it stays one object if this module is loaded twice (Vite can serve the same
// file under two URLs on Windows) or re-run by hot reload; two copies made pages draw the frame again
// inside the frame.
const chromeContextStore = globalThis as typeof globalThis & { __managerStockChromeContext?: Context<boolean> };
const ChromeContext = (chromeContextStore.__managerStockChromeContext ??= createContext(false));

interface LayoutProps {
  children: ReactNode;
}

interface NavItem {
  path: string;
  icon: React.ElementType;
  label: string;
  badge?: number;
  group?: string;
}

const BUSINESS_LABELS: Record<string, string> = {
  retail: 'Tienda / Retail',
  restaurant: 'Negocio de comidas',
  hotel: 'Hotel',
  warehouse: 'Bodega',
  services: 'Servicios',
};

function LayoutShell({ children }: LayoutProps) {
  const { user, logout } = useAuth();
  const { config, setConfig } = useBusiness();
  const { isDark, setTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => localStorage.getItem('sidebarCollapsed') === 'true');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);

  // Indicador que se desliza hasta el ítem activo de la sidebar.
  const [sidebarIndicator, setSidebarIndicator] = useState<{
    from: { top: number; height: number } | null;
    to: { top: number; height: number };
  } | null>(null);
  // Varias entradas de la lista pueden compartir ruta (p. ej. "Pedidos /
  // Preparación" y "Domicilios" abren el mismo módulo). El resaltado y el
  // indicador siguen a la última pulsada para que cada enlace responda a su clic.
  const [activeNavLabel, setActiveNavLabel] = useState<string | null>(null);

  const [lowStockCount, setLowStockCount] = useState(0);
  const [databaseConnected, setDatabaseConnected] = useState<boolean | null>(null);

  // El marco es persistente: el <main> no se remonta al navegar. Guardamos su
  // referencia para reiniciar el scroll en cada ruta y evitar que una pantalla
  // nueva aparezca a mitad de página (tarjetas cortadas o fuera de vista).
  const mainRef = useRef<HTMLElement | null>(null);
  const previousPathname = useRef(location.pathname);

  useEffect(() => {
    localStorage.setItem('sidebarCollapsed', String(sidebarCollapsed));
  }, [sidebarCollapsed]);

  useEffect(() => {
    let active = true;
    const refreshDataStatus = async () => {
      try {
        const connected = await dataService.apiIsAvailable();
        if (!active) return;
        setDatabaseConnected(connected);
        if (connected && user) {
          const message = sentMessage(await flushAllPending(user.id));
          if (message) toast.success(message);
        }
        if (!config?.features.inventory) {
          setLowStockCount(0);
          return;
        }
        const products = await dataService.getProducts();
        if (active) setLowStockCount(products.filter(product => product.stock <= product.minStock).length);
      } catch {
        // An authenticated session stays server-backed: report disconnection instead of implying local saves.
        if (active) setDatabaseConnected(false);
      }
    };
    void refreshDataStatus();
    const timer = window.setInterval(() => void refreshDataStatus(), 20000);
    const onOnline = () => void refreshDataStatus();
    // Si el equipo pierde la red, el punto se pone rojo de una vez (sin esperar la próxima revisión).
    const onOffline = () => setDatabaseConnected(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [config?.features.inventory, user]);

  useEffect(() => {
    setMobileSidebarOpen(false);
    setShowMoreMenu(false);
    // Al cambiar de ruta el desempate por etiqueta deja de ser válido. Sin
    // limpiarlo, después de visitar un enlace que comparte ruta (Pedidos /
    // Domicilios) el resaltado podía quedarse en el enlace equivocado.
    if (previousPathname.current !== location.pathname) {
      previousPathname.current = location.pathname;
      setActiveNavLabel(null);
    }
  }, [location.pathname]);

  // El contenido conserva su posición porque el shell no se remonta. Se
  // reinicia antes de pintar para que cada pantalla empiece desde arriba.
  useLayoutEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0;
  }, [location.pathname]);

  // Drawer móvil: bloquea el scroll del contenido de fondo y permite cerrarlo
  // con Escape. El overlay visual ya existía; esto evita que la página de atrás
  // se mueva mientras el menú está abierto.
  useEffect(() => {
    if (!mobileSidebarOpen && !showMoreMenu) return;
    const main = mainRef.current;
    const previousOverflowY = main?.style.overflowY ?? '';
    if (main) main.style.overflowY = 'hidden';
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMobileSidebarOpen(false);
      setShowMoreMenu(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (main) main.style.overflowY = previousOverflowY;
    };
  }, [mobileSidebarOpen, showMoreMenu]);

  const handleLogout = () => {
    const pending = user ? pendingCount(user.id) : 0;
    if (
      pending &&
      !window.confirm(
        `Hay ${pending} ${pending === 1 ? 'cosa hecha' : 'cosas hechas'} sin conexión que todavía no llegan al servidor. ` +
          'Quedan guardadas en este equipo y se envían cuando vuelvas a entrar con este mismo usuario. ¿Cerrar sesión de todas formas?',
      )
    )
      return;
    logout();
    navigate('/login');
  };

  /**
   * Guarda la preferencia de tema del negocio. La parte visual ya se aplicó antes
   * (applyTheme), así que aquí solo se persiste. No mostramos un aviso al cambiar
   * de tema: el cambio visual ya es evidente. Solo se avisa si falla el guardado.
   */
  const persistTheme = async (nextMode: 'light' | 'dark') => {
    // Sin negocio configurado el tema vive solo en ThemeContext (localStorage).
    if (!config) return;
    const current = config.theme ?? DEFAULT_BUSINESS_THEMES[config.type];
    try {
      await setConfig({ ...config, theme: { ...current, mode: nextMode, customized: true } });
    } catch (error) {
      toastError(error, 'No se pudo guardar el tema.');
    }
  };

  /** Paleta vigente con el modo que va a entrar (claro u oscuro). */
  const themeFor = (mode: 'light' | 'dark') => ({
    ...(config?.theme ?? DEFAULT_BUSINESS_THEMES[config?.type ?? 'retail']),
    mode,
  });

  /**
   * Cambia de tema con un fundido de color muy corto (180 ms). El barrido
   * orgánico y el respaldo con tentáculos se retiraron porque resultaban
   * pesados y poco legibles; ahora el cambio es uniforme en toda la interfaz.
   * El guardado en el servidor va por detrás para no bloquear el cambio visual.
   */
  const handleThemeToggle = (event?: React.MouseEvent<HTMLElement>) => {
    const nextMode: 'light' | 'dark' = isDark ? 'light' : 'dark';
    const rect = event?.currentTarget.getBoundingClientRect();
    // The new theme spreads like a wave from the button that was pressed.
    switchThemeWithWave(rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : null, () =>
      // Synchronous so the browser snapshots the new theme already painted.
      flushSync(() => {
        applyTheme(themeFor(nextMode));
        setTheme(nextMode, false);
      }),
    );
    void persistTheme(nextMode);
  };

  const getNavItems = (): NavItem[] => {
    const items: NavItem[] = [
      { path: '/dashboard', icon: LayoutDashboard, label: 'Dashboard', group: 'general' },
      { path: '/customers', icon: Users, label: 'Clientes', group: 'general' },
      { path: '/billing', icon: FileBarChart, label: 'Preparación fiscal', group: 'general' },
    ];

    if (config?.features.pos) {
      items.push({ path: '/pos', icon: Store, label: 'Punto de Venta', group: 'ventas' });
    }
    if (config?.features.pos) {
      items.push({ path: '/sales', icon: TrendingUp, label: 'Ventas', group: 'ventas' });
      items.push({ path: '/reports', icon: FileBarChart, label: 'Reportes', group: 'ventas' });
    }

    if (config?.type === 'restaurant') {
      items.push(
        { path: '/restaurant/waiter', icon: UtensilsCrossed, label: 'Mesero', group: 'tipo' },
        { path: '/restaurant/kitchen', icon: ChefHat, label: 'Cocina', group: 'tipo' },
        { path: '/restaurant/orders', icon: ClipboardList, label: 'Pedidos', group: 'tipo' },
        { path: '/restaurant/catalog', icon: BookOpen, label: 'Catálogo', group: 'tipo' },
        { path: '/restaurant/settings', icon: Settings, label: 'Ajustes del restaurante', group: 'tipo' },
      );
    }
    if (config?.type === 'hotel' && (config.features.rooms || config.features.reservations)) {
      items.push({ path: '/hotel/today', icon: CalendarDays, label: 'Hotel hoy', group: 'tipo' });
      items.push({ path: '/hotel/rooms', icon: Bed, label: 'Habitaciones', group: 'tipo' });
      items.push({ path: '/hotel/availability', icon: CalendarDays, label: 'Disponibilidad', group: 'tipo' });
      items.push({ path: '/hotel/income', icon: FileBarChart, label: 'Ingresos del hotel', group: 'tipo' });
      items.push({ path: '/hotel/housekeeping', icon: Building2, label: 'Limpieza', group: 'tipo' });
    }
    if (config?.type === 'services' && (config.features.services || config.features.reservations)) {
      items.push({ path: '/services', icon: Scissors, label: 'Servicios', group: 'tipo' });
      items.push({ path: '/services/appointments', icon: CalendarDays, label: 'Agenda de citas', group: 'tipo' });
    }
    // La bodega es un módulo independiente del inventario básico del negocio.
    // Solo se lista cuando el negocio la tiene habilitada (tipo Bodega); retail,
    // comidas, hotel y servicios conservan únicamente su operación propia.
    if (config?.features.warehouse) {
      items.push(
        { path: '/warehouse', icon: Warehouse, label: 'Bodega', group: 'inventario' },
        { path: '/warehouse/entries', icon: ArrowDownToLine, label: 'Entradas', group: 'inventario' },
        { path: '/warehouse/exits', icon: ArrowUpFromLine, label: 'Salidas', group: 'inventario' },
        { path: '/warehouse/waste', icon: AlertTriangle, label: 'Mermas', group: 'inventario' },
        { path: '/warehouse/adjustments', icon: Scale, label: 'Ajustes', group: 'inventario' },
        { path: '/warehouse/purchase-orders', icon: ShoppingCart, label: 'Compras', group: 'inventario' },
        { path: '/warehouse/counts', icon: ClipboardCheck, label: 'Conteos', group: 'inventario' },
        { path: '/warehouse/transfers', icon: ArrowLeftRight, label: 'Traslados', group: 'inventario' },
        { path: '/warehouse/locations', icon: MapPin, label: 'Ubicaciones', group: 'inventario' },
        { path: '/warehouse/lots', icon: Boxes, label: 'Lotes y vencimientos', group: 'inventario' },
        { path: '/warehouse/movements', icon: ClipboardList, label: 'Movimientos', group: 'inventario' },
        { path: '/warehouse/reports', icon: FileBarChart, label: 'Reportes de bodega', group: 'inventario' },
        { path: '/warehouse/settings', icon: Settings, label: 'Configuración de bodega', group: 'inventario' },
      );
    }

    const foodMenuEnabled = config?.type === 'restaurant' && (config.foodConfig?.activeModules ?? []).includes('menu');
    if (config?.features.inventory || foodMenuEnabled) {
      items.push({
        path: '/products',
        icon: Package,
        label: foodMenuEnabled ? 'Menú / Productos' : 'Productos',
        group: 'inventario',
      });
    }
    if (config?.features.inventory) {
      items.push({ path: '/suppliers', icon: Truck, label: 'Proveedores', group: 'inventario' });
    }
    if (config?.type === 'restaurant' && (config.features.inventory || foodMenuEnabled)) {
      items.push({ path: '/restaurant/recipes', icon: BookOpen, label: 'Recetas y costos', group: 'inventario' });
    }

    items.push(
      { path: '/notifications', icon: Bell, label: 'Alertas', badge: lowStockCount, group: 'sistema' },
      { path: '/users-roles', icon: Users, label: 'Usuarios y permisos', group: 'sistema' },
      // Plan vigente y cambio de plan. canAccessPath la deja solo al propietario.
      { path: '/subscription', icon: Crown, label: 'Suscripción', group: 'sistema' },
      { path: '/settings', icon: Settings, label: 'Configuración', group: 'sistema' },
    );

    return items;
  };

  const allowedNavItems = getNavItems().filter(item => {
    const hasRoutePermission = canAccessPath(
      item.path,
      user?.role,
      config,
      user?.customRoleId ? (user.permissions ?? []) : undefined,
    );
    const hasAlertSourcePermission =
      item.path !== '/notifications' ||
      !user?.customRoleId ||
      Boolean(user.permissions?.some(permission => ['catalog.view', 'sales.view'].includes(permission)));
    return hasRoutePermission && hasAlertSourcePermission;
  });
  const hiddenNav = new Set(user?.hiddenNav ?? []);
  const visibleByChoice = (path: string) => ALWAYS_VISIBLE_NAV.has(path) || !hiddenNav.has(path);
  const navItems = allowedNavItems.filter(item => visibleByChoice(item.path));
  const [customizingNav, setCustomizingNav] = useState(false);

  const getMobileBottomItems = (): NavItem[] => {
    const always = [{ path: '/dashboard', icon: LayoutDashboard, label: 'Inicio', group: 'general' }];
    if (config?.type === 'restaurant') {
      return [
        always[0],
        { path: '/restaurant/waiter', icon: UtensilsCrossed, label: 'Mesero', group: 'tipo' },
        { path: '/restaurant/kitchen', icon: ChefHat, label: 'Cocina', group: 'tipo' },
        { path: '/restaurant/orders', icon: ClipboardList, label: 'Pedidos', group: 'tipo' },
        { path: '__more__', icon: MoreHorizontal, label: 'Más', group: 'sistema' },
      ];
    }
    const type: NavItem[] = [];
    if (config?.features.pos) type.push({ path: '/pos', icon: Store, label: 'POS', group: 'ventas' });
    if (config?.features.tables)
      type.push({ path: '/restaurant/tables', icon: UtensilsCrossed, label: 'Mesas', group: 'tipo' });
    if (config?.type === 'hotel' && (config.features.rooms || config.features.reservations))
      type.push({ path: '/hotel/rooms', icon: Bed, label: 'Hab.', group: 'tipo' });
    if (config?.type === 'services' && (config.features.services || config.features.reservations))
      type.push({ path: '/services', icon: Scissors, label: 'Servicios', group: 'tipo' });
    const foodMenuEnabled = false;
    if (config?.features.inventory || foodMenuEnabled)
      type.push({
        path: '/products',
        icon: Package,
        label: foodMenuEnabled ? 'Menú' : 'Productos',
        group: 'inventario',
      });

    const second: NavItem[] = config?.features.pos
      ? [{ path: '/sales', icon: TrendingUp, label: 'Ventas', group: 'ventas' }]
      : [{ path: '/notifications', icon: Bell, label: 'Alertas', badge: lowStockCount, group: 'sistema' }];

    const notif: NavItem = {
      path: '/notifications',
      icon: Bell,
      label: 'Alertas',
      badge: lowStockCount,
      group: 'sistema',
    };
    const more: NavItem = { path: '__more__', icon: MoreHorizontal, label: 'Más', group: 'sistema' };

    // Sin dedupe, con el POS desactivado entraba dos veces "Alertas"
    // (second + notif): clave repetida en React, doble resaltado y una
    // posición del indicador calculada sobre un total inflado.
    const result: NavItem[] = [];
    for (const item of [...always, ...(type.length ? [type[0]] : []), ...second, notif, more]) {
      if (item.path !== '__more__' && result.some(existing => existing.path === item.path)) continue;
      result.push(item);
    }
    return result.slice(0, 5);
  };

  const mobileBottomItems = getMobileBottomItems().filter(item => {
    if (item.path === '__more__') return true;
    if (!visibleByChoice(item.path)) return false;
    const hasRoutePermission = canAccessPath(
      item.path,
      user?.role,
      config,
      user?.customRoleId ? (user.permissions ?? []) : undefined,
    );
    const hasAlertSourcePermission =
      item.path !== '/notifications' ||
      !user?.customRoleId ||
      Boolean(user.permissions?.some(permission => ['catalog.view', 'sales.view'].includes(permission)));
    return hasRoutePermission && hasAlertSourcePermission;
  });

  // El mesero usa su propia barra de dos pestañas pegada al borde inferior.
  const hideGlobalMobileNav = location.pathname === '/restaurant/waiter';

  const groupLabels: Record<string, string> = {
    general: 'General',
    ventas: 'Ventas',
    tipo:
      config?.type === 'restaurant'
        ? 'Negocio de comidas'
        : config?.type === 'hotel'
          ? 'Hotel'
          : config?.type === 'services'
            ? 'Servicios'
            : config?.type === 'warehouse'
              ? 'Almacén'
              : 'Módulo',
    inventario: 'Inventario',
    sistema: 'Sistema',
  };

  const groups = Array.from(new Set(navItems.map(i => i.group!)));

  const isActive = (path: string) => location.pathname === path || location.pathname.startsWith(path + '/');

  const activeMobileIndex = mobileBottomItems.findIndex(item => item.path !== '__more__' && isActive(item.path));

  /**
   * Desempate entre entradas con la misma ruta: sin él, "Pedidos / Preparación"
   * y "Domicilios" (ambos en /restaurant/kitchen) quedaban marcados a la vez y
   * el indicador siempre medía el primero, con lo que pulsar "Domicilios" no
   * producía ningún cambio visible.
   */
  const activeNavItems = navItems.filter(item => isActive(item.path));
  // Si la ruta actual coincide con un módulo y con una de sus secciones
  // (/warehouse y /warehouse/entries), gana siempre la ruta más específica.
  // Antes se elegía el primer elemento del menú, así que al recargar una
  // subpágina el resaltado se quedaba en el módulo padre.
  const activeNavItem = activeNavItems.reduce<NavItem | null>((selected, item) => {
    if (!selected) return item;
    if (item.path.length !== selected.path.length) {
      return item.path.length > selected.path.length ? item : selected;
    }
    return item.label === activeNavLabel ? item : selected;
  }, null);
  const isActiveNavItem = (item: NavItem) =>
    activeNavItem !== null && activeNavItem.path === item.path && activeNavItem.label === item.label;
  // Firma estable del menú: sirve para volver a medir el indicador cuando
  // cambian los enlaces (permisos o tipo de negocio) aunque el número sea igual.
  const navSignature = navItems.map(item => `${item.path}|${item.label}`).join(';');

  /**
   * El indicador vive dentro del <nav> que tiene scroll, así que su `top` se
   * expresa en coordenadas de contenido y hay que medir el ítem activo sumando
   * el scroll del contenedor. Midiendo solo en viewport el indicador quedaba
   * desplazado tantos píxeles como el scroll: al navegar a los últimos ítems
   * (Domicilios, Configuración) no llegaba y se posicionaba sobre otros.
   */
  useLayoutEffect(() => {
    const measure = () => {
      const nav = document.querySelector<HTMLElement>('[data-sidebar-nav="true"]');
      if (!nav) {
        setSidebarIndicator(null);
        return;
      }
      const link = nav.querySelector<HTMLElement>('[data-sidebar-active="true"]');
      if (!link || link.offsetParent === null) {
        setSidebarIndicator(null);
        return;
      }

      // Trae el enlace activo a la vista desplazando solo el <nav>. Usar
      // scrollIntoView también podía desplazar el contenido principal y dejar
      // la pantalla a mitad de página.
      const navRect = nav.getBoundingClientRect();
      const linkRect = link.getBoundingClientRect();
      const linkTop = linkRect.top - navRect.top + nav.scrollTop;
      const linkBottom = linkTop + linkRect.height;
      const edge = 8;
      if (linkTop < nav.scrollTop + edge) {
        nav.scrollTop = Math.max(0, linkTop - edge);
      } else if (linkBottom > nav.scrollTop + nav.clientHeight - edge) {
        nav.scrollTop = Math.max(0, linkBottom - nav.clientHeight + edge);
      }

      const measuredRect = link.getBoundingClientRect();
      const to = { top: measuredRect.top - navRect.top + nav.scrollTop, height: measuredRect.height };
      const from = lastSidebarIndicator;
      lastSidebarIndicator = to;
      setSidebarIndicator(previous =>
        previous && previous.to.top === to.top && previous.to.height === to.height ? previous : { from, to },
      );
    };
    // activeNavLabel entra como dependencia: al pulsar un segundo enlace de la
    // misma ruta (Domicilios sobre Pedidos) la URL no cambia, pero el ítem
    // activo sí, y hay que volver a medir.
    measure();
    const nav = document.querySelector<HTMLElement>('[data-sidebar-nav="true"]');
    const resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    if (nav) resizeObserver?.observe(nav);
    window.addEventListener('resize', measure);
    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [location.pathname, sidebarCollapsed, activeNavItem?.path, activeNavItem?.label, navSignature]);

  // El drawer móvil siempre empezaba arriba: si la ruta activa estaba al final
  // del menú (Configuración de bodega), había que bajar a buscarla. Al abrirlo,
  // desplazamos solo su propia lista hasta el enlace activo.
  useLayoutEffect(() => {
    if (!mobileSidebarOpen) return;
    const drawer = document.querySelector<HTMLElement>('[data-mobile-sidebar="true"]');
    const nav = drawer?.querySelector<HTMLElement>('nav');
    const link = nav?.querySelector<HTMLElement>('[data-mobile-nav-active="true"]');
    if (!nav || !link) return;
    const navRect = nav.getBoundingClientRect();
    const linkRect = link.getBoundingClientRect();
    const linkTop = linkRect.top - navRect.top + nav.scrollTop;
    const linkBottom = linkTop + linkRect.height;
    const edge = 8;
    if (linkTop < nav.scrollTop + edge) {
      nav.scrollTop = Math.max(0, linkTop - edge);
    } else if (linkBottom > nav.scrollTop + nav.clientHeight - edge) {
      nav.scrollTop = Math.max(0, linkBottom - nav.clientHeight + edge);
    }
  }, [mobileSidebarOpen, location.pathname, activeNavItem?.path, activeNavItem?.label]);

  // La barra inferior recuerda el último índice activo para poder deslizarse.
  useLayoutEffect(() => {
    if (activeMobileIndex >= 0) lastBottomIndicatorIndex = activeMobileIndex;
  }, [activeMobileIndex]);

  /*
   * Se invoca como función de render (SidebarContent({...})) y no como
   * <SidebarContent />: al estar definido dentro de este componente, cada render
   * crea una función nueva y React trataría su JSX como otro tipo, remontando el
   * <nav>, el indicador y los badges en cada navegación. Llamándolo directamente
   * su árbol se reconcilia dentro del marco y el nodo DOM persiste entre rutas.
   */
  const SidebarContent = ({ collapsed, withIndicator = false }: { collapsed: boolean; withIndicator?: boolean }) => {
    return (
      <div className="flex flex-col h-full py-4">
        {/* Logo */}
        <div className={`flex items-center gap-3 px-4 py-2 mb-4 ${collapsed ? 'justify-center' : ''}`}>
          <div
            className="app-brand-mark w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 text-white"
            style={{ background: 'linear-gradient(135deg, #FF5A1F, #FF3D00)' }}
          >
            <Warehouse className="text-white" size={20} />
          </div>
          {!collapsed && (
            <div className="overflow-hidden">
              <p className="font-bold text-sm text-sidebar-foreground leading-tight">Manager Stock Pro</p>
              <p className="text-xs text-sidebar-foreground/60 truncate">
                {config ? (config.foodConfig?.displayLabel ?? BUSINESS_LABELS[config.type]) : 'Sistema'}
              </p>
            </div>
          )}
        </div>

        {/* Nav groups */}
        <nav className="relative flex-1 overflow-y-auto px-3" data-sidebar-nav={withIndicator ? 'true' : undefined}>
          {/* Un solo indicador: se dibuja detrás de la lista y se desliza hasta
              el enlace activo. Antes se renderizaba dentro de cada enlace, así
              que aparecía una pieza de cristal en varios ítems a la vez. */}
          {withIndicator && sidebarIndicator && (
            <motion.span
              aria-hidden="true"
              className="app-nav-indicator pointer-events-none absolute left-3 right-3 z-0 rounded-xl"
              initial={false}
              animate={{ top: sidebarIndicator.to.top, height: sidebarIndicator.to.height }}
              transition={{ type: 'tween', duration: 0.2, ease: 'easeInOut' }}
            />
          )}
          <div className={`relative z-10 ${collapsed ? 'space-y-0.5' : 'space-y-1'}`}>
            {groups.map((group, gi) => (
              <div key={group}>
                {gi > 0 && !collapsed && (
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/40 px-2 pt-4 pb-1">
                    {groupLabels[group]}
                  </p>
                )}
                {gi > 0 && collapsed && <div className="h-px bg-sidebar-border my-1 mx-2" />}
                {navItems
                  .filter(i => i.group === group)
                  .map(item => {
                    const Icon = item.icon;
                    const active = isActiveNavItem(item);
                    return (
                      <Link
                        key={`${item.path}|${item.label}`}
                        to={item.path}
                        onClick={() => {
                          setActiveNavLabel(item.label);
                          // Cierra el drawer incluso cuando el enlace comparte
                          // ruta con otro (Pedidos / Domicilios): la URL no cambia,
                          // pero el menú móvil debe desaparecer al elegir.
                          setMobileSidebarOpen(false);
                          setShowMoreMenu(false);
                        }}
                        title={collapsed ? item.label : undefined}
                        data-sidebar-active={active && withIndicator ? 'true' : undefined}
                        data-mobile-nav-active={active ? 'true' : undefined}
                        style={active ? { color: 'var(--nav-active-fg)' } : undefined}
                        className={`
                        flex items-center gap-3 rounded-xl text-sm font-medium transition-colors duration-200 group relative
                        ${
                          active
                            ? 'font-semibold'
                            : 'text-sidebar-foreground/65 hover:text-sidebar-foreground hover:bg-sidebar-accent'
                        }
                        ${collapsed ? 'min-h-[40px] justify-center px-0' : 'min-h-[44px] px-3'}
                      `}
                      >
                        <Icon size={22} className="flex-shrink-0 relative z-10" />
                        {!collapsed && <span className="flex-1 relative z-10">{item.label}</span>}
                        {!collapsed && item.badge && item.badge > 0 ? (
                          <span className="pop-in bg-red-500 text-white text-[10px] h-5 min-w-5 flex items-center justify-center px-1 rounded-full relative z-10">
                            {item.badge}
                          </span>
                        ) : null}
                        {collapsed && item.badge && item.badge > 0 ? (
                          <span className="pop-in absolute top-1 right-1 w-4 h-4 bg-red-500 text-white text-[9px] rounded-full flex items-center justify-center relative z-10">
                            {item.badge}
                          </span>
                        ) : null}
                      </Link>
                    );
                  })}
              </div>
            ))}
          </div>
        </nav>

        {/* User + logout */}
        <div className="mt-2 border-t border-sidebar-border px-3 pt-2 pb-2">
          <button
            onClick={() => setCustomizingNav(true)}
            className={`w-full flex items-center gap-3 py-2 rounded-xl text-sidebar-foreground/60 hover:text-sidebar-foreground hover:bg-sidebar-accent transition-all duration-200 ${collapsed ? 'min-h-[40px] justify-center px-0' : 'min-h-[44px] px-3'}`}
            title="Personalizar menú"
          >
            <SlidersHorizontal size={22} />
            {!collapsed && <span>Personalizar menú</span>}
          </button>
          <button
            onClick={handleLogout}
            className={`w-full flex items-center gap-3 py-2 rounded-xl text-sidebar-foreground/60 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 transition-all duration-200 ${collapsed ? 'min-h-[40px] justify-center px-0' : 'min-h-[44px] px-3'}`}
            title="Cerrar sesión"
          >
            <LogOut size={22} />
            {!collapsed && <span>Cerrar sesión</span>}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="app-shell flex h-screen overflow-hidden">
      <WelcomeTour />
      <NavCustomizeDialog
        open={customizingNav}
        onClose={() => setCustomizingNav(false)}
        items={allowedNavItems}
        groupLabels={groupLabels}
      />
      {/* ── Desktop sidebar ── */}
      <aside
        className={`app-sidebar hidden lg:flex flex-col overflow-hidden rounded-2xl transition-all duration-300 flex-shrink-0 m-4 ${sidebarCollapsed ? 'w-16 app-sidebar-collapsed' : 'w-64'}`}
      >
        {SidebarContent({ collapsed: sidebarCollapsed, withIndicator: true })}
      </aside>

      {/* ── Mobile sidebar overlay ── */}
      <AnimatePresence>
        {mobileSidebarOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="lg:hidden fixed inset-0 bg-black/50 z-40"
              onClick={() => setMobileSidebarOpen(false)}
            />
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label="Menú de navegación"
              data-mobile-sidebar="true"
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: 'spring', stiffness: 300, damping: 30 }}
              className="app-mobile-drawer lg:hidden fixed left-0 top-0 bottom-0 m-3 w-64 overflow-hidden rounded-2xl border border-sidebar-border z-50 flex flex-col"
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-border">
                <span className="font-bold text-sm text-foreground">Menú</span>
                <button
                  onClick={() => setMobileSidebarOpen(false)}
                  aria-label="Cerrar menú"
                  className="p-2 rounded-lg hover:bg-accent"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="flex-1 overflow-hidden">{SidebarContent({ collapsed: false })}</div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* ── Main area ── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Header */}
        <header className="app-header flex-shrink-0 h-14 mx-3 sm:mx-4 mt-4 rounded-full flex items-center px-3 sm:px-6 gap-2 sm:gap-3 z-10">
          {/* Mobile hamburger */}
          <button
            onClick={() => setMobileSidebarOpen(true)}
            aria-label="Abrir menú"
            aria-expanded={mobileSidebarOpen}
            className="lg:hidden p-2 rounded-full hover:bg-accent text-muted-foreground"
          >
            <Menu size={20} />
          </button>

          {/* Desktop sidebar collapse */}
          <button
            onClick={() => setSidebarCollapsed(c => !c)}
            className="hidden lg:flex p-2 rounded-full hover:bg-accent text-muted-foreground transition-colors"
            title={sidebarCollapsed ? 'Expandir menú' : 'Colapsar menú'}
          >
            {sidebarCollapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
          </button>

          {/* Breadcrumb / page title area */}
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-foreground truncate hidden sm:block">
              {config?.name || 'Manager Stock'}
            </p>
          </div>

          {/* Punto de conexión: verde conectado, rojo sin conexión, gris mientras se verifica. */}
          <div
            data-tour="conexion"
            role="status"
            aria-label={
              databaseConnected === null
                ? 'Verificando la conexión'
                : databaseConnected
                  ? 'Conectado al servidor'
                  : 'Sin conexión con el servidor'
            }
            title={
              databaseConnected === null
                ? 'Verificando la conexión…'
                : databaseConnected
                  ? 'Conectado: las operaciones se guardan en el servidor.'
                  : 'Sin conexión con el servidor. En el punto de venta puedes seguir vendiendo en efectivo o con pago digital: las ventas se envían al volver la conexión.'
            }
            className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full"
          >
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                databaseConnected === null
                  ? 'bg-gray-400'
                  : databaseConnected
                    ? 'bg-emerald-500 shadow-[0_0_0_3px_rgba(16,185,129,0.2)]'
                    : 'bg-red-500 shadow-[0_0_0_3px_rgba(239,68,68,0.25)]'
              }`}
            />
          </div>

          <InstallAppButton />

          {/* Empresa selector (desktop) */}
          <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-full border border-border bg-background text-xs font-medium text-muted-foreground">
            <Building2 size={14} className="text-primary" />
            <span>{config?.name || 'Negocio principal'}</span>
          </div>

          {/* Foto del dueño (solo interfaz). */}
          {/* Appearance controls are business-wide and therefore owner-only. */}
          {user?.role === 'owner' && (
            <button
              onClick={handleThemeToggle}
              className="p-2 rounded-full hover:bg-accent text-muted-foreground transition-colors"
              title={isDark ? 'Modo claro' : 'Modo oscuro'}
              aria-label={isDark ? 'Activar tema claro' : 'Activar tema oscuro'}
            >
              {isDark ? <Sun size={18} className="text-amber-300" /> : <Moon size={18} />}
            </button>
          )}

          {/* POS shortcut is visible only if the current role is authorized. */}
          {canAccessPath('/pos', user?.role, config, user?.customRoleId ? (user.permissions ?? []) : undefined) && (
            <button
              onClick={() => navigate('/pos')}
              className="p-2 rounded-full hover:bg-accent text-muted-foreground hover:text-primary transition-colors"
              title="Abrir punto de venta"
              aria-label="Abrir punto de venta"
            >
              <Barcode size={18} />
            </button>
          )}

          {/* Notifications are only displayed when the role can open the alert center. */}
          {navItems.some(item => item.path === '/notifications') && (
            <button
              onClick={() => navigate('/notifications')}
              className="relative p-2 rounded-full hover:bg-accent text-muted-foreground transition-colors"
              aria-label="Abrir notificaciones"
            >
              <Bell size={18} />
              {lowStockCount > 0 && (
                <span className="pop-in absolute top-1 right-1 w-4 h-4 bg-red-500 text-white text-[9px] rounded-full flex items-center justify-center font-bold">
                  {lowStockCount}
                </span>
              )}
            </button>
          )}

          <button
            onClick={() => navigate('/account')}
            className="p-2 rounded-full hover:bg-accent text-muted-foreground transition-colors"
            title="Mi cuenta"
            aria-label="Mi cuenta"
          >
            <UserRound size={18} />
          </button>
        </header>

        {/* Content: cada pantalla se monta al navegar y sus tarjetas/bloques entran animados */}
        <main ref={mainRef} className="flex-1 overflow-y-auto">
          {databaseConnected === false && (
            <div
              role="status"
              className="flex items-center justify-center gap-2 border-b border-amber-300/60 bg-amber-50 px-4 py-2 text-center text-xs font-medium text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/60 dark:text-amber-100"
            >
              <WifiOff size={14} className="shrink-0" aria-hidden="true" />
              <span>
                Sin conexión: ves los últimos datos guardados en este equipo. Las ventas y las acciones del día a día se
                guardan aquí y se envían solas al volver internet; lo demás necesita conexión.
              </span>
            </div>
          )}
          <div
            className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 ${hideGlobalMobileNav ? 'pb-0' : 'pb-24'} lg:pb-6`}
          >
            {user && <OfflinePending userId={user.id} />}
            {children}
          </div>
        </main>
      </div>

      {/* ── Mobile bottom tab bar ── */}
      {!hideGlobalMobileNav && (
        <nav className="app-mobile-nav lg:hidden fixed bottom-0 left-0 right-0 z-30 pb-safe">
          <div className="relative flex">
            {/* Indicador compartido: se desliza hasta la pestaña activa. */}
            {activeMobileIndex >= 0 && (
              <motion.span
                aria-hidden="true"
                className="pointer-events-none absolute top-0 h-0.5 w-8 -translate-x-1/2 rounded-b-full bg-primary"
                initial={{
                  left: `${(((lastBottomIndicatorIndex ?? activeMobileIndex) + 0.5) / mobileBottomItems.length) * 100}%`,
                }}
                animate={{ left: `${((activeMobileIndex + 0.5) / mobileBottomItems.length) * 100}%` }}
                transition={{ type: 'spring', stiffness: 300, damping: 30 }}
              />
            )}
            {mobileBottomItems.map(item => {
              const Icon = item.icon;
              const isMore = item.path === '__more__';
              const active = !isMore && isActive(item.path);

              if (isMore) {
                return (
                  <button
                    key="more"
                    onClick={() => setShowMoreMenu(m => !m)}
                    aria-label="Más opciones"
                    aria-expanded={showMoreMenu}
                    className={`flex-1 flex flex-col items-center justify-center py-2 min-h-[56px] text-muted-foreground`}
                  >
                    <MoreHorizontal size={22} />
                    <span className="text-[10px] mt-0.5">Más</span>
                  </button>
                );
              }

              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`flex-1 flex flex-col items-center justify-center py-2 min-h-[56px] transition-colors relative ${
                    active ? 'text-primary' : 'text-muted-foreground'
                  }`}
                >
                  <div className="relative">
                    <Icon size={22} />
                    {item.badge && item.badge > 0 ? (
                      <span className="pop-in absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white text-[9px] rounded-full flex items-center justify-center">
                        {item.badge}
                      </span>
                    ) : null}
                  </div>
                  <span className="text-[10px] mt-0.5 font-medium">{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}

      {/* Mobile "Más" drawer */}
      <AnimatePresence>
        {showMoreMenu && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="lg:hidden fixed inset-0 bg-black/40 z-40"
              onClick={() => setShowMoreMenu(false)}
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Más opciones de navegación"
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 300, damping: 30 }}
              className="app-mobile-drawer lg:hidden fixed bottom-0 left-0 right-0 max-h-[85vh] overflow-y-auto border-t border-sidebar-border z-50 rounded-t-2xl pb-safe"
            >
              <div className="p-4">
                <div className="w-10 h-1 bg-border rounded-full mx-auto mb-4" />
                <p className="text-xs font-semibold text-muted-foreground mb-3 uppercase tracking-wider">
                  Más opciones
                </p>
                <div className="grid grid-cols-3 gap-3">
                  {navItems
                    .filter(i => !mobileBottomItems.some(m => m.path === i.path) && i.path !== '__more__')
                    .map(item => {
                      const Icon = item.icon;
                      return (
                        <Link
                          key={`${item.path}|${item.label}`}
                          to={item.path}
                          onClick={() => {
                            setActiveNavLabel(item.label);
                            setShowMoreMenu(false);
                          }}
                          className="flex flex-col items-center gap-1 p-3 rounded-3xl bg-accent hover:bg-accent transition-colors"
                        >
                          <Icon
                            size={20}
                            className={isActiveNavItem(item) ? 'text-primary' : 'text-muted-foreground'}
                          />
                          <span className="text-[10px] text-center text-foreground font-medium leading-tight">
                            {item.label}
                          </span>
                        </Link>
                      );
                    })}
                </div>
                <div className="mt-4 flex gap-2">
                  {user?.role === 'owner' && (
                    <button
                      onClick={handleThemeToggle}
                      className="flex-1 flex items-center justify-center gap-2 p-3 rounded-3xl bg-accent text-sm text-muted-foreground"
                    >
                      {isDark ? <Sun size={16} className="text-amber-300" /> : <Moon size={16} />}
                      <span>{isDark ? 'Modo claro' : 'Modo oscuro'}</span>
                    </button>
                  )}
                  <button
                    onClick={handleLogout}
                    className="flex-1 flex items-center justify-center gap-2 p-3 rounded-3xl bg-destructive/10 text-sm text-red-600"
                  >
                    <LogOut size={16} />
                    <span>Salir</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * Shell persistente: monta la interfaz (sidebar, header y barra inferior) UNA sola
 * vez y marca a los <Layout> de cada página como anidados, de modo que sean
 * transparentes. Así los indicadores se deslizan con continuidad entre rutas y el
 * contenido puede animar su entrada/salida sin volver a montar el marco.
 */
export function LayoutChromeHost({ children }: LayoutProps) {
  return (
    <ChromeContext.Provider value={true}>
      <LayoutShell>{children}</LayoutShell>
    </ChromeContext.Provider>
  );
}

/**
 * Envoltura que usan las páginas: fuera del shell monta la interfaz completa
 * (comportamiento de siempre) y dentro del shell solo devuelve el contenido.
 */
export function Layout({ children }: LayoutProps) {
  const nested = useContext(ChromeContext);
  if (nested) return <>{children}</>;
  return <LayoutShell>{children}</LayoutShell>;
}
