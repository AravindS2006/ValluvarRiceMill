/**
 * Field to plate — a procedural, physically lit 3D diorama.
 * Stages: 0 planting · 1 growing · 2 ripening · 3 harvest · 4 milling · 5 plate.
 * Everything is generated in code (no model downloads); detail scales down on
 * small screens and the loop only runs while the canvas is visible.
 */
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

interface StagePose { pos: [number, number, number]; look: [number, number, number]; growth: number; ripe: number; cut: number; water: number; golden: number; meal: number }
const POSES: StagePose[] = [
  { pos: [0, 3.4, 3.5], look: [0, .1, -11], growth: 0, ripe: 0, cut: 0, water: 1, golden: 0, meal: 0 },
  { pos: [2.4, 1.9, 2.6], look: [-1.2, .8, -7], growth: 1, ripe: 0, cut: 0, water: .75, golden: .15, meal: 0 },
  { pos: [-.7, 1.45, 2.7], look: [.4, .95, -2.6], growth: 1, ripe: 1, cut: 0, water: .1, golden: .85, meal: 0 },
  { pos: [.4, 3.6, 3.3], look: [0, 0, -7], growth: 1, ripe: 1, cut: 1, water: 0, golden: 1, meal: 0 },
  { pos: [-2.1, 1.62, 6.15], look: [-2.1, .44, 4.45], growth: 1, ripe: 1, cut: 1, water: 0, golden: .7, meal: 1 },
  { pos: [.55, 1.18, 5.55], look: [.35, .48, 4.4], growth: 1, ripe: 1, cut: 1, water: 0, golden: .55, meal: 2 },
];

const rnd = (() => { let s = 1234567; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; })();
const lerp = THREE.MathUtils.lerp;

function canvasTexture(size: number, draw: (ctx: CanvasRenderingContext2D, size: number) => void, repeat = 1) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!; draw(ctx, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(repeat, repeat);
  texture.anisotropy = 4;
  return texture;
}

/** A tuft (one transplanted hill) of curved, tapering rice blades. Height ≈ 1. */
function tuftGeometry(blades: number, segments: number) {
  const parts: THREE.BufferGeometry[] = [];
  for (let b = 0; b < blades; b++) {
    const theta = (b / blades) * Math.PI * 2 + rnd() * .6;
    const lean = .12 + rnd() * .38; const length = .62 + rnd() * .42; const width = .011 + rnd() * .008;
    const positions: number[] = []; const uvs: number[] = []; const index: number[] = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const out = lean * t * t * length; const y = length * (t - lean * .35 * t * t);
      const w = width * (1 - t * .92);
      const cx = Math.cos(theta) * out; const cz = Math.sin(theta) * out;
      const px = -Math.sin(theta) * w; const pz = Math.cos(theta) * w;
      positions.push(cx - px, y, cz - pz, cx + px, y, cz + pz); uvs.push(0, t, 1, t);
      if (i < segments) { const n = i * 2; index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(index); g.computeVertexNormals();
    parts.push(g);
  }
  return mergeGeometries(parts)!;
}

/** A nodding panicle: an arched rachis carrying small grains. Base at origin. */
function panicleGeometry(grains: number) {
  const parts: THREE.BufferGeometry[] = [];
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(.04, .12, 0), new THREE.Vector3(.12, .17, 0), new THREE.Vector3(.2, .1, 0), new THREE.Vector3(.24, -.02, 0)]);
  parts.push(new THREE.TubeGeometry(curve, 10, .0035, 3, false));
  const seed = new THREE.SphereGeometry(1, 5, 4);
  for (let i = 0; i < grains; i++) {
    const t = .18 + (i / grains) * .82; const p = curve.getPointAt(t);
    const side = i % 2 ? 1 : -1;
    const g = seed.clone(); g.scale(.0085, .02, .0085);
    g.rotateZ(-.6 - t * .9 + side * .2); g.rotateX(side * .5);
    g.translate(p.x + (rnd() - .5) * .02, p.y - .015, side * (.012 + rnd() * .02));
    parts.push(g);
  }
  return mergeGeometries(parts.map(p => p.toNonIndexed()))!;
}

export function mountField(widget: HTMLElement) {
  const canvas = widget.querySelector<HTMLCanvasElement>('canvas')!;
  const viewport = widget.querySelector<HTMLElement>('[data-field-viewport]')!;
  const small = matchMedia('(max-width: 760px)').matches || (navigator.hardwareConcurrency || 8) <= 4;
  let renderer: THREE.WebGLRenderer;
  try {
    const context = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!context) return false;
    renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true });
  } catch { return false; }
  let pixelRatio = Math.min(devicePixelRatio, small ? 1.5 : 1.75);
  renderer.setPixelRatio(pixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .82;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, .05, 3000);
  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(item: T) => { disposables.push(item); return item; };

  // ——— Sky, sun and image-based lighting ———
  const sky = new Sky(); sky.scale.setScalar(1500); scene.add(sky);
  const skyU = sky.material.uniforms;
  skyU.turbidity.value = 4.5; skyU.rayleigh.value = 2; skyU.mieCoefficient.value = .004; skyU.mieDirectionalG.value = .85;
  const sunDir = new THREE.Vector3();
  const setSun = (elevation: number, azimuth: number) => { sunDir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - elevation), THREE.MathUtils.degToRad(azimuth)); skyU.sunPosition.value.copy(sunDir); };
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envFor = (elevation: number) => { setSun(elevation, 200); const skyScene = new THREE.Scene(); const clone = new Sky(); clone.scale.setScalar(1500); Object.assign(clone.material.uniforms.sunPosition.value, sunDir); for (const key of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) clone.material.uniforms[key].value = skyU[key].value; skyScene.add(clone); const target = pmrem.fromScene(skyScene, .02); clone.material.dispose(); clone.geometry.dispose(); return track(target).texture; };
  const envDay = envFor(38); const envGold = envFor(9);
  scene.environment = envDay;

  const sun = new THREE.DirectionalLight(0xfff1d6, 3.2);
  sun.castShadow = true; sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -3.6, right: 3.6, top: 2.6, bottom: -2.6, near: 1, far: 60 });
  sun.shadow.bias = -.0004; sun.shadow.normalBias = .02;
  sun.target.position.set(-.8, .4, 4.5); scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xdfe8ff, 0x4a3a22, .35); scene.add(hemi);
  scene.fog = new THREE.Fog(0xcdd6cf, 26, 230);

  // ——— Shared wind uniforms ———
  const U = { uTime: { value: 0 }, uGrowth: { value: 0 }, uRipe: { value: 0 }, uCut: { value: 0 }, uWind: { value: 1 } };
  const windPrelude = `attribute float aRand;\nattribute float aRot;\nuniform float uTime;\nuniform float uGrowth;\nuniform float uRipe;\nuniform float uCut;\nuniform float uWind;\nvarying float vH;\nvarying float vRand;\n
  vec2 windAt(vec3 base, float h) {
    float phase = uTime * 1.35 + base.x * .23 + base.z * .41 + aRand * 6.2831;
    float gust = sin(uTime * .42 + base.x * .06 + base.z * .09) * .5 + .5;
    float sway = (sin(phase) * .6 + sin(phase * 2.31) * .22) * (.3 + gust * .7) * uWind;
    return vec2(sway * .17, sway * .07 + gust * .05 * uWind) * h * h;
  }
  vec3 spinY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z); }\n`;
  const grow = `float grow = mix(.2, 1., uGrowth) * mix(.86, 1.12, aRand) * mix(1., .16, uCut);`;
  function windMaterial(kind: 'tuft' | 'panicle') {
    const material = track(new THREE.MeshStandardMaterial({ roughness: .58, side: THREE.DoubleSide, envMapIntensity: .8 }));
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, U);
      shader.vertexShader = windPrelude + shader.vertexShader.replace('#include <begin_vertex>', kind === 'tuft' ? `
        vec3 transformed = position; ${grow}
        vH = clamp(position.y, 0., 1.); vRand = aRand;
        transformed.y *= grow; transformed.xz *= mix(.7, 1., uGrowth) * mix(1., .3, uCut);
        transformed = spinY(transformed, aRot);
        vec3 base = (instanceMatrix * vec4(0., 0., 0., 1.)).xyz;
        vec2 w = windAt(base, clamp(position.y, 0., 1.)) * (1. - uCut * .9);
        transformed.x += w.x; transformed.z += w.y;` : `
        vec3 transformed = position; ${grow}
        vH = 1.; vRand = aRand;
        float show = smoothstep(.12, .55, uRipe) * (1. - smoothstep(.0, .3, uCut));
        transformed *= show * mix(1.15, 1.5, aRand);
        transformed = spinY(transformed, aRot + 1.3);
        transformed.y += .9 * grow;
        vec3 base = (instanceMatrix * vec4(0., 0., 0., 1.)).xyz;
        vec2 w = windAt(base, 1.) * 1.15; transformed.x += w.x; transformed.z += w.y;`);
      shader.fragmentShader = 'uniform float uRipe;\nuniform float uCut;\nvarying float vH;\nvarying float vRand;\n' + shader.fragmentShader.replace('#include <color_fragment>', kind === 'tuft' ? `
        #include <color_fragment>
        vec3 green = mix(vec3(.022, .06, .01), vec3(.13, .27, .03), vH);
        green *= mix(.8, 1.2, vRand);
        vec3 gold = mix(vec3(.09, .1, .02), vec3(.52, .34, .06), smoothstep(.1, .9, vH)) * mix(.8, 1.15, vRand);
        vec3 straw = vec3(.42, .3, .1) * mix(.8, 1.1, vRand);
        float r = clamp(uRipe * (.7 + vRand * .5) * smoothstep(.0, .55, vH + .15), 0., 1.);
        gold = mix(gold, straw, uCut);
        diffuseColor.rgb = mix(green, gold, r) * mix(.38, 1., smoothstep(0., .45, vH));` : `
        #include <color_fragment>
        vec3 g = mix(vec3(.12, .22, .03), vec3(.7, .46, .09) * mix(.85, 1.12, vRand), smoothstep(.25, .95, uRipe));
        diffuseColor.rgb = g;`);
    };
    return material;
  }

  // ——— The paddy field ———
  const field = new THREE.Group(); scene.add(field);
  const spacing = small ? .46 : .31; const halfWidth = small ? 9 : 12; const depth = small ? 24 : 30;
  const hills: { x: number; z: number; s: number }[] = [];
  for (let z = 1.3; z > -depth; z -= spacing) {
    if (Math.abs(z + 13) < .5) continue; // a middle bund
    for (let x = -halfWidth; x <= halfWidth; x += spacing * .82) hills.push({ x: x + (rnd() - .5) * .07, z: z + (rnd() - .5) * .07, s: .9 + rnd() * .2 });
  }
  const tuftGeo = track(tuftGeometry(small ? 8 : 11, small ? 5 : 7));
  const panGeo = track(panicleGeometry(small ? 14 : 22));
  const tufts = new THREE.InstancedMesh(tuftGeo, windMaterial('tuft'), hills.length);
  const panicles = new THREE.InstancedMesh(panGeo, windMaterial('panicle'), hills.length * 2);
  const aRand = new Float32Array(hills.length); const aRot = new Float32Array(hills.length);
  const pRand = new Float32Array(hills.length * 2); const pRot = new Float32Array(hills.length * 2);
  const m = new THREE.Matrix4();
  hills.forEach((hill, i) => {
    m.makeScale(hill.s, hill.s, hill.s).setPosition(hill.x, 0, hill.z); tufts.setMatrixAt(i, m);
    aRand[i] = rnd(); aRot[i] = rnd() * Math.PI * 2;
    for (let k = 0; k < 2; k++) { const j = i * 2 + k; m.makeScale(hill.s, hill.s, hill.s).setPosition(hill.x + (k - .5) * .05, 0, hill.z + (rnd() - .5) * .05); panicles.setMatrixAt(j, m); pRand[j] = rnd(); pRot[j] = rnd() * Math.PI * 2; }
  });
  tuftGeo.setAttribute('aRand', new THREE.InstancedBufferAttribute(aRand, 1)); tuftGeo.setAttribute('aRot', new THREE.InstancedBufferAttribute(aRot, 1));
  panGeo.setAttribute('aRand', new THREE.InstancedBufferAttribute(pRand, 1)); panGeo.setAttribute('aRot', new THREE.InstancedBufferAttribute(pRot, 1));
  tufts.frustumCulled = panicles.frustumCulled = false;
  field.add(tufts, panicles);

  // Mud, water and earthen bunds.
  const mudMap = track(canvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#4a3a26'; ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 2600; i++) { const v = 40 + rnd() * 50; ctx.fillStyle = `rgba(${v + 30},${v + 14},${v - 6},${.12 + rnd() * .2})`; ctx.beginPath(); ctx.arc(rnd() * s, rnd() * s, rnd() * 3 + .5, 0, Math.PI * 2); ctx.fill(); }
  }, 40));
  const ground = new THREE.Mesh(track(new THREE.PlaneGeometry(400, 400)), track(new THREE.MeshStandardMaterial({ map: mudMap, roughness: .95, color: 0xb59c7a })));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const waterNormal = (() => {
    const size = 256; const data = new Uint8Array(size * size * 4);
    const h = (x: number, y: number) => Math.sin(x * .1) * .5 + Math.sin(y * .147 + x * .05) * .5 + Math.sin((x + y) * .24) * .25 + Math.sin((x * .7 - y) * .13) * .3;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const dx = h(x + 1, y) - h(x - 1, y); const dy = h(x, y + 1) - h(x, y - 1); const n = new THREE.Vector3(-dx, -dy, 2).normalize(); const o = (y * size + x) * 4; data[o] = (n.x * .5 + .5) * 255; data[o + 1] = (n.y * .5 + .5) * 255; data[o + 2] = (n.z * .5 + .5) * 255; data[o + 3] = 255; }
    const texture = new THREE.DataTexture(data, size, size); texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(30, 30); texture.needsUpdate = true; return track(texture);
  })();
  const waterMat = track(new THREE.MeshStandardMaterial({ color: 0x223026, roughness: .06, metalness: 0, transparent: true, opacity: .9, normalMap: waterNormal, normalScale: new THREE.Vector2(.25, .25), envMapIntensity: 1.4 }));
  const water = new THREE.Mesh(track(new THREE.PlaneGeometry(halfWidth * 2 + 1, depth + 1)), waterMat);
  water.rotation.x = -Math.PI / 2; water.position.set(0, .05, -depth / 2 + 1.3); scene.add(water);
  const bundMat = track(new THREE.MeshStandardMaterial({ color: 0x5f6b33, roughness: .95 }));
  const bund = (w: number, d: number, x: number, z: number) => { const mesh = new THREE.Mesh(track(new THREE.CapsuleGeometry(.22, 1, 4, 8)), bundMat); mesh.rotation.z = Math.PI / 2; mesh.scale.set(1, (w || d) / 1.44, 1); if (d) mesh.rotation.set(Math.PI / 2, 0, 0); mesh.position.set(x, .02, z); scene.add(mesh); };
  bund(halfWidth * 2 + 1, 0, 0, 2.05); bund(halfWidth * 2 + 1, 0, 0, -13); bund(halfWidth * 2 + 1, 0, 0, -depth - .2);
  bund(0, depth + 2, -halfWidth - .5, -depth / 2 + 1); bund(0, depth + 2, halfWidth + .5, -depth / 2 + 1);

  // Neighbouring fields as a soft green carpet beyond the bunds.
  const farMat = track(new THREE.MeshStandardMaterial({ color: 0x3f5a1c, roughness: 1 }));
  const far = new THREE.Mesh(track(new THREE.PlaneGeometry(400, 160)), farMat); far.rotation.x = -Math.PI / 2; far.position.set(0, .02, -depth - 82); scene.add(far);

  // Coconut palms and distant hills (the Western Ghats beyond Dharapuram).
  const frondMap = track(canvasTexture(256, (ctx, s) => {
    ctx.clearRect(0, 0, s, s); ctx.strokeStyle = '#2f4a15'; ctx.lineCap = 'round';
    ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(4, s / 2); ctx.lineTo(s - 4, s / 2); ctx.stroke();
    for (let i = 0; i < 46; i++) { const x = 10 + i * 5.2; const len = Math.sin((i / 46) * Math.PI) * 120 + 10; ctx.lineWidth = 3.2; for (const d of [-1, 1]) { ctx.strokeStyle = i % 3 ? '#35561a' : '#466d22'; ctx.beginPath(); ctx.moveTo(x, s / 2); ctx.quadraticCurveTo(x + 12, s / 2 + d * len * .5, x + 22, s / 2 + d * len); ctx.stroke(); } }
  }));
  frondMap.wrapS = frondMap.wrapT = THREE.ClampToEdgeWrapping;
  const frondMat = track(new THREE.MeshStandardMaterial({ map: frondMap, alphaTest: .45, side: THREE.DoubleSide, roughness: .7 }));
  const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x6b5a45, roughness: .95 }));
  const frondGeo = (() => { const g = new THREE.PlaneGeometry(3.2, 1.3, 12, 1); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) + 1.6; p.setX(i, x); p.setY(i, p.getY(i) * .55); p.setZ(i, -Math.pow(x / 3.2, 2) * 1.5); } g.computeVertexNormals(); return track(g); })();
  const palms = small ? 10 : 18;
  for (let i = 0; i < palms; i++) {
    const palm = new THREE.Group(); const height = 7 + rnd() * 4; const bend = (rnd() - .5) * 1.6;
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(bend * .3, height * .5, 0), new THREE.Vector3(bend, height, 0)]);
    palm.add(new THREE.Mesh(track(new THREE.TubeGeometry(curve, 12, .16, 6, false)), trunkMat));
    for (let f = 0; f < 11; f++) { const frond = new THREE.Mesh(frondGeo, frondMat); frond.position.set(bend, height, 0); frond.rotation.set(rnd() * .3 - .15, (f / 11) * Math.PI * 2, .25 + rnd() * .55); palm.add(frond); }
    const side = i % 3 === 0 ? (rnd() < .5 ? -1 : 1) : 0;
    palm.position.set(side ? side * (halfWidth + 4 + rnd() * 6) : (rnd() - .5) * 70, 0, side ? -rnd() * 24 : -depth - 4 - rnd() * 18);
    palm.rotation.y = rnd() * Math.PI * 2; scene.add(palm);
  }
  const hillMat = track(new THREE.MeshStandardMaterial({ color: 0x4d6170, roughness: 1 }));
  for (let i = 0; i < 7; i++) { const hill = new THREE.Mesh(track(new THREE.IcosahedronGeometry(1, 2)), hillMat); hill.scale.set(70 + rnd() * 70, 18 + rnd() * 26, 30); hill.position.set(-240 + i * 80 + rnd() * 20, -6, -330 - rnd() * 80); scene.add(hill); }

  // Harvest: tied sheaves standing in the cut field.
  const strawMap = track(canvasTexture(128, (ctx, s) => { ctx.fillStyle = '#c99d4a'; ctx.fillRect(0, 0, s, s); for (let i = 0; i < 140; i++) { ctx.strokeStyle = rnd() < .5 ? '#e5c27a' : '#9c7230'; ctx.lineWidth = 1 + rnd(); const x = rnd() * s; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + (rnd() - .5) * 6, s); ctx.stroke(); } }));
  const strawMat = track(new THREE.MeshStandardMaterial({ map: strawMap, roughness: .85 }));
  const sheafGeo = (() => { const body = new THREE.CylinderGeometry(.16, .22, .7, 12, 1, true); body.translate(0, .35, 0); const top = new THREE.ConeGeometry(.3, .4, 12, 1, true); top.rotateX(Math.PI); top.translate(0, .86, 0); const tie = new THREE.TorusGeometry(.15, .025, 6, 16); tie.rotateX(Math.PI / 2); tie.translate(0, .55, 0); return track(mergeGeometries([body.toNonIndexed(), top.toNonIndexed(), tie.toNonIndexed()])!); })();
  const sheafCount = small ? 26 : 46;
  const sheaves = new THREE.InstancedMesh(sheafGeo, strawMat, sheafCount);
  for (let i = 0; i < sheafCount; i++) { const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((rnd() - .5) * .25, rnd() * 6, (rnd() - .5) * .25)); m.compose(new THREE.Vector3((rnd() - .5) * halfWidth * 1.8, 0, -1 - rnd() * (depth - 4)), q, new THREE.Vector3(1, .9 + rnd() * .3, 1)); sheaves.setMatrixAt(i, m); }
  scene.add(sheaves);

  // ——— The meal: a wooden thinnai with a muram (winnowing tray) and a banana leaf ———
  const meal = new THREE.Group(); scene.add(meal);
  const woodMap = track(canvasTexture(512, (ctx, s) => { const g = ctx.createLinearGradient(0, 0, 0, s); g.addColorStop(0, '#6b4123'); g.addColorStop(1, '#53311a'); ctx.fillStyle = g; ctx.fillRect(0, 0, s, s); for (let i = 0; i < 220; i++) { ctx.strokeStyle = `rgba(${30 + rnd() * 40},${16 + rnd() * 20},8,${.15 + rnd() * .3})`; ctx.lineWidth = .6 + rnd() * 1.6; const y = rnd() * s; ctx.beginPath(); ctx.moveTo(0, y); for (let x = 0; x <= s; x += 32) ctx.lineTo(x, y + Math.sin(x * .02 + i) * 3); ctx.stroke(); } for (let p = 1; p < 4; p++) { ctx.fillStyle = '#2b170a'; ctx.fillRect(0, p * s / 4 - 1, s, 2); } }, 1));
  const table = new THREE.Mesh(track(new THREE.BoxGeometry(5.4, .38, 2)), track(new THREE.MeshStandardMaterial({ map: woodMap, roughness: .62 })));
  table.position.set(-.8, .19, 4.5); table.receiveShadow = table.castShadow = true; meal.add(table);
  const top = .38;

  const muram = new THREE.Group(); muram.position.set(-2.05, top + .005, 4.45); muram.rotation.y = .25; meal.add(muram);
  const weaveMap = track(canvasTexture(256, (ctx, s) => { ctx.fillStyle = '#b08a4f'; ctx.fillRect(0, 0, s, s); const n = 16; const c = s / n; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const over = (x + y) % 2 === 0; const g = over ? ctx.createLinearGradient(x * c, 0, x * c + c, 0) : ctx.createLinearGradient(0, y * c, 0, y * c + c); g.addColorStop(0, '#8a6430'); g.addColorStop(.5, over ? '#d8b878' : '#c9a463'); g.addColorStop(1, '#7c5a2a'); ctx.fillStyle = g; ctx.fillRect(x * c + 1, y * c + 1, c - 2, c - 2); } }, 3));
  const trayGeo = (() => { const g = new THREE.PlaneGeometry(1.05, .9, 28, 24); g.rotateX(-Math.PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / .525; const v = (p.getZ(i) / .45) * -.5 + .5; p.setY(i, .16 * v * v + .1 * Math.pow(Math.abs(u), 4) * (.4 + v)); p.setX(i, p.getX(i) * (1 - .18 * v)); } g.computeVertexNormals(); return track(g); })();
  const trayMat = track(new THREE.MeshStandardMaterial({ map: weaveMap, roughness: .8, side: THREE.DoubleSide }));
  const tray = new THREE.Mesh(trayGeo, trayMat); tray.castShadow = tray.receiveShadow = true; muram.add(tray);
  const rimPoints: THREE.Vector3[] = [];
  for (let i = 0; i <= 40; i++) { const t = i / 40; let x: number; let z: number; if (t < .3) { const a = t / .3; x = -.525; z = .45 - a * .9; } else if (t < .7) { const a = (t - .3) / .4; x = -.525 + a * 1.05; z = -.45; } else { const a = (t - .7) / .3; x = .525; z = -.45 + a * .9; } const v = (z / .45) * -.5 + .5; x *= 1 - .18 * v; rimPoints.push(new THREE.Vector3(x, .16 * v * v + .1 * (.4 + v) + .004, z)); }
  const rim = new THREE.Mesh(track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rimPoints), 80, .018, 8, false)), track(new THREE.MeshStandardMaterial({ color: 0x7a5426, roughness: .7 }))); rim.castShadow = true; muram.add(rim);
  const trayHeight = (x: number, z: number) => { const v = (z / .45) * -.5 + .5; const u = x / (.525 * (1 - .18 * v)); return .16 * v * v + .1 * Math.pow(Math.abs(u), 4) * (.4 + v); };
  const grainGeo = track(new THREE.SphereGeometry(1, 9, 6)); grainGeo.scale(.009, .009, .024);
  const millMat = track(new THREE.MeshPhysicalMaterial({ color: 0xd7a647, roughness: .5, sheen: .4, clearcoat: .15 }));
  const millCount = small ? 520 : 900;
  const millGrains = new THREE.InstancedMesh(grainGeo, millMat, millCount); millGrains.castShadow = true; muram.add(millGrains);
  const millBase = Array.from({ length: millCount }, (_, i) => {
    const r = Math.sqrt(rnd()) * .27; const a = rnd() * Math.PI * 2; const x = Math.cos(a) * r * 1.3; const z = Math.sin(a) * r * .9 + .06;
    const pileH = .07 * Math.pow(1 - r / .27, 1.4); return { x, z, y: trayHeight(x, z) + .008 + pileH * Math.sqrt(rnd()), rx: rnd() * 6, ry: rnd() * 6, hop: i % 9 === 0, phase: rnd() * 6 };
  });
  const tint = new THREE.Color(); millBase.forEach((_, i) => { tint.setScalar(.85 + rnd() * .3); millGrains.setColorAt(i, tint); });

  // Banana leaf (half leaf with midrib along the far edge), rice, sambar, papad.
  const leafMap = track(canvasTexture(512, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    const g = ctx.createLinearGradient(0, 0, 0, s); g.addColorStop(0, '#6f9a2c'); g.addColorStop(.12, '#3f7a1d'); g.addColorStop(1, '#2d6416'); ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(0, 40); ctx.lineTo(s * .84, 40); ctx.quadraticCurveTo(s, 60, s - 6, s * .55); ctx.quadraticCurveTo(s * .9, s - 30, s * .6, s - 40); ctx.lineTo(0, s - 44); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a3c25a'; ctx.fillRect(0, 34, s * .86, 14);
    for (let x = -40; x < s; x += 7) { ctx.strokeStyle = `rgba(170,210,110,${.12 + rnd() * .12})`; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x, 48); ctx.lineTo(x + 70, s); ctx.stroke(); }
  }));
  leafMap.wrapS = leafMap.wrapT = THREE.ClampToEdgeWrapping;
  const leafGeo = (() => { const g = new THREE.PlaneGeometry(1.5, .78, 30, 12); g.rotateX(-Math.PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); const z = p.getZ(i); p.setY(i, .02 * Math.pow(z / .39, 2) + .012 * Math.sin(x * 6)); } g.computeVertexNormals(); return track(g); })();
  const leaf = new THREE.Mesh(leafGeo, track(new THREE.MeshStandardMaterial({ map: leafMap, alphaTest: .5, roughness: .32, side: THREE.DoubleSide })));
  leaf.position.set(.45, top + .006, 4.42); leaf.rotation.y = -.05; leaf.receiveShadow = true; meal.add(leaf);
  const plate = new THREE.Group(); plate.position.set(.35, top + .03, 4.45); meal.add(plate);
  const riceMat = track(new THREE.MeshPhysicalMaterial({ color: 0xfff5e4, roughness: .55, sheen: .5, sheenColor: new THREE.Color(0xfff8ee), clearcoat: .12, clearcoatRoughness: .6, envMapIntensity: .55 }));
  const cookedGeo = track(new THREE.SphereGeometry(1, 9, 6)); cookedGeo.scale(.012, .011, .032);
  const riceCount = small ? 1100 : 1900; const mound = new THREE.InstancedMesh(cookedGeo, riceMat, riceCount); mound.castShadow = mound.receiveShadow = true;
  const q = new THREE.Quaternion(); const e = new THREE.Euler();
  for (let i = 0; i < riceCount; i++) { const r = Math.pow(rnd(), .6) * .26; const a = rnd() * Math.PI * 2; const h = .15 * Math.pow(Math.max(0, 1 - (r / .25) ** 2), .75); q.setFromEuler(e.set(rnd() * 6, rnd() * 6, rnd() * 6)); m.compose(new THREE.Vector3(Math.cos(a) * r * 1.15, h - rnd() * .03, Math.sin(a) * r), q, new THREE.Vector3(1, 1, 1)); mound.setMatrixAt(i, m); tint.setScalar(.94 + rnd() * .08); mound.setColorAt(i, tint); }
  plate.add(mound);
  const core = new THREE.Mesh(track(new THREE.SphereGeometry(.25, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2)), riceMat); core.scale.set(1.12, .52, .98); core.position.y = -.012; core.receiveShadow = true; plate.add(core);
  const steel = track(new THREE.MeshStandardMaterial({ color: 0xe6e6e6, metalness: 1, roughness: .16 }));
  const cupGeo = track(new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(.05, 0), new THREE.Vector2(.075, .012), new THREE.Vector2(.08, .055), new THREE.Vector2(.085, .058), new THREE.Vector2(.074, .058), new THREE.Vector2(.069, .016), new THREE.Vector2(0, .012)], 32));
  const cup = (x: number, z: number, color: number) => { const c = new THREE.Mesh(cupGeo, steel); c.castShadow = true; c.position.set(x, top + .012, z); meal.add(c); const liquid = new THREE.Mesh(track(new THREE.CircleGeometry(.07, 24)), track(new THREE.MeshStandardMaterial({ color, roughness: .25 }))); liquid.rotation.x = -Math.PI / 2; liquid.position.set(x, top + .058, z); meal.add(liquid); };
  cup(.82, 4.3, 0x9b3f0c); cup(.98, 4.52, 0xc7951c);
  const papad = new THREE.Mesh(track(new THREE.CylinderGeometry(.13, .13, .006, 28)), track(new THREE.MeshStandardMaterial({ color: 0xe8cf8e, roughness: .9 }))); papad.position.set(-.05, top + .03, 4.32); papad.rotation.set(.25, 0, .1); papad.castShadow = true; meal.add(papad);
  const pickle = new THREE.Mesh(track(new THREE.SphereGeometry(.035, 12, 8)), track(new THREE.MeshStandardMaterial({ color: 0x8c1c0c, roughness: .3 }))); pickle.scale.y = .5; pickle.position.set(.08, top + .025, 4.62); meal.add(pickle);
  const steamMap = track(canvasTexture(64, (ctx, s) => { const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, s, s); }));
  const steamMat = track(new THREE.SpriteMaterial({ map: steamMap, transparent: true, depthWrite: false, opacity: .25 }));
  const steam = Array.from({ length: small ? 8 : 14 }, (_, i) => { const sprite = new THREE.Sprite(steamMat.clone()); disposables.push(sprite.material); sprite.userData.phase = i / 14; sprite.userData.x = (rnd() - .5) * .25; plate.add(sprite); return sprite; });

  // ——— State and animation ———
  let stage = Number(widget.dataset.stage || 0);
  const live = { ...POSES[stage], pos: new THREE.Vector3(...POSES[stage].pos), look: new THREE.Vector3(...POSES[stage].look) };
  let motion = widget.dataset.motion !== 'false';
  let visible = false; let frame = 0; let last = performance.now(); let time = 0; let pointerX = 0; let pointerY = 0; let mealShow = POSES[stage].meal === 2 ? 1 : 0; let slowFrames = 0;
  const lookTarget = new THREE.Vector3(); const camOffset = new THREE.Vector3();
  const fogDay = new THREE.Color(0xcdd6cf); const fogGold = new THREE.Color(0xd8cdb4); const sunDay = new THREE.Color(0xfff3dc); const sunGold = new THREE.Color(0xffb46b);

  function size() { const w = viewport.clientWidth; const h = viewport.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w / h < .9 ? 55 : 42;
    // Leave room for the text panel: shift the subject towards the right on wide screens.
    if (w / h > 1.25) camera.setViewOffset(w, h, -w * .17, 0, w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix(); request(); }
  function request() { if (!frame && visible && !document.hidden) frame = requestAnimationFrame(render); }
  function render(now: number) {
    frame = 0; if (!visible || document.hidden) return;
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (dt > .045) { if (++slowFrames > 45 && pixelRatio > 1) { pixelRatio = Math.max(1, pixelRatio - .25); renderer.setPixelRatio(pixelRatio); size(); slowFrames = 0; } } else slowFrames = Math.max(0, slowFrames - 1);
    if (motion) time += dt;
    const target = POSES[stage]; const k = 1 - Math.pow(.0015, dt); const kc = 1 - Math.pow(.012, dt);
    for (const key of ['growth', 'ripe', 'cut', 'water', 'golden'] as const) live[key] = lerp(live[key], target[key], k);
    live.pos.lerp(camOffset.set(...target.pos), kc); live.look.lerp(lookTarget.set(...target.look), kc);
    mealShow = lerp(mealShow, target.meal === 2 ? 1 : 0, 1 - Math.pow(.02, dt));
    U.uTime.value = time; U.uGrowth.value = live.growth; U.uRipe.value = live.ripe; U.uCut.value = live.cut; U.uWind.value = motion ? 1 : 0;
    waterMat.opacity = .9 * live.water; water.visible = live.water > .02; waterNormal.offset.set(time * .01, time * .006);
    sheaves.scale.y = Math.max(.001, live.cut); sheaves.visible = live.cut > .02;
    // Sun: morning for planting/growing, golden hour for ripening onwards.
    setSun(lerp(38, 9, live.golden), 200 + live.golden * 15); sun.position.copy(sunDir).multiplyScalar(30).add(sun.target.position);
    sun.color.copy(sunDay).lerp(sunGold, live.golden); sun.intensity = lerp(3.2, 2.6, live.golden);
    (scene.fog as THREE.Fog).color.copy(fogDay).lerp(fogGold, live.golden); renderer.toneMappingExposure = lerp(.82, .9, live.golden);
    scene.environment = live.golden > .5 ? envGold : envDay;
    // The rice is served as the camera arrives at the leaf.
    plate.scale.setScalar(Math.max(.001, mealShow));
    // Milling: paddy (gold) → brown rice → white rice, with a few grains tossed.
    const cycle = (time * .16) % 3; const mill = cycle < 1 ? 0 : cycle < 2 ? 1 : 2; const blend = Math.min(1, (cycle % 1) * 4);
    const colors = [0xd09a3c, 0x9a6a3a, 0xf3eee0]; tint.set(colors[(mill + 2) % 3]).lerp(new THREE.Color(colors[mill]), blend); millMat.color.copy(tint);
    millBase.forEach((g, i) => { let y = g.y; if (g.hop && motion) { const p = (time * 1.4 + g.phase) % 3; if (p < 1) y += Math.sin(p * Math.PI) * .22; } q.setFromEuler(e.set(g.rx + (g.hop ? time * 3 : 0), g.ry, 0)); m.compose(camOffset.set(g.x, y, g.z), q, new THREE.Vector3(1, 1, 1)); millGrains.setMatrixAt(i, m); });
    millGrains.instanceMatrix.needsUpdate = true;
    steam.forEach(sprite => { const p = (time * .18 + sprite.userData.phase) % 1; sprite.position.set(sprite.userData.x + Math.sin(p * 6 + sprite.userData.phase * 9) * .04, .12 + p * .6, 0); sprite.scale.setScalar(.12 + p * .35); (sprite.material as THREE.SpriteMaterial).opacity = Math.sin(p * Math.PI) * .22 * (stage === 5 ? 1 : 0); });
    // Gentle parallax from the pointer.
    camera.position.copy(live.pos).add(camOffset.set(pointerX * .35, -pointerY * .18, 0));
    camera.lookAt(live.look);
    renderer.render(scene, camera);
    const settling = live.pos.distanceToSquared(lookTarget.set(...target.pos)) > 1e-5 || Math.abs(live.growth - target.growth) > 1e-3 || Math.abs(live.cut - target.cut) > 1e-3 || Math.abs(live.golden - target.golden) > 1e-3 || Math.abs(mealShow - (target.meal === 2 ? 1 : 0)) > 1e-3;
    if (motion || settling) request();
  }
  const setStage = (next: number) => { stage = Math.max(0, Math.min(POSES.length - 1, next)); request(); };
  widget.addEventListener('field-stage', () => setStage(Number(widget.dataset.stage || 0)));
  widget.addEventListener('field-motion', () => { motion = widget.dataset.motion !== 'false'; last = performance.now(); request(); });
  viewport.addEventListener('pointermove', event => { const r = viewport.getBoundingClientRect(); pointerX = (event.clientX - r.left) / r.width - .5; pointerY = (event.clientY - r.top) / r.height - .5; request(); });
  viewport.addEventListener('pointerleave', () => { pointerX = pointerY = 0; request(); });
  const resize = new ResizeObserver(size); resize.observe(viewport);
  const observer = new IntersectionObserver(entries => { visible = entries[0].isIntersecting; if (visible) { last = performance.now(); request(); } else { cancelAnimationFrame(frame); frame = 0; } }, { threshold: .02 }); observer.observe(viewport);
  const onVisibility = () => { if (document.hidden) { cancelAnimationFrame(frame); frame = 0; } else { last = performance.now(); request(); } };
  document.addEventListener('visibilitychange', onVisibility);
  canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); widget.classList.remove('is-ready'); visible = false; cancelAnimationFrame(frame); frame = 0; });
  addEventListener('pagehide', () => { observer.disconnect(); resize.disconnect(); cancelAnimationFrame(frame); document.removeEventListener('visibilitychange', onVisibility); disposables.forEach(d => d.dispose()); pmrem.dispose(); sky.material.dispose(); sky.geometry.dispose(); renderer.dispose(); }, { once: true });
  size(); visible = true; renderer.compile(scene, camera); render(performance.now()); visible = viewport.getBoundingClientRect().bottom > 0 && viewport.getBoundingClientRect().top < innerHeight;
  widget.classList.add('is-ready');
  return true;
}
