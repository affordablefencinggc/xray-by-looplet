import { asphaltRoughness, bitumenMap, streetShader, streetUniforms, type StreetSettings } from "./studyGround";
import * as THREE from "three";
import type { PresentTimePresetId } from "./presentMode";

/** Study-only maps. Both use the same deterministic branching pattern so that
 * changing time never re-plants the opposite side of the street. */
function canopy(reflected: boolean) {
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
uniform vec3 uSun;
uniform float uDay;
uniform float uShade;
uniform float uSlope;
float grain(vec2 p) { return texture2D(uTree,p).g - .5; }
float joint(float p, float w) {
  float delta = max(fwidth(p), .0001);
  return 1. - smoothstep(max(w-delta,0.), w+delta, abs(fract(p+.5)-.5));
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
      outgoingLight *= vec3(.95,.91,.89)*(.98-contact+.09*grain(vStreet.xy*.17));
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

export function studySurfaces(garden: boolean, slope: number) {
  const street = {
    uStreetSettings: { value: new THREE.Vector4() },
    uBitumen: { value: null as THREE.DataTexture | null },
    uDivider: { value: -1 },
  };
  const uniforms = {
    uTree: { value: canopy(false) }, uGrove: { value: canopy(true) },
    uSun: { value: new THREE.Vector3() }, uDay: { value: 1 },
    uShade: { value: 0 }, uSlope: { value: slope },
  };
  return {
    attach(material: THREE.MeshStandardMaterial, key: string) {
      const receiver = ["asphalt","lawn","concrete-path","concrete-kerb"].includes(key);
      const code = receiver ? streetShader(key,surface(key)) : surface(key);
      if (key==="asphalt") street.uBitumen.value ??= bitumenMap();
      if (!code) return;
      material.customProgramCacheKey = () => "facade-" + key;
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
    },
  };
}
