package com.prototipo.lectorbluetooth;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.text.InputType;
import android.view.View;
import android.widget.*;
import com.google.zxing.BarcodeFormat;
import com.google.zxing.WriterException;
import com.google.zxing.common.BitMatrix;
import java.io.IOException;
import java.io.OutputStream;

public final class CreateCodeActivity extends Activity {
    private static final int SAVE_PNG = 1;
    private static final BarcodeFormat[] FORMATS =
            {BarcodeFormat.QR_CODE, BarcodeFormat.CODE_128, BarcodeFormat.EAN_13};
    private Spinner type;
    private EditText content;
    private ImageView preview;
    private TextView status;
    private Button save, print;
    private Bitmap image;
    private String imageValue;
    private int imageType;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setPadding(dp(18), dp(14), dp(18), dp(18));
        layout.setFitsSystemWindows(true);
        scroll.setBackgroundColor(Ui.BACKGROUND);
        getWindow().setStatusBarColor(Ui.BACKGROUND);
        getWindow().setNavigationBarColor(Ui.BACKGROUND);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
        scroll.addView(layout);
        layout.addView(Ui.button(this, "← Volver al lector", false, this::finish), new LinearLayout.LayoutParams(-2, dp(40)));

        TextView eyebrow = Ui.text(this, "MANAGER STOCK", 11, Ui.BRAND_TEXT, true);
        eyebrow.setPadding(0, dp(14), 0, 0);
        layout.addView(eyebrow);
        layout.addView(Ui.text(this, "Etiquetas", 22, Ui.TEXT, true));
        TextView help = Ui.text(this, "Para un producto, escribe el código guardado en Manager Stock tal cual, con sus ceros iniciales. "
                + "Para varias etiquetas con nombre, usa «Etiquetas» en Productos desde el computador.", 13, Ui.MUTED, false);
        help.setPadding(0, dp(4), 0, dp(12));
        layout.addView(help);

        type = new Spinner(this);
        type.setContentDescription("Formato del código");
        ArrayAdapter<String> options = new ArrayAdapter<>(this, android.R.layout.simple_spinner_item,
                new String[]{"QR", "Barras · Code 128", "Barras · EAN-13"});
        options.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
        type.setAdapter(options);
        layout.addView(type, new LinearLayout.LayoutParams(-1, dp(48)));
        content = new EditText(this);
        content.setHint("Código, texto o enlace");
        content.setTextColor(Ui.TEXT);
        content.setBackground(Ui.rounded(this, Ui.CARD, Ui.BORDER, 12));
        content.setPadding(dp(12), dp(10), dp(12), dp(10));
        content.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE);
        content.setMaxLines(4);
        content.setId(View.generateViewId());
        layout.addView(content, new LinearLayout.LayoutParams(-1, -2));

        Button generate = Ui.button(this, "Generar vista previa", true,
                () -> generate(content.getText().toString(), type.getSelectedItemPosition()));
        LinearLayout.LayoutParams generatePosition = new LinearLayout.LayoutParams(-1, dp(46));
        generatePosition.topMargin = dp(10);
        layout.addView(generate, generatePosition);

        status = Ui.text(this, "", 13, Ui.MUTED, false);
        status.setPadding(0, dp(6), 0, dp(8));
        status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        layout.addView(status);
        preview = new ImageView(this);
        preview.setScaleType(ImageView.ScaleType.FIT_CENTER);
        preview.setContentDescription("Vista previa del código generado");
        preview.setVisibility(View.GONE);
        preview.setBackground(Ui.rounded(this, Ui.CARD, Ui.BORDER, 16));
        preview.setPadding(dp(12), dp(12), dp(12), dp(12));
        layout.addView(preview, new LinearLayout.LayoutParams(-1, dp(240)));
        save = Ui.button(this, "Guardar PNG", false, this::saveImage);
        print = Ui.button(this, "Imprimir", true, this::printImage);
        Ui.enable(save, false);
        Ui.enable(print, false);
        LinearLayout actions = new LinearLayout(this);
        actions.setPadding(0, dp(10), 0, 0);
        LinearLayout.LayoutParams half = new LinearLayout.LayoutParams(0, dp(46), 1);
        half.setMargins(dp(3), 0, dp(3), 0);
        actions.addView(save, half);
        actions.addView(print, new LinearLayout.LayoutParams(half));
        layout.addView(actions);
        setContentView(scroll);

        if (state != null) {
            content.setText(state.getString("content", ""));
            type.setSelection(state.getInt("type"));
            String generated = state.getString("imageValue");
            if (generated != null) generate(generated, state.getInt("imageType"));
        }
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private void generate(String value, int selection) {
        try {
            BitMatrix matrix = CodeGenerator.create(value, FORMATS[selection]);
            int width = matrix.getWidth();
            int height = matrix.getHeight();
            int[] pixels = new int[width * height];
            for (int y = 0; y < height; y++) {
                for (int x = 0; x < width; x++) pixels[y * width + x] = matrix.get(x, y) ? Color.BLACK : Color.WHITE;
            }
            image = Bitmap.createBitmap(pixels, width, height, Bitmap.Config.ARGB_8888);
            imageValue = value;
            imageType = selection;
            preview.setImageBitmap(image);
            preview.setVisibility(View.VISIBLE);
            Ui.enable(save, true);
            Ui.enable(print, true);
            status.setText("Código listo para guardar o imprimir.");
        } catch (IllegalArgumentException | WriterException invalid) {
            image = null;
            imageValue = null;
            Ui.enable(save, false);
            Ui.enable(print, false);
            preview.setImageDrawable(null);
            preview.setVisibility(View.GONE);
            if (selection == 2 && value.matches("[0-9]{13}")) {
                status.setText("El dígito verificador de EAN-13 no coincide.");
            } else {
                status.setText(invalid.getMessage() == null ? "No se pudo generar ese código." : invalid.getMessage());
            }
        }
    }

    private void printImage() {
        if (image == null) return;
        PrintManager manager = getSystemService(PrintManager.class);
        if (manager == null) {
            status.setText("El servicio de impresión de Android no está disponible.");
            return;
        }
        boolean qr = imageType == 0;
        String name = qr ? "Código QR" : "Código de barras";
        PrintAttributes settings = new PrintAttributes.Builder()
                .setColorMode(PrintAttributes.COLOR_MODE_MONOCHROME)
                .build();
        try {
            manager.print(name, new CodePrintAdapter(this, image, name, qr), settings);
        } catch (IllegalStateException unavailable) {
            status.setText("No se pudo abrir el servicio de impresión de Android.");
        }
    }

    private void saveImage() {
        if (image == null) return;
        Intent picker = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        picker.addCategory(Intent.CATEGORY_OPENABLE);
        picker.setType("image/png");
        picker.putExtra(Intent.EXTRA_TITLE, imageType == 0 ? "codigo-qr.png" : "codigo-barras.png");
        startActivityForResult(picker, SAVE_PNG);
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putString("content", content.getText().toString());
        state.putInt("type", type.getSelectedItemPosition());
        state.putString("imageValue", imageValue);
        state.putInt("imageType", imageType);
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != SAVE_PNG || result != RESULT_OK || data == null || data.getData() == null || image == null) return;
        try (OutputStream output = getContentResolver().openOutputStream(data.getData())) {
            if (output == null || !image.compress(Bitmap.CompressFormat.PNG, 100, output)) {
                throw new IOException("No se pudo escribir el PNG.");
            }
            status.setText("PNG guardado.");
        } catch (IOException | SecurityException error) {
            status.setText("No se pudo guardar el PNG. Elige otra ubicación.");
        }
    }
}
