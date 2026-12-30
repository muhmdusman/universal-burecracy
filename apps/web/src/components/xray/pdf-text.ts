"use client";

/** Client-side PDF text extraction with pdf.js (its own worker, self-hosted at /pdfjs/). Nothing is uploaded. */
export interface PdfText {
  text: string;
  pages: number;
  scanned: boolean;
}

export async function extractPdfText(file: File, onProgress?: (page: number, total: number) => void): Promise<PdfText> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
  const data = new Uint8Array(await file.arrayBuffer());
  const task = pdfjs.getDocument({ data, disableFontFace: true });
  const doc = await task.promise;
  const parts: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    let line = "";
    for (const item of content.items) {
      if (!("str" in item)) continue;
      line += item.str + (item.hasEOL ? "\n" : " ");
    }
    parts.push(line.replace(/[ \t]+\n/g, "\n").trim());
    onProgress?.(i, doc.numPages);
  }
  await task.destroy();
  const text = parts.join("\n\n").trim();
  return { text, pages: parts.length, scanned: text.replace(/\s/g, "").length < 40 * Math.max(1, parts.length) };
}
