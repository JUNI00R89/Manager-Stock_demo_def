package com.prototipo.lectorbluetooth;

import com.google.zxing.*;
import com.google.zxing.common.HybridBinarizer;
import java.util.Arrays;
import java.util.EnumMap;
import java.util.Map;

final class BarcodeReader {
    private static final Map<DecodeHintType, Object> HINTS = new EnumMap<>(DecodeHintType.class);
    static {
        HINTS.put(DecodeHintType.POSSIBLE_FORMATS, Arrays.asList(
                BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A,
                BarcodeFormat.UPC_E, BarcodeFormat.CODE_128, BarcodeFormat.CODE_39, BarcodeFormat.ITF, BarcodeFormat.QR_CODE));
    }

    static Result read(byte[] luminance, int width, int height, double widthFraction,
                       double heightFraction, boolean preferEan13) {
        if (luminance.length < width * height) return null;
        int cropWidth = Math.max(1, Math.min(width, (int) Math.round(width * widthFraction)));
        int cropHeight = Math.max(1, Math.min(height, (int) Math.round(height * heightFraction)));
        PlanarYUVLuminanceSource source = new PlanarYUVLuminanceSource(luminance, width, height,
                (width - cropWidth) / 2, (height - cropHeight) / 2, cropWidth, cropHeight, false);
        Result value = decode(source, preferEan13);
        if (value != null) return value;

        byte[] cropped = source.getMatrix();
        byte[] rotated = new byte[cropWidth * cropHeight];
        for (int y = 0; y < cropHeight; y++) {
            for (int x = 0; x < cropWidth; x++) {
                rotated[x * cropHeight + cropHeight - 1 - y] = cropped[y * cropWidth + x];
            }
        }
        return decode(new PlanarYUVLuminanceSource(rotated, cropHeight, cropWidth,
                0, 0, cropHeight, cropWidth, false), preferEan13);
    }

    private static Result decode(PlanarYUVLuminanceSource source, boolean preferEan13) {
        try {
            Result result = new MultiFormatReader().decode(new BinaryBitmap(new HybridBinarizer(source)), HINTS);
            // UPC-A and EAN-13 with a leading zero encode the same bars.
            if (preferEan13 && result.getBarcodeFormat() == BarcodeFormat.UPC_A) {
                return new Result("0" + result.getText(), result.getRawBytes(),
                        result.getResultPoints(), BarcodeFormat.EAN_13);
            }
            return result;
        } catch (NotFoundException missing) {
            return null;
        }
    }
}
