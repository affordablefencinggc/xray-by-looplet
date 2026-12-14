import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as THREE from "three";
import { asphaltRoughness, bitumenMap, STREET_DEFAULTS, streetShader, streetUniforms } from "./studyGround.ts";

describe("studyGround procedural bitumen & street shaders (#23)", () => {
  it("exposes stable artistic defaults for all four street sliders", () => {
    assert.deepEqual(STREET_DEFAULTS, { shade: 83, gaps: 44, aggregate: 68, wear: 65 });
  });

  it("generates a deterministic 1024x1024 tileable Voronoi bitumen DataTexture with real relief variance", () => {
    const texA = bitumenMap();
    const texB = bitumenMap();
    assert.equal(texA.image.width, 1024);
    assert.equal(texA.image.height, 1024);
    assert.equal(texA.wrapS, THREE.RepeatWrapping);
    assert.equal(texA.wrapT, THREE.RepeatWrapping);
    assert.equal(texA.generateMipmaps, true);
    assert.equal(texA.anisotropy, 8);

    const dataA = texA.image.data as Uint8Array;
    const dataB = texB.image.data as Uint8Array;
    assert.equal(dataA.length, 1024 * 1024 * 4);
    // Deterministic across runs
    assert.equal(dataA[0], dataB[0]);
    assert.equal(dataA[4096], dataB[4096]);
    assert.equal(dataA[dataA.length - 4], dataB[dataB.length - 4]);

    let minR = 255, maxR = 0, minB = 255, maxB = 0;
    for (let i = 0; i < dataA.length; i += 64) {
      const r = dataA[i]!;
      const b = dataA[i + 2]!;
      const a = dataA[i + 3]!;
      if (r < minR) minR = r;
      if (r > maxR) maxR = r;
      if (b < minB) minB = b;
      if (b > maxB) maxB = b;
      assert.equal(a, 255);
    }
    assert.ok(maxR - minR > 80, `Expected wide aggregate chip contrast, got ${minR}..${maxR}`);
    assert.ok(maxB - minB > 60, `Expected quartz polish contrast in B channel, got ${minB}..${maxB}`);
    texA.dispose();
    texB.dispose();
  });

  it("composes shared-camera divider shaders for asphalt, lawn and kerb while keeping previous branch intact", () => {
    assert.match(streetUniforms, /uStreetSettings/);
    assert.match(streetUniforms, /uBitumen/);
    assert.match(streetUniforms, /uDivider/);
    assert.match(asphaltRoughness, /roughnessFactor/);

    const asphaltCode = streetShader("asphalt", "outgoingLight *= vec3(0.5);");
    assert.match(asphaltCode, /outgoingLight \*= vec3\(0\.5\);/);
    assert.match(asphaltCode, /uBitumen/);
    assert.match(asphaltCode, /tyre/);
    assert.match(asphaltCode, /if \(\.5\+\.5\*vClip\.x\/vClip\.y < uDivider\) outgoingLight = previousLight;/);

    const lawnCode = streetShader("lawn", "outgoingLight *= vec3(0.9);");
    assert.match(lawnCode, /thatch/);
    assert.match(lawnCode, /sunPatch/);

    const kerbCode = streetShader("concrete-kerb", "outgoingLight *= vec3(0.8);");
    assert.match(kerbCode, /joint\(\(vStreet\.x\+1\.2\)\/1\.34/);
    assert.match(kerbCode, /grime/);
  });
});
