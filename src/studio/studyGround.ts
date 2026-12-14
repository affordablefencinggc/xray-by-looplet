import * as THREE from "three";

/** Session-only presentation choices. None of these change the Python mesh. */
export const STREET_DEFAULTS = { shade: 83, gaps: 44, aggregate: 68, wear: 65 };
export type StreetSettings = typeof STREET_DEFAULTS;

// A seamless 2 m patch of compacted angular chips. Distance to the second
// closest seed exposes binder between stones. G stores relief, B polish.
export function bitumenMap() {
  const size = 1024, cells = 128, step = size/cells;
  const data = new Uint8Array(size*size*4);
  let state = 602;
  const random = () => ((state = (Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
  const seeds = Float32Array.from({length:cells*cells*4},random);
  for(let y=0;y<size;y++) {
    for(let x=0;x<size;x++) {
      const px = x/step, py = y/step;
      let nearest = 8, next = 8, stone = 0;
      for(let j=Math.floor(py)-1;j<=Math.floor(py)+1;j++) {
        for(let i=Math.floor(px)-1;i<=Math.floor(px)+1;i++) {
          const k = 4*((j & (cells-1))*cells+(i & (cells-1)));
          const dx = i+.1+.8*seeds[k]! - px, dy = j+.1+.8*seeds[k+1]! - py;
          const d = dx*dx+dy*dy;
          if (d<nearest) { next=nearest; nearest=d; stone=k; }
          else if(d<next) next=d;
        }
      }
      const chip = Math.min(1,(next-nearest)*5.8)*Math.max(0,1-nearest*.75);
      const value = seeds[stone+2]!, grit=random();
      const n = (y*size+x)*4;
      data[n] = 23+grit*56+chip*(36+145*value**2);
      data[n+1] = 18+chip*(86+90*seeds[stone+3]!)+grit*56;
      data[n+2] = chip*value*255;
      data[n+3] = 255;
    }
  }
  const map = new THREE.DataTexture(data,size,size);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.magFilter=THREE.LinearFilter;
  map.generateMipmaps=true;
  map.anisotropy=8;
  map.needsUpdate=true;
  return map;
}

export const streetUniforms = `
  uniform vec4 uStreetSettings;
  uniform sampler2D uBitumen;
  uniform float uDivider;
  uniform vec3 uStreetOrigin;
  uniform float uStreetActive;
  varying vec2 vClip;
`;

// A canopy plane above the road is sampled along the same light ray for
// every receiver. This keeps the broken shade continuous over the gutter.
const canopyLight = `
  vec2 world = vStreet.xz;
  vec2 streetRel = vec2(uStreetOrigin.x, uStreetOrigin.z - 7.04);
  vec2 crown = world + uSun.xz*((7.-max(0.,vStreet.y))/max(.14,uSun.y)) - streetRel;
  vec2 p = crown + vec2(10.,-18.);
  vec2 q = mat2(.94,-.34,.34,.94)*p;
  float grainFine = grain(world*.072);
  float uneven = grain(p*.00039)*.27 + grain(q*.00125)*.22
               + grain(q*.0039)*.29 + grain(p*.009)*.22 + grain(q*.022)*.10;
  float foliage = texture2D(uTree,(crown+vec2(18.6,-5.4))/15.).r;
  // Sunlit gap at the downhill end, fuller crowns towards the street.
  float cover = .545 + .042*smoothstep(-2.,3.,p.y)
             - .27*(1.-smoothstep(1.,5.4,length(p+vec2(5.,3.))))
             + .055*sin(q.x*1.37+q.y*.84);
  float leaf = cover+uneven-.11*foliage-uStreetSettings.y;
  float edge = .061 + min(.14,fwidth(leaf)*.66);
  float shade = uShade * uStreetSettings.x * smoothstep(-edge,edge,leaf);
  float openings = 1.-shade;
  // Preserve cool skylight in shadows and the warm direct-light component.
  vec3 sunPatch = mix(vec3(.15,.19,.32),vec3(1.19,1.04,.98),openings);
`;

const lawn = `
  float mottling = grain(world*.024)+grain(world*.004);
  float thatch = grain(vec2(world.x*.042,world.y*.014));
  vec3 blade = vec3(1.47,1.25,.70) * (1.09+.64*grainFine+.38*mottling+.33*thatch);
  float frontDist = abs(vStreet.z - uStreetOrigin.y);
  outgoingLight *= blade * sunPatch * (.49+.51*smoothstep(.12,2.18,frontDist));
`;

// Polish exposed faces of aggregate before standard lighting is evaluated.
export const asphaltRoughness = `
  vec3 chips = texture2D(uBitumen,vStreet.xz*.5).rgb;
  float polished = chips.b*uStreetSettings.z * step(uDivider,.5+.5*vClip.x/vClip.y) * uStreetActive;
  roughnessFactor = max(.39,roughnessFactor-.33*polished);
`;

const asphalt = `
  // Two orientations break up repetition. Filter roughness with the same
  // footprint as the chips so the aggregate survives grazing camera angles.

  vec3 scatter = texture2D(uBitumen,mat2(.64,-.77,.77,.64)*world*.33).rgb;
  float macro = grain(world*.0016) + .52*grain(world*.007);
  float course = uStreetSettings.z;
  float grit = clamp(1. + course*(2.7*(chips.r-.40)+1.44*(scatter.g-.46)+.32*grainFine),.38,2.35);
  float z = world.y - uStreetOrigin.z;
  float seam = .024*grain(world*.012)+.08*grain(world*.003);
  float gutter = exp(-max(0.,z+seam)*7.);
  float path = z+.09*grain(world*.0009);
  float tyre = exp(-pow(abs(path-1.03)*2.8,2.))+exp(-pow(abs(path-2.72)*2.8,2.));
  float age = uStreetSettings.w;
  float wear = 1.+age*(.41*macro-.24*tyre-.70*gutter);
  float quartz = smoothstep(.18,.45,chips.b)*course;
  vec3 stone = vec3(1.68,1.30,1.08)*grit*wear + vec3(.38,.33,.28)*quartz;
  vec3 roadLight = mix(vec3(.14,.15,.18),vec3(1.28,1.11,.94),openings);
  outgoingLight *= stone * roadLight;
  outgoingLight += vec3(.015,.014,.017)*uDay*(.6+scatter.r)*(.42+.58*grit);
`;

const kerb = `
  float cut = joint((vStreet.x+1.2)/1.34,.005);
  float grime = smoothstep(uStreetOrigin.z-.31,uStreetOrigin.z-.20,vStreet.z);
  outgoingLight *= vec3(.88,.83,.81)*sunPatch*(.82+.48*grainFine-.18*grime)*(1.-.79*cut);
`;

const concretePath = `
  float cutX = joint((vStreet.x+1.2)/1.34,.005);
  float cutZ = joint(vStreet.z/1.55,.005);
  float cut = clamp(cutX + cutZ*(1.-cutX), 0., 1.);
  outgoingLight *= vec3(.93,.90,.87)*sunPatch*(.90+.34*grainFine)*(1.-.42*cut);
`;

export function streetShader(key: string, previous: string) {
  const finish = key==="asphalt" ? asphalt : key==="lawn" ? lawn : key==="concrete-path" ? concretePath : kerb;
  // Keep derivatives outside a divergent branch at the comparison divider.
  return `
    vec3 unmodifiedLight = outgoingLight;
    { ${previous} }
    vec3 previousLight = outgoingLight;
    outgoingLight = unmodifiedLight;
    { ${canopyLight} ${finish} }
    if (.5+.5*vClip.x/vClip.y < uDivider) outgoingLight = previousLight;
    if (uStreetActive < .5) outgoingLight = unmodifiedLight;
  `;
}
