// Reads the text in screenshots on the user's own device with Tesseract (open source, Apache-2.0).
// Nothing is uploaded: the engine and the English model are served from /ocr (copied there by scripts/copy-ocr.mjs).

/** Returns the text of each picture, joined. onProgress gets 0–1. */
export async function readPictures(urls: string[], onProgress?: (p: number) => void): Promise<string> {
  if (!urls.length) return "";
  const { createWorker } = await import("tesseract.js");
  let done = 0;
  const worker = await createWorker("eng", 1, {
    workerPath: "/ocr/worker.min.js",
    corePath: "/ocr/core",
    langPath: "/ocr/lang",
    workerBlobURL: false,
    logger: (m: { status: string; progress: number }) => {
      if (m.status === "recognizing text") onProgress?.((done + m.progress) / urls.length);
    },
  });
  try {
    const out: string[] = [];
    for (const url of urls) {
      const { data } = await worker.recognize(url);
      out.push(data.text);
      done++;
      onProgress?.(done / urls.length);
    }
    return out.join("\n");
  } finally {
    await worker.terminate();
  }
}
