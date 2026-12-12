import { useEffect, useRef, useState } from "react";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

/** Render the same self-contained GLB that Python supplied for download. No model writes. */
export function ServiceRoutingModel({ file }: { file: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const reset = useRef<() => void>(() => {});
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const manager = new T.LoadingManager();
    manager.setURLModifier(() => { throw Error("Only embedded coordination geometry is allowed."); });
    let closed = false;
    let dispose = () => {};
    let model: T.Group | null = null;
    function release() {
      model?.traverse(node => {
        if (!(node instanceof T.Mesh)) return;
        node.geometry.dispose();
        for (const material of [node.material].flat()) material.dispose();
      });
      model = null;
    }
    async function show(container: HTMLDivElement) {
      const bytes = Uint8Array.from(atob(file), c => c.charCodeAt(0));
      const gltf = await new GLTFLoader(manager).parseAsync(bytes.buffer, "");
      model = gltf.scene;
      if (closed) { release(); return; }
      const scene = new T.Scene();
      const box = new T.Box3();
      model.updateMatrixWorld(true);
      model.traverse(node => {
        if (!(node instanceof T.Mesh)) return;
        if (node.userData.trade === "obstacle") {
          node.material.transparent = true;
          node.material.opacity = .16;
          node.material.depthWrite = false;
        } else box.expandByObject(node);
      });
      if (box.isEmpty()) box.setFromObject(model);
      const centre = box.getCenter(new T.Vector3());
      const radius = Math.max(.001, box.getSize(new T.Vector3()).length() * .5);
      const light = new T.DirectionalLight(0xfffcf6, 2.2);
      light.position.set(3, 7, 4);
      scene.add(model, light, new T.HemisphereLight(0xf4fbff, 0xd1deee, 1.85));
      const camera = new T.OrthographicCamera(-1, 1, 1, -1, radius * .01, radius * 100);
      const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
      const canvas = renderer.domElement;
      canvas.setAttribute("aria-label", "3D service routes and translucent obstacles");
      container.appendChild(canvas);
      const controls = new OrbitControls(camera, canvas);
      controls.target.copy(centre);
      controls.minZoom = .15;
      controls.maxZoom = 30;
      const render = () => renderer.render(scene, camera);
      const fit = () => {
        controls.target.copy(centre);
        camera.position.copy(centre).addScaledVector(new T.Vector3(.8, .73, 1).normalize(), 5 * radius);
        camera.zoom = 1;
        camera.updateProjectionMatrix();
        controls.update();
        render();
      };
      reset.current = fit;
      const resize = new ResizeObserver(() => {
        const w = container.clientWidth, h = container.clientHeight;
        if (closed || !w || !h) return;
        const half = radius * 1.04 * Math.max(1, h / w);
        Object.assign(camera, { left: -half * w / h, right: half * w / h, top: half, bottom: -half });
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        render();
        canvas.dataset.parts = String(gltf.scene.children.length);
      });
      controls.addEventListener("change", render);
      dispose = () => {
        reset.current = () => {};
        resize.disconnect();
        controls.removeEventListener("change", render);
        controls.dispose();
        renderer.dispose();
        canvas.remove();
      };
      resize.observe(container);
      fit();
    }
    void show(el).catch(() => { if (!closed) setFailed(true); });
    return () => { closed = true; dispose(); release(); };
  }, [file]);
  return <>
    <div ref={host} className="sr-viewport" hidden={failed} />
    {failed ? <p role="alert">3D is unavailable. Use the plan and elevation or download the GLB.</p>
      : <div className="sr-actions">
          <button type="button" onClick={() => reset.current()}>Fit routes</button>
          <span>Drag to orbit · Scroll to zoom · Grey boxes show obstacles</span>
        </div>}
  </>;
}
