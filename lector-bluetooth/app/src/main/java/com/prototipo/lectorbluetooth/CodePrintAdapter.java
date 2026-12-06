package com.prototipo.lectorbluetooth;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.pdf.PdfDocument;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintDocumentInfo;
import android.print.pdf.PrintedPdfDocument;
import java.io.IOException;

final class CodePrintAdapter extends PrintDocumentAdapter {
    private static final PageRange FIRST_PAGE = new PageRange(0, 0);
    private final Context context;
    private final Bitmap code;
    private final String name;
    private final float preferredWidth;
    private PrintAttributes attributes;

    CodePrintAdapter(Context context, Bitmap code, String name, boolean qr) {
        this.context = context.getApplicationContext();
        this.code = code;
        this.name = name;
        preferredWidth = qr ? 142f : 241f;
    }

    @Override public void onLayout(PrintAttributes previous, PrintAttributes current,
                                   CancellationSignal cancellation, LayoutResultCallback callback, Bundle extras) {
        if (cancellation.isCanceled()) {
            callback.onLayoutCancelled();
            return;
        }
        attributes = current;
        PrintDocumentInfo document = new PrintDocumentInfo.Builder(name + ".pdf")
                .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT)
                .setPageCount(1)
                .build();
        callback.onLayoutFinished(document, !current.equals(previous));
    }

    @Override public void onWrite(PageRange[] pages, ParcelFileDescriptor destination,
                                  CancellationSignal cancellation, WriteResultCallback callback) {
        PrintAttributes current = attributes;
        new Thread(() -> writePage(pages, destination, cancellation, callback, current), "impresion-codigo").start();
    }

    private void writePage(PageRange[] pages, ParcelFileDescriptor destination, CancellationSignal cancellation,
                           WriteResultCallback callback, PrintAttributes current) {
        boolean included = false;
        try (ParcelFileDescriptor.AutoCloseOutputStream output =
                     new ParcelFileDescriptor.AutoCloseOutputStream(destination)) {
            for (PageRange range : pages) {
                if (range.getStart() == 0) {
                    included = true;
                    break;
                }
            }
            if (included && !cancellation.isCanceled()) {
                PrintedPdfDocument pdf = new PrintedPdfDocument(context, current);
                try {
                    PdfDocument.Page page = pdf.startPage(0);
                    try {
                        page.getCanvas().drawBitmap(code, null, position(page.getInfo().getContentRect()), null);
                    } finally {
                        pdf.finishPage(page);
                    }
                    if (!cancellation.isCanceled()) pdf.writeTo(output);
                } finally {
                    pdf.close();
                }
            }
        } catch (IOException | RuntimeException error) {
            if (cancellation.isCanceled()) callback.onWriteCancelled();
            else callback.onWriteFailed("No se pudo preparar el código para imprimir.");
            return;
        }
        if (cancellation.isCanceled()) callback.onWriteCancelled();
        else callback.onWriteFinished(included ? new PageRange[]{FIRST_PAGE} : new PageRange[0]);
    }

    private RectF position(Rect printableArea) {
        // The PDF page canvas has its origin inside the printer margins.
        float availableWidth = printableArea.width();
        float availableHeight = printableArea.height();
        if (availableWidth <= 0 || availableHeight <= 0) {
            throw new IllegalArgumentException("El papel no tiene un área imprimible.");
        }
        float ratio = (float) code.getHeight() / code.getWidth();
        float width = Math.min(preferredWidth, Math.min(availableWidth, availableHeight / ratio));
        float height = width * ratio;
        float left = (availableWidth - width) / 2;
        float top = (availableHeight - height) / 2;
        return new RectF(left, top, left + width, top + height);
    }
}
