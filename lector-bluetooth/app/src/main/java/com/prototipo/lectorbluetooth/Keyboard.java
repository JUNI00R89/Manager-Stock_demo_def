package com.prototipo.lectorbluetooth;

final class Keyboard {
    // Standard boot keyboard with an eight-byte input report and a one-byte LED report.
    static final byte[] DESCRIPTOR = {
        0x05, 0x01, 0x09, 0x06, (byte) 0xa1, 0x01,
        0x05, 0x07, 0x19, (byte) 0xe0, 0x29, (byte) 0xe7,
        0x15, 0x00, 0x25, 0x01, 0x75, 0x01, (byte) 0x95, 0x08, (byte) 0x81, 0x02,
        (byte) 0x95, 0x01, 0x75, 0x08, (byte) 0x81, 0x01,
        (byte) 0x95, 0x05, 0x75, 0x01, 0x05, 0x08, 0x19, 0x01, 0x29, 0x05, (byte) 0x91, 0x02,
        (byte) 0x95, 0x01, 0x75, 0x03, (byte) 0x91, 0x01,
        (byte) 0x95, 0x06, 0x75, 0x08, 0x15, 0x00, 0x25, 0x65,
        0x05, 0x07, 0x19, 0x00, 0x29, 0x65, (byte) 0x81, 0x00, (byte) 0xc0
    };
    static final byte[] RELEASE = new byte[8];

    static byte[] keys(String value) {
        return keys(value, false);
    }

    static byte[] keys(String value, boolean usText) {
        if (value.isEmpty() || value.length() > 128) return null;
        byte[] keys = new byte[value.length() + 1];
        for (int i = 0; i < value.length(); i++) {
            char character = value.charAt(i);
            int key = usage(character, usText);
            if (key == 0) return null;
            keys[i] = (byte) key;
        }
        keys[keys.length - 1] = 0x28;
        return keys;
    }

    private static int usage(char character, boolean usText) {
        if (character == '0') return 0x27;
        if (character >= '1' && character <= '9') return 0x1e + character - '1';
        if (!usText) return 0;
        if (character >= 'a' && character <= 'z') return 0x04 + character - 'a';
        if (character >= 'A' && character <= 'Z') return (0x04 + character - 'A') | 0x80;
        if (character == ' ') return 0x2c;
        int shiftDigit = "!@#$%^&*()".indexOf(character);
        if (shiftDigit >= 0) return (0x1e + shiftDigit) | 0x80;
        int[] punctuation = {0x2d, 0x2e, 0x2f, 0x30, 0x31, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38};
        int plain = "-=[]\\;'`,./".indexOf(character);
        if (plain >= 0) return punctuation[plain];
        int shifted = "_+{}|:\"~<>?".indexOf(character);
        return shifted >= 0 ? punctuation[shifted] | 0x80 : 0;
    }
}
