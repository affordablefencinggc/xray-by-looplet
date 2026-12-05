import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CadDwgError,
  detectUnsupportedDxfObjects,
  resolveXRayCadExecutable,
  runNativeDwgConversion,
} from "./cadDwg.server.ts";

const SAMPLE_MM_DXF = [
  "0", "SECTION",
  "2", "HEADER",
  "9", "$INSUNITS",
  "70", "4",
  "0", "ENDSEC",
  "0", "SECTION",
  "2", "TABLES",
  "0", "TABLE",
  "2", "LAYER",
  "70", "2",
  "0", "LAYER",
  "2", "WALLS",
  "70", "0",
  "62", "7",
  "6", "CONTINUOUS",
  "0", "LAYER",
  "2", "CONSTRUCTION",
  "70", "0",
  "62", "8",
  "6", "CONTINUOUS",
  "0", "ENDTAB",
  "0", "ENDSEC",
  "0", "SECTION",
  "2", "ENTITIES",
  "0", "LINE",
  "8", "WALLS",
  "10", "0.0", "20", "0.0", "30", "0.0",
  "11", "6000.0", "21", "0.0", "31", "0.0",
  "0", "LINE",
  "8", "WALLS",
  "10", "6000.0", "20", "0.0", "30", "0.0",
  "11", "6000.0", "21", "4500.0", "31", "0.0",
  "0", "RAY",
  "8", "CONSTRUCTION",
  "10", "0.0", "20", "0.0", "30", "0.0",
  "11", "1.0", "21", "0.0", "31", "0.0",
  "0", "ENDSEC",
  "0", "EOF",
].join("\n");

test("I-02: native Windows XRayCad.exe compiles binary DWG and opens independently with unsupported-object disclosure", async () => {
  const status = resolveXRayCadExecutable();
  assert.equal(status.available, true, "XRayCad.exe must be built in engine/cad/bin on Windows");

  // 1. Export ASCII DXF -> binary DWG
  const exported = await runNativeDwgConversion({
    action: "to-dwg",
    bytesBase64: Buffer.from(SAMPLE_MM_DXF, "utf8").toString("base64"),
  });
  assert.equal(exported.ok, true);
  assert.equal(exported.format, "dwg");
  assert.match(exported.dwgSignature ?? "", /^AC10(14|15|18|21|24|27|32)$/);
  assert.ok(exported.byteLength > 100);
  assert.equal(exported.units, 4);
  assert.equal(exported.entityCount, 3);
  assert.ok(exported.unsupportedObjects.some((o) => o.type === "RAY" && o.count === 1));

  // 2. Independently open that binary DWG back into DXF via fresh XRayCad.exe process
  const readback = await runNativeDwgConversion({
    action: "to-dxf",
    bytesBase64: exported.bytesBase64,
  });
  assert.equal(readback.ok, true);
  assert.equal(readback.format, "dxf");
  assert.equal(readback.units, 4);
  assert.equal(readback.entityCount, 3);
  const dxfBack = Buffer.from(readback.bytesBase64, "base64").toString("utf8");
  assert.match(dxfBack, /WALLS/);
  assert.match(dxfBack, /6000/);
  assert.ok(readback.unsupportedObjects.some((o) => o.type === "RAY" && o.count === 1));
  assert.ok(readback.warnings.some((w) => /unsupported RAY/i.test(w)));
});

test("I-02: invalid DWG magic bytes and non-Windows hosts return honest typed errors", async () => {
  await assert.rejects(
    runNativeDwgConversion({
      action: "to-dxf",
      bytesBase64: Buffer.from("NOT-A-DWG-FILE", "utf8").toString("base64"),
    }),
    (err: unknown) => err instanceof CadDwgError && err.status === 400 && err.code === "unsupported_signature",
  );

  const linux = resolveXRayCadExecutable(undefined, "linux");
  assert.equal(linux.available, false);
  assert.match(linux.reason ?? "", /Windows/i);

  const disclosed = detectUnsupportedDxfObjects("0\nSECTION\n2\nENTITIES\n0\n3DSOLID\n8\n0\n0\nENDSEC\n0\nEOF\n");
  assert.equal(disclosed.length, 1);
  assert.equal(disclosed[0].type, "3DSOLID");
});
