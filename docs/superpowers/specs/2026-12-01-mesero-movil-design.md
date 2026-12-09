# Pantalla de mesero para celular: diseño

## Para qué

Que el mesero tome y siga los pedidos desde un celular sin ver el resto de la aplicación (ventas, inventario, reportes, menú lateral). Debe servir a dos tipos de restaurante:

- **Con recursos:** cada mesero tiene su propio celular y su propio usuario.
- **Con pocos recursos:** un solo celular que se pasan entre meseros; cada uno se identifica con su nombre y su PIN.

## Lo que hay hoy

- `src/app/pages/restaurant/Waiter.tsx` ya resuelve casi todo el trabajo del mesero: cuadrícula de mesas → menú con adicionales → enviar a cocina; vista de pedidos con filtros (todos, listos, preparando, pendientes, entregados); sonido y vibración cuando un pedido queda listo; cobro al entregar si el rol puede cobrar (`sales.create`). Ya se adapta al ancho del celular.
- Pero se muestra dentro de `Layout` (menú lateral y encabezado de toda la app).
- Los pedidos y las mesas se comparten por el servidor (`SharedPedidosRepository`, consulta cada 2 s).
- **El personal del restaurante (meseros, cocina) y su PIN se guardan solo en el navegador** (`restaurantStaffStore.ts`, `localStorage`). Lo mismo pasa con los ajustes del restaurante (nombres de mesas, hora de inicio de jornada: `restaurantSettingsStore.ts`) y con los ajustes del menú (producto activo / venta directa: `restaurantCatalogStore.ts`). Por eso un celular nuevo no ve los meseros, ni los nombres de mesa, ni los productos desactivados que se configuraron en el PC.
- El PIN se guarda y se compara en texto plano (pendiente PEN-33 del repo oficial).

## Decisiones

| Tema | Decisión | Quién |
|---|---|---|
| Dos formas de uso | Las dos: celular propio y celular compartido con PIN | Usuario |
| Cómo se marca a un mesero | Nuevo dato del usuario, **Pantalla**: `Completa` (como hoy), `Mesero` o `Mesero · celular compartido`. Se elige en Usuarios y roles, solo en negocios de comidas | Mi propuesta (ver nota 1) |
| Qué ve un usuario con Pantalla de mesero | Solo `/mesero` y `/account`. Al iniciar sesión entra directo a `/mesero`. Sin menú lateral | Diseño aprobado |
| Lo que puede hacer | Lo decide su rol, como hoy. Un cajero normal también puede usar la pantalla de mesero, y además cobra | Mi propuesta |
| Rol **Mesero** | Sigue existiendo: es un rol personalizado que el sistema crea solo en los negocios de comidas, con permiso de **Pedidos** (sin caja). El propietario puede cambiarle los permisos (por ejemplo, darle caja para que cobre en la mesa) pero no borrarlo. Al asignarlo a un empleado nuevo, la Pantalla se pone en «Mesero» | Usuario («que siga existiendo el rol de mesero»); detalles, mi propuesta |
| Pantalla `/mesero` | Reutiliza `Waiter.tsx` sin `Layout`, con un encabezado propio (nombre, «Cambiar» en modo compartido, «Salir») y tres pestañas abajo: **Mesas**, **Mis pedidos**, **Listos (n)** | Diseño aprobado |
| Aviso de pedido listo | El sonido y la vibración que ya existen, con la app abierta. Sin notificaciones con la app cerrada (necesitan Firebase) | Diseño aprobado |
| Cobro | Si el rol tiene `sales.create`, «Entregar» abre el cobro como hoy. Si no, el pedido aparece en Listos para llevarlo a la mesa, y la entrega y el cobro los hace la caja desde Pedidos o Mesas | Mi propuesta (ver nota 2) |
| Celular compartido | Al abrir pide «¿Quién toma el pedido?»: nombre + PIN con teclado numérico. Vuelve a pedirlo con «Cambiar» o tras **3 minutos** sin tocar la pantalla | Diseño aprobado (los 3 min, mi propuesta) |
| Personal y PIN | Pasan al servidor, tabla nueva `restaurant_staff`. El PIN se guarda cifrado con la misma función de las contraseñas y se comprueba en el servidor, con límite de intentos. La cocina usa la misma lista | Diseño aprobado |
| Ajustes del restaurante y del menú | También pasan al servidor (nombres de mesas, jornada, producto activo / venta directa), para que el celular vea lo mismo que el PC | Mi propuesta (ver nota 3) |
| Modo escritorio local | Sigue guardando todo en el equipo, como hoy (un solo equipo, sin servidor) | Mi propuesta |
| Datos viejos del navegador | No se migran. Si un negocio no tiene personal en el servidor, se crea el personal inicial con el nombre del usuario, como hoy | Mi propuesta |
| Límite de usuarios del plan | La cuenta del celular compartido cuenta como un usuario más. Con el plan Gratis (1 usuario) no cabe; desde Emprendedor (3 usuarios) sí. No se cambia la regla | Mi propuesta |
| Migración | `016_restaurant_staff.sql` en el prototipo. Al portar al oficial se renumera (allí 013–015 ya están ocupados; en el prototipo, 013–015 también, así que va como 016) | Mi propuesta |

**Nota 1.** La pantalla y los permisos son cosas distintas, por eso van separados: el rol **Mesero** dice qué puede hacer (pedidos, sin caja) y la **Pantalla** dice qué ve. Un cajero puede usar la pantalla de mesero y cobrar. El rol Mesero se crea como rol personalizado del negocio (`custom_roles.preset = 'waiter'`), no como rol base, para no tocar la restricción `CHECK(role IN …)` ni el middleware por rol. Como hoy, solo el propietario asigna roles personalizados.

**Nota 2.** Antes dije que el mesero marca el pedido como entregado. Hoy la app no deja entregar sin cobrar (para que ningún pedido quede sin pagar), y esa regla se mantiene: si el mesero no puede cobrar, entrega la caja.

**Nota 3.** No estaba en lo aprobado, pero sin esto el celular mostraría «Mesa 3» en lugar de «Terraza 1» y ofrecería productos que el dueño desactivó.

## Enfoques considerados

- **Reutilizar `Waiter.tsx` con otro marco (elegido).** Toda la lógica de pedidos, adicionales, sonido y cobro ya existe y tiene pruebas; solo cambia lo que la rodea.
- **Pantalla nueva desde cero:** duplicaría unas 1.000 líneas. Descartado.
- **Rol base nuevo `waiter` en la base de datos:** obliga a tocar la restricción `CHECK(role IN …)`, el middleware y todos los permisos por rol. Los roles personalizados ya cubren los permisos. Descartado.

## Qué cambia

### Servidor
- Migración `016_restaurant_staff.sql`:
  - `auth_users.app_screen TEXT NOT NULL DEFAULT 'full'` con `CHECK(app_screen IN ('full','waiter','waiter_shared'))`.
  - `custom_roles.preset TEXT` (`'waiter'` para el rol Mesero; `NULL` en los demás).
- `GET /api/custom-roles` crea el rol Mesero si el negocio es de comidas y aún no lo tiene (si ya existe un rol llamado «Mesero», lo marca). `DELETE` del rol Mesero responde 409.
  - Tabla `restaurant_staff (id, business_id, name, role CHECK IN ('mesero','cocina','admin'), active, pin_hash NULL, created_at)`.
  - Tabla `restaurant_prefs (business_id, key CHECK IN ('settings','catalog'), value_json, updated_at, PRIMARY KEY(business_id,key))`.
- `public_user` devuelve `screen`. Crear y editar empleado (`POST /api/users`, `PATCH /api/users/{id}`) aceptan `screen`; solo en negocios de comidas.
- Personal: `GET /api/restaurant/staff` (sin PIN; con `hasPin`), `POST`, `PATCH /{id}`, `DELETE /{id}` (solo propietario o administrador), `POST /{id}/verify-pin` (204 o 403, con límite de intentos).
- Ajustes: `GET /api/restaurant/prefs` → `{settings, catalog}`; `PUT /api/restaurant/prefs/settings` (`orders.manage`), `PUT /api/restaurant/prefs/catalog` (`catalog.edit`).
- Middleware: las rutas nuevas entran en `ROUTE_PERMISSIONS` y en lo que el cajero base puede hacer (leer personal y ajustes, verificar PIN); el módulo es el de pedidos.

### Aplicación
- `AuthUser.screen`. Tras iniciar sesión, `screen !== 'full'` va a `/mesero`. El guardián de rutas deja a esos usuarios solo en `/mesero` y `/account`.
- `/mesero`: `Waiter.tsx` con un marco móvil (encabezado + pestañas). En modo `waiter` el mesero es el usuario conectado; en `waiter_shared`, el elegido con PIN.
- `restaurantStaffStore`, `restaurantSettingsStore` y `restaurantCatalogStore` leen y escriben en el servidor fuera del modo escritorio, guardando copia local para que la pantalla no espere. El selector de personal (`StaffSwitcher`) y Ajustes › Usuarios del restaurante usan el servidor y verifican el PIN allí.
- Usuarios y roles: selector **Pantalla** al crear y editar empleados.

## Fuera de alcance

- Notificaciones con la app cerrada, impresión de comandas, propina y dividir cuenta.
- Migrar personal y ajustes guardados en navegadores.
- Cambiar el menú lateral de los demás usuarios.

## Lo que decide quien lo construye

- Los nombres internos de componentes y funciones, y cómo se reparte `Waiter.tsx` para quitarle el `Layout`.
- Cada cuánto se refrescan personal y ajustes desde el servidor (sugerido: al abrir y cada 30 s).
