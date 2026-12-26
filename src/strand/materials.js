// The light tent and the materials.
//
// The surroundings are built here, like a jeweller's photo table: large soft boxes, one long strip, black cards for
// the edges of the metal, and paper in the colour of the page. Nothing is loaded from a file.
import {
  AddEquation, BackSide, Color, CubeCamera, CustomBlending, DoubleSide, HalfFloatType, LinearMipmapLinearFilter,
  Mesh, MeshPhysicalMaterial, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, PMREMGenerator, Scene,
  ShaderMaterial, SphereGeometry, Vector3, WebGLCubeRenderTarget,
} from 'three'

/* ---------- light ---------- */

export const GROUNDS = {
  blush: { sky: [0.98, 0.8, 0.8], floor: [0.92, 0.6, 0.62], back: [1.0, 0.74, 0.76], shadow: '#8a2440' },
  wine: { sky: [0.3, 0.16, 0.18], floor: [0.12, 0.018, 0.04], back: [0.2, 0.03, 0.07], shadow: '#14010a' },
}

const softbox = (w, h, power, tint = [1, 0.985, 0.96], feather = 0.16) => new Mesh(new PlaneGeometry(w, h), new ShaderMaterial({
  side: DoubleSide, transparent: true, depthWrite: false,
  uniforms: { c: { value: new Vector3(...tint).multiplyScalar(power) }, f: { value: feather }, a: { value: w / h } },
  vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  // brighter in the middle and feathered at the edge, as fabric lit from behind
  fragmentShader: `varying vec2 u; uniform vec3 c; uniform float f, a;
    void main(){ vec2 d = min(u, 1. - u) * vec2(max(a,1.), max(1./a,1.)); float e = smoothstep(0., f, d.x) * smoothstep(0., f, d.y);
    vec2 q = u - .5; gl_FragColor = vec4(c * (1.12 - 1.1 * dot(q,q)), e); }`,
}))

export function buildTent(ground = 'blush') {
  const G = GROUNDS[ground]; const s = new Scene()
  const dome = new Mesh(new SphereGeometry(20, 48, 32), new ShaderMaterial({
    side: BackSide,
    uniforms: { sky: { value: new Vector3(...G.sky) }, flo: { value: new Vector3(...G.floor) }, bac: { value: new Vector3(...G.back) } },
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 p; uniform vec3 sky, flo, bac; void main(){ vec3 d = normalize(p);
      vec3 c = mix(flo, sky, smoothstep(-.55, .7, d.y)); c = mix(c, bac, smoothstep(.1, .8, -d.z));
      c *= mix(.42, 1., smoothstep(.75, -.2, d.z)); // the dark side of the room is behind the camera
      gl_FragColor = vec4(c, 1.); }`,
  }))
  s.add(dome)
  const put = (m, x, y, z) => { m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); return m }
  put(softbox(9, 8, 9.5), -7.5, 7.5, 7) // key: big, high on the left
  put(softbox(1.5, 13, 8, [1, 0.97, 0.95]), 10.5, 1.5, 3.2) // strip on the right: the long clean line
  put(softbox(12, 5, 5.5), 1, 12, -3) // top light, a little behind
  put(softbox(7, 3, 1.8, [1, 0.86, 0.84]), 1.5, -9, 6) // card from below
  put(softbox(4, 7, 2.4, [1, 0.88, 0.86]), -10, -1, -5) // rim from behind left
  const card = (w, h, x, y, z) => put(new Mesh(new PlaneGeometry(w, h), new ShaderMaterial({
    side: DoubleSide,
    vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: ground === 'wine' ? 'void main(){ gl_FragColor = vec4(.012,.004,.007,1.); }' : 'void main(){ gl_FragColor = vec4(.09,.022,.034,1.); }',
  })), x, y, z)
  card(4, 10, 6.4, 0, 8.6); card(3, 9, -11.5, 0, 1.5); card(9, 2.2, 0, -5.2, 10)
  return s
}

/* ---------- glass ---------- */

// Traced, not faked with a picture: the ray is bent into the bead, crosses it, is coloured by the way it has gone
// (Beer's law) and is bent out again into the tent. One bounce inside gives the glow opposite the light.
const glassVertex = `
attribute vec4 ball; attribute float flatness; attribute vec3 color;
varying vec3 vP, vN, vE, vS; varying vec4 vB; varying float vF; varying mat3 vM;
void main(){
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
    m = modelMatrix * instanceMatrix;
  #endif
  mat3 r = mat3(m); float s = max(length(r[0]), 1e-5); r = mat3(r[0]/s, r[1]/s, r[2]/s);
  vP = position; vN = normal; vB = ball; vF = flatness; vS = color; vM = r;
  vE = (cameraPosition - m[3].xyz) * r / s; // eye in the space of the bead
  gl_Position = projectionMatrix * viewMatrix * m * vec4(position, 1.);
}`
const glassFragment = `
uniform samplerCube tent; uniform vec3 sigma; uniform float clearness, glow; uniform vec3 body;
varying vec3 vP, vN, vE, vS; varying vec4 vB; varying float vF; varying mat3 vM;
vec3 sky(vec3 d, float lod){ d = vM * d; return textureLod(tent, vec3(-d.x, d.y, d.z), lod).rgb; }
vec3 shown(vec3 c){
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  return gl_FragColor.rgb;
}
float fres(float c){ float f = 1. - clamp(c, 0., 1.); return .075 + .925 * f*f*f*f*f; }
void main(){
  vec3 N = normalize(vN), V = normalize(vP - vE); if (dot(N, V) > 0.) N = reflect(N, V);
  float nv = -dot(N, V), F = fres(nv);
  vec3 T = refract(V, N, 1./1.5);
  // cross a ball (flattened by vF) that stands in for the far side
  vec3 k = vec3(1., 1., 1./vF); vec3 c = (vP - vB.xyz) * k, d = T * k; float dl = length(d); d /= dl;
  float b = dot(c, d), t = -b + sqrt(max(0., b*b - dot(c,c) + vB.w*vB.w)); t = max(t, .02);
  vec3 q = c + d * t; vec3 n2 = normalize(q * k); float way = t / dl;
  vec3 O = refract(T, -n2, 1.5); float tir = step(dot(O,O), .001);
  vec3 I = reflect(T, -n2);
  vec3 through = sky(tir > .5 ? I : O, 2.2);
  vec3 inside = sky(I, 3.2);
  vec3 a1 = exp(-sigma * way), a2 = exp(-sigma * way * 1.55);
  vec3 refr = mix(through, inside, .16 + .5 * tir) * a1 + inside * a2 * glow + body * (1. - exp(-dot(sigma, vec3(.333)) * way));
  vec3 refl = sky(reflect(V, N), .0) * F;
  float rim = smoothstep(.0, .5, nv); // thick glass goes dark just inside its edge
  refr *= mix(.55, 1., rim) * mix(vec3(1.), vS, .85);
  float alpha = mix(1., clamp(1. - clearness * smoothstep(.05, .75, nv), 0., 1.), step(.001, clearness));
  // the page shows through behind: mix as the browser does, after tone mapping, and lay the reflections on top
  vec3 inner = refr * (1. - F);
  if (clearness < .001) { gl_FragColor = vec4(shown(inner + refl), 1.); return; }
  float lamp = 1. - exp(-1.9 * max(0., dot(refl, vec3(.333)) - .03));
  gl_FragColor = vec4(mix(shown(inner) * alpha, vec3(1.), lamp), mix(alpha, 1., lamp));
}`

const GLASS = {
  cherry: { sigma: [1.15, 7.4, 4.3], clearness: 0, glow: 0.75, body: [0.045, 0.0, 0.008] },
  blush: { sigma: [0.05, 0.95, 0.7], clearness: 0.28, glow: 0.3, body: [0.95, 0.27, 0.33] },
  clear: { sigma: [0.1, 0.09, 0.08], clearness: 0.74, glow: 0.25, body: [0.3, 0.29, 0.29] },
}

/* ---------- pearl, metal, enamel ---------- */

const PEARL = {
  white: { base: '#f6e9e0', edge: '#cf9c9a', mid: '#fffaf4' },
  blush: { base: '#e6a3a9', edge: '#ab5069', mid: '#f9cfcc' },
  wine: { base: '#5c1029', edge: '#2a0316', mid: '#8d2745' },
  face: { base: '#f4ebe2', edge: '#e2bdb4', mid: '#fffaf2' },
  faceblush: { base: '#f3c2c4', edge: '#d58a95', mid: '#ffe2de' },
}
const METAL = { gold: '#ecc987', silver: '#e6e6e8' }

/** Nacre: light goes in and comes back, so the middle glows and the edge takes a deeper, slightly shifting tone. */
function pearlMaterial(id) {
  const c = PEARL[id]; const face = id.startsWith('face')
  const m = new MeshPhysicalMaterial({ color: c.base, vertexColors: true, roughness: face ? 0.34 : 0.27, metalness: 0, clearcoat: 1, clearcoatRoughness: face ? 0.1 : 0.14, ior: face ? 1.8 : 2.33, envMapIntensity: 1.38 })
  const uniforms = { uEdge: { value: new Color(c.edge) }, uMid: { value: new Color(c.mid) }, uOrient: { value: face ? 0.35 : 1 }, uGlow: { value: face ? 0.06 : 0.1 } }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uEdge, uMid; uniform float uOrient, uGlow;')
      .replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>
        { vec3 toEye = normalize(vViewPosition); float nv = dot(normal, toEye); // at the outline a normal may point away: turn it back
          if (nv < .24) { normal = normalize(normal + toEye * (.24 - nv)); clearcoatNormal = normal; }
          float f = 1. - clamp(nv, 0., 1.);
          vec3 tone = mix(uMid, diffuse, smoothstep(0., .5, f)); tone = mix(tone, uEdge, smoothstep(.4, .92, f) * .8);
          diffuseColor.rgb *= tone / max(diffuse, vec3(.02));
          // orient: a breath of pink on one side and of green on the other, wandering a little over the bead
          float side = normal.x * .7 - normal.y * .55 + .25 * sin(normal.x * 3.1 + normal.y * 4.3);
          diffuseColor.rgb *= mix(vec3(1.), mix(vec3(1.05, .9, .97), vec3(.9, 1.02, .95), smoothstep(-.55, .75, side)), uOrient * smoothstep(.12, .75, f));
          totalEmissiveRadiance += uMid * uGlow * (1. - f) * (1. - f); }`)
  }
  m.customProgramCacheKey = () => 'pearl'
  m.userData.varied = !face // each bead gets its own slight tint
  return m
}

export function createMaterials(renderer, ground = 'blush') {
  const tent = buildTent(ground)
  const pmrem = new PMREMGenerator(renderer)
  const soft = pmrem.fromScene(tent, 0, 0.1, 100)
  const cube = new WebGLCubeRenderTarget(256, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter })
  const tm = renderer.toneMapping; renderer.toneMapping = 0
  new CubeCamera(0.1, 100, cube).update(renderer, tent); renderer.toneMapping = tm
  pmrem.dispose()
  tent.traverse((o) => { o.geometry?.dispose(); o.material?.dispose() })

  const made = new Map()
  const make = (key) => {
    const [kind, tone] = key.split(':')
    if (kind === 'pearl') return pearlMaterial(tone)
    if (kind === 'metal') return new MeshPhysicalMaterial({ color: METAL[tone], vertexColors: true, metalness: 1, roughness: tone === 'gold' ? 0.2 : 0.16, side: DoubleSide, envMapIntensity: 1.05 })
    if (kind === 'enamel') return new MeshPhysicalMaterial({ color: '#8f0a30', vertexColors: true, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.06 })
    const g = GLASS[tone]
    const m = new ShaderMaterial({
      vertexShader: glassVertex, fragmentShader: glassFragment,
      uniforms: { tent: { value: cube.texture }, sigma: { value: new Vector3(...g.sigma) }, clearness: { value: g.clearness }, glow: { value: g.glow }, body: { value: new Vector3(...g.body).multiplyScalar(ground === 'wine' && tone === 'blush' ? 1.5 : 1) } },
      transparent: g.clearness > 0, depthWrite: true,
    })
    if (g.clearness) Object.assign(m, { blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor })
    return m
  }
  return {
    surroundings: soft.texture,
    get(key) { if (!made.has(key)) made.set(key, make(key)); return made.get(key) },
    dispose() { soft.dispose(); cube.dispose(); made.forEach((m) => m.dispose()) },
  }
}
