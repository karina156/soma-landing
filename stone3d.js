// Живой 3D-камень Сомы для экрана «Цвета привязки» (сетка из Blender, шейдер из версии v3)
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const box = document.getElementById('lev');
const host = document.getElementById('stoneEl');
const S = window.SOMA3D || (window.SOMA3D = { bind: 2 });
const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;

const cv = document.createElement('canvas');
cv.className = 'gl3d';
cv.setAttribute('aria-hidden', 'true');
let R = null;
try { R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, premultipliedAlpha: true }); } catch (e) { R = null; }

if (R) {
  R.outputColorSpace = THREE.LinearSRGBColorSpace;
  R.setClearColor(0, 0);
  const cam = new THREE.PerspectiveCamera(26, 1, .1, 50);
  cam.position.z = 8;
  const visH = 2 * 8 * Math.tan(THREE.MathUtils.degToRad(13));

  const NOISE = `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s;}
float h21(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}`;

  const U = {
    uTime: { value: 0 }, uMurk: { value: 0 }, uCore: { value: new THREE.Color() }, uCoreA: { value: .92 },
    uWob: { value: 0 }, uWdir: { value: new THREE.Vector3(1, .3, .2) }, uDent: { value: 0 }, uPoke: { value: 0 },
    uHit: { value: new THREE.Vector3(0, 9, 0) }, uGlow: { value: 0 }, uGrain: { value: 1 }, uHB: { value: new THREE.Vector3(1, .5, .5) }
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, premultipliedAlpha: true,
    vertexShader: `attribute vec3 aDent;uniform float uTime,uWob,uDent,uPoke,uMurk;uniform vec3 uHit,uWdir;varying vec3 vN,vO,vV;
void main(){vec3 n=normal;vec3 p=position+aDent*uDent;
 p+=n*sin(dot(p,uWdir)*2.4-uTime*8.)*uWob*.06;
 float d=distance(p,uHit);float k=exp(-d*d*6.);p-=n*uPoke*k;
 vec3 nn=normalize(n+normalize(p-uHit+1e-4)*uPoke*k*1.4);
 p*=1.+.012*sin(uTime*1.1)*(1.-uMurk);
 vO=position;vec4 mv=modelViewMatrix*vec4(p,1.);vV=-mv.xyz;vN=normalize(normalMatrix*nn);gl_Position=projectionMatrix*mv;}`,
    fragmentShader: NOISE + `
uniform float uTime,uMurk,uCoreA,uGlow,uGrain;uniform vec3 uHB;uniform vec3 uCore;varying vec3 vN,vO,vV;
void main(){vec3 N=normalize(vN),V=normalize(vV);
 vec3 gp=vO*95.;vec3 gn=vec3(vn(gp),vn(gp+17.1),vn(gp+41.7))-.5;N=normalize(N+gn*.08*uGrain);
 float nv=clamp(dot(N,V),0.,1.);float fr=pow(1.-nv,2.);
 vec3 L=normalize(vec3(-.45,.78,.5));float wrap=dot(N,L)*.5+.5;
 vec3 gel=vec3(.90,.915,.955)*(.6+.5*wrap);
 gel=mix(gel,vec3(.60,.64,.77),smoothstep(.15,-.85,N.y)*.42);
 gel=mix(gel,vec3(.96,.97,.995),fr*.55);
 float f=fbm(vO*1.5+vec3(0.,0.,uTime*.05));
 float c=smoothstep(.32,.82,nv+(f-.5)*.25)*smoothstep(1.,.45,abs(vO.x+.03)/uHB.x+(f-.5)*.3)*mix(.45,1.,smoothstep(.85,-.1,vO.y/uHB.y));
 vec3 core=mix(uCore*vec3(.6,.98,1.1),vec3(.42,.66,.98)*length(uCore)/1.1,.25)*(.72+.3*f)*(.82+.26*wrap)*(1.+uGlow*.6);
 vec3 col=mix(gel,core,clamp(c*uCoreA,0.,.9));
 col=mix(col,vec3(.97,.98,1.),smoothstep(.6,.9,f)*.1*(1.-uMurk));
 float m=fbm(vO*2.3+vec3(uTime*.03,0.,uTime*.02));
 float mk=clamp(uMurk*smoothstep(.25,.7,m+uMurk*.5),0.,1.);
 col=mix(col,vec3(.93,.94,.96)*(.72+.34*wrap),mk*.95);
 col+=pow(max(dot(reflect(-L,N),V),0.),7.)*.09*(1.-uMurk*.5);
 col+=pow(max(dot(reflect(-L,N),V),0.),40.)*.12;
 col+=(h21(gl_FragCoord.xy+fract(uTime)*57.)-.5)*.03*uGrain;
 float a=mix(mix(.84,1.,smoothstep(.0,.35,nv)),1.,mk);
 gl_FragColor=vec4(col*a,a);}`
  });

  // бесцветная → голубая → синяя
  const CORE = [new THREE.Color(.84, .87, .93), new THREE.Color(.50, .64, .97), new THREE.Color(.16, .36, .95)];
  const coreOf = b => { b = Math.max(0, Math.min(2, b)); const i = Math.min(1, Math.floor(b)), t = b - i; return CORE[i].clone().lerp(CORE[i + 1], t); };

  const scene = new THREE.Scene(), pivot = new THREE.Group();
  scene.add(pivot);
  let mesh = null, geoW = 2, bind = S.bind;

  // холст больше камня, чтобы края не обрезались при покачивании
  const PAD = .22;
  Object.assign(cv.style, { position: 'absolute', left: -PAD * 100 + '%', top: -PAD * 100 + '%', width: (1 + 2 * PAD) * 100 + '%', height: (1 + 2 * PAD) * 100 + '%', opacity: 0, transition: 'opacity .8s' });
  box.style.position = 'relative';
  box.appendChild(cv);

  let curPR = 0, cw = 0, ch = 0;
  function size() {
    const sc = (window.gsap ? gsap.getProperty(host, 'scale') : 1) || 1;
    const pr = Math.min(devicePixelRatio || 1, 2) * Math.max(1, sc);
    const w = box.offsetWidth * (1 + 2 * PAD), h = box.offsetHeight * (1 + 2 * PAD);
    if (Math.abs(pr - curPR) > .2 || w !== cw || h !== ch) { curPR = pr; cw = w; ch = h; R.setPixelRatio(pr); R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  }

  // указатель: камень мягко прогибается под курсором
  const ptr = { x: -1e4, y: -1e4, v: 0, down: false }, ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hit = new THREE.Vector3(0, 9, 0);
  addEventListener('pointermove', e => { ptr.v += Math.hypot(e.clientX - ptr.x, e.clientY - ptr.y); ptr.x = e.clientX; ptr.y = e.clientY; }, { passive: true });
  addEventListener('pointerdown', () => ptr.down = true);
  addEventListener('pointerup', () => ptr.down = false);

  let on = false, raf = 0, t0 = performance.now(), last = t0, yaw = 0, wv = 0, poke = 0;
  new IntersectionObserver(es => { on = es[0].isIntersecting; if (on && !raf) raf = requestAnimationFrame(frame); }, { rootMargin: '10% 0px' }).observe(document.getElementById('stone'));

  function frame(now) {
    raf = on ? requestAnimationFrame(frame) : 0;
    if (!mesh) return;
    const dt = Math.min(.05, (now - last) / 1000); last = now; const time = (now - t0) / 1000;
    size();
    bind += (S.bind - bind) * (1 - Math.pow(.02, dt));
    if (!reduce) yaw += .16 * dt;
    const r = cv.getBoundingClientRect();
    const inside = ptr.x > r.left && ptr.x < r.right && ptr.y > r.top && ptr.y < r.bottom;
    const sp = Math.min(ptr.v, 90); ptr.v = 0;
    if (inside && !reduce) wv += sp * .0014;
    wv *= Math.pow(.2, dt);
    const visW = visH * cam.aspect, fitW = Math.min(visW, visH * 1.3) / (1 + 2 * PAD) * .98;
    const mx = inside ? (ptr.x - r.left) / r.width - .5 : 0, my = inside ? (ptr.y - r.top) / r.height - .5 : 0;
    pivot.scale.setScalar(fitW / geoW);
    pivot.rotation.set(.62 + my * .35, Math.sin(yaw) * .5 + mx * .5, -.12);
    pivot.updateMatrixWorld();
    let pk = 0;
    if (inside && !reduce) { ndc.set(mx * 2, -my * 2); ray.setFromCamera(ndc, cam); const h = ray.intersectObject(mesh, false)[0]; if (h) { hit.copy(mesh.worldToLocal(h.point.clone())); pk = ptr.down ? .14 : .06; } }
    poke += (pk - poke) * (1 - Math.pow(.004, dt));
    U.uTime.value = reduce ? 0 : time; U.uCore.value.copy(coreOf(bind)); U.uCoreA.value = .92 * Math.min(1, .2 + bind * .8); U.uWob.value = Math.min(1, wv);
    U.uWdir.value.set(Math.cos(time * .7), Math.sin(time * .5), .4); U.uPoke.value = poke; U.uHit.value.copy(hit);
    R.render(scene, cam);
    if (cv.style.opacity !== '1') { cv.style.opacity = 1; box.querySelector('img').style.opacity = 0; }
  }

  import('./soma-geo.js').then(({ default: G }) => {
    const bs = atob(G.b64), u8 = new Uint8Array(bs.length);
    for (let i = 0; i < bs.length; i++) u8[i] = bs.charCodeAt(i);
    const n = G.count, b = u8.buffer; let o = 0;
    const take = (T, len) => { const a = new T(b.slice(o, o + len * T.BYTES_PER_ELEMENT)); o += len * T.BYTES_PER_ELEMENT; return a; };
    const P = take(Int16Array, n * 3), N = take(Int8Array, n * 3); o += G.pad;
    const D = take(Int16Array, n * 3), I = take(Uint16Array, G.icount);
    const f = (a, s) => Float32Array.from(a, v => v / s);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(f(P, 32767 / G.ps), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(f(N, 127), 3));
    g.setAttribute('aDent', new THREE.BufferAttribute(f(D, 32767 / G.ds), 3));
    g.setIndex(new THREE.BufferAttribute(I, 1));
    g.computeBoundingBox();
    const bb = g.boundingBox, c = new THREE.Vector3(); bb.getCenter(c); g.translate(-c.x, -c.y, -c.z);
    geoW = bb.max.x - bb.min.x;
    U.uHB.value.set((bb.max.x - bb.min.x) / 2, (bb.max.y - bb.min.y) / 2, (bb.max.z - bb.min.z) / 2);
    g.computeBoundingSphere();
    mesh = new THREE.Mesh(g, mat); pivot.add(mesh);
    if (on && !raf) raf = requestAnimationFrame(frame);
  }).catch(() => {});
}
