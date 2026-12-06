package com.prototipo.lectorbluetooth;

/** Keeps an already recognized label latched while it remains in view. */
final class ScanGate {
    private static final long CLEAR_MS = 900;
    private String active;
    private String candidate;
    private int matches;
    private int misses;
    private long absentSince;

    boolean accept(String value, long now) {
        if (value == null) {
            candidate = null;
            matches = 0;
            if (misses++ == 0) absentSince = now;
            if (misses >= 3 && now - absentSince >= CLEAR_MS) active = null;
            return false;
        }

        misses = 0;
        if (value.equals(active)) {
            candidate = null;
            matches = 0;
            return false;
        }
        if (!value.equals(candidate)) {
            candidate = value;
            matches = 1;
            return false;
        }
        if (++matches < 2) return false;

        active = value;
        candidate = null;
        matches = 0;
        return true;
    }

    void interrupt() {
        candidate = null;
        matches = 0;
        misses = 0;
    }
}
