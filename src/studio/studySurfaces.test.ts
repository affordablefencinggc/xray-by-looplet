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
    assert.ok("uPlanterBoundsMin" in fakeLimeShader.uniforms);
    assert.ok("uPlanterBoundsMax" in fakeLimeShader.uniforms);
    assert.match(fakeLimeShader.fragmentShader, /planterHit\(/);
    assert.match(fakeLimeShader.fragmentShader, /uPlanterBoundsMin\.x/);
    assert.match(fakeLimeShader.fragmentShader, /uPlanterBoundsMax\.x/);
    assert.doesNotMatch(fakeLimeShader.fragmentShader, /-10\.65/);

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

  it("dynamically frames planterCam, planterFocus and shader world bounds around actual caster meshes via Box3 (#22)", () => {
    let seenCam: THREE.OrthographicCamera | null = null;
    const mockRenderer = {
      shadowMap: { enabled: true },
      autoClear: true,
      getRenderTarget: () => null,
      setRenderTarget: () => {},
      getClearColor: (c: THREE.Color) => c.set(0x000000),
      getClearAlpha: () => 1,
      setClearColor: () => {},
      clear: () => {},
      render: (_scene: THREE.Scene, cam: THREE.Camera) => {
        seenCam = cam as THREE.OrthographicCamera;
      },
    } as unknown as THREE.WebGLRenderer;

    const surfaces = studySurfaces(true, 0);
    const scene = new THREE.Scene();

    // Place a planter planting mesh far away from Hillside's (-8.75, 0.34, 1.18)
    const plantGeo = new THREE.BoxGeometry(4.0, 0.8, 1.6);
    const plantMesh = new THREE.Mesh(plantGeo);
    plantMesh.position.set(42, 3.2, -28);
    scene.add(plantMesh);

    const wallGeo = new THREE.BoxGeometry(6, 3, 0.2);
    const wallMesh = new THREE.Mesh(wallGeo);
    wallMesh.position.set(42, 1.5, -30);
    scene.add(wallMesh);

    const parts = new Map<string, { material: string; category?: string }>([
      ["front-planting", { material: "planting-foliage", category: "planting" }],
      ["facade-wall", { material: "lime", category: "wall" }],
    ]);
    const meshes = new Map<string, THREE.Mesh>([
      ["front-planting", plantMesh],
      ["facade-wall", wallMesh],
    ]);

    surfaces.renderPlanterShadow(mockRenderer, scene, parts, meshes, [8, 12, 10]);

    const state = surfaces.getPlanterShadowState();
    assert.equal(state.enabled, true);
    assert.ok(seenCam !== null && (seenCam as THREE.OrthographicCamera).isOrthographicCamera);
    // Focus centers on the distant caster mesh, NOT Hillside (-8.75, 0.34, 1.18)
    assert.ok(Math.abs(state.focus.x - 42) < 0.05, `Expected focus.x near 42, got ${state.focus.x}`);
    assert.ok(Math.abs(state.focus.y - 3.2) < 0.05, `Expected focus.y near 3.2, got ${state.focus.y}`);
    assert.ok(Math.abs(state.focus.z - (-28)) < 0.05, `Expected focus.z near -28, got ${state.focus.z}`);
    // Dynamic shader bounds surround [40..44, 2.8..3.6, -28.8..-27.2]
    assert.ok(state.boundsMin.x <= 40 && state.boundsMax.x >= 44);
    assert.ok(state.boundsMin.y <= 2.8 && state.boundsMax.y >= 3.6);
    assert.ok(state.boundsMin.z <= -28.8 && state.boundsMax.z >= -27.2);
    assert.ok(state.camera.right > state.camera.left);
    assert.ok(state.camera.top > state.camera.bottom);
    assert.ok(state.camera.far > state.camera.near);

    // Explicit casterBox override also updates dynamic bounds & focus
    const overrideBox = new THREE.Box3(new THREE.Vector3(-2, 0, 10), new THREE.Vector3(6, 2, 14));
    surfaces.renderPlanterShadow(mockRenderer, scene, parts, meshes, [5, 10, 8], { casterBox: overrideBox });
    const overrideState = surfaces.getPlanterShadowState();
    assert.ok(Math.abs(overrideState.focus.x - 2) < 0.01);
    assert.ok(Math.abs(overrideState.focus.y - 1) < 0.01);
    assert.ok(Math.abs(overrideState.focus.z - 12) < 0.01);
    assert.ok(overrideState.boundsMin.x < -2 && overrideState.boundsMax.x > 6);

    plantGeo.dispose();
    wallGeo.dispose();
    surfaces.dispose();
  });
});
