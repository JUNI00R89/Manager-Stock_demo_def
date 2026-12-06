# Lector Manager Stock (Bluetooth)

App Android que convierte el celular en lector de códigos para la caja de Manager Stock, sin internet. Escribe el código leído y pulsa Enter mediante Bluetooth Classic HID. El reconocimiento se realiza en el teléfono con ZXing incluido en el APK. Windows recibe las teclas en la ventana que tiene el foco.

## Uso con Manager Stock

1. Abre **Punto de Venta** en el computador. Debajo del buscador debe decir **Lector listo · F2**.
2. Escanea con el celular. La caja muestra **Añadido** (con las unidades en el carrito), **no está registrado** o **Sin existencias**. El celular solo confirma que envió el código: lo que pasó con la venta se ve en la caja.
3. Si la caja dice **Lector en pausa**, el cursor está en otro campo (cobro, cantidad, descuento). Toca el aviso o pulsa F2 para volver al buscador.
4. Las etiquetas con nombre de producto se imprimen desde **Productos → Etiquetas** en el computador. Desde el celular, **Etiquetas** genera un código suelto: escribe el código guardado en el producto tal cual, con sus ceros iniciales.
5. También funciona en **Bodega** (entradas, salidas, conteos, ajustes, traslados y recepción de órdenes de compra), **Nueva venta**, **Devoluciones**, consumos del **Hotel**, cobro de **Servicios** y **Productos** (muestra el producto leído). Cada lectura suma una unidad en la línea del producto; donde importa, avisa si no alcanzan las existencias o si el producto no corresponde (no está en la orden o en la venta).

## Preparación

1. Transfiere `LectorBluetooth.apk` al celular por USB e instálalo. Android puede pedir que permitas instalar desde la aplicación con la que abres el archivo. El APK lleva una firma de depuración para esta prueba. La versión 0.9 usa la misma firma del primer APK y se instala encima de las anteriores.
2. Usa Android 9 o posterior con soporte **Bluetooth HID Device**. Algunos fabricantes no habilitan ese perfil. Abre **Lector Bluetooth** y concede Cámara y, si aparece, Dispositivos cercanos.
3. Deja Bluetooth encendido. Cuando la app indique **Teclado listo**, pulsa **Hacer visible para Windows** y acepta el diálogo de Android. Mantén el lector abierto y el teléfono desbloqueado.
4. En Windows abre la configuración de Bluetooth y agrega el teléfono. Confirma cualquier código de emparejamiento que aparezca. Si el lector sigue sin mostrar **Conectado a…**, pulsa **Conectar** y selecciona el PC emparejado. Si Windows guardó un emparejamiento antiguo y la conexión HID falla, quitar el teléfono de Windows y emparejarlo con el teclado activo puede ayudar.

## Prueba de aceptación en Bloc de notas (sin Manager Stock)

1. En el celular apaga **Wi-Fi y datos móviles**, dejando **Bluetooth** encendido. Abre un documento vacío en el Bloc de notas y coloca el cursor en él.
2. Cuando en la cámara aparezca **Escaneo activo**, coloca una sola etiqueta numérica completa dentro del recuadro, con un margen a ambos lados. La lectura se limita a esa zona. La app emite dos notas ascendentes cuando Android acepta el envío completo por Bluetooth. Si el envío se interrumpe, suenan dos notas más graves y aparece un aviso. Ambos sonidos usan el volumen multimedia del celular. Comprueba que aparece exactamente el número impreso en Windows y que el cursor pasa a la línea siguiente.

   **Tamaño del recuadro:** pellizca la cámara con dos dedos. Separarlos de lado lo hace más ancho; separarlos hacia arriba, más alto (útil para códigos QR o etiquetas grandes). El tamaño se guarda para la próxima vez. Toca dos veces la cámara para volver al tamaño normal.
3. Mantén la misma etiqueta quieta frente a la cámara unos segundos. Debe aparecer una sola línea. Para volver a leer ese número, retira la etiqueta durante al menos un segundo y vuelve a mostrarla.
4. En un documento vacío haz **diez lecturas seguidas**. Muestra una etiqueta a la vez. Espera a que se escriba cada línea antes de mostrar la siguiente y compara las diez líneas con la secuencia esperada.
5. En la app pulsa **Desconectar** y confirma. Pulsa **Conectar**, selecciona el mismo PC y espera **Escaneo activo**. Pon el foco en el Bloc de notas y deja la cámara libre de etiquetas un segundo. Comprueba que el texto sigue igual hasta mostrar otra etiqueta y que esta añade exactamente una línea.

Usa **Encender linterna** si la cámara tiene flash compatible. **Pausar** detiene la lectura y apaga la linterna si estaba encendida. **Reanudar** vuelve a habilitar el escaneo sin tener que emparejar de nuevo.

Si una etiqueta EAN-13 tiene 13 dígitos impresos y empieza por 0, activa **0 inicial EAN-13**. Sus barras son idénticas a las de un UPC-A de 12 dígitos. Desactiva la opción para etiquetas UPC-A.

Formatos de esta versión: EAN-13, EAN-8, UPC-A, UPC-E, Code 128, Code 39 e ITF, con contenido de 1 a 128 dígitos. El contador indica que Android aceptó los informes de teclado. La comprobación del texto recibido se hace en el Bloc de notas. Si se corta la conexión en medio del envío, comprueba si quedó texto parcial antes de repetir la lectura. La app no reenvía lecturas automáticamente.

## Leer QR y crear códigos

- Acerca todo el QR al recuadro, incluidos los bordes blancos. En **Lectura local**, la app puede reconocer códigos aunque Windows esté desconectado. Pulsa **Copiar último código** para copiar el contenido completo al portapapeles.
- Los QR numéricos se envían por Bluetooth como las etiquetas numéricas. Para enviar al PC texto QR en ASCII imprimible de hasta 128 caracteres, activa **Texto QR · EE. UU.** y selecciona la distribución de teclado Inglés (Estados Unidos) en Windows. Desactiva Bloq Mayús. Los QR con acentos, emoji o saltos de línea se pueden copiar en el celular.
- En **Etiquetas**, selecciona QR, Code 128 o EAN-13, escribe el contenido y pulsa **Generar vista previa**. Elige **Guardar PNG** para almacenar la imagen en una carpeta local. Para EAN-13, puedes ingresar 12 dígitos para calcular el verificador o 13 si ya lo tienes.
- Al volver al lector, espera **Escaneo activo** o vuelve a conectar el PC si Android suspendió el teclado Bluetooth durante la creación.

## Imprimir desde Android

Una vez generada la vista previa de un QR, Code 128 o EAN-13, pulsa **Imprimir** y elige una impresora que aparezca en el diálogo de Android. El código se centra en una página y conserva sus proporciones. También puedes elegir **Guardar como PDF** y llevar el archivo a la caja Windows para imprimirlo allí.

La preparación de la página se hace en el celular. La impresión física depende de que Android pueda acceder a la impresora mediante su servicio de impresión. Prueba a escanear una copia impresa con el tamaño de papel que vas a usar.

## Compilar en Windows

Con JDK 21 en PATH, Android SDK Platform 34 y Build Tools 36.0.0:

```powershell
powershell -ExecutionPolicy Bypass -File .\Compilar.ps1
```

El script usa las herramientas locales del SDK y la biblioteca incluida en `lib`. Usa la misma clave de las versiones anteriores para que el APK se instale encima; sin ella genera una nueva y hay que desinstalar la app antes. La clave y los APK no se suben al repositorio. El código fuente está en `app/src/main` y los avisos de ZXing se incluyen junto al proyecto.
