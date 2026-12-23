// Живой 3D-камень Сомы (сетка из Blender, шейдер из версии v3).
// Экземпляры: экран «Цвета привязки» (#stoneEl) и «Как работает» (#howStone).
// Состояние каждого задаёт страница через объект: bind (0 бесцветная … 2 синяя), spin (поворот),
// core (размер ядра 0…1), murk (мутность), dent (отпечатки пальцев), hard (твёрдость), press (нажатие пальцем).
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
const NOISE = `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s;}
float h21(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}`;
const VS = `attribute vec3 aDent;uniform float uTime,uWob,uDent,uPoke,uMurk,uR,uSoft;uniform vec3 uHit,uWdir,uHB;varying vec3 vN,vO,vV,vNs;varying vec2 vS;varying float vK;
void main(){vec3 n=normal;vec3 p=position+aDent*uDent;
 p+=n*sin(dot(p,uWdir)*2.2-uTime*3.)*uWob*.035;
 float d=distance(p,uHit);float k=exp(-d*d*2.2);p-=n*uPoke*k;
 vec3 nn=normalize(n+normalize(p-uHit+1e-4)*uPoke*k*1.0);vK=clamp(k*uPoke*6.,0.,1.);
 p*=1.+.012*sin(uTime*1.1)*(1.-uMurk)*uSoft;
 vO=position;vec4 mv=modelViewMatrix*vec4(p,1.);vec4 c0=modelViewMatrix*vec4(0.,0.,0.,1.);vS=(mv.xy-c0.xy)/uR;vV=-mv.xyz;vN=normalize(normalMatrix*nn);vNs=normalize(normalMatrix*normalize(position/(uHB*uHB)));gl_Position=projectionMatrix*mv;}`;
const FS = NOISE + `
uniform float uTime,uMurk,uCoreA,uGlow,uGrain,uCoreS;uniform vec3 uHB;uniform vec3 uCore;varying vec3 vN,vO,vV,vNs;varying vec2 vS;varying float vK;
void main(){vec3 V=normalize(vV);
 // свет считается по сглаженной форме: складки не дают полос
 vec3 N=normalize(mix(normalize(vN),normalize(vNs),.85*(1.-vK)));
 // матовая «заиндевевшая» оболочка
 vec3 gp=vO*70.;vec3 gn=vec3(vn(gp),vn(gp+17.1),vn(gp+41.7))-.5;N=normalize(N+gn*.12*uGrain);
 float nv=clamp(dot(N,V),0.,1.);float fr=pow(1.-nv,1.6);
 vec3 L=normalize(vec3(-.45,.78,.5));float wrap=dot(N,L)*.5+.5;
 vec3 frost=vec3(.86,.87,.92)*(.8+.26*wrap);
 frost=mix(frost,vec3(.80,.82,.90),smoothstep(.1,-.9,N.y)*.35);
 // неровное ядро, как пятно чернил в геле
 float f=fbm(vO*1.25+vec3(.3,0.,uTime*.04));
 float f2=fbm(vO*2.6+vec3(4.1,1.3,uTime*.03));
 float blob=smoothstep(.8,.15,length((vS*vec2(1.,1.3)+vec2(-.12,-.05))/max(uCoreS,.05))+(f-.5)*1.1)*smoothstep(.0,.08,uCoreS);
 float core=blob*smoothstep(.0,.45,nv+(f2-.5)*.35);
 vec3 cc=uCore*(.78+.32*f)*(.88+.18*wrap);
 // белые облачка внутри ядра
 float wisp=smoothstep(.58,.8,f2)*.55;
 vec3 col=mix(frost,cc,clamp(core*uCoreA,0.,.92));
 col=mix(col,vec3(.95,.96,.99),wisp*core);
 float m=fbm(vO*2.3+vec3(uTime*.03,0.,uTime*.02));
 float mk=clamp(uMurk*smoothstep(.25,.7,m+uMurk*.5),0.,1.);
 col=mix(col,vec3(.93,.94,.96)*(.72+.34*wrap),mk*.95);
 col+=pow(max(dot(reflect(-L,N),V),0.),6.)*.05;
 col+=(h21(gl_FragCoord.xy+fract(uTime)*57.)-.5)*.035*uGrain;
 // полупрозрачная: сквозь середину виден фон, края плотнее
 float a=clamp(mix(.55,.78,smoothstep(.2,1.,fr))+core*uCoreA*.25+mk*.4,0.,1.);
 gl_FragColor=vec4(col*a,a);}`;

// бесцветная → голубая → синяя
const CORE = [new THREE.Color(.86, .88, .93), new THREE.Color(.55, .68, .96), new THREE.Color(.36, .42, .88)];
const coreOf = b => { b = Math.max(0, Math.min(2, b)); const i = Math.min(1, Math.floor(b)), t = b - i; return CORE[i].clone().lerp(CORE[i + 1], t); };

// сетка лежит в soma-geo-v2.bin.gz: те же числа без потерь, но в 6 раз легче (дельты по осям, байты раскладкой, gzip);
// если браузер не умеет распаковывать, берётся прежний soma-geo-v2.js
const GEO = { count: 12162, icount: 72960, ps: 1.1550464630126953, ds: 0.10621076822280884 };
async function geoBin() {
  if (!('DecompressionStream' in self)) throw 0;
  const r = await fetch(new URL('./soma-geo-v2.bin.gz', import.meta.url)); if (!r.ok) throw 0;
  let ab = await r.arrayBuffer(); const h = new Uint8Array(ab, 0, 2);
  if (h[0] === 0x1f && h[1] === 0x8b) ab = await new Response(new Blob([ab]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const u = new Uint8Array(ab), n = GEO.count, m = n * 3, ic = GEO.icount; let o = 0;
  const p16 = len => { const a = new Int16Array(len); for (let i = 0; i < len; i++) a[i] = u[o + i] | (u[o + len + i] << 8); o += len * 2; return a; };
  // оси лежат подряд (все x, все y, все z) дельтами; собираем обратно в xyz
  const unsoa = (d, Out) => { const a = new Out(m); for (let k = 0; k < 3; k++) { let v = 0; for (let i = 0; i < n; i++) { v = (v + d[k * n + i]) << 16 >> 16; a[i * 3 + k] = v; } } return a; };
  const P = unsoa(p16(m), Int16Array);
  const Nd = new Int8Array(u.buffer, u.byteOffset + o, m); o += m;
  const N = new Int8Array(m); for (let k = 0; k < 3; k++) { let v = 0; for (let i = 0; i < n; i++) { v = (v + Nd[k * n + i]) << 24 >> 24; N[i * 3 + k] = v; } }
  const D = unsoa(p16(m), Int16Array);
  const Id = p16(ic), I = new Uint16Array(ic); { let v = 0; for (let i = 0; i < ic; i++) { v = (v + Id[i]) & 0xffff; I[i] = v; } }
  return { G: GEO, P, N, D, I };
}
async function geoJs() {
  const { default: G } = await import('./soma-geo-v2.js');
  const bs = atob(G.b64), u8 = new Uint8Array(bs.length);
  for (let i = 0; i < bs.length; i++) u8[i] = bs.charCodeAt(i);
  const n = G.count, b = u8.buffer; let o = 0;
  const take = (T, len) => { const a = new T(b.slice(o, o + len * T.BYTES_PER_ELEMENT)); o += len * T.BYTES_PER_ELEMENT; return a; };
  const P = take(Int16Array, n * 3), N = take(Int8Array, n * 3); o += G.pad || 0;
  const D = take(Int16Array, n * 3), I = take(Uint16Array, G.icount);
  return { G, P, N, D, I };
}
let geoP = null;
const loadGeo = () => geoP || (geoP = geoBin().catch(geoJs).then(({ G, P, N, D, I }) => {
  const f = (a, s) => Float32Array.from(a, v => v / s);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(f(P, 32767 / G.ps), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(f(N, 127), 3));
  g.setAttribute('aDent', new THREE.BufferAttribute(f(D, 32767 / G.ds), 3));
  g.setIndex(new THREE.BufferAttribute(I, 1));
  g.computeBoundingBox();
  const bb = g.boundingBox, c = new THREE.Vector3(); bb.getCenter(c); g.translate(-c.x, -c.y, -c.z);
  g.computeBoundingSphere();
  return { g, w: bb.max.x - bb.min.x, hb: new THREE.Vector3((bb.max.x - bb.min.x) / 2, (bb.max.y - bb.min.y) / 2, (bb.max.z - bb.min.z) / 2) };
}));

// указатель общий
const ptr = { x: -1e4, y: -1e4, v: 0, down: false };
addEventListener('pointermove', e => { ptr.v += Math.hypot(e.clientX - ptr.x, e.clientY - ptr.y); ptr.x = e.clientX; ptr.y = e.clientY; }, { passive: true });
addEventListener('pointerdown', () => ptr.down = true);
addEventListener('pointerup', () => ptr.down = false);

const QS = new URLSearchParams(location.search), RX = +(QS.get('rx') || 1.2), RZ = +(QS.get('rz') || .6), RY = +(QS.get('ry') || 0);

function make(box, host, section, S) {
  if (!box || box.dataset.gl) return; box.dataset.gl = 1;
  const cv = document.createElement('canvas');
  cv.className = 'gl3d'; cv.setAttribute('aria-hidden', 'true');
  let R = null;
  try { R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, premultipliedAlpha: true }); } catch (e) { return; }
  R.outputColorSpace = THREE.LinearSRGBColorSpace;
  R.setClearColor(0, 0);
  const cam = new THREE.PerspectiveCamera(26, 1, .1, 50);
  cam.position.z = 8;
  const visH = 2 * 8 * Math.tan(THREE.MathUtils.degToRad(13));
  const U = {
    uTime: { value: 0 }, uMurk: { value: 0 }, uCore: { value: new THREE.Color() }, uCoreA: { value: .92 }, uCoreS: { value: 1 },
    uWob: { value: 0 }, uWdir: { value: new THREE.Vector3(1, .3, .2) }, uDent: { value: 0 }, uPoke: { value: 0 },
    uHit: { value: new THREE.Vector3(0, 9, 0) }, uR: { value: 1 }, uSoft: { value: .55 }, uGlow: { value: 0 }, uGrain: { value: 1 }, uHB: { value: new THREE.Vector3(1, .5, .5) }
  };
  const mat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, premultipliedAlpha: true, vertexShader: VS, fragmentShader: FS });
  const scene = new THREE.Scene(), pivot = new THREE.Group();
  scene.add(pivot);
  let mesh = null, geoW = 2, bind = S.bind ?? 2;

  // холст больше камня, чтобы края не обрезались при покачивании
  const PAD = .22;
  Object.assign(cv.style, { position: 'absolute', left: -PAD * 100 + '%', top: -PAD * 100 + '%', width: (1 + 2 * PAD) * 100 + '%', height: (1 + 2 * PAD) * 100 + '%', opacity: 0, transition: 'opacity .8s', pointerEvents: 'none' });
  box.style.position = 'relative';
  box.appendChild(cv);

  let curPR = 0, cw = 0, ch = 0;
  function size() {
    const sc = (window.gsap ? gsap.getProperty(host, 'scale') : 1) || 1;
    const pr = Math.min(devicePixelRatio || 1, 2) * Math.max(1, sc);
    const w = box.offsetWidth * (1 + 2 * PAD), h = box.offsetHeight * (1 + 2 * PAD);
    if (Math.abs(pr - curPR) > .2 || w !== cw || h !== ch) { curPR = pr; cw = w; ch = h; R.setPixelRatio(pr); R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  }

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hit = new THREE.Vector3(0, 9, 0), hitT = new THREE.Vector3(0, 9, 0);
  let on = false, raf = 0, t0 = performance.now(), last = t0, yaw = 0, wv = 0, poke = 0, tx = 0, ty = 0, spin = 0, core = 1, murk = 0, dent = 0, hard = 0;
  const qS = new THREE.Quaternion(), AY = new THREE.Vector3(0, 1, 0);
  new IntersectionObserver(es => { on = es[0].isIntersecting; if (on && !raf) raf = requestAnimationFrame(frame); }, { rootMargin: '10% 0px' }).observe(section);

  const ease = (cur, to, dt, k) => cur + (to - cur) * (1 - Math.pow(k, dt));
  function frame(now) {
    raf = on ? requestAnimationFrame(frame) : 0;
    if (!mesh) return;
    const dt = Math.min(.05, (now - last) / 1000); last = now; const time = (now - t0) / 1000;
    size();
    bind = ease(bind, S.bind ?? 2, dt, .02);
    core = ease(core, S.core ?? 1, dt, .01); murk = ease(murk, S.murk || 0, dt, .01);
    dent = ease(dent, S.dent || 0, dt, .01); hard = ease(hard, S.hard || 0, dt, .01);
    if (!reduce) yaw += .16 * dt;
    const r = cv.getBoundingClientRect();
    const inside = ptr.x > r.left && ptr.x < r.right && ptr.y > r.top && ptr.y < r.bottom;
    const sp = Math.min(ptr.v, 90); ptr.v = 0;
    // мягкость по цвету: белая пружинит как силикон, голубая слабее, синяя твёрдая; затвердевшая — как синяя
    const soft0 = bind < 1 ? .55 + (.28 - .55) * bind : .28 + (.05 - .28) * (bind - 1);
    const soft = soft0 + (.05 - soft0) * hard;
    U.uSoft.value = soft;
    if (inside && !reduce) wv = Math.min(1, wv + sp * .004 * soft);
    wv *= Math.pow(.05 + .2 * soft, dt);
    const visW = visH * cam.aspect, fitW = Math.min(visW, visH * 1.3) / (1 + 2 * PAD) * .98;
    const mx = inside ? (ptr.x - r.left) / r.width - .5 : 0, my = inside ? (ptr.y - r.top) / r.height - .5 : 0;
    pivot.scale.setScalar(fitW / geoW);
    // наклон к курсору плавный, без рывков при входе и выходе
    const k = 1 - Math.pow(.05, dt); tx += (mx - tx) * k; ty += (my - ty) * k;
    pivot.rotation.set(RX + ty * .2, RY + Math.sin(yaw) * .25 + tx * .3, RZ);
    // поворот вокруг своей вертикальной оси (угол задаёт страница, здесь он догоняется плавно)
    spin = ease(spin, S.spin || 0, dt, .004);
    pivot.quaternion.premultiply(qS.setFromAxisAngle(AY, spin));
    pivot.updateMatrixWorld();
    let pk = 0;
    const press = reduce ? 0 : (S.press || 0);
    if (inside && !reduce) { ndc.set(mx * 2, -my * 2); ray.setFromCamera(ndc, cam); const h = ray.intersectObject(mesh, false)[0]; if (h) { if (hit.y > 8) hit.copy(mesh.worldToLocal(h.point.clone())); hitT.copy(mesh.worldToLocal(h.point.clone())); pk = (ptr.down ? .55 : .35) * soft; } }
    else if (press > .01) { ndc.set(.06, .12); ray.setFromCamera(ndc, cam); const h = ray.intersectObject(mesh, false)[0]; if (h) { if (hit.y > 8) hit.copy(mesh.worldToLocal(h.point.clone())); hitT.copy(mesh.worldToLocal(h.point.clone())); pk = .6 * press * Math.max(soft, .12); } }
    // точка нажатия догоняет курсор плавно, глубина прогиба зависит от мягкости
    hit.lerp(hitT, 1 - Math.pow(.002, dt));
    poke += (pk - poke) * (1 - Math.pow(.03, dt));
    U.uTime.value = reduce ? 0 : time; U.uCore.value.copy(coreOf(bind)); U.uCoreA.value = .92 * Math.min(1, .2 + bind * .8); U.uWob.value = Math.min(1, wv);
    U.uCoreS.value = core; U.uMurk.value = murk; U.uDent.value = dent;
    U.uR.value = fitW / 2; U.uWdir.value.set(Math.cos(time * .7), Math.sin(time * .5), .4); U.uPoke.value = poke; U.uHit.value.copy(hit);
    R.render(scene, cam);
    if (cv.style.opacity !== '1') { cv.style.opacity = 1; const im = box.querySelector('img'); if (im) im.style.opacity = 0; }
  }

  loadGeo().then(({ g, w, hb }) => {
    geoW = w; U.uHB.value.copy(hb);
    // сначала только глубина: видна лишь ближняя поверхность, внутренние складки не просвечивают
    const pre = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, vertexShader: VS, fragmentShader: 'void main(){gl_FragColor=vec4(0.);}', colorWrite: false }));
    pre.renderOrder = 0; pivot.add(pre);
    mesh = new THREE.Mesh(g, mat); mesh.renderOrder = 1; pivot.add(mesh);
    // шейдеры собираются заранее, пока экран ещё далеко: при подходе камень появляется сразу, без подвисания
    try { size(); R.compile(scene, cam); R.render(scene, cam); } catch (e) {}
    if (on && !raf) raf = requestAnimationFrame(frame);
  }).catch(() => {});
}

const $ = id => document.getElementById(id);
make($('lev'), $('stoneEl'), $('stone'), window.SOMA3D || (window.SOMA3D = { bind: 2 }));
make($('howLev'), $('howStone'), $('how'), window.SOMA3D_HOW || (window.SOMA3D_HOW = { bind: 2, core: 0 }));
