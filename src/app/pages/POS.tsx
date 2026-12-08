import { uniqueRestaurantId } from '../utils/restaurantStorage';
import { SavedCarts } from '../components/SavedCarts';
import { CustomerPicker } from '../components/CustomerPicker';
import { OptionPicker } from '../components/OptionPicker';
import {
  groupsForProduct,
  listOptionGroups,
  optionsLabel,
  optionsPrice,
  type OptionGroup,
} from '../services/productOptions';
import { customerCredit, type Customer, type CustomerCredit } from '../services/commerce';
import { useEffect, useRef, useState } from 'react';
import { Layout } from '../components/Layout';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Badge } from '../components/ui/badge';
import { Separator } from '../components/ui/separator';
import {
  Search,
  Plus,
  Minus,
  Trash2,
  ShoppingCart,
  CreditCard,
  Banknote,
  Package,
  Smartphone,
  X,
  Check,
  Barcode,
  ScanLine,
  Users,
  Percent,
  Lock,
  Unlock,
  DollarSign,
  Split,
  Printer,
  MessageCircle,
  Mail,
  Star,
  NotebookPen,
} from 'lucide-react';
import type { Product } from '../utils/types';
import {
  dataService,
  DIGITAL_PROVIDERS,
  type DigitalProvider,
  type CashSessionRecord,
  type CreateSaleInput,
  OfflineError,
} from '../services/dataService';
import {
  canSellOffline,
  offlineSales,
  OFFLINE_SALES_EVENT,
  queueOfflineSale,
  type OfflineSale,
} from '../services/offlineSales';
import { useAuth } from '../context/AuthContext';
import { canPerformAction } from '../security/permissions';
import { useBusiness } from '../context/BusinessContext';
import { toast } from 'sonner';
import { imagesEnabled, productImageUrl } from '../utils/productImage';
import { toastError } from '../utils/notifications';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '../components/ui/dialog';
import { BarcodeScanner } from '../components/BarcodeScanner';
import { QuickProductForm } from '../components/QuickProductForm';
import { ScanStatus, type ScanResult } from '../components/ScanStatus';
import { findProductByCode, looksLikeCode } from '../utils/scanCode';
import { useScannerKeys, useScannerTarget } from '../utils/useScannerKeys';
import { quickCashAmounts } from '../utils/quickCash';
import { formatMoney as money } from '../utils/restaurantFormat';
import { tillBreakdown } from '../utils/paymentLabel';

interface CartItem {
  productId: string;
  name: string;
  price: number;
  quantity: number;
  sku: string;
  discount: number; // percentage 0-100
  /** Chosen menu options; the price above already includes them. */
  options?: string[];
  optionsLabel?: string;
  /** Identifies the line: product plus options. Lines without options use the product id (older saved carts too). */
  lineKey?: string;
}

const keyOf = (item: CartItem) => item.lineKey ?? item.productId;

interface SplitPayment {
  method: 'cash' | 'card' | 'digital' | 'credit';
  amount: number;
  provider?: DigitalProvider | null;
}

const providerLabel = (id?: string | null) => DIGITAL_PROVIDERS.find(p => p.id === id)?.label ?? '';

interface PendingPayment {
  request: CreateSaleInput;
  received: number;
}

export function POS() {
  const { config } = useBusiness();
  const { user } = useAuth();
  const pendingKey = `pos_pending:${user?.businessId}:${user?.id}`;
  const [pendingPayment, setPendingPayment] = useState<PendingPayment | null>(() => {
    try {
      return JSON.parse(localStorage.getItem(pendingKey) || 'null');
    } catch {
      return null;
    }
  });
  const favoriteKey = `pos_favorites:${user?.businessId}:${user?.id}`;
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(favoriteKey) || '[]');
    } catch {
      return [];
    }
  });
  const [products, setProducts] = useState<Product[]>([]);
  const [processingPayment, setProcessingPayment] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  // Copia al día del carrito: dos lecturas seguidas no deben partir de la misma versión vieja.
  const cartRef = useRef(cart);
  cartRef.current = cart;
  const [optionGroups, setOptionGroups] = useState<OptionGroup[]>([]);
  const [picking, setPicking] = useState<{ product: Product; quantity: number } | null>(null);
  useEffect(() => {
    listOptionGroups()
      .then(setOptionGroups)
      .catch(() => setOptionGroups([]));
  }, []);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card' | 'digital' | 'split' | 'credit' | null>(null);
  const [showReceipt, setShowReceipt] = useState(false);
  const [receiptData, setReceiptData] = useState<any>(null);
  const [cashReceived, setCashReceived] = useState('');
  const [showScanner, setShowScanner] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [credit, setCredit] = useState<CustomerCredit | null>(null);
  const [globalDiscount, setGlobalDiscount] = useState(0);
  const [splitPayments, setSplitPayments] = useState<SplitPayment[]>([]);
  const [digitalProvider, setDigitalProvider] = useState<DigitalProvider | null>(null);
  const [digitalReference, setDigitalReference] = useState('');
  const [openingAmount, setOpeningAmount] = useState('');
  const [showOpenTurn, setShowOpenTurn] = useState(true);
  const [showCloseTurn, setShowCloseTurn] = useState(false);
  const [closingAmount, setClosingAmount] = useState('');
  const [cashSession, setCashSession] = useState<CashSessionRecord | null>(null);
  const [queued, setQueued] = useState<OfflineSale[]>(() => (user ? offlineSales(user.id) : []));
  useEffect(() => {
    if (!user) return;
    const refresh = () => setQueued(offlineSales(user.id));
    window.addEventListener(OFFLINE_SALES_EVENT, refresh);
    return () => window.removeEventListener(OFFLINE_SALES_EVENT, refresh);
  }, [user]);
  const [savingSession, setSavingSession] = useState(false);
  const [editingDiscount, setEditingDiscount] = useState<string | null>(null);
  const [discountInput, setDiscountInput] = useState('');
  const [showGlobalDiscount, setShowGlobalDiscount] = useState(false);
  const [activeCategory, setActiveCategory] = useState('Todos');
  const [scan, setScan] = useState<ScanResult | null>(null);
  const [creatingCode, setCreatingCode] = useState<string | null>(null);

  const TAX_RATE = config?.taxRate ?? dataService.defaultTaxRate;

  useEffect(() => {
    let active = true;
    void dataService
      .getProducts()
      .then(list => {
        if (!active) return;
        setProducts(list.filter(p => p.productType !== 'ingredient' && p.productType !== 'supplies'));
      })
      .catch(error => toastError(error, 'No se pudo cargar el catálogo.'));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void dataService
      .getCurrentCashSession()
      .then(session => {
        if (!active) return;
        setCashSession(session);
        setShowOpenTurn(!session || session.status !== 'open');
      })
      .catch(error => toastError(error, 'No se pudo consultar el turno de caja.'));
    return () => {
      active = false;
    };
  }, []);

  const handleOpenTurn = async () => {
    const amount = Number(openingAmount);
    if (!Number.isFinite(amount) || amount < 0) {
      toast.error('Ingresa un monto inicial válido.');
      return;
    }
    setSavingSession(true);
    try {
      const session = await dataService.openCashSession(amount, user?.name || 'Usuario local');
      setCashSession(session);
      setShowOpenTurn(false);
      toast.success('Turno de caja abierto.', { description: `Base inicial: ${money(amount)}` });
    } catch (error) {
      toastError(error, 'No se pudo abrir el turno.');
    } finally {
      setSavingSession(false);
    }
  };

  const handleCloseTurn = async () => {
    if (!cashSession) {
      toast.error('No hay un turno abierto.');
      return;
    }
    if (cart.length) {
      toast.error('Termina o vacía la venta actual antes de cerrar caja.');
      return;
    }
    if (queued.some(sale => sale.request.cashSessionId === cashSession.id)) {
      toast.error('Hay ventas hechas sin conexión que no se han enviado. Envíalas antes de cerrar caja.');
      return;
    }
    const amount = Number(closingAmount);
    if (!Number.isFinite(amount) || amount < 0) {
      toast.error('Ingresa el efectivo contado en caja.');
      return;
    }
    setSavingSession(true);
    try {
      const result = await dataService.closeCashSession(cashSession.id, amount);
      toast.success('Turno de caja cerrado.', {
        description: [
          `Esperado en efectivo: ${money(result.expectedAmount || 0)} · Diferencia: ${money(result.difference || 0)}`,
          tillBreakdown(result.breakdown),
        ]
          .filter(Boolean)
          .join(' — '),
        duration: 15000,
      });
      setCashSession(null);
      setShowCloseTurn(false);
      setShowOpenTurn(true);
      setOpeningAmount('');
      setClosingAmount('');
      clearCart();
    } catch (error) {
      toastError(error, 'No se pudo cerrar caja.');
    } finally {
      setSavingSession(false);
    }
  };

  const categories = ['Todos', 'Favoritos', ...Array.from(new Set(products.map(p => p.category)))];

  const filteredProducts = products.filter(product => {
    const matchSearch =
      product.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      product.sku.toLowerCase().includes(searchTerm.toLowerCase()) ||
      product.category.toLowerCase().includes(searchTerm.toLowerCase());
    const matchCat =
      activeCategory === 'Todos' ||
      (activeCategory === 'Favoritos' ? favorites.includes(product.id) : product.category === activeCategory);
    return matchSearch && matchCat;
  });
  const showPhotos = imagesEnabled(config);

  const productQuantity = (productId: string, items: CartItem[] = cartRef.current) =>
    items.reduce((sum, item) => sum + (item.productId === productId ? item.quantity : 0), 0);

  /** Qué pasó: se añadió, faltan existencias o primero hay que elegir opciones. */
  const addToCart = (product: Product, quantity = 1, options?: string[]): 'added' | 'noStock' | 'options' => {
    const groups = groupsForProduct(optionGroups, product.id);
    if (!options && groups.length) {
      setPicking({ product, quantity });
      return 'options';
    }
    const chosen = [...(options ?? [])].sort();
    const key = chosen.length ? `${product.id}|${chosen.join(',')}` : product.id;
    // Stock is shared by every line of the product, whatever its options.
    if (productQuantity(product.id) + quantity > product.stock) {
      toast.error(product.stock < 1 ? 'Producto sin stock' : 'Sin stock suficiente');
      return 'noStock';
    }
    const current = cartRef.current;
    const next = current.some(item => keyOf(item) === key)
      ? current.map(item => (keyOf(item) === key ? { ...item, quantity: item.quantity + quantity } : item))
      : [
          ...current,
          {
            productId: product.id,
            name: product.name,
            price: product.price + optionsPrice(groups, chosen),
            quantity,
            sku: product.sku,
            discount: 0,
            options: chosen,
            optionsLabel: optionsLabel(groups, chosen),
            lineKey: key,
          },
        ];
    cartRef.current = next;
    setCart(next);
    return 'added';
  };

  const updateQuantity = (key: string, delta: number) => {
    const cartItem = cart.find(item => keyOf(item) === key);
    const product = products.find(p => p.id === cartItem?.productId);
    if (!product || !cartItem) return;
    const newQty = cartItem.quantity + delta;
    if (newQty < 1) {
      removeFromCart(key);
      return;
    }
    if (productQuantity(product.id) + delta > product.stock) {
      toast.error('Sin stock suficiente');
      return;
    }
    setCart(cart.map(item => (keyOf(item) === key ? { ...item, quantity: newQty } : item)));
  };

  const removeFromCart = (key: string) => setCart(cart.filter(item => keyOf(item) !== key));
  const clearCart = () => {
    setCart([]);
    setPaymentMethod(null);
    setCashReceived('');
    setCustomerName('');
    setCustomer(null);
    setGlobalDiscount(0);
    setSplitPayments([]);
    setDigitalProvider(null);
    setDigitalReference('');
  };

  const setItemDiscount = (key: string, discount: number) => {
    setCart(
      cart.map(item => (keyOf(item) === key ? { ...item, discount: Math.min(100, Math.max(0, discount)) } : item)),
    );
  };

  const itemSubtotal = (item: CartItem) => item.price * item.quantity * (1 - item.discount / 100);
  const subtotal = cart.reduce((sum, item) => sum + itemSubtotal(item), 0);
  const discountAmount = subtotal * (globalDiscount / 100);
  const afterDiscount = subtotal - discountAmount;
  const tax = afterDiscount * TAX_RATE;
  const total = afterDiscount + tax;
  const cartUnits = cart.reduce((sum, item) => sum + item.quantity, 0);

  // Keyboard shortcuts for the cashier: F2 search, F4 charge (a disabled button ignores the click).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'F2') {
        event.preventDefault();
        document.getElementById('pos-search')?.focus();
      }
      if (event.key === 'F4') {
        event.preventDefault();
        document.getElementById('pos-charge')?.click();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const splitTotal = splitPayments.reduce((sum, p) => sum + p.amount, 0);
  const splitRemaining = total - splitTotal;

  const usesCredit =
    paymentMethod === 'credit' || (paymentMethod === 'split' && splitPayments.some(sp => sp.method === 'credit'));
  useEffect(() => {
    setCredit(null);
    if (!usesCredit || !customer) return;
    let active = true;
    customerCredit(customer.id)
      .then(result => active && setCredit(result))
      .catch(error => active && toastError(error, 'No fue posible consultar el cupo de fiado.'));
    return () => {
      active = false;
    };
  }, [usesCredit, customer]);

  const handlePayment = async () => {
    if (processingPayment) return;
    if (!pendingPayment) {
      if (!paymentMethod) {
        toast.error('Selecciona un método de pago');
        return;
      }
      if (cart.length === 0) {
        toast.error('El carrito está vacío');
        return;
      }
      if (paymentMethod === 'cash') {
        const received = parseFloat(cashReceived);
        if (isNaN(received) || received < total) {
          toast.error('Monto recibido insuficiente');
          return;
        }
      }
      if (paymentMethod === 'split' && Math.abs(splitTotal - total) > 0.01) {
        toast.error('El pago dividido no cubre el total');
        return;
      }
      if (usesCredit && !customer) {
        toast.error('Elige un cliente registrado para vender fiado.');
        return;
      }
      const digitalWithoutProvider =
        (paymentMethod === 'digital' && !digitalProvider) ||
        (paymentMethod === 'split' && splitPayments.some(sp => sp.method === 'digital' && !sp.provider));
      if (digitalWithoutProvider) {
        toast.error('Elige el proveedor del pago digital (Nequi, Daviplata, Bre-B u otro).');
        return;
      }
    }
    setProcessingPayment(true);
    try {
      const pending: PendingPayment = pendingPayment || {
        received: paymentMethod === 'cash' ? Number(cashReceived) : total,
        request: {
          items: cart.map(item => ({
            productId: item.productId,
            quantity: item.quantity,
            discountPercent: item.discount,
            ...(item.options?.length ? { options: item.options } : {}),
          })),
          customer: customerName || 'Cliente general',
          customerId: customer?.id,
          paymentMethod: paymentMethod!,
          idempotencyKey: uniqueRestaurantId('op'),
          globalDiscountPercent: globalDiscount,
          taxRate: TAX_RATE,
          cashSessionId: cashSession?.id,
          payments: paymentMethod === 'split' ? splitPayments : undefined,
          ...(paymentMethod === 'digital'
            ? { paymentProvider: digitalProvider, paymentReference: digitalReference.trim() }
            : {}),
        },
      };
      localStorage.setItem(pendingKey, JSON.stringify(pending));
      setPendingPayment(pending);
      const sale = await dataService.createSale(pending.request);
      localStorage.removeItem(pendingKey);
      setPendingPayment(null);
      void dataService
        .getProducts()
        .then(refreshed =>
          setProducts(refreshed.filter(p => p.productType !== 'ingredient' && p.productType !== 'supplies')),
        )
        .catch(() => toast.error('Venta guardada. Actualiza el catálogo para ver las existencias.'));
      const receipt = {
        id: sale.id,
        invoiceNumber: sale.id,
        date: sale.date,
        customer: sale.customer,
        items: sale.items.map((item, index) => ({
          productId: item.productId,
          lineKey: `${item.productId}-${index}`,
          optionsLabel: (item.options ?? []).map(option => option.name).join(', '),
          name: item.productName,
          sku: item.sku || '',
          price: item.price,
          quantity: item.quantity,
          discount: item.discountPercent,
        })),
        subtotal: sale.subtotal - sale.lineDiscount,
        discountAmount: sale.globalDiscount,
        globalDiscount: pending.request.globalDiscountPercent || 0,
        afterDiscount: sale.subtotal - sale.lineDiscount - sale.globalDiscount,
        tax: sale.tax,
        total: sale.totalPrice,
        paymentMethod: sale.paymentMethod,
        splitPayments: sale.payments || [],
        cashReceived: pending.received,
        change: sale.paymentMethod === 'cash' ? Math.max(0, pending.received - sale.totalPrice) : 0,
      };
      setReceiptData(receipt);
      setShowReceipt(true);
      toast.success('Venta guardada correctamente', { description: `${sale.id} · ${money(sale.totalPrice)}` });
    } catch (error) {
      if (error instanceof OfflineError && user) {
        const request = (JSON.parse(localStorage.getItem(pendingKey) || 'null') as PendingPayment | null)?.request;
        if (request && canSellOffline(request) && canPerformAction(user, 'sales.offline')) {
          queueOfflineSale(user.id, request, total);
          localStorage.removeItem(pendingKey);
          setPendingPayment(null);
          setProducts(prev =>
            prev.map(p => {
              const sold = cart.filter(item => item.productId === p.id).reduce((sum, item) => sum + item.quantity, 0);
              return sold ? { ...p, stock: p.stock - sold } : p;
            }),
          );
          setReceiptData({
            id: request.idempotencyKey,
            invoiceNumber: 'Pendiente de envío',
            offline: true,
            date: new Date().toISOString(),
            customer: request.customer,
            items: cart.map((item, index) => ({ ...item, lineKey: `${item.productId}-${index}` })),
            subtotal,
            discountAmount,
            globalDiscount,
            afterDiscount,
            tax,
            total,
            paymentMethod: request.paymentMethod,
            splitPayments: request.payments || [],
            cashReceived: paymentMethod === 'cash' ? Number(cashReceived) : total,
            change: paymentMethod === 'cash' ? Math.max(0, Number(cashReceived) - total) : 0,
          });
          setShowReceipt(true);
          toast.warning('Sin conexión: la venta quedó guardada en este equipo.', {
            description: 'Se enviará sola cuando vuelva internet. No cierres caja hasta que se envíe.',
          });
          return;
        }
        toast.error(
          canPerformAction(user, 'sales.offline')
            ? 'Sin conexión no se puede vender fiado.'
            : 'Tu usuario no tiene permiso para vender sin conexión.',
          {
            description: canPerformAction(user, 'sales.offline')
              ? 'El cupo del cliente se revisa en el servidor: espera a que vuelva internet o cobra de otra forma.'
              : 'Pide al administrador que lo active en Usuarios y roles, o espera a que vuelva internet.',
          },
        );
        return;
      }
      if (
        error &&
        typeof error === 'object' &&
        'status' in error &&
        [400, 403, 404, 409, 422].includes(Number(error.status))
      ) {
        localStorage.removeItem(pendingKey);
        setPendingPayment(null);
      }
      toastError(error, 'No fue posible confirmar la venta.');
    } finally {
      setProcessingPayment(false);
    }
  };

  const handleNewSale = () => {
    // receiptData se queda hasta la próxima venta: borrarlo aquí cambiaba el título mientras el diálogo se cerraba.
    setShowReceipt(false);
    clearCart();
  };

  const handleBarcodeScanned = (code: string, product: Product | null) => {
    if (product) addToCart(product);
  };

  /** Una lectura del lector: el mensaje se muestra junto con el carrito ya actualizado (mismo render). */
  const handleScan = (code: string) => {
    const product = findProductByCode(products, code);
    const at = Date.now();
    if (!product) {
      setScan({ kind: 'unknown', code: code.trim(), at });
      return;
    }
    const outcome = addToCart(product);
    if (outcome === 'added') setScan({ kind: 'added', name: product.name, quantity: productQuantity(product.id), at });
    else if (outcome === 'noStock') setScan({ kind: 'noStock', name: product.name, stock: product.stock, at });
    else setScan({ kind: 'options', name: product.name, at });
  };

  const handleManualBarcode = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    const code = searchTerm.trim();
    // Un nombre como «arroz» se queda como búsqueda; un código se lee aunque no exista.
    if (!code || (!findProductByCode(products, code) && !(looksLikeCode(code) && !filteredProducts.length))) return;
    e.preventDefault();
    handleScan(code);
    setSearchTerm('');
  };

  // Lecturas que llegan sin el cursor en el buscador. En la apertura o el cierre de turno no se vende.
  useScannerKeys(handleScan, !showScanner && !(showOpenTurn && !pendingPayment) && !showCloseTurn);
  const scanTarget = useScannerTarget('pos-search');

  // Open turn dialog
  if (showOpenTurn && !pendingPayment) {
    return (
      <Layout>
        <div className="flex items-center justify-center min-h-[60vh]">
          <Card className="w-full max-w-md p-8 border border-border text-center space-y-6">
            <div className="w-16 h-16 bg-orange-100 dark:bg-orange-950/40 rounded-2xl flex items-center justify-center mx-auto">
              <Lock className="text-orange-500" size={32} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-foreground">Apertura de turno</h2>
              <p className="text-sm text-muted-foreground mt-1">Ingresa el monto inicial en caja para abrir el turno</p>
            </div>
            <div className="text-left space-y-2">
              <label className="text-sm font-medium text-foreground">Monto inicial en caja</label>
              <div className="relative">
                <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
                <Input
                  type="number"
                  placeholder="2,000.00"
                  value={openingAmount}
                  onChange={e => setOpeningAmount(e.target.value)}
                  className="pl-8 h-12 text-lg"
                  autoFocus
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {['500', '1000', '2000', '5000'].map(amt => (
                <button
                  key={amt}
                  onClick={() => setOpeningAmount(amt)}
                  className="py-2 rounded-lg border border-border text-sm font-medium hover:bg-accent transition-colors"
                >
                  {money(parseInt(amt))}
                </button>
              ))}
            </div>
            <Button
              onClick={() => void handleOpenTurn()}
              disabled={savingSession}
              className="w-full h-12 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white"
            >
              <Unlock size={18} className="mr-2" />
              {savingSession ? 'Abriendo caja…' : 'Abrir turno'}
            </Button>
          </Card>
        </div>
      </Layout>
    );
  }

  if (showCloseTurn && cashSession) {
    return (
      <Layout>
        <div className="flex min-h-[60vh] items-center justify-center">
          <Card className="w-full max-w-xl rounded-2xl border-border p-7 shadow-sm sm:p-9">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-100 text-orange-700 dark:bg-orange-950/40 dark:text-orange-300">
              <Lock size={27} />
            </div>
            <div className="mt-4 text-center">
              <p className="text-xs font-semibold uppercase tracking-[.16em] text-orange-600">Cierre de caja</p>
              <h1 className="mt-1 text-2xl font-bold">Contar efectivo del turno</h1>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                El sistema calculará el efectivo esperado con la base inicial y las ventas en efectivo vinculadas a este
                turno. El registro del cierre quedará guardado en la base de datos.
              </p>
            </div>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-muted/40 p-4">
                <p className="text-xs text-muted-foreground">Base inicial</p>
                <p className="mt-1 text-xl font-bold">{money(cashSession.openingAmount)}</p>
              </div>
              <div className="rounded-xl bg-muted/40 p-4">
                <p className="text-xs text-muted-foreground">Turno</p>
                <p className="mt-1 truncate text-sm font-bold">{cashSession.id}</p>
              </div>
            </div>
            <div className="mt-5 space-y-2">
              <label htmlFor="closingAmount" className="text-sm font-medium">
                Efectivo contado (COP)
              </label>
              <Input
                id="closingAmount"
                type="number"
                min="0"
                step="1"
                autoFocus
                value={closingAmount}
                onChange={e => setClosingAmount(e.target.value)}
                placeholder="Ej. 185000"
                className="h-12 rounded-xl text-lg"
              />
            </div>
            <div className="mt-5 flex gap-3">
              <Button
                type="button"
                variant="outline"
                disabled={savingSession}
                onClick={() => setShowCloseTurn(false)}
                className="flex-1 rounded-xl"
              >
                Volver a la caja
              </Button>
              <Button
                type="button"
                disabled={savingSession}
                onClick={() => void handleCloseTurn()}
                className="flex-1 rounded-xl bg-orange-600 text-white hover:bg-orange-700"
              >
                {savingSession ? 'Cerrando…' : 'Confirmar cierre'}
              </Button>
            </div>
          </Card>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      {/* Barcode Scanner fullscreen */}
      {showScanner && (
        <BarcodeScanner
          products={products}
          onScan={handleBarcodeScanned}
          onSell={p => {
            addToCart(p);
          }}
          onProductCreated={
            canPerformAction(user, 'catalog.create')
              ? p => setProducts(prev => [...prev.filter(x => x.id !== p.id), p])
              : undefined
          }
          mode="continuous"
          context="pos"
          onClose={() => setShowScanner(false)}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* ── Products panel ── */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-xl font-bold text-foreground">Punto de Venta</h2>
            <div className="grid grid-cols-2 gap-2 sm:flex">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowScanner(true)}
                className="justify-center border-orange-300 text-orange-600 hover:bg-orange-50 dark:hover:bg-orange-950/30"
              >
                <ScanLine size={16} className="mr-1.5" />
                Escanear
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (cart.length) {
                    toast.error('Termina o vacía la venta actual antes de cerrar caja.');
                    return;
                  }
                  setClosingAmount('');
                  setShowCloseTurn(true);
                }}
                className="justify-center border-gray-300 text-gray-600 hover:bg-gray-50 dark:hover:bg-gray-800"
              >
                <Lock size={16} className="mr-1.5" />
                Cerrar turno
              </Button>
            </div>
          </div>

          {/* Search + categories */}
          <div className="space-y-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={18} />
              <Barcode className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={18} />
              <Input
                id="pos-search"
                placeholder="Buscar producto, SKU o escanear código..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                onKeyDown={handleManualBarcode}
                className="pl-10 pr-10 h-11"
              />
            </div>
            <ScanStatus
              target={scanTarget}
              result={scan}
              onFocusSearch={() => document.getElementById('pos-search')?.focus()}
              onCreate={canPerformAction(user, 'catalog.create') ? setCreatingCode : undefined}
              f2
            />
            <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {categories.map(cat => (
                <button
                  key={cat}
                  onClick={() => setActiveCategory(cat)}
                  className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors flex-shrink-0 ${
                    activeCategory === cat
                      ? 'bg-orange-500 text-white'
                      : 'bg-accent text-muted-foreground hover:bg-orange-50 dark:hover:bg-orange-950/30 hover:text-orange-600'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Product grid */}
          {/* items-start: a card without photo keeps its own height instead of stretching to a photo card's. */}
          <div className="grid grid-cols-2 sm:grid-cols-3 items-start gap-3 max-h-[520px] overflow-y-auto pr-1">
            {filteredProducts.length === 0 ? (
              <div className="col-span-2 py-12 text-center text-muted-foreground sm:col-span-3">
                <Package size={40} className="mx-auto mb-2 opacity-40" />
                <p className="text-sm">No se encontraron productos</p>
              </div>
            ) : (
              filteredProducts.map(product => {
                const inCartQuantity = productQuantity(product.id);
                const inCart = inCartQuantity ? { quantity: inCartQuantity } : undefined;
                const outOfStock = product.stock < 1;
                const photoUrl = productImageUrl(product.image, showPhotos);
                return (
                  <Card
                    key={product.id}
                    className={`p-4 border cursor-pointer transition-all select-none ${
                      outOfStock
                        ? 'border-border opacity-50 cursor-not-allowed'
                        : inCart
                          ? 'border-primary bg-primary/10'
                          : 'border-border hover:border-primary'
                    }`}
                    onClick={() => !outOfStock && addToCart(product)}
                  >
                    <div className="space-y-2">
                      {photoUrl && (
                        <div className="flex h-24 items-center justify-center">
                          <img
                            src={photoUrl}
                            alt={product.name}
                            loading="lazy"
                            className="max-h-full max-w-full rounded-lg object-contain"
                          />
                        </div>
                      )}
                      <div className="flex justify-between items-start">
                        <button
                          type="button"
                          aria-label={`${favorites.includes(product.id) ? 'Quitar de' : 'Agregar a'} favoritos: ${product.name}`}
                          aria-pressed={favorites.includes(product.id)}
                          className="min-w-11 min-h-11 flex items-center justify-center rounded-lg hover:bg-accent"
                          onClick={e => {
                            e.stopPropagation();
                            setFavorites(current => {
                              const next = current.includes(product.id)
                                ? current.filter(id => id !== product.id)
                                : [...current, product.id];
                              localStorage.setItem(favoriteKey, JSON.stringify(next));
                              return next;
                            });
                          }}
                        >
                          <Star size={18} fill={favorites.includes(product.id) ? 'currentColor' : 'none'} />
                        </button>
                        <h3 className="min-w-0 flex-1 self-center text-center text-sm font-semibold text-foreground line-clamp-2 leading-tight">
                          {product.name}
                        </h3>
                        {/* Same width as the star button so the name stays centered with or without the counter. */}
                        <span className="min-w-11 min-h-11 flex flex-shrink-0 items-center justify-center">
                          {inCart && (
                            <span className="w-5 h-5 bg-primary text-white text-[10px] rounded-full flex items-center justify-center font-bold">
                              {inCart.quantity}
                            </span>
                          )}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">SKU: {product.sku}</p>
                      <div className="flex items-end justify-between">
                        <Badge
                          variant="outline"
                          className="text-[10px] border-orange-200 text-orange-700 dark:border-orange-800 dark:text-orange-400"
                        >
                          {product.category}
                        </Badge>
                        <span className="text-base font-bold text-orange-600">{money(product.price)}</span>
                      </div>
                      <div className="flex justify-between items-center text-xs">
                        <span
                          className={`font-medium ${product.stock < product.minStock ? 'text-amber-500' : 'text-muted-foreground'}`}
                        >
                          {`Stock: ${product.stock}`}
                        </span>
                        {outOfStock && <span className="text-red-500 font-semibold">Sin stock</span>}
                      </div>
                    </div>
                  </Card>
                );
              })
            )}
          </div>
        </div>

        {/* En el celular el carrito queda debajo de los productos: esta barra lleva hasta él. */}
        {cart.length > 0 && (
          <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 lg:hidden">
            <Button
              type="button"
              onClick={() =>
                document.getElementById('pos-carrito')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }
              className="h-12 w-full rounded-xl bg-gray-900 text-white shadow-lg hover:bg-gray-800"
            >
              <ShoppingCart size={18} className="mr-2" aria-hidden="true" />
              Ver carrito · {cartUnits} {cartUnits === 1 ? 'producto' : 'productos'} · {money(total)}
            </Button>
          </div>
        )}

        {/* ── Cart panel ── */}
        <div id="pos-carrito" className="space-y-4 scroll-mt-4">
          <Card className="p-5 border border-border sticky top-4">
            <div className="flex items-center gap-2 mb-4">
              <ShoppingCart className="text-orange-600" size={20} />
              <h3 className="font-bold text-foreground">Carrito</h3>
              <Badge className="ml-auto bg-orange-500 text-white text-xs">
                {cart.reduce((s, i) => s + i.quantity, 0)} items
              </Badge>
            </div>

            <div className="mb-3">
              <CustomerPicker
                value={customer}
                onChange={c => {
                  setCustomer(c);
                  setCustomerName(c?.name || '');
                }}
              />
            </div>
            <SavedCarts
              current={{ cart, customer, customerName, globalDiscount }}
              products={products}
              disabled={processingPayment || showReceipt || !!pendingPayment}
              onClear={clearCart}
              onRestore={draft => {
                clearCart();
                setCart(draft.cart);
                setCustomer(draft.customer);
                setCustomerName(draft.customerName);
                setGlobalDiscount(draft.globalDiscount);
              }}
            />
            {/* Customer */}
            <div className="relative mb-3">
              <Users className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" size={14} />
              <Input
                placeholder="Nombre libre (opcional)"
                disabled={!!customer}
                value={customerName}
                onChange={e => setCustomerName(e.target.value)}
                className="pl-8 h-9 text-sm"
              />
            </div>

            <Separator className="mb-3" />

            {/* Cart items */}
            <div className="space-y-2.5 max-h-[300px] overflow-y-auto mb-3 pr-1">
              {cart.length === 0 ? (
                <div className="text-center py-10 text-muted-foreground">
                  <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-muted/60">
                    <ShoppingCart className="opacity-40" size={26} />
                  </div>
                  <p className="text-sm font-medium">Carrito vacío</p>
                  <p className="text-xs mt-1 text-muted-foreground">Haz clic en un producto o escanea un código</p>
                </div>
              ) : (
                cart.map(item => (
                  <div key={keyOf(item)} className="group rounded-xl border border-border bg-card p-3 shadow-sm">
                    <div className="flex justify-between items-start gap-2 mb-2.5">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-foreground truncate leading-tight">{item.name}</p>
                        {item.optionsLabel && (
                          <p className="text-[11px] font-medium text-primary leading-tight">{item.optionsLabel}</p>
                        )}
                        <p className="text-[10px] text-muted-foreground mt-0.5">{item.sku}</p>
                      </div>
                      <button
                        onClick={() => removeFromCart(keyOf(item))}
                        className="shrink-0 rounded-full p-1 text-muted-foreground hover:bg-transparent"
                      >
                        <X size={14} />
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => updateQuantity(keyOf(item), -1)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-background text-foreground transition-colors hover:bg-orange-50 hover:text-orange-600 dark:hover:bg-orange-950/30"
                        >
                          <Minus size={14} />
                        </button>
                        <span className="w-8 text-center text-sm font-bold text-foreground">{item.quantity}</span>
                        <button
                          onClick={() => updateQuantity(keyOf(item), 1)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-background text-foreground transition-colors hover:bg-orange-50 hover:text-orange-600 dark:hover:bg-orange-950/30"
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        {editingDiscount === keyOf(item) ? (
                          <div className="flex items-center gap-1">
                            <Input
                              type="number"
                              value={discountInput}
                              onChange={e => setDiscountInput(e.target.value)}
                              onKeyDown={e => {
                                if (e.key === 'Enter') {
                                  setItemDiscount(keyOf(item), parseFloat(discountInput) || 0);
                                  setEditingDiscount(null);
                                }
                                if (e.key === 'Escape') setEditingDiscount(null);
                              }}
                              className="w-14 h-7 text-xs text-center p-1"
                              autoFocus
                              min={0}
                              max={100}
                              placeholder="0"
                            />
                            <span className="text-xs text-muted-foreground">%</span>
                          </div>
                        ) : (
                          <button
                            onClick={() => {
                              setEditingDiscount(keyOf(item));
                              setDiscountInput(String(item.discount));
                            }}
                            className="text-[10px] px-2 py-1 rounded-md bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 font-medium transition-colors hover:bg-amber-200"
                          >
                            {item.discount > 0 ? `-${item.discount}%` : 'Dto.'}
                          </button>
                        )}
                        <span className="text-sm font-bold text-orange-600 min-w-[64px] text-right">
                          {money(itemSubtotal(item))}
                        </span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {cart.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={clearCart}
                className="w-full mb-3 text-xs border-red-200 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20 h-8"
              >
                <Trash2 size={12} className="mr-1" /> Vaciar carrito
              </Button>
            )}

            <Separator className="mb-3" />

            {/* Totals */}
            <div className="space-y-1.5 mb-3 text-sm">
              <div className="flex justify-between text-muted-foreground">
                <span>Subtotal</span>
                <span>{money(subtotal)}</span>
              </div>
              <div className="flex items-center justify-between text-muted-foreground">
                <button
                  onClick={() => setShowGlobalDiscount(v => !v)}
                  className="flex items-center gap-1 text-amber-600 text-xs hover:underline"
                >
                  <Percent size={12} />
                  {globalDiscount > 0 ? `Descuento (${globalDiscount}%)` : 'Agregar descuento'}
                </button>
                <span className="text-amber-600">-{money(discountAmount)}</span>
              </div>
              {showGlobalDiscount && (
                <div className="flex gap-1.5 flex-wrap">
                  {[5, 10, 15, 20].map(d => (
                    <button
                      key={d}
                      onClick={() => {
                        setGlobalDiscount(d);
                        setShowGlobalDiscount(false);
                      }}
                      className={`px-2 py-1 text-xs rounded-md border ${globalDiscount === d ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/30 text-orange-600' : 'border-border text-muted-foreground hover:bg-accent'}`}
                    >
                      {d}%
                    </button>
                  ))}
                  <button
                    onClick={() => {
                      setGlobalDiscount(0);
                      setShowGlobalDiscount(false);
                    }}
                    className="px-2 py-1 text-xs rounded-md border border-border text-muted-foreground hover:bg-accent"
                  >
                    Sin dto.
                  </button>
                </div>
              )}
              <div className="flex justify-between text-muted-foreground">
                <span>IVA ({(TAX_RATE * 100).toFixed(0)}%)</span>
                <span>{money(tax)}</span>
              </div>
              <Separator />
              <div className="flex justify-between font-bold text-base">
                <span className="text-foreground">Total</span>
                <span className="text-orange-600">{money(total)}</span>
              </div>
            </div>

            <Separator className="mb-3" />

            {/* Payment method */}
            <div className="space-y-2 mb-4">
              <p className="text-xs font-semibold text-foreground">Método de pago</p>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'cash', icon: Banknote, label: 'Efectivo', color: 'bg-green-600 hover:bg-green-700' },
                    { id: 'card', icon: CreditCard, label: 'Tarjeta', color: 'bg-blue-600 hover:bg-blue-700' },
                    { id: 'digital', icon: Smartphone, label: 'Digital', color: 'bg-purple-600 hover:bg-purple-700' },
                    { id: 'split', icon: Split, label: 'Dividido', color: 'bg-orange-600 hover:bg-orange-700' },
                    { id: 'credit', icon: NotebookPen, label: 'Fiado', color: 'bg-rose-600 hover:bg-rose-700' },
                  ] as const
                ).map(({ id, icon: Icon, label, color }) => (
                  <Button
                    key={id}
                    size="sm"
                    variant={paymentMethod === id ? 'default' : 'outline'}
                    onClick={() => {
                      setPaymentMethod(id);
                    }}
                    className={`h-9 text-xs ${paymentMethod === id ? color + ' text-white' : 'border-border'}`}
                  >
                    <Icon size={14} className="mr-1" /> {label}
                  </Button>
                ))}
              </div>

              {paymentMethod === 'cash' && (
                <div className="space-y-1">
                  <label htmlFor="pos-cash-received" className="text-xs text-muted-foreground">
                    Efectivo recibido
                  </label>
                  <Input
                    id="pos-cash-received"
                    type="number"
                    placeholder="0.00"
                    value={cashReceived}
                    onChange={e => setCashReceived(e.target.value)}
                    className="h-10"
                  />
                  {total > 0 && (
                    <div className="flex flex-wrap gap-1.5" aria-label="Montos rápidos">
                      {[total, ...quickCashAmounts(total)].map((amount, index) => (
                        <Button
                          key={amount}
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8 px-2 text-xs"
                          onClick={() => setCashReceived(String(amount))}
                        >
                          {index === 0 ? 'Exacto' : money(amount)}
                        </Button>
                      ))}
                    </div>
                  )}
                  {cashReceived && parseFloat(cashReceived) >= total && (
                    <div className="text-xs bg-green-50 dark:bg-green-950/30 p-2 rounded border border-green-200 dark:border-green-800 flex justify-between">
                      <span className="text-muted-foreground">Cambio:</span>
                      <span className="font-bold text-green-600">{money(parseFloat(cashReceived) - total)}</span>
                    </div>
                  )}
                </div>
              )}

              {paymentMethod === 'digital' && (
                <div className="space-y-2" aria-label="Proveedor del pago digital">
                  <div className="grid grid-cols-4 gap-1">
                    {DIGITAL_PROVIDERS.map(p => (
                      <Button
                        key={p.id}
                        type="button"
                        size="sm"
                        variant={digitalProvider === p.id ? 'default' : 'outline'}
                        className="h-8 px-1 text-xs"
                        onClick={() => setDigitalProvider(p.id)}
                      >
                        {p.label}
                      </Button>
                    ))}
                  </div>
                  <Input
                    id="pos-digital-reference"
                    placeholder="Referencia (opcional)"
                    maxLength={60}
                    value={digitalReference}
                    onChange={e => setDigitalReference(e.target.value)}
                    className="h-9"
                  />
                </div>
              )}

              {usesCredit && (
                <div
                  className="rounded-lg bg-rose-50 p-3 text-xs text-rose-900 dark:bg-rose-950/30 dark:text-rose-200"
                  aria-live="polite"
                >
                  {!customer ? (
                    'Elige arriba un cliente registrado para fiar.'
                  ) : !credit ? (
                    'Consultando cupo…'
                  ) : credit.creditLimit <= 0 ? (
                    `${customer.name} no tiene cupo de fiado. Asígnalo en Clientes.`
                  ) : (
                    <>
                      Debe {money(credit.balance)} · Disponible <strong>{money(credit.available)}</strong> de{' '}
                      {money(credit.creditLimit)}
                      {(paymentMethod === 'credit'
                        ? total
                        : splitPayments.filter(sp => sp.method === 'credit').reduce((a, sp) => a + sp.amount, 0)) >
                        credit.available + 0.005 && (
                        <p className="mt-1 font-semibold">El cupo no alcanza para esta venta.</p>
                      )}
                    </>
                  )}
                </div>
              )}

              {paymentMethod === 'split' && (
                <div className="space-y-2 bg-accent/50 rounded-lg p-3">
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Pagado: {money(splitTotal)}</span>
                    <span className={splitRemaining > 0.01 ? 'text-red-500' : 'text-green-500'}>
                      Restante: {money(Math.max(0, splitRemaining))}
                    </span>
                  </div>
                  {splitPayments.map((sp, i) => (
                    <div key={i} className="flex items-center gap-2 text-xs">
                      <span className="capitalize text-foreground w-16">
                        {sp.method === 'cash'
                          ? 'Efectivo'
                          : sp.method === 'card'
                            ? 'Tarjeta'
                            : sp.method === 'credit'
                              ? 'Fiado'
                              : 'Digital'}
                      </span>
                      <span className="font-semibold text-foreground">{money(sp.amount)}</span>
                      {sp.method === 'digital' && (
                        <select
                          aria-label="Proveedor del pago digital"
                          value={sp.provider || ''}
                          onChange={e =>
                            setSplitPayments(
                              splitPayments.map((row, j) =>
                                j === i
                                  ? { ...row, provider: (e.target.value || null) as DigitalProvider | null }
                                  : row,
                              ),
                            )
                          }
                          className="h-6 rounded border border-input bg-background px-1 text-[11px]"
                        >
                          <option value="">Proveedor…</option>
                          {DIGITAL_PROVIDERS.map(p => (
                            <option key={p.id} value={p.id}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      )}
                      <button
                        onClick={() => setSplitPayments(splitPayments.filter((_, j) => j !== i))}
                        className="ml-auto text-red-400 hover:text-red-600"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ))}
                  {splitRemaining > 0.01 && (
                    <div className="flex gap-1">
                      {(['cash', 'card', 'digital', 'credit'] as const).map(m => (
                        <button
                          key={m}
                          onClick={() => setSplitPayments([...splitPayments, { method: m, amount: splitRemaining }])}
                          className="flex-1 text-[10px] py-1 rounded bg-orange-100 dark:bg-orange-950/30 text-orange-700 dark:text-orange-400 hover:bg-orange-200 font-medium"
                        >
                          + {m === 'cash' ? 'Efect.' : m === 'card' ? 'Tarj.' : m === 'credit' ? 'Fiado' : 'Dig.'}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <Button
              id="pos-charge"
              onClick={handlePayment}
              disabled={cart.length === 0 || !paymentMethod || processingPayment}
              aria-describedby={cart.length > 0 && !paymentMethod ? 'pos-charge-hint' : undefined}
              className="w-full h-12 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 disabled:opacity-40 text-white text-base font-semibold"
            >
              <Check size={20} className="mr-2" />
              {processingPayment ? 'Guardando venta…' : `Cobrar ${money(total)}`}
            </Button>
            {cart.length > 0 && !paymentMethod && (
              <p
                id="pos-charge-hint"
                className="mt-2 text-center text-xs font-medium text-amber-700 dark:text-amber-400"
              >
                Elige un método de pago para cobrar.
              </p>
            )}
            <p className="mt-2 hidden text-center text-[11px] text-muted-foreground sm:block">F2 buscar · F4 cobrar</p>
          </Card>
        </div>
      </div>

      {/* Receipt dialog */}
      <Dialog open={!!creatingCode} onOpenChange={open => !open && setCreatingCode(null)}>
        <DialogContent className="border-gray-700 bg-gray-900 text-white">
          <DialogHeader>
            <DialogTitle>Crear producto</DialogTitle>
            <DialogDescription className="text-gray-400">
              Con el código {creatingCode}. Al guardarlo se añade a la venta.
            </DialogDescription>
          </DialogHeader>
          {creatingCode && (
            <QuickProductForm
              barcode={creatingCode}
              onCancel={() => setCreatingCode(null)}
              onCreated={created => {
                setProducts(prev => [...prev.filter(p => p.id !== created.id), created]);
                setCreatingCode(null);
                const outcome = addToCart(created);
                if (outcome === 'added')
                  setScan({ kind: 'added', name: created.name, quantity: productQuantity(created.id), at: Date.now() });
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!pendingPayment && !processingPayment && !showReceipt}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cobro pendiente de confirmar</DialogTitle>
            <DialogDescription>
              La conexión no permitió confirmar el resultado. Reintenta el cobro guardado para consultar o registrar la
              misma venta, sin duplicarla.
            </DialogDescription>
          </DialogHeader>
          <Button className="min-h-11" onClick={() => void handlePayment()}>
            Confirmar venta pendiente
          </Button>
        </DialogContent>
      </Dialog>
      <OptionPicker
        product={picking?.product ?? null}
        groups={picking ? groupsForProduct(optionGroups, picking.product.id) : []}
        onConfirm={selected => picking && addToCart(picking.product, picking.quantity, selected)}
        onClose={() => setPicking(null)}
      />
      <Dialog open={showReceipt} onOpenChange={setShowReceipt}>
        <DialogContent className="max-w-sm max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-green-600">
              <Check size={20} /> {receiptData?.offline ? 'Venta guardada sin conexión' : 'Venta completada'}
            </DialogTitle>
            <DialogDescription>
              {receiptData?.offline
                ? 'Se enviará al servidor cuando vuelva internet.'
                : 'Recibo generado correctamente'}
            </DialogDescription>
          </DialogHeader>

          {receiptData && (
            <div className="space-y-4">
              <div className="relative overflow-hidden rounded-2xl border-2 border-dashed border-gray-300 bg-white p-5 font-mono text-sm text-gray-900 shadow-[0_8px_30px_rgba(0,0,0,0.08)]">
                <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-orange-400 via-amber-400 to-orange-500" />
                <div className="text-center mb-4 pt-1">
                  <div className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-orange-100 text-orange-600">
                    <Check size={18} />
                  </div>
                  <p className="font-bold text-base text-gray-900">{config?.name || 'Manager Stock'}</p>
                  <p className="text-[11px] text-gray-500">{new Date(receiptData.date).toLocaleString('es-CO')}</p>
                  <p className="text-xs text-gray-500">Comprobante interno: {receiptData.invoiceNumber}</p>
                  <p className="text-[11px] text-gray-500">No es una factura electrónica.</p>
                  {receiptData.customer !== 'Cliente general' && (
                    <p className="text-xs font-medium text-gray-900 mt-1">Cliente: {receiptData.customer}</p>
                  )}
                </div>

                <Separator className="my-3 bg-gray-200" />

                <div className="space-y-1.5 mb-3">
                  {receiptData.items.map((item: CartItem) => (
                    <div key={keyOf(item)}>
                      <div className="flex justify-between text-xs">
                        <span className="text-gray-900 truncate mr-2">
                          {item.name}
                          {item.optionsLabel ? ` (${item.optionsLabel})` : ''}
                        </span>
                        <span className="text-gray-900 flex-shrink-0">{money(itemSubtotal(item))}</span>
                      </div>
                      <p className="text-[10px] text-gray-500">
                        {item.quantity} × {money(item.price)}
                        {item.discount > 0 && ` (-${item.discount}%)`}
                      </p>
                    </div>
                  ))}
                </div>

                <Separator className="my-2 bg-gray-200" />

                <div className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-gray-500">Subtotal</span>
                    <span className="text-gray-900">{money(receiptData.subtotal)}</span>
                  </div>
                  {receiptData.discountAmount > 0 && (
                    <div className="flex justify-between text-amber-600">
                      <span>Descuento ({receiptData.globalDiscount}%)</span>
                      <span>-{money(receiptData.discountAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-gray-500">IVA</span>
                    <span className="text-gray-900">{money(receiptData.tax)}</span>
                  </div>
                  <Separator className="my-1 bg-gray-200" />
                  <div className="flex justify-between font-bold text-lg">
                    <span className="text-gray-900">Total</span>
                    <span className="text-orange-600">{money(receiptData.total)}</span>
                  </div>
                  {receiptData.paymentMethod === 'cash' && (
                    <>
                      <div className="flex justify-between">
                        <span className="text-gray-500">Recibido</span>
                        <span className="text-gray-900">{money(receiptData.cashReceived)}</span>
                      </div>
                      <div className="flex justify-between text-green-600 font-semibold">
                        <span>Cambio</span>
                        <span>{money(receiptData.change)}</span>
                      </div>
                    </>
                  )}
                  {receiptData.paymentMethod !== 'cash' && (
                    <div className="flex justify-between">
                      <span className="text-gray-500">Método de pago</span>
                      <span className="text-gray-900 capitalize">
                        {receiptData.paymentMethod === 'card'
                          ? 'Tarjeta'
                          : receiptData.paymentMethod === 'digital'
                            ? `Billetera digital${receiptData.splitPayments?.[0]?.provider ? ` · ${providerLabel(receiptData.splitPayments[0].provider)}` : ''}`
                            : receiptData.paymentMethod === 'transfer'
                              ? 'Transferencia'
                              : receiptData.paymentMethod === 'credit'
                                ? 'Fiado'
                                : receiptData.paymentMethod === 'split'
                                  ? 'Pago dividido'
                                  : receiptData.paymentMethod}
                      </span>
                    </div>
                  )}
                </div>

                <div className="text-center mt-4 text-[10px] text-gray-500">
                  <p>¡Gracias por su compra!</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  onClick={() => window.print()}
                  className={`border-border text-foreground text-xs ${receiptData.offline ? 'col-span-2' : ''}`}
                >
                  <Printer size={14} className="mr-1" /> Imprimir
                </Button>
                {!receiptData.offline && (
                  <>
                    <Button
                      variant="outline"
                      onClick={() => {
                        const msg = `*${config?.name || 'Manager Stock'}*\nComprobante interno: ${receiptData.invoiceNumber}\nFecha: ${new Date(receiptData.date).toLocaleString('es-CO')}\n\n${receiptData.items.map((i: CartItem) => `${i.quantity}x ${i.name} - ${money(itemSubtotal(i))}`).join('\n')}\n\nSubtotal: ${money(receiptData.subtotal)}\nIVA: ${money(receiptData.tax)}\n*Total: ${money(receiptData.total)}*\nMétodo: ${receiptData.paymentMethod === 'cash' ? 'Efectivo' : receiptData.paymentMethod === 'card' ? 'Tarjeta' : receiptData.paymentMethod === 'digital' ? 'Billetera digital' : receiptData.paymentMethod === 'transfer' ? 'Transferencia' : receiptData.paymentMethod === 'credit' ? 'Fiado' : receiptData.paymentMethod === 'split' ? 'Pago dividido' : receiptData.paymentMethod}`;
                        window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
                      }}
                      className="border-green-200 text-green-700 dark:border-green-800 dark:text-green-400 text-xs"
                    >
                      <MessageCircle size={14} className="mr-1" /> WhatsApp
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => {
                        const subject = encodeURIComponent(
                          `Recibo ${receiptData.invoiceNumber} - ${config?.name || 'Manager Stock'}`,
                        );
                        const body = encodeURIComponent(
                          `Comprobante interno: ${receiptData.invoiceNumber}\nFecha: ${new Date(receiptData.date).toLocaleString('es-CO')}\n\n${receiptData.items.map((i: CartItem) => `${i.quantity}x ${i.name} - ${money(itemSubtotal(i))}`).join('\n')}\n\nSubtotal: ${money(receiptData.subtotal)}\nIVA: ${money(receiptData.tax)}\nTotal: ${money(receiptData.total)}\nMétodo: ${receiptData.paymentMethod}`,
                        );
                        window.location.href = `mailto:?subject=${subject}&body=${body}`;
                      }}
                      className="border-blue-200 text-blue-700 dark:border-blue-800 dark:text-blue-400 text-xs col-span-2"
                    >
                      <Mail size={14} className="mr-1" /> Enviar por correo
                    </Button>
                  </>
                )}
              </div>
              {receiptData.offline && (
                <p className="text-xs text-muted-foreground">
                  El número definitivo del comprobante se asigna cuando la venta llega al servidor. Si el cliente lo
                  necesita ahora, imprímelo.
                </p>
              )}

              <Button
                onClick={handleNewSale}
                className="w-full bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white"
              >
                Nueva venta
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Layout>
  );
}
