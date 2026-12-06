package com.prototipo.lectorbluetooth;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.EncodeHintType;
import com.google.zxing.MultiFormatWriter;
import com.google.zxing.WriterException;
import com.google.zxing.common.BitMatrix;
import java.nio.charset.StandardCharsets;
import java.util.EnumMap;
import java.util.Map;

final class CodeGenerator {
    static BitMatrix create(String value, BarcodeFormat format) throws WriterException {
        if (value.trim().isEmpty()) throw new IllegalArgumentException("Escribe el contenido del código.");
        Map<EncodeHintType, Object> hints = new EnumMap<>(EncodeHintType.class);
        if (format == BarcodeFormat.QR_CODE) {
            if (value.getBytes(StandardCharsets.UTF_8).length > 1000) {
                throw new IllegalArgumentException("El texto del QR supera los 1000 bytes.");
            }
            hints.put(EncodeHintType.CHARACTER_SET, "UTF-8");
            hints.put(EncodeHintType.ERROR_CORRECTION, "M");
            return new MultiFormatWriter().encode(value, format, 720, 720, hints);
        }
        if (format == BarcodeFormat.CODE_128 && !value.matches("[ -~]{1,80}")) {
            throw new IllegalArgumentException("Code 128 admite hasta 80 caracteres ASCII imprimibles.");
        }
        if (format == BarcodeFormat.EAN_13 && !value.matches("[0-9]{12,13}")) {
            throw new IllegalArgumentException("EAN-13 requiere 12 dígitos, o 13 con el dígito verificador.");
        }
        hints.put(EncodeHintType.MARGIN, 30);
        return new MultiFormatWriter().encode(value, format, 1280, 370, hints);
    }
}
