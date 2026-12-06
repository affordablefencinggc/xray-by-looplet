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
    scene.background = new THREE.Color(style === "wireframe" ? 0x0b1220 : 0xedf1f6);

    const camera = new THREE.PerspectiveCamera(40, width / h, 0.05, 800);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI * 0.495;
    controlsRef.current = controls;

    // Studio three-point lighting
    scene.add(new THREE.HemisphereLight(0xf8fafc, 0x64748b, style === "wireframe" ? 0.95 : 1.15));
    const keyLight = new THREE.DirectionalLight(0xfffbeb, style === "wireframe" ? 0.65 : 1.35);
    keyLight.position.set(22, 34, 24);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -40;
    keyLight.shadow.camera.right = 40;
    keyLight.shadow.camera.top = 40;
    keyLight.shadow.camera.bottom = -40;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xbae6fd, 0.5);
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
      style === "wireframe" ? 0x334155 : 0x94a3b8,
      style === "wireframe" ? 0x1e293b : 0xcbd5e1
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
      const nh = Math.max(container.clientHeight, height);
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
  }, [sceneKey, style, height]);

  const dark = style === "wireframe";

  return (
    <div
      data-engineering-3d-viewport={dataTestId ?? "true"}
      style={{
        borderRadius: "12px",
        border: "1px solid var(--color-line, #cbd5e1)",
        overflow: "hidden",
        background: dark ? "#0b1220" : "#edf1f6",
        display: "flex",
        flexDirection: "column",
        minWidth: 0,
      }}
    >
      {/* Top Toolbar */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "8px",
          padding: "8px 12px",
          background: dark ? "#162032" : "#f8fafc",
          borderBottom: "1px solid " + (dark ? "#334155" : "#cbd5e1"),
          color: dark ? "#f1f5f9" : "#0f172a",
          fontSize: "12px",
        }}
      >
        <div style={{ minWidth: 0 }}>
          <strong style={{ display: "block", fontSize: "13px" }}>{title}</strong>
          {subtitle && (
            <span style={{ fontSize: "11px", color: dark ? "#94a3b8" : "#475569" }}>{subtitle}</span>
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
                border: "1px solid " + (style === id ? "#0284c7" : dark ? "#475569" : "#94a3b8"),
                background: style === id ? "#0284c7" : dark ? "#0f172a" : "#ffffff",
                color: style === id ? "#ffffff" : dark ? "#e2e8f0" : "#1e293b",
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
                border: "1px solid " + (dark ? "#475569" : "#94a3b8"),
                background: dark ? "#0f172a" : "#ffffff",
                color: dark ? "#e2e8f0" : "#1e293b",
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
        <div role="alert" style={{ padding: "12px", color: "#b91c1c", fontSize: "12px" }}>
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
          background: dark ? "#0f172a" : "#f8fafc",
          borderTop: "1px solid " + (dark ? "#1e293b" : "#cbd5e1"),
          color: dark ? "#cbd5e1" : "#334155",
          fontSize: "11px",
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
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
