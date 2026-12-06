package com.prototipo.lectorbluetooth;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.bluetooth.*;
import android.content.Intent;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.SharedPreferences;
import com.google.zxing.BarcodeFormat;
import com.google.zxing.Result;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.ImageFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioManager;
import android.media.AudioAttributes;
import android.media.SoundPool;
import android.content.res.AssetFileDescriptor;
import java.io.IOException;
import android.hardware.Camera;
import android.os.*;
import android.view.*;
import android.widget.*;
import java.util.*;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@SuppressWarnings("deprecation")
public final class MainActivity extends Activity implements SurfaceHolder.Callback {
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final ExecutorService decoder = Executors.newSingleThreadExecutor();
    private BluetoothAdapter adapter;
    private BluetoothHidDevice hid;
    private BluetoothDevice host;
    private Camera camera;
    private SurfaceView preview;
    private View guide;
    private FrameLayout cameraPanel;
    /** Tamaño del recuadro elegido con los dedos, en dp; 0 = el de siempre. */
    private int guideWidthDp, guideHeightDp;
    private static final String PREFS = "lector", GUIDE_WIDTH = "marcoAncho", GUIDE_HEIGHT = "marcoAlto";
    private int previewRotation;
    private boolean paused, torchAvailable, torchOn;
    private final ScanGate gate = new ScanGate();
    private SoundPool sounds;
    private int confirmationSound, interruptedSound;
    private boolean confirmationReady, interruptionReady;
    private TextView connection, result, mode, lastCode;
    private Button pair, connect, pause, torch, copy, create;
    private CheckBox ean13, qrText;
    private String lastRead;
    private boolean foreground, registered, requestingProfile, registering;
    private int session, reading, sent;
    private boolean scanning, sending;


    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        prepareSounds();

        getWindow().setStatusBarColor(Ui.BACKGROUND);
        getWindow().setNavigationBarColor(Ui.BACKGROUND);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setBackgroundColor(Ui.BACKGROUND);
        layout.setPadding(dp(16), dp(12), dp(16), dp(12));
        layout.setFitsSystemWindows(true);

        // Encabezado como el de Ventas: marca pequeña en naranja, título y el estado de conexión.
        layout.addView(Ui.text(this, "MANAGER STOCK", 11, Ui.BRAND_TEXT, true));
        LinearLayout titleRow = new LinearLayout(this);
        titleRow.setGravity(Gravity.CENTER_VERTICAL);
        titleRow.addView(Ui.text(this, "Lector de códigos", 22, Ui.TEXT, true), new LinearLayout.LayoutParams(0, -2, 1));
        create = button("Etiquetas", () -> startActivity(new Intent(this, CreateCodeActivity.class)));
        titleRow.addView(create, new LinearLayout.LayoutParams(-2, dp(40)));
        layout.addView(titleRow);
        connection = Ui.text(this, "", 13, Ui.MUTED, true);
        connection.setPadding(dp(12), dp(6), dp(12), dp(6));
        connection.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        LinearLayout.LayoutParams connectionPosition = new LinearLayout.LayoutParams(-2, -2);
        connectionPosition.topMargin = dp(6);
        layout.addView(connection, connectionPosition);
        setConnection("Preparando conexión…");

        // La cámara ocupa todo el espacio libre: es lo que más se mira.
        cameraPanel = new FrameLayout(this);
        cameraPanel.setBackground(Ui.rounded(this, Color.BLACK, 0, 16));
        cameraPanel.setClipToOutline(true);
        preview = new SurfaceView(this);
        preview.getHolder().addCallback(this);
        cameraPanel.addView(preview, new FrameLayout.LayoutParams(-1, -1));
        guide = new View(this);
        GradientDrawable outline = new GradientDrawable();
        outline.setColor(Color.TRANSPARENT);
        outline.setCornerRadius(dp(14));
        outline.setStroke(dp(3), 0xfff97316);
        guide.setBackground(outline);
        FrameLayout.LayoutParams guidePosition = new FrameLayout.LayoutParams(-1, dp(134), Gravity.CENTER);
        guidePosition.setMargins(dp(22), 0, dp(22), 0);
        cameraPanel.addView(guide, guidePosition);
        SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        guideWidthDp = prefs.getInt(GUIDE_WIDTH, 0);
        guideHeightDp = prefs.getInt(GUIDE_HEIGHT, 0);
        cameraPanel.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> {
            if (r - l != or - ol || b - t != ob - ot) ui.post(this::applyGuideSize);
        });
        enableGuideResize();

        mode = Ui.text(this, "En espera de conexión", 13, 0xffffffff, true);
        mode.setPadding(dp(12), dp(6), dp(12), dp(6));
        mode.setBackground(Ui.rounded(this, 0xcc0f172a, 0, 999));
        FrameLayout.LayoutParams modePosition =
                new FrameLayout.LayoutParams(-2, -2, Gravity.TOP | Gravity.CENTER_HORIZONTAL);
        modePosition.topMargin = dp(12);
        cameraPanel.addView(mode, modePosition);
        LinearLayout.LayoutParams cameraPosition = new LinearLayout.LayoutParams(-1, 0, 1);
        cameraPosition.topMargin = dp(10);
        cameraPosition.bottomMargin = dp(10);
        layout.addView(cameraPanel, cameraPosition);

        // Último código: la tarjeta blanca de los resúmenes de Manager Stock.
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(14), dp(10), dp(14), dp(10));
        card.setBackground(Ui.rounded(this, Ui.CARD, Ui.BORDER, 16));
        card.addView(Ui.text(this, "ÚLTIMO CÓDIGO", 11, Ui.MUTED, true));
        lastCode = Ui.text(this, "—", 22, Ui.TEXT, true);
        lastCode.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        lastCode.setSingleLine(true);
        lastCode.setEllipsize(android.text.TextUtils.TruncateAt.MIDDLE);
        card.addView(lastCode);
        result = Ui.text(this, "Centra una etiqueta en el recuadro. Retírala para repetir el mismo código. Pellizca la cámara para cambiar el tamaño del recuadro.", 13, Ui.MUTED, false);
        result.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        result.setMaxLines(3);
        result.setEllipsize(android.text.TextUtils.TruncateAt.END);
        card.addView(result);
        layout.addView(card, new LinearLayout.LayoutParams(-1, -2));

        LinearLayout scanActions = new LinearLayout(this);
        scanActions.setPadding(0, dp(8), 0, 0);
        pause = button("Pausar", this::togglePause);
        torch = button("Encender linterna", this::toggleTorch);
        copy = button("Copiar", this::copyLastCode);
        scanActions.addView(pause, weighted());
        scanActions.addView(torch, weighted());
        scanActions.addView(copy, weighted());
        layout.addView(scanActions);

        LinearLayout actions = new LinearLayout(this);
        actions.setPadding(0, dp(8), 0, 0);
        connect = Ui.button(this, "Conectar", true, this::chooseHost);
        pair = button("Hacer visible", this::makeDiscoverable);
        actions.addView(connect, weighted());
        actions.addView(pair, weighted());
        layout.addView(actions);

        LinearLayout settings = new LinearLayout(this);
        ean13 = checkbox("0 inicial EAN-13");
        qrText = checkbox("Texto QR · EE. UU.");
        settings.addView(ean13, new LinearLayout.LayoutParams(0, -2, 1));
        settings.addView(qrText, new LinearLayout.LayoutParams(0, -2, 1));
        layout.addView(settings);
        setContentView(layout);
        BluetoothManager manager = getSystemService(BluetoothManager.class);
        adapter = manager == null ? null : manager.getAdapter();
        refreshButtons();
        ArrayList<String> permissions = new ArrayList<>();
        for (String permission : new String[]{Manifest.permission.CAMERA,
                Manifest.permission.BLUETOOTH_CONNECT, Manifest.permission.BLUETOOTH_ADVERTISE}) {
            if (!permission.equals(Manifest.permission.CAMERA) && Build.VERSION.SDK_INT < 31) continue;
            if (!allowed(permission)) permissions.add(permission);
        }
        if (!permissions.isEmpty()) requestPermissions(permissions.toArray(new String[0]), 1);
    }

    private void prepareSounds() {
        AudioAttributes audio = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
        sounds = new SoundPool.Builder().setMaxStreams(1).setAudioAttributes(audio).build();
        sounds.setOnLoadCompleteListener((pool, id, status) -> {
            if (status != 0) return;
            if (id == confirmationSound) confirmationReady = true;
            if (id == interruptedSound) interruptionReady = true;
        });
        confirmationSound = loadSound("confirmacion.wav");
        interruptedSound = loadSound("interrupcion.wav");
    }

    private int loadSound(String name) {
        try (AssetFileDescriptor asset = getAssets().openFd(name)) {
            return sounds.load(asset, 1);
        } catch (IOException unavailable) {
            return 0;
        }
    }

    // Pellizcar con dos dedos cambia el recuadro: separarlos de lado lo ensancha, hacia arriba lo hace más alto.
    // Doble toque vuelve al tamaño de siempre. La lectura usa exactamente ese recuadro.
    private void enableGuideResize() {
        ScaleGestureDetector pinch = new ScaleGestureDetector(this, new ScaleGestureDetector.SimpleOnScaleGestureListener() {
            private float startWidth, startHeight, startSpanX, startSpanY;

            @Override public boolean onScaleBegin(ScaleGestureDetector detector) {
                startWidth = guide.getWidth();
                startHeight = guide.getHeight();
                startSpanX = detector.getCurrentSpanX();
                startSpanY = detector.getCurrentSpanY();
                return true;
            }

            @Override public boolean onScale(ScaleGestureDetector detector) {
                // Con los dedos casi alineados un eje no cambia, para que no salte.
                float width = startSpanX < dp(40) ? startWidth : startWidth * detector.getCurrentSpanX() / startSpanX;
                float height = startSpanY < dp(40) ? startHeight : startHeight * detector.getCurrentSpanY() / startSpanY;
                setGuideSize(Math.round(width), Math.round(height));
                return true;
            }

            @Override public void onScaleEnd(ScaleGestureDetector detector) {
                float density = getResources().getDisplayMetrics().density;
                guideWidthDp = Math.round(guide.getLayoutParams().width / density);
                guideHeightDp = Math.round(guide.getLayoutParams().height / density);
                saveGuideSize();
                showResult("Recuadro ajustado y guardado"
                        + ". Toca dos veces la cámara para volver al tamaño normal.", Ui.MUTED);
            }
        });
        GestureDetector taps = new GestureDetector(this, new GestureDetector.SimpleOnGestureListener() {
            @Override public boolean onDoubleTap(MotionEvent event) {
                guideWidthDp = 0;
                guideHeightDp = 0;
                saveGuideSize();
                applyGuideSize();
                showResult("Recuadro en su tamaño normal.", Ui.MUTED);
                return true;
            }
        });
        cameraPanel.setOnTouchListener((view, event) -> {
            pinch.onTouchEvent(event);
            if (!pinch.isInProgress()) taps.onTouchEvent(event);
            return true;
        });
    }

    private void applyGuideSize() {
        if (cameraPanel.getWidth() == 0) return;
        setGuideSize(guideWidthDp > 0 ? dp(guideWidthDp) : cameraPanel.getWidth() - dp(44),
                guideHeightDp > 0 ? dp(guideHeightDp) : dp(134));
    }

    private void setGuideSize(int width, int height) {
        int maxWidth = cameraPanel.getWidth() - dp(16), maxHeight = cameraPanel.getHeight() - dp(16);
        if (maxWidth <= 0 || maxHeight <= 0) return;
        FrameLayout.LayoutParams position = (FrameLayout.LayoutParams) guide.getLayoutParams();
        position.width = Math.max(Math.min(dp(120), maxWidth), Math.min(width, maxWidth));
        position.height = Math.max(Math.min(dp(60), maxHeight), Math.min(height, maxHeight));
        position.setMargins(0, 0, 0, 0);
        guide.setLayoutParams(position);
    }

    private void saveGuideSize() {
        getSharedPreferences(PREFS, MODE_PRIVATE).edit()
                .putInt(GUIDE_WIDTH, guideWidthDp).putInt(GUIDE_HEIGHT, guideHeightDp).apply();
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private Button button(String label, Runnable action) {
        return Ui.button(this, label, false, action);
    }

    private LinearLayout.LayoutParams weighted() {
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(0, dp(44), 1);
        params.setMargins(dp(3), 0, dp(3), 0);
        return params;
    }

    private CheckBox checkbox(String title) {
        CheckBox checkbox = Ui.checkbox(this, title);
        checkbox.setOnCheckedChangeListener((view, enabled) -> gate.interrupt());
        return checkbox;
    }

    /** Estado de conexión con color: verde conectado, rojo si algo impide conectar, ámbar mientras tanto. */
    private void setConnection(String text) {
        boolean problem = text.startsWith("No se pudo") || text.contains("rechazó") || text.contains("no tiene Bluetooth")
                || text.contains("no ofrece") || text.contains("no respondió") || text.startsWith("Autoriza")
                || text.startsWith("Enciende");
        Ui.pill(connection, text, host != null ? Ui.Tone.OK : problem ? Ui.Tone.ERROR : Ui.Tone.WARN);
    }

    private void showResult(String message, int color) {
        result.setText(message);
        result.setTextColor(color);
    }

    private void copyLastCode() {
        if (lastRead == null) return;
        ClipboardManager clipboard = getSystemService(ClipboardManager.class);
        clipboard.setPrimaryClip(ClipData.newPlainText("Código", lastRead));
        Toast.makeText(this, "Código copiado", Toast.LENGTH_SHORT).show();
    }

    private boolean allowed(String permission) {
        return checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean bluetoothAllowed() {
        return Build.VERSION.SDK_INT < 31 || allowed(Manifest.permission.BLUETOOTH_CONNECT);
    }

    @Override public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        prepareBluetooth();
        openCamera();
    }

    @Override protected void onResume() {
        super.onResume();
        foreground = true;
        prepareBluetooth();
        openCamera();
    }

    @Override protected void onPause() {
        foreground = false;
        closeCamera();
        super.onPause();
    }

    @Override protected void onStop() {
        session++;
        if (sending) showResult("Envío interrumpido. Revisa en la caja si quedó un código a medias.", Ui.ERROR);
        sending = false;
        if (hid != null) {
            if (host != null) hid.sendReport(host, 0, Keyboard.RELEASE);
            hid.unregisterApp();
            adapter.closeProfileProxy(BluetoothProfile.HID_DEVICE, hid);
        }
        hid = null;
        host = null;
        registered = false;
        registering = false;
        requestingProfile = false;
        super.onStop();
    }

    @Override protected void onDestroy() {
        decoder.shutdownNow();
        if (sounds != null) sounds.release();
        ui.removeCallbacksAndMessages(null);
        super.onDestroy();
    }

    private void prepareBluetooth() {
        if (!foreground) return;
        if (adapter == null) {
            setConnection("Este teléfono no tiene Bluetooth.");
        } else if (!bluetoothAllowed()) {
            setConnection("Autoriza Dispositivos cercanos en los ajustes de la app.");
        } else if (!adapter.isEnabled()) {
            setConnection("Enciende Bluetooth y pulsa Conectar.");
        } else if (hid == null && !requestingProfile) {
            int generation = session;
            setConnection("Preparando teclado Bluetooth…");
            requestingProfile = adapter.getProfileProxy(this, new BluetoothProfile.ServiceListener() {
                @Override public void onServiceConnected(int profile, BluetoothProfile proxy) {
                    if (generation != session || isDestroyed()) {
                        adapter.closeProfileProxy(profile, proxy);
                        return;
                    }
                    requestingProfile = false;
                    hid = (BluetoothHidDevice) proxy;
                    registerKeyboard();
                }

                @Override public void onServiceDisconnected(int profile) {
                    if (generation != session) return;
                    hid = null;
                    setUnregistered("Servicio Bluetooth desconectado. Pulsa Conectar.");
                }
            }, BluetoothProfile.HID_DEVICE);
            if (!requestingProfile) setConnection("El teléfono no ofrece el perfil Bluetooth HID Device.");
            else ui.postDelayed(() -> {
                if (generation == session && requestingProfile) {
                    setConnection("El perfil HID no respondió. Reabre la app con Bluetooth encendido.");
                }
            }, 5000);
        } else if (hid != null && !registered && !registering) {
            registerKeyboard();
        }
        refreshButtons();
    }

    private void registerKeyboard() {
        if (hid == null || registered || registering) return;
        int generation = session;
        BluetoothHidDevice device = hid;
        BluetoothHidDeviceAppSdpSettings info = new BluetoothHidDeviceAppSdpSettings(
                "Lector Bluetooth", "Lector de etiquetas", "Prototipo",
                BluetoothHidDevice.SUBCLASS1_KEYBOARD, Keyboard.DESCRIPTOR);
        registering = device.registerApp(info, null, null, getMainExecutor(),
                new BluetoothHidDevice.Callback() {
            @Override public void onAppStatusChanged(BluetoothDevice plugged, boolean ready) {
                if (session != generation || hid != device) return;
                registering = false;
                if (!ready) {
                    setUnregistered("Teclado inactivo. Pulsa Conectar para volver a registrarlo.");
                    return;
                }
                registered = true;
                setConnection("Teclado listo. Empareja Windows o elige un equipo.");
                refreshButtons();
            }

            @Override public void onConnectionStateChanged(BluetoothDevice remote, int state) {
                if (session != generation || hid != device || !registered) return;
                if (state == BluetoothProfile.STATE_CONNECTED) {
                    if (host != null && !host.equals(remote)) {
                        device.disconnect(remote);
                        return;
                    }
                    host = remote;
                    setConnection("Conectado a " + deviceName(remote));
                } else if (state == BluetoothProfile.STATE_CONNECTING && host == null) {
                    setConnection("Conectando con " + deviceName(remote) + "…");
                } else if (state == BluetoothProfile.STATE_DISCONNECTED && (host == null || host.equals(remote))) {
                    host = null;
                    if (sending) finishSend(null);
                    stopScanning();
                    setConnection("Desconectado. Pulsa Conectar o reconectar.");
                }
                refreshButtons();
            }

            @Override public void onGetReport(BluetoothDevice remote, byte type, byte id, int size) {
                if (session != generation || hid != device) return;
                if (id == 0 && type == BluetoothHidDevice.REPORT_TYPE_INPUT) {
                    device.replyReport(remote, type, id, Keyboard.RELEASE);
                } else if (id == 0 && type == BluetoothHidDevice.REPORT_TYPE_OUTPUT) {
                    device.replyReport(remote, type, id, new byte[1]);
                } else device.reportError(remote, BluetoothHidDevice.ERROR_RSP_INVALID_RPT_ID);
            }

            @Override public void onSetReport(BluetoothDevice remote, byte type, byte id, byte[] data) {
                if (session != generation || hid != device) return;
                byte response = id == 0 && type == BluetoothHidDevice.REPORT_TYPE_OUTPUT && data.length == 1
                        ? BluetoothHidDevice.ERROR_RSP_SUCCESS : BluetoothHidDevice.ERROR_RSP_INVALID_PARAM;
                device.reportError(remote, response);
            }
        });
        if (!registering) setConnection("Android rechazó el registro del teclado Bluetooth.");
    }

    private void setUnregistered(String status) {
        registered = false;
        registering = false;
        host = null;
        stopScanning();
        if (sending) finishSend(null);
        setConnection(status);
        refreshButtons();
    }

    private void makeDiscoverable() {
        if (Build.VERSION.SDK_INT >= 31 && !allowed(Manifest.permission.BLUETOOTH_ADVERTISE)) {
            requestPermissions(new String[]{Manifest.permission.BLUETOOTH_ADVERTISE}, 2);
            return;
        }
        startActivity(new Intent(BluetoothAdapter.ACTION_REQUEST_DISCOVERABLE)
                .putExtra(BluetoothAdapter.EXTRA_DISCOVERABLE_DURATION, 120));
    }

    private String deviceName(BluetoothDevice remote) {
        String name = remote.getName();
        return name == null ? remote.getAddress() : name;
    }

    private void chooseHost() {
        if (!registered) {
            prepareBluetooth();
            return;
        }
        if (host != null) {
            new AlertDialog.Builder(this).setMessage("¿Desconectar el teclado de " + deviceName(host) + "?")
                .setNegativeButton("Cancelar", null)
                .setPositiveButton("Desconectar", (dialog, which) -> {
                    if (host != null && !hid.disconnect(host)) showResult("No se pudo solicitar la desconexión.", Ui.ERROR);
                }).show();
            return;
        }
        ArrayList<BluetoothDevice> devices = new ArrayList<>(adapter.getBondedDevices());
        if (devices.isEmpty()) {
            setConnection("Haz visible el teléfono y agrégalo desde Bluetooth en Windows.");
            return;
        }
        String[] labels = devices.stream().map(this::deviceName).toArray(String[]::new);
        new AlertDialog.Builder(this).setTitle("Elige el equipo Windows")
            .setItems(labels, (dialog, index) -> {
                if (hid == null || !registered || !hid.connect(devices.get(index))) {
                    setConnection("No se pudo iniciar la conexión HID.");
                } else setConnection("Solicitando conexión con " + labels[index] + "…");
            }).show();
    }

    private void togglePause() {
        paused = !paused;
        if (paused) {
            stopScanning();
            if (torchOn) setTorch(false);
        }
        refreshButtons();
    }

    private void toggleTorch() {
        setTorch(!torchOn);
        refreshButtons();
    }

    private void setTorch(boolean enabled) {
        if (camera == null || !torchAvailable) return;
        try {
            Camera.Parameters parameters = camera.getParameters();
            parameters.setFlashMode(enabled ? Camera.Parameters.FLASH_MODE_TORCH : Camera.Parameters.FLASH_MODE_OFF);
            camera.setParameters(parameters);
            torchOn = enabled;
        } catch (RuntimeException error) {
            showResult("No se pudo cambiar la linterna.", Ui.ERROR);
        }
    }

    private void refreshButtons() {
        boolean connected = host != null;
        Ui.enable(pair, registered && !connected);
        Ui.enable(connect, !sending);
        connect.setText(connected ? "Desconectar" : "Conectar");
        ean13.setEnabled(!sending);
        qrText.setEnabled(!sending);
        Ui.enable(create, !sending);
        Ui.enable(pause, camera != null && !sending);
        pause.setText(paused ? "Reanudar" : "Pausar");
        Ui.enable(torch, torchAvailable && (!paused || torchOn));
        Ui.enable(copy, lastRead != null);
        torch.setText(torchOn ? "Apagar linterna" : "Linterna");
        if (camera == null) mode.setText("Cámara no disponible");
        else if (sending) mode.setText("Enviando…");
        else if (paused) mode.setText("Escaneo en pausa");
        else mode.setText(connected ? "Escaneo activo" : "Lectura local");

        if (foreground && camera != null && !scanning && !paused) {
            scanning = true;
            requestFrame(++reading);
        }
    }

    @Override public void surfaceCreated(SurfaceHolder holder) { openCamera(); }
    @Override public void surfaceChanged(SurfaceHolder holder, int format, int width, int height) { openCamera(); }
    @Override public void surfaceDestroyed(SurfaceHolder holder) { closeCamera(); }

    private void openCamera() {
        if (!foreground || camera != null || !allowed(Manifest.permission.CAMERA)
                || !preview.getHolder().getSurface().isValid()) return;
        try {
            int back = -1;
            Camera.CameraInfo info = new Camera.CameraInfo();
            for (int i = 0; i < Camera.getNumberOfCameras(); i++) {
                Camera.getCameraInfo(i, info);
                if (info.facing == Camera.CameraInfo.CAMERA_FACING_BACK) {
                    back = i;
                    break;
                }
            }
            if (back < 0) {
                showResult("Se necesita una cámara trasera.", Ui.ERROR);
                return;
            }
            camera = Camera.open(back);
            Camera.Parameters parameters = camera.getParameters();
            parameters.setPreviewFormat(ImageFormat.NV21);
            List<Camera.Size> sizes = parameters.getSupportedPreviewSizes();
            if (sizes != null && !sizes.isEmpty()) {
                Camera.Size size = Collections.min(sizes,
                        Comparator.comparingLong(s -> Math.abs((long) s.width * s.height - 921600)));
                parameters.setPreviewSize(size.width, size.height);
            }
            List<String> focus = parameters.getSupportedFocusModes();
            if (focus != null && focus.contains(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE)) {
                parameters.setFocusMode(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE);
            }
            List<String> flashModes = parameters.getSupportedFlashModes();
            torchAvailable = flashModes != null && flashModes.contains(Camera.Parameters.FLASH_MODE_TORCH)
                    && flashModes.contains(Camera.Parameters.FLASH_MODE_OFF);
            if (torchAvailable) parameters.setFlashMode(Camera.Parameters.FLASH_MODE_OFF);
            camera.setParameters(parameters);
            int rotation = getWindowManager().getDefaultDisplay().getRotation() * 90;
            previewRotation = (info.orientation - rotation + 360) % 360;
            camera.setDisplayOrientation(previewRotation);
            camera.setPreviewDisplay(preview.getHolder());
            camera.startPreview();
        } catch (Exception error) {
            closeCamera();
            showResult("No se pudo abrir la cámara. Reabre la app y revisa el permiso.", Ui.ERROR);
        }
        refreshButtons();
    }

    private void closeCamera() {
        stopScanning();
        if (camera != null) {
            camera.setOneShotPreviewCallback(null);
            camera.release();
            camera = null;
        }
        torchAvailable = false;
        torchOn = false;
        refreshButtons();
    }

    private void stopScanning() {
        scanning = false;
        reading++;
        gate.interrupt();
    }

    private void requestFrame(int token) {
        if (!scanning || token != reading || camera == null || !foreground) return;
        if (sending) {
            ui.postDelayed(() -> requestFrame(token), 100);
            return;
        }
        camera.setOneShotPreviewCallback((data, source) -> {
            if (!scanning || token != reading) return;
            if (data == null) {
                ui.postDelayed(() -> requestFrame(token), 100);
                return;
            }
            Camera.Size size = source.getParameters().getPreviewSize();
            if (preview.getWidth() == 0 || preview.getHeight() == 0 || guide.getWidth() == 0
                    || guide.getHeight() == 0) {
                ui.postDelayed(() -> requestFrame(token), 100);
                return;
            }
            double guideWidth = (double) guide.getWidth() / preview.getWidth();
            double guideHeight = (double) guide.getHeight() / preview.getHeight();
            boolean sideways = previewRotation % 180 != 0;
            double frameWidth = sideways ? guideHeight : guideWidth;
            double frameHeight = sideways ? guideWidth : guideHeight;
            boolean preferEan13 = ean13.isChecked();
            boolean sendQrText = qrText.isChecked();
            decoder.execute(() -> {
                Result code = BarcodeReader.read(data, size.width, size.height, frameWidth, frameHeight, preferEan13);
                String value = code == null ? null : code.getText();
                boolean qr = code != null && code.getBarcodeFormat() == BarcodeFormat.QR_CODE;
                byte[] keys = value == null ? null : Keyboard.keys(value, qr && sendQrText);
                ui.post(() -> {
                    if (!scanning || token != reading) return;
                    if (preferEan13 == ean13.isChecked() && sendQrText == qrText.isChecked()
                            && gate.accept(value, SystemClock.uptimeMillis())) {
                        lastRead = value;
                        lastCode.setText(value);
                        Ui.enable(copy, true);
                        if (keys != null && host != null && hid != null) {
                            sending = true;
                            showResult("Enviando a la caja…", Ui.MUTED);
                            refreshButtons();
                            send(value, keys, 0, session, hid, host);
                        } else {
                            playConfirmation();
                            showResult((qr ? "QR leído" : "Código leído") + " en el celular. "
                                    + (host == null ? "No se envió: conecta la caja." : "No se envió: este contenido no se puede teclear."), Ui.WARN);
                        }
                    }
                    ui.postDelayed(() -> requestFrame(token), 100);
                });
            });
        });
    }

    private void send(String value, byte[] keys, int step, int generation,
                      BluetoothHidDevice device, BluetoothDevice destination) {
        if (generation != session || !sending) return;
        if (hid != device || !destination.equals(host)) {
            finishSend(null);
            return;
        }
        if (step == keys.length * 2) {
            finishSend(value);
            return;
        }
        byte[] report = Keyboard.RELEASE;
        if (step % 2 == 0) {
            report = new byte[8];
            int key = keys[step / 2] & 0xff;
            if ((key & 0x80) != 0) report[0] = 0x02;
            report[2] = (byte) (key & 0x7f);
        }
        if (!device.sendReport(destination, 0, report)) {
            device.sendReport(destination, 0, Keyboard.RELEASE);
            finishSend(null);
            return;
        }
        ui.postDelayed(() -> send(value, keys, step + 1, generation, device, destination), 18);
    }

    private void playConfirmation() {
        if (confirmationReady) sounds.play(confirmationSound, 1, 1, 1, 0, 1);
    }

    private void finishSend(String value) {
        sending = false;
        if (value == null) {
            if (interruptionReady) sounds.play(interruptedSound, 1, 1, 1, 0, 1);
            showResult("Envío interrumpido. Revisa en la caja si quedó un código a medias antes de repetir.", Ui.ERROR);
        } else {
            playConfirmation();
            showResult("Enviado a la caja · " + (++sent) + " en esta sesión. Confirma en la pantalla de la caja.", Ui.OK);
        }
        refreshButtons();
    }
}
