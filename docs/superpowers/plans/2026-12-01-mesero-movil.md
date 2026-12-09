# Pantalla de mesero para celular: plan de trabajo

> **Para quien ejecute:** usar superpowers:executing-plans (en esta sesión) o superpowers:subagent-driven-development. Los pasos usan casillas (`- [ ]`).

**Objetivo:** que un mesero tome y siga pedidos desde el celular, con celular propio o compartido con PIN, sin ver el resto de la app.

**Arquitectura:** el servidor guarda la «Pantalla» de cada usuario, crea el rol personalizado Mesero, y pasa a guardar el personal del restaurante (PIN cifrado) y los ajustes del restaurante y del menú. La app reutiliza `Waiter.tsx` dentro de un marco móvil nuevo en `/mesero`.

**Tecnologías:** FastAPI + SQLite (migraciones numeradas), React + TypeScript + Vite, Vitest. Las pruebas del backend son scripts.

**Diseño:** [docs/superpowers/specs/2026-12-01-mesero-movil-design.md](../specs/2026-12-01-mesero-movil-design.md)

## Reglas generales

- Rama `feat/mesero-movil`. Commit solo cuando el usuario lo pida; los pasos «Commit» quedan como puntos de control (dejar los cambios listos y verificados).
- Backend: `.venv/Scripts/python.exe backend/tests/<archivo>.py` (sin pytest). El CI corre todos los `backend/tests/test_*.py`.
- Frontend: `npx vitest run <ruta>`, `npm run typecheck`, `npm run format:check`.
- Migración nueva: `database/migrations/016_restaurant_staff.sql`. No editar migraciones ya existentes (tienen checksum). Reflejar las columnas y tablas también en `database/schema.sql` y en `backend/core/schema.py` si allí se crean `auth_users` / `custom_roles`.
- Modo escritorio local (`isDesktopMode()`): todo sigue en `localStorage`, sin llamadas nuevas al servidor.
- No tocar el menú lateral (`Layout.tsx`) salvo lo imprescindible.
- Textos de la interfaz en español; mensajes de error del servidor en español.
- No commitear `package-lock.json` si npm lo poda (ver memoria del proyecto).

## Puntos de revisión (no los cubre ninguna prueba de un paso; cada uno tiene su prueba en la tarea indicada)

1. Un usuario con Pantalla de mesero escribe a mano `/dashboard` o `/pos` en la barra: debe volver a `/mesero` (Tarea 6).
2. Cinco PIN incorrectos seguidos para un mismo mesero: el sexto intento responde 429 aunque el PIN sea correcto (Tarea 3).
3. Un negocio de tienda intenta poner Pantalla «Mesero» a un empleado: 422 (Tarea 1).
4. El propietario intenta borrar el rol Mesero: 409, y el rol sigue (Tarea 2).
5. El celular compartido queda 3 minutos sin tocar: vuelve a pedir el PIN y no deja enviar pedidos a nombre del anterior (Tarea 6).

---

### Tarea 1: Pantalla del usuario (servidor)

**Archivos:**
- Crear: `database/migrations/016_restaurant_staff.sql`
- Modificar: `database/schema.sql`, `backend/core/schema.py` (si crea `auth_users`), `backend/core/security.py` (`public_user`), `backend/schemas.py` (`CreateStaffPayload`, `UpdateStaffPayload`), `backend/routers/business.py` (`create_business_user`, `update_business_user`, `GET /api/users`)
- Prueba: `backend/tests/test_waiter_screen.py`

**Interfaces:**
- Produce: columna `auth_users.app_screen` (`'full'|'waiter'|'waiter_shared'`, por defecto `'full'`); campo `screen` en la respuesta de `/api/auth/login`, `/api/auth/me`, `GET/POST/PATCH /api/users`; `screen` opcional en los payloads de crear y editar empleado.
- La migración 016 crea en el mismo archivo todo lo de las tareas 1–4: `auth_users.app_screen`, `custom_roles.preset TEXT`, tablas `restaurant_staff` y `restaurant_prefs` (columnas en el diseño).

- [ ] **Paso 1: prueba que falla** — `test_waiter_screen.py`, con el estilo de `test_password_sessions.py` (base temporal, `run()` y `if __name__ == "__main__"`), negocio de comidas `FOOD` como en `test_product_options.py` y plan `enterprise`:
  - Crear cajero con `screen: "waiter_shared"` → 201 y `json()["screen"] == "waiter_shared"`.
  - Login de ese cajero → `json()["user"]["screen"] == "waiter_shared"`; `/api/auth/me` igual.
  - Crear sin `screen` → `"full"`.
  - `PATCH /api/users/{id}` con `screen: "waiter"` → 200 y `"waiter"`.
  - `screen: "otra"` → 422.
  - Segundo negocio de tienda (`RETAIL`): crear con `screen: "waiter"` → 422 y `"comidas"` en `detail`.
- [ ] **Paso 2:** correr `.venv/Scripts/python.exe backend/tests/test_waiter_screen.py` → falla (no existe `screen`).
- [ ] **Paso 3:** migración 014 completa; `public_user` agrega `result["screen"] = row["app_screen"] if "app_screen" in keys else "full"`; payloads con `screen: Literal["full","waiter","waiter_shared"] | None = None`; en crear y editar, si `screen` no es `None` ni `"full"` y el tipo canónico del negocio (`canonical_business_type`) no es `"food"` → `HTTPException(422, "La pantalla de mesero solo está disponible en negocios de comidas.")`; guardar y devolver `screen` en las salidas de usuarios. Confirmar que las consultas que alimentan `public_user` en login y `/me` traen `app_screen`.
- [ ] **Paso 4:** la prueba pasa; correr también `test_custom_roles.py`, `test_password_sessions.py` y `test_user_plan_limit.py`.
- [ ] **Paso 5: punto de control** «feat(mesero): pantalla de mesero por usuario».

### Tarea 2: Rol Mesero (servidor)

**Archivos:**
- Modificar: `backend/routers/business.py` (`list_custom_roles`, `custom_role_out`, `delete_custom_role`)
- Prueba: `backend/tests/test_waiter_screen.py` (mismo archivo, sección nueva)

**Interfaces:**
- Produce: `ensure_waiter_role(conn: sqlite3.Connection, business_id: str) -> None`; `preset` (`"waiter"` o `None`) en cada rol de `GET/POST/PUT /api/custom-roles`.

- [ ] **Paso 1: prueba que falla:**
  - Propietario de comidas: `GET /api/custom-roles` trae exactamente un rol con `preset == "waiter"`, `name == "Mesero"` y `"orders.manage" in permissions` y `"sales.create" not in permissions`. Una segunda llamada no lo duplica.
  - Negocio de tienda: ningún rol con `preset`.
  - Negocio de comidas con un rol propio ya llamado «Mesero» creado antes del primer `GET`: el `GET` lo marca como preset (sigue habiendo un solo «Mesero»).
  - `DELETE` del rol Mesero → 409; el rol sigue en la lista.
  - `PUT` del rol Mesero con permisos `["orders.manage","sales.create"]` → 200, conserva `preset == "waiter"`.
  - Cajero creado con `customRoleId` del rol Mesero: `POST /api/orders` permitido y `POST /api/sales` → 403.
- [ ] **Paso 2:** correr la prueba → falla.
- [ ] **Paso 3:** `ensure_waiter_role`: si el negocio es de comidas y no hay fila con `preset='waiter'`: si existe un rol con nombre «Mesero» (sin distinguir mayúsculas), `UPDATE … SET preset='waiter'`; si no, `INSERT` con `expand_role_permissions(["orders.manage"])` y `created_by` = id del propietario del negocio. Llamarla dentro de `list_custom_roles` antes del `SELECT`. `delete_custom_role` → 409 «El rol Mesero viene con el sistema; puedes cambiar sus permisos pero no borrarlo.»
- [ ] **Paso 4:** la prueba pasa; correr `test_custom_roles.py`.
- [ ] **Paso 5: punto de control** «feat(mesero): rol Mesero en negocios de comidas».

### Tarea 3: Personal del restaurante y PIN (servidor)

**Archivos:**
- Crear: `backend/routers/restaurant_staff.py` (registrar en `backend/main.py` como los demás routers)
- Modificar: `backend/schemas.py`, `backend/core/rate_limit.py`, `backend/core/middleware.py`
- Prueba: `backend/tests/test_restaurant_staff.py`

**Interfaces:**
- Produce:
  - `GET /api/restaurant/staff` → `[{id, name, role, active, hasPin, createdAt}]` (nunca el PIN ni su hash).
  - `POST /api/restaurant/staff` `{name, role: "mesero"|"cocina"|"admin", active?: bool, pin?: str}` → 201, mismo formato.
  - `PATCH /api/restaurant/staff/{id}` `{name?, role?, active?, pin?}`; `pin: ""` quita el PIN, ausente lo conserva.
  - `DELETE /api/restaurant/staff/{id}` → 204.
  - `POST /api/restaurant/staff/{id}/verify-pin` `{pin}` → 204 correcto o sin PIN; 403 incorrecto; 429 bloqueado.
  - `failed_pins_by_staff = SlidingWindowLimiter(5, 15 * 60)` en `rate_limit.py`, y que `reset_all()` también lo limpie.
- Reglas: escribir (POST/PATCH/DELETE) solo propietario o administrador sin rol personalizado (403 «Solo el propietario o un administrador gestionan el equipo del restaurante.»). PIN: 4 a 8 dígitos (422 si no). Cifrado con `hash_password` / `verify_password` de `security.py` (no `hash_new_password`, que exige reglas de contraseña). Todo filtrado por `current_business_id()`; id de otro negocio → 404.
- Middleware: en `ROUTE_PERMISSIONS` `("/api/restaurant/staff*", "orders.view", "orders.view")`; `_module_for_request`: `/api/restaurant/` → `"orders"`; `_cashier_allowed`: `GET /api/restaurant/staff` y `POST /api/restaurant/staff/*/verify-pin`.

- [ ] **Paso 1: prueba que falla** — negocio de comidas, plan `enterprise`, propietario, cajero base y cajero con rol Mesero:
  - Propietario crea «Ana» (mesero, PIN `"1234"`) y «Luis» (mesero, sin PIN) → 201; la respuesta tiene `hasPin` y no tiene `pin` ni `pin_hash`.
  - En la base, `pin_hash` de Ana ≠ `"1234"`.
  - Cajero base y cajero Mesero: `GET` → 200 con los dos; `POST` → 403.
  - `verify-pin` de Ana: `"1234"` → 204; `"9999"` → 403. Luis con cualquier PIN → 204.
  - PIN `"12"` o `"abcd"` al crear → 422.
  - `PATCH` Ana `{pin: ""}` → `hasPin` false; `PATCH {name: "Ana María"}` conserva el resto.
  - Bloqueo: `reset_all()`, ponerle PIN otra vez a Ana, 5 intentos con `"0000"` (403) y el sexto con `"1234"` → 429.
  - Propietario de otro negocio: `PATCH` del id de Ana → 404.
  - Negocio de comidas sin el módulo `pedidos` → `GET` 403.
- [ ] **Paso 2:** correr → falla (404 en las rutas).
- [ ] **Paso 3:** implementar router, payloads, limitador y middleware según las interfaces.
- [ ] **Paso 4:** la prueba pasa; correr `test_auth_security.py` y `test_custom_roles.py`.
- [ ] **Paso 5: punto de control** «feat(restaurante): personal y PIN en el servidor».

### Tarea 4: Ajustes del restaurante y del menú (servidor)

**Archivos:**
- Modificar: `backend/routers/restaurant_staff.py`, `backend/core/middleware.py`
- Prueba: `backend/tests/test_restaurant_prefs.py`

**Interfaces:**
- Produce: `GET /api/restaurant/prefs` → `{"settings": <obj|null>, "catalog": <obj|null>}`; `PUT /api/restaurant/prefs/{key}` con `key` en `settings|catalog`, cuerpo `{"value": <objeto JSON>}` → 200 `{"value": …}`. Objeto de más de 64 KB o que no sea objeto → 422; otra `key` → 404.
- Permisos (`ROUTE_PERMISSIONS`, antes de la entrada genérica): `("/api/restaurant/prefs/catalog", "orders.view", "catalog.edit")`, `("/api/restaurant/prefs/settings", "orders.view", "orders.manage")`, `("/api/restaurant/prefs", "orders.view", "orders.view")`. Cajero base: solo `GET /api/restaurant/prefs`.

- [ ] **Paso 1: prueba que falla:**
  - Sin datos → `{"settings": None, "catalog": None}`.
  - Propietario `PUT settings {"value": {"tableNames": {"t1": "Terraza 1"}}}` → 200; el cajero lo lee igual en `GET`.
  - Propietario `PUT catalog {"value": {"p1": {"active": False}}}` → 200.
  - Cajero base `PUT settings` → 403. Cajero Mesero `PUT catalog` → 403.
  - `value` lista → 422; `PUT /api/restaurant/prefs/otra` → 404.
  - Otro negocio no ve los datos del primero.
- [ ] **Paso 2:** correr → falla.
- [ ] **Paso 3:** implementar con `INSERT … ON CONFLICT(business_id,key) DO UPDATE`.
- [ ] **Paso 4:** pasa; correr también `test_restaurant_staff.py`.
- [ ] **Paso 5: punto de control** «feat(restaurante): ajustes del restaurante y del menú en el servidor».

### Tarea 5: La app usa el servidor para personal y ajustes

**Archivos:**
- Modificar: `src/app/services/dataService.ts`, `src/app/utils/restaurantStaffStore.ts`, `src/app/utils/restaurantSettingsStore.ts`, `src/app/utils/restaurantCatalogStore.ts`, `src/app/components/restaurant/StaffSwitcher.tsx`, `src/app/pages/restaurant/Settings.tsx`
- Prueba: `src/app/utils/restaurantServerSync.test.ts`

**Interfaces:**
- Consume: rutas de las tareas 3 y 4.
- Produce en `dataService.ts`:
  - `interface RestaurantStaffRecord { id: string; name: string; role: 'mesero'|'cocina'|'admin'; active: boolean; hasPin: boolean; createdAt: string }`
  - `getRestaurantStaff(): Promise<RestaurantStaffRecord[]>`, `createRestaurantStaff(p: {name; role; active?; pin?})`, `updateRestaurantStaff(id, p: {name?; role?; active?; pin?})`, `deleteRestaurantStaff(id): Promise<void>`
  - `verifyRestaurantStaffPin(id: string, pin: string): Promise<boolean>` (204 → true, 403 → false; 429 u otro error → lanza con el mensaje del servidor)
  - `getRestaurantPrefs(): Promise<{ settings: unknown | null; catalog: unknown | null }>`, `saveRestaurantPrefs(key: 'settings'|'catalog', value: unknown): Promise<void>`
- Produce en `restaurantStaffStore.ts`: `RestaurantStaff` gana `hasPin?: boolean`; `useRestaurantStaff` devuelve además `requiresPin(person): boolean` y `checkPin(person, pin): Promise<boolean>`. `addStaff`, `updateStaff` y `removeStaff` pasan a devolver `Promise`.
- Comportamiento fuera del modo escritorio:
  - Personal: al montar y cada 30 s, `getRestaurantStaff()` reemplaza la lista local (sin PIN). `activeByRole` sigue siendo local de cada equipo. Si la lista del servidor llega vacía y el usuario es propietario o administrador, crear el personal inicial (admin, mesero, cocina con su nombre) en el servidor.
  - Ajustes y menú: al montar y cada 30 s, `getRestaurantPrefs()`; si el valor no es `null`, se normaliza y se guarda en el almacén local. Cada cambio local se envía con `saveRestaurantPrefs` (si falla: `toastError`).
- `StaffSwitcher` y `Settings.tsx` usan `requiresPin` / `checkPin`. En Ajustes › Usuarios, con servidor: el PIN no se muestra; campo vacío = conservar; botón «Quitar PIN» envía `pin: ''`.

- [ ] **Paso 1: prueba que falla** — `vi.mock('../services/dataService')`, `isDesktopMode` falso, `renderHook`:
  - `useRestaurantStaff`: con `getRestaurantStaff` devolviendo Ana (`hasPin: true`), la lista queda con Ana; `requiresPin(Ana)` true; `checkPin(Ana, '1234')` llama a `verifyRestaurantStaffPin('…', '1234')` y devuelve su resultado.
  - `addStaff({name:'Luis', role:'mesero'})` llama a `createRestaurantStaff`.
  - Lista vacía + usuario propietario → `createRestaurantStaff` llamado 3 veces; usuario cajero → 0 veces.
  - `useRestaurantSettings`: `getRestaurantPrefs` con `settings.tableNames.t1 = 'Terraza 1'` → `settings.tableNames.t1 === 'Terraza 1'`; `setTableName('t2','Barra')` llama a `saveRestaurantPrefs('settings', objeto con t2 'Barra')`.
  - Con `isDesktopMode` verdadero: ninguna función del servidor es llamada.
- [ ] **Paso 2:** `npx vitest run src/app/utils/restaurantServerSync.test.ts` → falla.
- [ ] **Paso 3:** implementar.
- [ ] **Paso 4:** pasa; `npx vitest run src/app` y `npm run typecheck`.
- [ ] **Paso 5: punto de control** «feat(restaurante): personal y ajustes compartidos entre equipos».

### Tarea 6: Pantalla `/mesero`

**Archivos:**
- Crear: `src/app/pages/restaurant/WaiterMobile.tsx`, `src/app/components/restaurant/WaiterMobileShell.tsx`, `src/app/components/restaurant/SharedWaiterGate.tsx`
- Modificar: `src/app/services/dataService.ts` (`AuthUser.screen?: 'full'|'waiter'|'waiter_shared'`), `src/app/security/permissions.ts`, `src/app/routes.tsx`, `src/app/pages/Login.tsx`, `src/app/pages/restaurant/Waiter.tsx`
- Pruebas: `src/app/security/permissions.test.ts`, `src/app/components/restaurant/SharedWaiterGate.test.tsx`

**Interfaces:**
- Produce en `permissions.ts`:
  - `isWaiterScreen(user?: Pick<AuthUser, 'screen'> | null): boolean` → `screen === 'waiter' || screen === 'waiter_shared'`.
  - `homePathFor(user: Pick<AuthUser, 'role'|'screen'|'businessActive'>): string` → `/platform` (superadmin), `/suspended` (negocio inactivo), `/mesero` (pantalla de mesero), `/dashboard`.
  - `canAccessPath`: `/mesero` exige `orders.manage` y el módulo `pedidos`, igual que `/restaurant/waiter`; agregarlo a las rutas del cajero base.
- `routes.tsx`: ruta `mesero` → `protect(<WaiterMobile />)`. En `ProtectedRoute`, si `isWaiterScreen(user)` y la ruta no es `/mesero` ni `/account` → `<Navigate to="/mesero" replace />`. `PublicRoute`, el redireccionamiento de `/suspended` y `Login.goToApp` usan `homePathFor`.
- `Waiter.tsx`: `export function Waiter({ shell = 'full', waiter, onSwitchWaiter }: { shell?: 'full' | 'mobile'; waiter?: EmpleadoRef; onSwitchWaiter?: () => void })`. Con `shell="mobile"` no usa `Layout` ni `StaffSwitcher` y se envuelve en `WaiterMobileShell`; si llega `waiter`, reemplaza al mesero activo en todo (saludo, «mis pedidos», pedidos nuevos). Con `shell="full"` todo queda como hoy.
- `WaiterMobileShell({ name, shared, onSwitch, tab, onTab, readyCount, children })`: encabezado con nombre, «Cambiar» (solo `shared`) y «Salir» (cierra sesión); abajo, pestañas **Mesas** (`view 'nuevo'`), **Mis pedidos** (`view 'pedidos'`, filtro `todos`), **Listos (n)** (`view 'pedidos'`, filtro `listos`). Botones de al menos 44 px de alto; respeta `env(safe-area-inset-bottom)`.
- `SharedWaiterGate({ children }: { children: (waiter: EmpleadoRef, lock: () => void) => ReactNode })`: sin mesero desbloqueado muestra «¿Quién toma el pedido?» con los meseros activos y un teclado numérico (0–9 y borrar); usa `requiresPin` / `checkPin` de la Tarea 5. El desbloqueo vive solo en memoria (recargar vuelve a pedir el PIN). Se bloquea con `lock()` o a los `SHARED_WAITER_IDLE_MS = 180_000` ms sin `pointerdown` ni `keydown`.
- `WaiterMobile`: `screen === 'waiter'` → `<Waiter shell="mobile" waiter={{ id: user.id, nombre: user.name, rol: 'mesero' }} />`; `waiter_shared` → `<SharedWaiterGate>{(w, lock) => <Waiter shell="mobile" waiter={w} onSwitchWaiter={lock} />}</SharedWaiterGate>`; `full` → `<Waiter shell="mobile" />`.

- [ ] **Paso 1: pruebas que fallan:**
  - `permissions.test.ts`: `homePathFor` con `screen: 'waiter'` → `/mesero`; `'full'` → `/dashboard`; superadmin → `/platform`; `businessActive: false` → `/suspended`. `isWaiterScreen` para los tres valores y `undefined`. `canAccessPath('/mesero', 'cashier', configComidasConPedidos)` true; sin el módulo `pedidos` false.
  - `SharedWaiterGate.test.tsx` (useRestaurantStaff simulado con Ana con PIN y Luis sin PIN):
    - Muestra los dos nombres. Tocar Luis desbloquea al instante y renderiza el hijo con `waiter.nombre === 'Luis'`.
    - Tocar Ana, teclear 1-2-3-4 con el teclado → `checkPin` llamado con `'1234'`; si devuelve false, mensaje «PIN incorrecto» y no se renderiza el hijo.
    - Con temporizadores falsos: desbloqueado, avanzar 180 000 ms → vuelve a la pregunta; un `pointerdown` a los 170 000 ms reinicia la cuenta.
- [ ] **Paso 2:** `npx vitest run src/app/security/permissions.test.ts src/app/components/restaurant/SharedWaiterGate.test.tsx` → falla.
- [ ] **Paso 3:** implementar. Corregir de paso el defecto visto el 2026-12-02 a 375 px: el contenedor `flex h-[calc(100dvh-6rem)] flex-col overflow-hidden` de `Waiter.tsx` mide 359 px de contenido para 343 px de ancho y queda con `scrollLeft = 16` tras agregar un producto o enviar un pedido, cortando el borde izquierdo; con el arreglo, `scrollWidth === clientWidth` en ese contenedor. Antes de tocar estilos, seguir el diseño aprobado (boceto del documento de diseño); no cambiar `Layout.tsx`.
- [ ] **Paso 4:** pasa; `npx vitest run`, `npm run typecheck`, `npm run format:check`.
- [ ] **Paso 5: punto de control** «feat(mesero): pantalla de mesero para celular».

### Tarea 7: Pantalla y rol Mesero en Usuarios y roles

**Archivos:**
- Modificar: `src/app/services/dataService.ts` (`BusinessUserRecord.screen`, `CustomRoleRecord.preset?: 'waiter' | null`, `screen` en `createBusinessUser` / `updateBusinessUser`), `src/app/pages/UsersRoles.tsx`
- Prueba: `src/app/pages/UsersRoles.test.tsx`

**Interfaces:**
- Consume: `screen` y `preset` de las tareas 1 y 2.
- En negocios de comidas (`config.type === 'restaurant'`): selector **Pantalla** (Completa / Mesero / Mesero · celular compartido) al crear empleado y en cada fila de empleado (cambia con `updateBusinessUser(id, { screen })`). Al elegir en el formulario un rol con `preset === 'waiter'`, la Pantalla pasa a «Mesero» (se puede cambiar). En otros negocios el selector no aparece. El rol Mesero no muestra el botón de borrar.

- [ ] **Paso 1: prueba que falla** — `dataService` simulado, negocio de comidas, roles `[{id:'r1', name:'Mesero', preset:'waiter', …}]`:
  - El formulario muestra «Pantalla». Elegir el rol Mesero → la Pantalla muestra «Mesero». Guardar → `createBusinessUser` recibe `customRoleId: 'r1'` y `screen: 'waiter'`.
  - El rol Mesero no tiene botón «Eliminar».
  - Negocio de tienda: no aparece «Pantalla».
- [ ] **Paso 2:** `npx vitest run src/app/pages/UsersRoles.test.tsx` → falla.
- [ ] **Paso 3:** implementar.
- [ ] **Paso 4:** pasa; `npx vitest run`, `npm run typecheck`, `npm run format:check`.
- [ ] **Paso 5: punto de control** «feat(mesero): pantalla y rol Mesero en Usuarios y roles».

### Tarea 8: Verificación completa

- [ ] Backend: todos los `backend/tests/test_*.py` con `.venv/Scripts/python.exe` → 0 fallos (y `python -m pyflakes backend scripts`).
- [ ] Frontend: `npm test`, `npm run typecheck`, `npm run format:check`, `npm run build` → sin errores.
- [ ] Navegador (configuraciones `backend-test` 8001 y `frontend-test` 5175 de `.claude/launch.json`, base de prueba, nunca los puertos 8000/5173 del usuario), ancho de celular (375×812):
  - Propietario de comidas crea «Ana» con rol Mesero y Pantalla Mesero; Ana inicia sesión → cae en `/mesero`, sin menú lateral; escribir `/dashboard` la devuelve a `/mesero`.
  - Ana toma un pedido para una mesa con nombre personalizado (configurado antes desde el PC) → la mesa muestra ese nombre; el pedido aparece en Cocina; al marcarlo listo, aparece en **Listos (1)**.
  - Cuenta con celular compartido: pide «¿Quién toma el pedido?»; PIN malo → mensaje; PIN bueno → entra; «Cambiar» vuelve a preguntar.
  - Pantalla completa (propietario) en `/restaurant/waiter`: igual que antes.
- [ ] Captura del celular para el usuario. Revisión final de toda la rama (código + pruebas) antes de proponer el commit.
