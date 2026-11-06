// Self-test of the independent PNG reader: a PNG written here is read back pixel for pixel, a flipped byte is refused by its CRC, and Pillow agrees.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { encodePng, readPng } from "../browser/png-tools.mjs";
const px = (x, y) => [x * 7 % 256, y * 13 % 256, (x + y) * 3 % 256];
const bytes = encodePng(37, 23, px), png = readPng(bytes);
assert.equal(png.width, 37); assert.equal(png.height, 23);
for (let y = 0; y < 23; y++) for (let x = 0; x < 37; x++) { const k = (y * 37 + x) * 4, [r, g, b] = px(x, y); assert.deepEqual([png.rgba[k], png.rgba[k + 1], png.rgba[k + 2], png.rgba[k + 3]], [r, g, b, 255]); }
const bad = Buffer.from(bytes); bad[40] ^= 1;
assert.throws(() => readPng(bad), /bad CRC/);
assert.throws(() => readPng(bytes.subarray(0, bytes.length - 5)), /truncated|runs past|no IEND/);
const dir = mkdtempSync(join(tmpdir(), "xray-r14-selftest-")), file = join(dir, "t.png"); writeFileSync(file, bytes);
const pil = JSON.parse(execFileSync("python", ["-I", join(import.meta.dirname, "..", "browser", "read_image.py"), file], { encoding: "utf8" }));
assert.equal(pil.format, "PNG"); assert.deepEqual(pil.size, [37, 23]); assert.equal(pil.pixel_0_0.join(), px(0, 0).join()); assert.equal(pil.pixel_last.join(), px(36, 22).join());
console.log("png-tools self-test: ok (read back 37x23 exactly, bad CRC refused, truncation refused, Pillow " + pil.pillow + " agrees)");
