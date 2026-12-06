package com.prototipo.lectorbluetooth;

import android.content.Context;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.TextView;

/** Colores y piezas con el aspecto de Manager Stock (punto de venta y productos). */
final class Ui {
    static final int BACKGROUND = 0xfff8fafc; // slate-50
    static final int CARD = 0xffffffff;
    static final int BORDER = 0xffe2e8f0;     // slate-200
    static final int TEXT = 0xff0f172a;       // slate-900
    static final int MUTED = 0xff64748b;      // slate-500
    static final int BRAND = 0xffea580c;      // orange-600, botón principal
    static final int BRAND_SOFT = 0xffffedd5; // orange-100
    static final int BRAND_TEXT = 0xffc2410c; // orange-700
    static final int OK = 0xff047857;         // emerald-700
    static final int OK_SOFT = 0xffd1fae5;
    static final int WARN = 0xffb45309;       // amber-700
    static final int WARN_SOFT = 0xfffef3c7;
    static final int ERROR = 0xffdc2626;      // red-600
    static final int ERROR_SOFT = 0xfffee2e2;
    static final int NEUTRAL_SOFT = 0xfff1f5f9;

    enum Tone { OK, WARN, ERROR, NEUTRAL }

    private Ui() {}

    static int dp(Context context, int value) {
        return Math.round(value * context.getResources().getDisplayMetrics().density);
    }

    static GradientDrawable rounded(Context context, int fill, int stroke, int radius) {
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(fill);
        shape.setCornerRadius(dp(context, radius));
        if (stroke != 0) shape.setStroke(dp(context, 1), stroke);
        return shape;
    }

    static TextView text(Context context, String value, int size, int color, boolean bold) {
        TextView view = new TextView(context);
        view.setText(value);
        view.setTextSize(size);
        view.setTextColor(color);
        if (bold) view.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
        return view;
    }

    /** Principal: fondo naranja como «Cobrar»; secundario: blanco con borde como «Escanear». */
    static Button button(Context context, String label, boolean primary, Runnable action) {
        Button button = new Button(context);
        button.setText(label);
        button.setAllCaps(false);
        button.setTextSize(14);
        button.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        button.setTextColor(primary ? 0xffffffff : TEXT);
        button.setBackground(primary ? rounded(context, BRAND, 0, 12) : rounded(context, CARD, BORDER, 12));
        button.setStateListAnimator(null);
        button.setMinHeight(dp(context, 44));
        button.setPadding(dp(context, 10), 0, dp(context, 10), 0);
        button.setOnClickListener(view -> action.run());
        return button;
    }

    /** Los botones propios no se ven deshabilitados solos: se atenúan. */
    static void enable(Button button, boolean enabled) {
        button.setEnabled(enabled);
        button.setAlpha(enabled ? 1f : 0.45f);
    }

    static CheckBox checkbox(Context context, String title) {
        CheckBox checkbox = new CheckBox(context);
        checkbox.setText(title);
        checkbox.setTextSize(13);
        checkbox.setTextColor(MUTED);
        checkbox.setButtonTintList(android.content.res.ColorStateList.valueOf(BRAND));
        return checkbox;
    }

    /** Píldora de estado: verde conectado, ámbar esperando, rojo con problema. */
    static void pill(TextView view, String value, Tone tone) {
        int fill = tone == Tone.OK ? OK_SOFT : tone == Tone.WARN ? WARN_SOFT : tone == Tone.ERROR ? ERROR_SOFT : NEUTRAL_SOFT;
        int color = tone == Tone.OK ? OK : tone == Tone.WARN ? WARN : tone == Tone.ERROR ? ERROR : MUTED;
        view.setText("● " + value);
        view.setTextColor(color);
        view.setBackground(rounded(view.getContext(), fill, 0, 999));
        view.setGravity(Gravity.CENTER_VERTICAL);
    }
}
