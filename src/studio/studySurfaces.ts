import { asphaltRoughness, bitumenMap, streetShader, streetUniforms, type StreetSettings } from "./studyGround.ts";
import * as THREE from "three";
import type { PresentTimePresetId } from "./presentMode.ts";

/** Study-only maps. Both use the same deterministic branching pattern so that
 * changing time never re-plants the opposite side of the street. */
function canopy(reflected: boolean) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  const w = canvas.width = reflected ? 2048 : 1024;
  const h = canvas.height = 1024;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  let seed = 7291;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const sky = ctx.createLinearGradient(0,0,0,h);
  sky.addColorStop(0, "#77b4e4");
  sky.addColorStop(.49,"#c5e0f9");
  sky.addColorStop(.53,"#69704b");
  sky.addColorStop(.7,"#504b3b");
  sky.addColorStop(1,"#36352f");
  ctx.fillStyle = reflected ? sky : "#fff";
  ctx.fillRect(0,0,w,h);
  ctx.lineCap = "round";
  const leaves = ["#182216","#323918","#535927","#616631","#898a49","#27371c"];
  function branch(x: number, y: number, angle: number, length: number, depth: number) {
    if (!ctx) return;
    const a = x + length*Math.sin(angle), b = y - length*Math.cos(angle);
    ctx.lineWidth = Math.max(1, length * (.042 + .006*depth));
    ctx.strokeStyle = reflected ? "#30291e" : "#121212";
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.quadraticCurveTo((x+a)*.5+length*(random()-.5)*.24,(y+b)*.5,a,b);
    ctx.stroke();
    if (depth > 0) {
      for (let i=0;i<3;i++) branch(a,b,angle+(i-1)*(.32+random()*.58)+random()*.46-.23,
        length*(.49+random()*.31),depth-1);
    } else {
      const hue = Math.floor(random()*leaves.length);
      for (let i=0;i<42;i++) {
        const r = Math.pow(random(),.63)*31, t = random()*Math.PI*2;
        const lx = a + Math.cos(t)*r, ly = b + Math.sin(t)*r*.72;
        ctx.fillStyle = reflected ? leaves[(hue + (i%4===0 ? 2 : 0))%leaves.length]! : "#111";
        ctx.beginPath();
        ctx.ellipse(lx,ly,1+random()*2,1.7+random()*3,random()*Math.PI,0,Math.PI*2);
        ctx.fill();
      }
    }
  }
  if (reflected) {
    for (let i=0;i<24;i++) branch(i*90,615,random()*.56-.28,55+random()*39,4);
    for (const x of [68,315,660,869,1120,1550,1650,1900]) branch(x,668,random()*.4-.2,100+random()*50,5);
  } else {
    branch(170,1090,.17,235,5);
    branch(850,1110,-.38,259,5);
    branch(748,-54,3.18,181,5);
    branch(1090,384,-1.54,166,5);
    // Penumbra for the far tree. The green channel stores independent grain.
    ctx.filter = "blur(2.8px)";
    ctx.drawImage(canvas,0,0);
    const pixels=ctx.getImageData(0,0,w,h);
    for(let i=1;i<pixels.data.length;i+=4) pixels.data[i]=random()*255;
    ctx.putImageData(pixels,0,0);
  }
  const map = new THREE.CanvasTexture(canvas);
  if (reflected) map.colorSpace = THREE.SRGBColorSpace;
  else map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
}

const common = `
varying vec3 vStreet;
uniform sampler2D uTree;
uniform sampler2D uGrove;
uniform sampler2D uPlanterShadow;
uniform mat4 uPlanterShadowMatrix;
uniform float uPlanterShadowOn;
uniform vec3 uPlanterBoundsMin;
uniform vec3 uPlanterBoundsMax;
uniform float uStudyActive;
uniform vec3 uSun;
uniform float uDay;
uniform float uShade;
uniform float uSlope;
float grain(vec2 p) { return texture2D(uTree,p).g - .5; }
float joint(float p, float w) {
  float delta = max(fwidth(p), .0001);
  return 1. - smoothstep(max(w-delta,0.), w+delta, abs(fract(p+.5)-.5));
}
float planterDepth(vec2 uv) {
  return dot(texture2D(uPlanterShadow, uv), vec4(255./256., 255./65536., 255./16777216., 1./16777216.));
}
float planterHit(vec2 uv, float zRef) {
  return step(planterDepth(uv), zRef);
}`;

const glazing = `
  // Reflect the eye ray against the outdoor face of the glass. This direct
  // lookup retains the fine canopy detail lost to roughness prefiltering.
  vec3 ray = reflect(normalize(vStreet-cameraPosition),inverseTransformDirection(normal,viewMatrix));
  vec2 look = vec2(atan(ray.x,ray.z),asin(clamp(ray.y,-1.,1.)));
  vec2 uvG = clamp(.5+look*vec2(1.41,2.32),.002,.998);
  vec3 trees = texture2D(uGrove,uvG).rgb;
  float fresnel = pow(1.-abs(dot(normal,normalize(vViewPosition))),4.);
  float lip = smoothstep(4.4,5.04,vStreet.y);
  // Thin uneven reflections on tall panes, especially around silhouettes.
  trees *= .92+.30*grain(uvG*.49);
  vec3 exterior = trees*mix(vec3(.06,.10,.19),vec3(.68,.73,.81),uDay);
  outgoingLight = exterior*(1.-.77*lip)*(.68+fresnel)+vec3(.009,.012,.012)
    + vec3(.30,.125,.042)*(1.-uDay);
`;

const ground = `
  // Project a partial canopy from the far verge along the sunlight vector.
  // The projected pattern stays registered across kerb, footpath and grass.
  vec2 groundUV = vStreet.xz + uSun.xz * ((7.-vStreet.y)/max(.14,uSun.y));
  vec2 tc = (groundUV + vec2(18.6,-5.4)) / vec2(15.,15.);
  float shade = 1. - texture2D(uTree,tc).r;
  float strength = smoothstep(1.5,8.,vStreet.z);
  outgoingLight *= mix(vec3(1.),vec3(.26,.30,.38),shade*uShade*(.48+.52*strength));
  float grit = grain(vStreet.xz*.19);
`;

/** Keep the standard renderer, normals, lighting and depth passes intact.
 * Varying coordinates are in metres, independent of frame size and zoom. */
function surface(key: string) {
  switch(key) {
    case "glass": return glazing;
    case "lawn": return ground + `
      float mottling = grain(vStreet.xz*.024) + grain(vStreet.xz*.004);
      outgoingLight *= vec3(1.39,1.13,.62) * (.95 + .82*grit + .62*mottling);
      outgoingLight *= .5+.5*smoothstep(.1,2.25,vStreet.z);
    `;
    case "asphalt": return ground + `
      outgoingLight *= vec3(1.61,1.24,1.04)*(1.03 + grit*1.12 + grain(vStreet.xz*.01)*.39);
      outgoingLight *= 1.-.46*exp(-abs(vStreet.z-7.04)*6.);
    `;
    case "concrete-path":
    case "concrete-kerb": return ground + `
      float line = joint((vStreet.x+1.2)/1.34,.006);
      outgoingLight *= vec3(.89,.83,.76)*(.76 + .54*grit - .66*line);
    `;
    case "brick": return `
      float gap = 2.13-vStreet.y;
      float foot = vStreet.y - vStreet.x*uSlope+.65+.062*vStreet.z;
      float occlusion = .98-.46*exp(-abs(gap)*5.)-.36*exp(-abs(foot)*3.);
      vec2 brickId = floor(vec2(vStreet.x*4.+.5*mod(floor(vStreet.y*12.),2.),vStreet.y*12.));
      outgoingLight *= max(.2,occlusion)*(.98+.26*grain(brickId*.047)+.32*grain(vStreet.xy*.24));
    `;
    case "lime": return `
      float eave = min(abs(vStreet.y-2.13),abs(vStreet.y-4.99));
      float edge = smoothstep(.02,.48,vStreet.z);
      float contact = exp(-5.*eave)*(.48-.22*edge);
      vec3 plaster = vec3(.95,.91,.89)*(.98-contact+.09*grain(vStreet.xy*.17));
      // Local high-res geometry-driven planter/foreground shadows bounded dynamically by uPlanterBoundsMin/Max.
      if (uPlanterShadowOn > .5
          && vStreet.x > uPlanterBoundsMin.x && vStreet.x < uPlanterBoundsMax.x
          && vStreet.y > uPlanterBoundsMin.y && vStreet.y < uPlanterBoundsMax.y
          && vStreet.z > uPlanterBoundsMin.z && vStreet.z < uPlanterBoundsMax.z) {
        vec4 ps = uPlanterShadowMatrix * vec4(vStreet, 1.);
        vec3 pndc = ps.xyz / max(ps.w, .0001) * .5 + .5;
        if (pndc.x > .01 && pndc.x < .99 && pndc.y > .01 && pndc.y < .99 && pndc.z > 0. && pndc.z < 1.) {
          float px = 1. / 2048.;
          float zRef = pndc.z - .00045;
          // Center-weighted 5-tap fine PCF (~1.4 mm penumbra) preserves razor-crisp narrow
          // diagonal shadows from 4-8 mm overhanging grass blades without smearing them out.
          float fine = (
            planterHit(pndc.xy, zRef) * .40 +
            planterHit(pndc.xy + vec2( .65,  0.) * px, zRef) * .15 +
            planterHit(pndc.xy + vec2(-.65,  0.) * px, zRef) * .15 +
            planterHit(pndc.xy + vec2( 0.,  .65) * px, zRef) * .15 +
            planterHit(pndc.xy + vec2( 0., -.65) * px, zRef) * .15
          );
          // Broad 8-tap soft canopy penumbra (~26-50 mm) for lush billowing overhang shading.
          float soft = (
            planterHit(pndc.xy + vec2( 12.,   0.) * px, zRef) +
            planterHit(pndc.xy + vec2(-12.,   0.) * px, zRef) +
            planterHit(pndc.xy + vec2(  0.,  12.) * px, zRef) +
            planterHit(pndc.xy + vec2(  0., -12.) * px, zRef) +
            planterHit(pndc.xy + vec2( 19.,  19.) * px, zRef) +
            planterHit(pndc.xy + vec2(-19.,  19.) * px, zRef) +
            planterHit(pndc.xy + vec2( 19., -19.) * px, zRef) +
            planterHit(pndc.xy + vec2(-19., -19.) * px, zRef)
          ) / 8.;
          // Wider diffuse ambient-occlusion probe (~55-85 mm) for soft grass-pocket grounding.
          float cushion = (
            planterHit(pndc.xy + vec2( 28.,  10.) * px, zRef) +
            planterHit(pndc.xy + vec2(-28.,  10.) * px, zRef) +
            planterHit(pndc.xy + vec2(  0.,  30.) * px, zRef) +
            planterHit(pndc.xy + vec2( 22., -22.) * px, zRef)
          ) / 4.;
          vec3 worldN = normalize(inverseTransformDirection(normal, viewMatrix));
          float sunFace = smoothstep(-.12, .24, dot(worldN, uSun));
          float planterLipY = uPlanterBoundsMin.y + (uPlanterBoundsMax.y - uPlanterBoundsMin.y) * .55;
          float rimProx = exp(-max(0., planterLipY - vStreet.y) * 3.1);
          // Linear-space shadow attenuation calibrated for ACESFilmic + sRGB white lime plaster:
          // crisp fine diagonal blade shadows + soft billowing mound shadow + lip contact AO.
          float directGrass = (fine * .78 + soft * .36) * sunFace * uDay;
          float rimContact = max(soft, cushion * .85) * rimProx * (.44 + .26 * (1. - sunFace)) * (.35 + .65 * uDay);
          float grassShade = clamp(directGrass + rimContact, 0., .92);
          plaster *= mix(vec3(1.), vec3(.28, .32, .40), grassShade);
        }
      }
      if (uStudyActive > .5) outgoingLight *= plaster;
    `;
    case "soffit": return `
      float line = joint(vStreet.z*8.,.022);
      outgoingLight = outgoingLight*vec3(1.34,1.03,.85)*(1.-line*.42)+vec3(.09,.032,.009)*uDay;
    `;
    case "bronze":
    case "oak": return `
      float line = grain(vec2(vStreet.x*.085,vStreet.y*.0003));
      float recess = 1.-.66*exp(-abs(2.1-vStreet.y)*3.);
      outgoingLight *= recess * (1.14+.47*line);
    `;
    case "opal": return "outgoingLight = vec3(1.,.72,.36)*(1.3+1.6*(1.-uDay));";
    default: return key.startsWith("garden-") ? `
      float above = vStreet.y - vStreet.x*uSlope+.65+.062*vStreet.z;
      float foliage = .46+.54*smoothstep(.02,.95,above);
      outgoingLight *= foliage * vec3(1.17,1.02,.72)*(.96 + .65*grain((vStreet.xy+vStreet.z*.3)*.023));
    ` : "";
  }
}

const PLANTER_CASTER_SKIP = new Set(["garden-mulch", "garden-bark", "garden-gum", "garden-canopy"]);

export type StudySurfacesOptions = {
  streetOrigin?: readonly [number, number, number];
  lazyGrove?: boolean;
};

export type StudyAttachOptions = {
  preserveBaseInCompare?: boolean;
};

export type PlanterShadowOptions = {
  casterBox?: THREE.Box3;
  extraCasters?: readonly THREE.Object3D[];
};

export function studySurfaces(garden: boolean, slope: number, options?: StudySurfacesOptions) {
  const streetOriginInit = options?.streetOrigin ?? [0, 0, 7.04];
  const street = {
    uStreetSettings: { value: new THREE.Vector4(0.83, 0.44, 0.68, 0.65) },
    uBitumen: { value: null as THREE.DataTexture | null },
    uDivider: { value: -1 },
    uStreetOrigin: { value: new THREE.Vector3(streetOriginInit[0], streetOriginInit[1], streetOriginInit[2]) },
    uStreetActive: { value: 1 },
  };
  const blankDepth = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  blankDepth.needsUpdate = true;
  let planterTarget: THREE.WebGLRenderTarget | null = null;
  let planterDepthMat: THREE.MeshDepthMaterial | null = null;
  const planterCam = new THREE.OrthographicCamera(-2.15, 2.15, 1.35, -1.35, 0.15, 5.4);
  const planterFocus = new THREE.Vector3(-8.75, 0.34, 1.18);
  const planterSunDir = new THREE.Vector3();
  const planterBoxSize = new THREE.Vector3();
  const cornerScratch = new THREE.Vector3();
  const clearColorScratch = new THREE.Color();
  const uniforms = {
    uTree: { value: canopy(false) },
    uGrove: { value: options?.lazyGrove ? null as THREE.CanvasTexture | null : canopy(true) },
    uPlanterShadow: { value: blankDepth as THREE.Texture },
    uPlanterShadowMatrix: { value: new THREE.Matrix4() },
    uPlanterShadowOn: { value: 0 },
    uPlanterBoundsMin: { value: new THREE.Vector3(-10.65, -0.3, -0.15) },
    uPlanterBoundsMax: { value: new THREE.Vector3(-6.9, 0.45, 2.5) },
    uStudyActive: { value: 1 },
    uSun: { value: new THREE.Vector3() },
    uDay: { value: 1 },
    uShade: { value: 0 },
    uSlope: { value: slope },
  };
  return {
    attach(material: THREE.MeshStandardMaterial, key: string, attachOpts?: StudyAttachOptions) {
      const receiver = ["asphalt","lawn","concrete-path","concrete-kerb"].includes(key);
      if (key === "glass" && !uniforms.uGrove.value) uniforms.uGrove.value = canopy(true);
      const prevCode = attachOpts?.preserveBaseInCompare ? "" : surface(key);
      const code = receiver ? streetShader(key, prevCode) : surface(key);
      if (key==="asphalt") street.uBitumen.value ??= bitumenMap();
      if (!code) return;
      material.customProgramCacheKey = () => "facade-" + key + (attachOpts?.preserveBaseInCompare ? "-present" : "");
      material.onBeforeCompile = shader => {
        Object.assign(shader.uniforms,uniforms);
        shader.vertexShader = "varying vec3 vStreet;\n" + shader.vertexShader.replace(
          "#include <project_vertex>", "#include <project_vertex>\n vStreet=(modelMatrix*vec4(transformed,1.)).xyz;");
        if (receiver) {
          Object.assign(shader.uniforms,street);
          shader.vertexShader = "varying vec2 vClip;\n" + shader.vertexShader.replace(
            "#include <project_vertex>", "#include <project_vertex>\n vClip=gl_Position.xw;");
          shader.fragmentShader = streetUniforms + shader.fragmentShader;
          if (key==="asphalt") {
            shader.fragmentShader = shader.fragmentShader.replace(
              "#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n"+asphaltRoughness);
          }
        }
        shader.fragmentShader = common + "\n" + shader.fragmentShader.replace(
          "#include <opaque_fragment>", code+"\n#include <opaque_fragment>");
      };
      material.needsUpdate = true;
    },
    setActive(active: boolean) {
      const flag = active ? 1 : 0;
      street.uStreetActive.value = flag;
      uniforms.uStudyActive.value = flag;
      if (!active) uniforms.uPlanterShadowOn.value = 0;
    },
    setStreetOrigin(x: number, y: number, z: number) {
      street.uStreetOrigin.value.set(x, y, z);
    },
    renderPlanterShadow(
      renderer: THREE.WebGLRenderer,
      scene: THREE.Scene,
      parts: Map<string, { material: string; category?: string }>,
      meshes: Map<string, THREE.Mesh>,
      offset: readonly number[],
      shadowOpts?: PlanterShadowOptions,
    ) {
      if (!garden || (offset[1] ?? 0) <= 0.05) {
        uniforms.uPlanterShadowOn.value = 0;
        return;
      }
      const casterSet = new Set<THREE.Object3D>();
      for (const [id, mesh] of meshes) {
        const part = parts.get(id);
        const mat = part?.material ?? "";
        const cat = part?.category ?? "";
        const isTaggedCaster =
          (mat.startsWith("garden-") && !PLANTER_CASTER_SKIP.has(mat)) ||
          /planting|foliage|shrub|grass|eave/i.test(mat) ||
          /planting|foliage|shrub|grass|eave/i.test(cat) ||
          (mat !== "lime" && /planter/i.test(mat)) ||
          mesh.userData?.planterCaster === true;
        if (isTaggedCaster) casterSet.add(mesh);
      }
      if (shadowOpts?.extraCasters) {
        for (const extra of shadowOpts.extraCasters) casterSet.add(extra);
      }
      if (!casterSet.size) {
        uniforms.uPlanterShadowOn.value = 0;
        return;
      }
      if (!planterTarget) {
        planterTarget = new THREE.WebGLRenderTarget(2048, 2048, {
          minFilter: THREE.NearestFilter,
          magFilter: THREE.NearestFilter,
          generateMipmaps: false,
          depthBuffer: true,
          stencilBuffer: false,
          colorSpace: THREE.NoColorSpace,
        });
      }
      if (!planterDepthMat) {
        planterDepthMat = new THREE.MeshDepthMaterial({
          depthPacking: THREE.RGBADepthPacking,
          side: THREE.DoubleSide,
        });
      }

      const box = new THREE.Box3();
      if (shadowOpts?.casterBox && !shadowOpts.casterBox.isEmpty()) {
        box.copy(shadowOpts.casterBox);
      } else {
        for (const caster of casterSet) {
          if ((caster as THREE.InstancedMesh).isInstancedMesh) {
            (caster as THREE.InstancedMesh).computeBoundingBox();
          }
          caster.updateWorldMatrix(true, false);
          box.expandByObject(caster);
        }
      }
      if (box.isEmpty()) {
        box.set(new THREE.Vector3(-10.65, -0.3, -0.15), new THREE.Vector3(-6.9, 0.85, 2.5));
      }

      box.getCenter(planterFocus);
      box.getSize(planterBoxSize);
      const radius = Math.max(0.85, planterBoxSize.length() * 0.5);
      const camDist = Math.max(2.65, radius * 2.1);

      planterSunDir.set(offset[0] ?? 0, offset[1] ?? 1, offset[2] ?? 0).normalize();
      planterCam.position.copy(planterFocus).addScaledVector(planterSunDir, camDist);
      planterCam.lookAt(planterFocus);
      planterCam.updateMatrixWorld(true);

      let minX = Infinity, maxX = -Infinity;
      let minY = Infinity, maxY = -Infinity;
      let minZ = Infinity, maxZ = -Infinity;
      for (const cx of [box.min.x, box.max.x]) {
        for (const cy of [box.min.y, box.max.y]) {
          for (const cz of [box.min.z, box.max.z]) {
            cornerScratch.set(cx, cy, cz).applyMatrix4(planterCam.matrixWorldInverse);
            if (cornerScratch.x < minX) minX = cornerScratch.x;
            if (cornerScratch.x > maxX) maxX = cornerScratch.x;
            if (cornerScratch.y < minY) minY = cornerScratch.y;
            if (cornerScratch.y > maxY) maxY = cornerScratch.y;
            if (cornerScratch.z < minZ) minZ = cornerScratch.z;
            if (cornerScratch.z > maxZ) maxZ = cornerScratch.z;
          }
        }
      }
      const pad = Math.max(0.45, radius * 0.18);
      planterCam.left = minX - pad;
      planterCam.right = maxX + pad;
      planterCam.top = maxY + pad;
      planterCam.bottom = minY - pad;
      planterCam.near = Math.max(0.05, -maxZ - pad * 2.0);
      planterCam.far = Math.max(planterCam.near + 1.0, -minZ + pad * 4.0 + 2.0);
      planterCam.updateProjectionMatrix();

      uniforms.uPlanterShadowMatrix.value.multiplyMatrices(
        planterCam.projectionMatrix,
        planterCam.matrixWorldInverse,
      );
      uniforms.uPlanterBoundsMin.value.set(box.min.x - 0.65, box.min.y - 0.65, box.min.z - 0.65);
      uniforms.uPlanterBoundsMax.value.set(box.max.x + 0.65, box.max.y + 0.45, box.max.z + 0.65);

      const prevTarget = renderer.getRenderTarget();
      const prevOverride = scene.overrideMaterial;
      const prevBg = scene.background;
      const prevAutoClear = renderer.autoClear;
      const prevShadow = renderer.shadowMap.enabled;
      renderer.getClearColor(clearColorScratch);
      const prevClearAlpha = renderer.getClearAlpha();
      const savedVis = new Map<THREE.Object3D, boolean>();
      const keepVisible = new Set<THREE.Object3D>();
      for (const caster of casterSet) {
        let cur: THREE.Object3D | null = caster;
        while (cur && cur !== scene) {
          keepVisible.add(cur);
          cur = cur.parent;
        }
      }
      try {
        scene.traverse((obj) => {
          if (obj === scene) return;
          savedVis.set(obj, obj.visible);
          obj.visible = keepVisible.has(obj);
        });
        scene.overrideMaterial = planterDepthMat;
        scene.background = null;
        renderer.shadowMap.enabled = false;
        renderer.autoClear = true;
        renderer.setRenderTarget(planterTarget);
        renderer.setClearColor(0xffffff, 1);
        renderer.clear();
        renderer.render(scene, planterCam);
        uniforms.uPlanterShadow.value = planterTarget.texture;
        uniforms.uPlanterShadowOn.value = 1;
      } finally {
        for (const [obj, vis] of savedVis) obj.visible = vis;
        scene.overrideMaterial = prevOverride;
        scene.background = prevBg;
        renderer.shadowMap.enabled = prevShadow;
        renderer.autoClear = prevAutoClear;
        renderer.setClearColor(clearColorScratch, prevClearAlpha);
        renderer.setRenderTarget(prevTarget);
      }
    },
    getPlanterShadowState() {
      return {
        focus: planterFocus.clone(),
        boundsMin: uniforms.uPlanterBoundsMin.value.clone(),
        boundsMax: uniforms.uPlanterBoundsMax.value.clone(),
        camera: {
          left: planterCam.left,
          right: planterCam.right,
          top: planterCam.top,
          bottom: planterCam.bottom,
          near: planterCam.near,
          far: planterCam.far,
        },
        enabled: uniforms.uPlanterShadowOn.value > 0.5,
      };
    },
    tune(settings: StreetSettings, divider: number) {
      street.uStreetSettings.value.set(settings.shade/100,settings.gaps/100,settings.aggregate/100,settings.wear/100);
      street.uDivider.value = divider;
    },
    set(time: PresentTimePresetId, offset: readonly number[]) {
      uniforms.uSun.value.fromArray(offset).normalize();
      uniforms.uDay.value = time==="dusk" ? .03 : time==="golden" ? .52 : 1;
      uniforms.uShade.value = garden ? uniforms.uDay.value : 0;
    },
    dispose() {
      street.uBitumen.value?.dispose();
      uniforms.uTree.value?.dispose();
      uniforms.uGrove.value?.dispose();
      blankDepth.dispose();
      planterTarget?.dispose();
      planterDepthMat?.dispose();
    },
  };
}
