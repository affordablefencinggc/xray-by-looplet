import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as THREE from "three";
import { studySurfaces } from "./studySurfaces.ts";
import { STREET_DEFAULTS } from "./studyGround.ts";

describe("studySurfaces shader attachment & local planter shadow pass (#23)", () => {
  it("attaches custom shader hooks to study materials and leaves unknown keys untouched", () => {
    const surfaces = studySurfaces(true, 0.168);
    const limeMat = new THREE.MeshStandardMaterial({ color: "#eee5da" });
    const asphaltMat = new THREE.MeshStandardMaterial({ color: "#716973" });
    const unknownMat = new THREE.MeshStandardMaterial({ color: "#ffffff" });

    surfaces.attach(limeMat, "lime");
    surfaces.attach(asphaltMat, "asphalt");
    surfaces.attach(unknownMat, "unregistered-material");

    assert.equal(limeMat.customProgramCacheKey(), "facade-lime");
    assert.equal(asphaltMat.customProgramCacheKey(), "facade-asphalt");

    // Verify lime fragment shader includes the high-res local planter shadow pass
    const fakeLimeShader = {
      uniforms: {} as Record<string, { value: unknown }>,
      vertexShader: "void main(){ #include <project_vertex> }",
      fragmentShader: "void main(){ #include <opaque_fragment> }",
    };
    limeMat.onBeforeCompile(fakeLimeShader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);
    assert.ok("uPlanterShadow" in fakeLimeShader.uniforms);
    assert.ok("uPlanterShadowMatrix" in fakeLimeShader.uniforms);
    assert.ok("uPlanterShadowOn" in fakeLimeShader.uniforms);
    assert.match(fakeLimeShader.fragmentShader, /planterHit\(/);
    assert.match(fakeLimeShader.fragmentShader, /vStreet\.x > -10\.65 && vStreet\.x < -6\.90/);

    // Verify asphalt shader includes roughness & street uniforms
    const fakeAsphaltShader = {
      uniforms: {} as Record<string, { value: unknown }>,
      vertexShader: "void main(){ #include <project_vertex> }",
      fragmentShader: "void main(){ #include <roughnessmap_fragment> #include <opaque_fragment> }",
    };
    asphaltMat.onBeforeCompile(fakeAsphaltShader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);
    assert.ok("uStreetSettings" in fakeAsphaltShader.uniforms);
    assert.ok("uBitumen" in fakeAsphaltShader.uniforms);
    assert.match(fakeAsphaltShader.fragmentShader, /roughnessFactor/);

    // Tune and time presets update shared uniforms cleanly
    surfaces.tune(STREET_DEFAULTS, 0.5);
    assert.equal((fakeAsphaltShader.uniforms.uDivider!.value as number), 0.5);
    surfaces.set("dusk", [-10, 1, 10]);
    assert.equal((fakeLimeShader.uniforms.uDay!.value as number), 0.03);
    surfaces.set("morning", [-10, 8, 12]);
    assert.equal((fakeLimeShader.uniforms.uDay!.value as number), 1);

    surfaces.dispose();
    limeMat.dispose();
    asphaltMat.dispose();
    unknownMat.dispose();
  });

  it("skips planter shadow rendering when garden is off or sun is below horizon, and always restores scene state on render or error", () => {
    const noGarden = studySurfaces(false, 0.168);
    let renderCalls = 0;
    const mockRenderer = {
      shadowMap: { enabled: true },
      autoClear: true,
      getRenderTarget: () => null,
      setRenderTarget: () => {},
      getClearColor: (c: THREE.Color) => c.set(0x112233),
      getClearAlpha: () => 1,
      setClearColor: () => {},
      clear: () => {},
      render: () => {
        renderCalls++;
      },
    } as unknown as THREE.WebGLRenderer;

    const scene = new THREE.Scene();
    const bg = new THREE.Color("#88aadd");
    scene.background = bg;
    const wallMesh = new THREE.Mesh();
    const grassMesh = new THREE.Mesh();
    scene.add(wallMesh, grassMesh);
    const parts = new Map<string, { material: string }>([
      ["planter", { material: "lime" }],
      ["site-straw", { material: "garden-straw" }],
    ]);
    const meshes = new Map<string, THREE.Mesh>([
      ["planter", wallMesh],
      ["site-straw", grassMesh],
    ]);

    // Garden disabled -> no shadow render
    noGarden.renderPlanterShadow(mockRenderer, scene, parts, meshes, [-10, 8, 12]);
    assert.equal(renderCalls, 0);
    noGarden.dispose();

    // Sun too low -> no shadow render
    const withGarden = studySurfaces(true, 0.168);
    withGarden.renderPlanterShadow(mockRenderer, scene, parts, meshes, [-10, 0.02, 12]);
    assert.equal(renderCalls, 0);

    // Valid morning sun -> renders foliage only, restores all visibility & scene props
    let seenWallVis: boolean | null = null;
    let seenGrassVis: boolean | null = null;
    let seenOverride = null as THREE.Material | null;
    (mockRenderer as unknown as { render: () => void }).render = () => {
      renderCalls++;
      seenWallVis = wallMesh.visible;
      seenGrassVis = grassMesh.visible;
      seenOverride = scene.overrideMaterial;
    };
    withGarden.renderPlanterShadow(mockRenderer, scene, parts, meshes, [-10, 8, 12]);
    assert.equal(renderCalls, 1);
    assert.equal(seenWallVis, false);
    assert.equal(seenGrassVis, true);
    assert.ok(seenOverride instanceof THREE.MeshDepthMaterial);
    assert.equal(wallMesh.visible, true);
    assert.equal(grassMesh.visible, true);
    assert.equal(scene.overrideMaterial, null);
    assert.equal(scene.background, bg);
    assert.equal(mockRenderer.shadowMap.enabled, true);

    // Even if WebGL render throws, finally block restores scene state cleanly
    (mockRenderer as unknown as { render: () => void }).render = () => {
      throw new Error("Simulated WebGL context loss");
    };
    assert.throws(
      () => withGarden.renderPlanterShadow(mockRenderer, scene, parts, meshes, [-10, 8, 12]),
      /Simulated WebGL context loss/,
    );
    assert.equal(wallMesh.visible, true);
    assert.equal(grassMesh.visible, true);
    assert.equal(scene.overrideMaterial, null);
    assert.equal(scene.background, bg);
    assert.equal(mockRenderer.shadowMap.enabled, true);
    withGarden.dispose();
  });
});
