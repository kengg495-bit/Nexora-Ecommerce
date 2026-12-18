// Copies the free, open-source OCR engine (tesseract.js, Apache-2.0) into public/ocr so screenshots
// are read in the user's own browser, from our own site. Nothing goes to a CDN or an AI company.
// Runs before `npm run dev` and `npm run build`.
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const nm = join(root, "node_modules");
const out = join(root, "public", "ocr");
mkdirSync(join(out, "core"), { recursive: true });
mkdirSync(join(out, "lang"), { recursive: true });

copyFileSync(join(nm, "tesseract.js", "dist", "worker.min.js"), join(out, "worker.min.js"));
for (const f of ["tesseract-core-lstm.wasm.js", "tesseract-core-simd-lstm.wasm.js", "tesseract-core-relaxedsimd-lstm.wasm.js"]) {
  copyFileSync(join(nm, "tesseract.js-core", f), join(out, "core", f));
}
// "best_int": the smaller, faster English model (about 3 MB, cached by the browser after the first use).
copyFileSync(join(nm, "@tesseract.js-data", "eng", "4.0.0_best_int", "eng.traineddata.gz"), join(out, "lang", "eng.traineddata.gz"));
console.log("OCR files copied to public/ocr");
