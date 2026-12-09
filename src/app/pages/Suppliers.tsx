import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Building2, Mail, MapPin, Pencil, Phone, Plus, Search, Trash2, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { toastError } from '../utils/notifications';
import { Layout } from '../components/Layout';
import { ConfirmActionDialog } from '../components/ConfirmActionDialog';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Badge } from '../components/ui/badge';
import { dataService } from '../services/dataService';
import type { Supplier } from '../utils/types';
import { useDesignMode } from '../context/DesignModeContext';
import { EditorialHeader, EditorialHero } from '../components/editorial/EditorialBlocks';

export function Suppliers() {
  const navigate = useNavigate();
  const { isEditorial } = useDesignMode();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [supplierToRemove, setSupplierToRemove] = useState<Supplier | null>(null);
  const load = async () => {
    try {
      setSuppliers(await dataService.getSuppliers());
    } catch (error) {
      toastError(error, 'No se pudieron cargar los proveedores.');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void load();
  }, []);
  const filtered = useMemo(
    () =>
      suppliers.filter(s =>
        `${s.name} ${s.company} ${s.email} ${s.phone}`.toLowerCase().includes(search.toLowerCase()),
      ),
    [suppliers, search],
  );
  const remove = (supplier: Supplier) => setSupplierToRemove(supplier);
  const confirmRemove = async () => {
    if (!supplierToRemove) return;
    try {
      await dataService.deleteSupplier(supplierToRemove.id);
      setSuppliers(await dataService.getSuppliers());
      toast.success('Proveedor retirado.');
    } catch (error) {
      toastError(error, 'No se pudo retirar el proveedor.');
      throw error;
    }
  };
  return (
    <Layout>
      <div className={`${isEditorial ? 'editorial-page ' : ''}mx-auto max-w-7xl space-y-6`}>
        {isEditorial ? (
          <>
            <EditorialHeader
              eyebrow="Abastecimiento"
              title="Proveedores"
              subtitle="Centraliza contactos, datos de entrega y productos suministrados."
              actions={
                <Button size="sm" className="dash-action" onClick={() => navigate('/suppliers/new')}>
                  <Plus className="mr-2 h-3.5 w-3.5" />
                  Nuevo proveedor
                </Button>
              }
            />
            <EditorialHero
              kicker="Abastecimiento"
              label="Proveedores activos"
              value={loading ? '—' : suppliers.length}
              note="Contactos registrados para abastecer tu negocio."
              metrics={[
                {
                  label: 'Con productos',
                  value: loading ? '—' : suppliers.filter(s => s.products.length).length,
                  note: 'Relacionados con el catálogo',
                },
                {
                  label: 'Sin productos',
                  value: loading ? '—' : suppliers.filter(s => !s.products.length).length,
                  note: 'Por asociar al catálogo',
                },
              ]}
            />
          </>
        ) : (
          <>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[.16em] text-orange-600">Abastecimiento</p>
                <h1 className="mt-1 text-3xl font-bold tracking-tight">Proveedores</h1>
                <p className="mt-1 text-muted-foreground">
                  Centraliza contactos, datos de entrega y productos suministrados.
                </p>
              </div>
              <Button
                onClick={() => navigate('/suppliers/new')}
                className="h-11 rounded-xl bg-orange-600 text-white hover:bg-orange-700"
              >
                <Plus className="mr-2 h-4 w-4" />
                Nuevo proveedor
              </Button>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Card className="rounded-2xl border-border/70 p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Proveedores activos</span>
                  <Building2 className="h-5 w-5 text-orange-600" />
                </div>
                <p className="mt-3 text-3xl font-bold">{suppliers.length}</p>
                <p className="mt-1 text-xs text-muted-foreground">Contactos registrados para abastecimiento</p>
              </Card>
              <Card className="rounded-2xl border-border/70 p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Con productos asociados</span>
                  <Truck className="h-5 w-5 text-emerald-600" />
                </div>
                <p className="mt-3 text-3xl font-bold">{suppliers.filter(s => s.products.length).length}</p>
                <p className="mt-1 text-xs text-muted-foreground">Proveedores relacionados con el catálogo</p>
              </Card>
            </div>
          </>
        )}
        <Card className="rounded-2xl border-border/70 p-4 shadow-sm">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar proveedor, empresa, correo o teléfono…"
              className="h-11 rounded-xl pl-9"
            />
          </div>
        </Card>
        {loading ? (
          <Card className="rounded-2xl p-12 text-center text-muted-foreground">Cargando proveedores…</Card>
        ) : filtered.length === 0 ? (
          <Card className="rounded-2xl border-dashed p-12 text-center">
            <Building2 className="mx-auto mb-3 h-10 w-10 text-muted-foreground/50" />
            <h2 className="font-semibold">No hay proveedores registrados</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Añade los contactos de quienes te suministran productos y mercancía.
            </p>
            <Button onClick={() => navigate('/suppliers/new')} className="mt-4 bg-orange-600 hover:bg-orange-700">
              Registrar proveedor
            </Button>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map(s => (
              <Card key={s.id} className="rounded-2xl border-border/70 p-5 shadow-sm transition hover:shadow-md">
                <div className="flex items-start gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-orange-50 text-orange-600 dark:bg-orange-950/40">
                    <Building2 className="h-6 w-6" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="font-semibold">{s.company}</h2>
                    <p className="mt-1 text-sm text-muted-foreground">Contacto: {s.name}</p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => navigate(`/suppliers/${s.id}/edit`)}
                    aria-label={`Editar ${s.company}`}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => void remove(s)}
                    aria-label={`Retirar ${s.company}`}
                    className="text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
                <div className="mt-5 space-y-3 text-sm">
                  <p className="flex items-center gap-2 text-muted-foreground">
                    <Phone className="h-4 w-4 shrink-0" />
                    {s.phone || 'Sin teléfono'}
                  </p>
                  <p className="flex items-center gap-2 text-muted-foreground">
                    <Mail className="h-4 w-4 shrink-0" />
                    <span className="truncate">{s.email || 'Sin correo'}</span>
                  </p>
                  <p className="flex items-start gap-2 text-muted-foreground">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{s.address || 'Sin dirección registrada'}</span>
                  </p>
                </div>
                <div className="mt-5 border-t border-border/70 pt-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-muted-foreground">Productos relacionados</span>
                    <Badge variant="secondary" className="rounded-lg">
                      {s.products.length}
                    </Badge>
                  </div>
                  {s.products.length > 0 ? (
                    <p className="mt-2 text-xs leading-5 text-muted-foreground">
                      {s.products.length} referencias asociadas al proveedor.
                    </p>
                  ) : (
                    <p className="mt-2 text-xs text-muted-foreground">Aún no tiene productos asociados.</p>
                  )}
                  {s.notes && (
                    <p className="mt-3 rounded-lg bg-muted/40 p-3 text-xs leading-5 text-muted-foreground">{s.notes}</p>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
      <ConfirmActionDialog
        open={Boolean(supplierToRemove)}
        onOpenChange={open => {
          if (!open) setSupplierToRemove(null);
        }}
        title="Retirar proveedor"
        description={
          supplierToRemove
            ? `¿Retirar a ${supplierToRemove.company} de tus proveedores? Esta acción no elimina las ventas históricas.`
            : ''
        }
        confirmLabel="Retirar proveedor"
        destructive
        onConfirm={confirmRemove}
      />
    </Layout>
  );
}
