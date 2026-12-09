import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

export type EngineeringViewStyle = "solid" | "xray" | "wireframe";

export interface EngineeringSceneBuildContext {
  scene: THREE.Scene;
  root: THREE.Group;
  style: EngineeringViewStyle;
}

export interface EngineeringSceneHint {
  cameraDir?: [number, number, number];
  gridSize?: number;
  gridDivisions?: number;
  distanceFactor?: number;
}

export interface EngineeringThreeViewportProps {
  title: string;
  subtitle?: string;
  height?: number;
  initialStyle?: EngineeringViewStyle;
  legend?: ReadonlyArray<{ color: string; label: string }>;
  buildScene: (ctx: EngineeringSceneBuildContext) => EngineeringSceneHint | void;
  sceneKey: string;
  dataTestId?: string;
}

export function EngineeringThreeViewport({
  title,
  subtitle,
  height = 500,
  initialStyle = "solid",
  legend = [],
  buildScene,
  sceneKey,
  dataTestId,
}: EngineeringThreeViewportProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const boundsRef = useRef<{ center: THREE.Vector3; radius: number; dir: [number, number, number]; distFactor: number }>({
    center: new THREE.Vector3(0, 1, 0),
    radius: 10,
    dir: [0.75, 0.58, 0.78],
    distFactor: 2.05,
  });

  const [style, setStyle] = useState<EngineeringViewStyle>(initialStyle);
  const [webglError, setWebglError] = useState<string | null>(null);

  const setCameraPreset = (preset: "iso" | "plan" | "side") => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const { center, radius, dir, distFactor } = boundsRef.current;
    const dist = Math.max(radius * distFactor, 6);
    if (preset === "iso") {
      cam.position.set(center.x + dist * dir[0], center.y + dist * dir[1], center.z + dist * dir[2]);
    } else if (preset === "plan") {
      cam.position.set(center.x, center.y + dist * 1.35, center.z + 0.01);
    } else {
      cam.position.set(center.x + dist * 1.15, center.y + dist * 0.18, center.z);
    }
    ctrl.target.copy(center);
    ctrl.update();
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : "WebGL unavailable");
      return;
    }
    setWebglError(null);

    const width = Math.max(container.clientWidth, 300);
    const h = Math.max(container.clientHeight, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, h);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;

    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xeeeee8);

    const camera = new THREE.PerspectiveCamera(40, width / h, 0.05, 800);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI * 0.495;
    controlsRef.current = controls;

    // Studio three-point lighting (Warm Architectural Studio)
    scene.add(new THREE.HemisphereLight(0xfaf8f3, 0x7a6f5f, style === "wireframe" ? 0.95 : 1.15));
    const keyLight = new THREE.DirectionalLight(0xfffbeb, style === "wireframe" ? 0.65 : 1.35);
    keyLight.position.set(22, 34, 24);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -40;
    keyLight.shadow.camera.right = 40;
    keyLight.shadow.camera.top = 40;
    keyLight.shadow.camera.bottom = -40;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xe8dfd0, 0.5);
    rimLight.position.set(-20, 14, -22);
    scene.add(rimLight);

    const root = new THREE.Group();
    scene.add(root);

    const hint = buildScene({ scene, root, style }) ?? {};
    const gridSize = hint.gridSize ?? 40;
    const gridDivisions = hint.gridDivisions ?? 40;

    const grid = new THREE.GridHelper(
      gridSize,
      gridDivisions,
      0xb8afa0,
      0xd8d2c7
    );
    grid.position.y = -0.01;
    scene.add(grid);

    // Fit bounding sphere
    const box = new THREE.Box3().setFromObject(root);
    const sphere = new THREE.Sphere();
    box.getBoundingSphere(sphere);
    const center = Number.isFinite(sphere.center.x) ? sphere.center.clone() : new THREE.Vector3(0, 1, 0);
    const radius = Math.max(Number.isFinite(sphere.radius) ? sphere.radius : 8, 2.5);
    const dir = hint.cameraDir ?? [0.75, 0.56, 0.78];
    const distFactor = hint.distanceFactor ?? 2.05;
    boundsRef.current = { center, radius, dir, distFactor };

    const dist = Math.max(radius * distFactor, 5);
    camera.position.set(center.x + dist * dir[0], center.y + dist * dir[1], center.z + dist * dir[2]);
    controls.target.copy(center);
    controls.update();

    const ro = new ResizeObserver(() => {
      const nw = Math.max(container.clientWidth, 260);
      const nh = Math.max(container.clientHeight, 220);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    let raf = 0;
    const animate = () => {
      controls.update();
      renderer.render(scene, camera);
      raf = requestAnimationFrame(animate);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.LineSegments || obj instanceof THREE.Points) {
          obj.geometry?.dispose();
          const m = obj.material;
          if (Array.isArray(m)) m.forEach((mat) => mat.dispose());
          else m?.dispose();
        }
      });
      renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sceneKey, style]);

  return (
    <div
      data-engineering-3d-viewport={dataTestId ?? "true"}
      style={{
        borderRadius: "10px",
        border: "1px solid var(--color-line, #d4cbb8)",
        overflow: "hidden",
        background: "#eeeee8",
        display: "flex",
        flexDirection: "column",
        minWidth: 0,
      }}
    >
      {/* Top Toolbar — Warm Architectural Studio Chrome (Zero Dark-Navy) */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "8px",
          padding: "8px 12px",
          background: "var(--color-context-surface, #faf8f3)",
          borderBottom: "1px solid var(--color-line, #d4cbb8)",
          color: "var(--color-ink, #1c1812)",
          fontSize: "12px",
        }}
      >
        <div style={{ minWidth: 0 }}>
          <strong style={{ display: "block", fontSize: "13px" }}>{title}</strong>
          {subtitle && (
            <span style={{ fontSize: "11px", color: "var(--color-muted, #6b6256)" }}>{subtitle}</span>
          )}
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px" }}>
          {(
            [
              ["solid", "Solid 3D"],
              ["xray", "X-Ray"],
              ["wireframe", "3D Wireframe"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              data-viewport-style={id}
              aria-pressed={style === id}
              onClick={() => setStyle(id)}
              style={{
                padding: "4px 10px",
                borderRadius: "6px",
                border: "1px solid " + (style === id ? "#1c1812" : "#d4cbb8"),
                background: style === id ? "#1c1812" : "#ffffff",
                color: style === id ? "#faf8f3" : "#1c1812",
                fontWeight: style === id ? 600 : 500,
                cursor: "pointer",
                fontSize: "11px",
              }}
            >
              {label}
            </button>
          ))}
          <span style={{ opacity: 0.35 }}>|</span>
          {(["iso", "plan", "side"] as const).map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setCameraPreset(preset)}
              style={{
                padding: "4px 8px",
                borderRadius: "5px",
                border: "1px solid #d4cbb8",
                background: "#ffffff",
                color: "#1c1812",
                cursor: "pointer",
                fontSize: "11px",
                textTransform: "capitalize",
              }}
            >
              {preset}
            </button>
          ))}
        </div>
      </div>

      {/* Canvas Mount */}
      <div ref={mountRef} style={{ width: "100%", height: `${height}px`, position: "relative" }} />

      {webglError && (
        <div role="alert" style={{ padding: "12px", color: "#8f352f", fontSize: "12px" }}>
          WebGL renderer unavailable: {webglError}
        </div>
      )}

      {/* Legend Bar */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "8px",
          padding: "6px 12px",
          background: "var(--color-context-surface, #faf8f3)",
          borderTop: "1px solid var(--color-line, #d4cbb8)",
          color: "var(--color-muted, #6b6256)",
          fontSize: "11px",
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", color: "var(--color-ink, #1c1812)" }}>
          {legend.map((item) => (
            <span key={item.label}>
              <b style={{ color: item.color }}>■</b> {item.label}
            </span>
          ))}
        </div>
        <span>Drag to orbit · Scroll to zoom · Right-drag to pan</span>
      </div>
    </div>
  );
}
