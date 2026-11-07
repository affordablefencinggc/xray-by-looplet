// Probe for Daniel's report of 2026-11-07: "in this mode (Visualise > 3D viewer, the Plan pill) the movement is near impossible to control".
// It runs three's REAL OrbitControls (the version in this repository's node_modules) through the same steps SourceModelViewer.tsx takes, and reports what a person sees after dragging:
//   SourceModelViewer.tsx:527      the controls are built while camera.up is still (0,1,0); three keeps its orbit axis from that moment (OrbitControls.js:406, this._quat = setFromUnitVectors(object.up, +Y))
//   SourceModelViewer.tsx:375-385  positionCamera("plan") then sets camera.up = (0,0,-1) and puts the camera straight above the model; positionCamera("iso") keeps up = (0,1,0)
// A horizontal drag swings the camera about the world's vertical axis (rotateLeft) and a vertical drag tilts it (rotateUp); camera.lookAt then rolls the view by camera.up.
// For each pose the probe reports the camera's right vector's vertical part (0 = the horizon is level) and its up vector's vertical part (positive = the world stands upright on the screen).
//
//   node proof/growth/2026-11-07-plan-camera-probe/orbit-plan-probe.mjs        (no browser, no dev server; writes nothing, prints the table)
const root = new URL("../../../", import.meta.url);
const THREE = await import(new URL("node_modules/three/build/three.module.js", root).href);
const { OrbitControls } = await import(new URL("node_modules/three/examples/jsm/controls/OrbitControls.js", root).href);
const { version } = JSON.parse((await import("node:fs")).readFileSync(new URL("node_modules/three/package.json", root), "utf8"));

// three's OrbitControls only needs an element that takes listeners.
const listeners = () => ({ addEventListener() {}, removeEventListener() {} });
const element = { ...listeners(), style: {}, ownerDocument: { ...listeners(), documentElement: {}, body: {} }, getRootNode() { return this.ownerDocument; }, setPointerCapture() {}, releasePointerCapture() {}, clientWidth: 1000, clientHeight: 800, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 800 }), tabIndex: 0 };

const center = new THREE.Vector3(5000, 1350, -4000), extent = 20000; // a 20 m building, in the viewer's coordinates (y up, plan y runs to -z)
const MODES = {
  "iso (the viewer's default)": (camera) => { camera.up.set(0, 1, 0); camera.position.set(center.x + extent * 1.55, center.y + extent * 1.15, center.z + extent * 1.7); },
  "plan AS BUILT (up = 0,0,-1)": (camera) => { camera.up.set(0, 0, -1); camera.position.set(center.x, center.y + extent * 2.8, center.z); },
  "plan PROPOSED (up stays +Y, camera 1% of the extent south of straight above)": (camera) => { camera.up.set(0, 1, 0); camera.position.set(center.x, center.y + extent * 2.8, center.z + extent * 0.01); },
};

function viewer(place) {
  const camera = new THREE.PerspectiveCamera(42, 1000 / 800, 0.001, 1e14);
  const orbit = new OrbitControls(camera, element); // built with camera.up = (0,1,0), as SourceModelViewer.tsx:527 does
  orbit.target.copy(center); orbit.enableDamping = false; orbit.minDistance = extent * 0.04; orbit.maxDistance = extent * 25;
  place(camera); camera.lookAt(center); camera.updateProjectionMatrix(); orbit.update();
  return { camera, orbit };
}
const deg = (r) => (r * 180) / Math.PI, rad = (d) => (d * Math.PI) / 180;
const polarDeg = ({ camera, orbit }) => deg(Math.acos(Math.max(-1, Math.min(1, camera.position.clone().sub(orbit.target).normalize().y)))); // angle from straight above

/** Drag the camera to a spin (about the vertical axis) and a tilt (from straight above), the way the pointer would: rotateLeft for a horizontal drag, rotateUp for a vertical one. */
function pose(place, spin, tilt) {
  const v = viewer(place), start = polarDeg(v);
  if (spin) { v.orbit._rotateLeft(rad(spin)); v.orbit.update(); }
  if (Math.abs(tilt - start) > 1e-6) { v.orbit._rotateUp(rad(start - tilt)); v.orbit.update(); }
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(v.camera.quaternion), right = new THREE.Vector3(1, 0, 0).applyQuaternion(v.camera.quaternion);
  const roll = deg(Math.asin(Math.max(-1, Math.min(1, right.y))));
  const verdict = Math.abs(roll) > 1 ? "ON ITS SIDE" : up.y < 0 ? "UPSIDE DOWN" : "level";
  return { tilt: Math.round(polarDeg(v)), roll: Math.round(roll), upright: Number(up.y.toFixed(2)), verdict };
}

const lines = [`three ${version} OrbitControls, camera.up changed after the controls were built, as SourceModelViewer.tsx does for the Plan view`,
  "spin = how far the camera was swung about the vertical axis (a horizontal drag); tilt = degrees from straight above (a vertical drag)",
  "roll = how far the horizon is turned (0 = level); upright = the world's vertical on the screen (positive = the right way up; a level camera at tilt t gives sin t)", ""];
for (const [name, place] of Object.entries(MODES)) {
  lines.push(`== ${name}`);
  for (const tilt of [40, 75]) for (const spin of [0, 90, 180, 270]) {
    const p = pose(place, spin, tilt);
    lines.push(`   tilt ${String(p.tilt).padStart(2)}  spin ${String(spin).padStart(3)}   roll ${String(p.roll).padStart(3)} deg   upright ${String(p.upright).padStart(5)}   ${p.verdict}`);
  }
}
console.log(lines.join("\n"));
