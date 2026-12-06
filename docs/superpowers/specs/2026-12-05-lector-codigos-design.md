# Lector de códigos con el celular · diseño

**Para qué:** que un negocio sin lector físico use el celular Android como lector por Bluetooth (teclado HID)
y que la caja de Manager Stock confirme cada lectura con claridad. Aprobado por el equipo el 2026-12-05.

## Enfoques considerados
- **QR + servidor** (el celular manda la lectura por internet a la caja): funciona en iPhone, pero necesita internet o servidor local.
- **Bluetooth HID** (el celular se comporta como un teclado): no necesita internet ni cambios en el servidor; solo Android 9+ con perfil HID. **Elegido**, porque el prototipo ya funciona con equipos reales.

## Lo que se construye
1. **Ventas (punto de venta y Mesas):** una lectura termina en uno de tres mensajes visibles junto al buscador:
   añadido (solo cuando el carrito ya cambió), código no registrado (con «Crear producto» si hay permiso) o sin existencias.
   El aviso falso de «añadido» desaparece. En el punto de venta, si ningún campo tiene el cursor y no hay un diálogo
   abierto, la escritura rápida terminada en Enter se trata como lectura; si el cursor está en otro campo, se respeta.
   Un indicador junto al buscador dice si el lector está listo; F2 sigue llevando al buscador.
2. **Etiquetas desde Productos:** imprimir o guardar en PDF etiquetas con nombre y código, con copias.
   Usa el código guardado tal cual (ceros iniciales incluidos): EAN-13 si es válido, si no Code 128; sin código, el SKU.
   Generador propio de Code 128 y EAN-13 (la librería instalada solo dibuja QR), verificado leyendo la imagen con ZXing.
3. **Lector Android (`lector-bluetooth/`):** copia del prototipo con los colores y mensajes de Manager Stock.
   Cámara, estado de conexión y último código primero; «Crear código» pasa a «Etiquetas». Se conserva todo lo demás.

## Fuera de alcance (propuestas)
Conteos y devoluciones con escaneo, sumar al repetir en Entradas, impedir códigos repetidos entre productos.

## Límites conocidos
El celular no sabe si la caja agregó el producto: la confirmación se ve en el PC.
La prueba con celular, impresora y caja reales la hace el equipo.
