// Serve the OCR worker, WebAssembly and language pack from Scene's own origin.
// Loading the screenshot reader must never fetch third-party scripts or models.
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { basename } from "node:path";

const folder = fileURLToPath(new URL("../public/scene-ocr-v1/", import.meta.url));
mkdirSync(folder, { recursive: true });
for (const path of [
  "tesseract.js/dist/tesseract.esm.min.js", "tesseract.js/dist/tesseract.min.js.LICENSE.txt",
  "tesseract.js/dist/worker.min.js", "tesseract.js/dist/worker.min.js.LICENSE.txt",
  "tesseract.js-core/tesseract-core-lstm.wasm.js",
  "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
]) copyFileSync(new URL("../node_modules/" + path, import.meta.url), folder + basename(path));
for (const name of ["tesseract.js", "tesseract.js-core"])
  copyFileSync(new URL("../node_modules/" + name + (name === "tesseract.js" ? "/LICENSE.md" : "/LICENSE"), import.meta.url), folder + name + ".LICENSE.txt");
writeFileSync(folder + "eng.LICENSE.txt", `@tesseract.js-data/eng · Copyright Balearica, Jerome Wu and contributors
MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
`);
