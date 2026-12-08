// Hero 3D scene: a noise-displaced, iridescent orb with particles and orbit rings.
// Three.js is loaded from a CDN on demand; if WebGL or the CDN is unavailable,
// the CSS fallback orb stays visible.
(function () {
  const canvas = document.getElementById("orb");
  if (!canvas) return;
  const stage = canvas.parentElement;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  try {
    const test = document.createElement("canvas");
    if (!(test.getContext("webgl2") || test.getContext("webgl"))) return;
  } catch (e) {
    return;
  }

  import("https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js")
    .then(init)
    .catch(() => {});

  const NOISE = `
    vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
    vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
    vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
    vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
    float snoise(vec3 v){
      const vec2 C=vec2(1.0/6.0,1.0/3.0);
      const vec4 D=vec4(0.0,0.5,1.0,2.0);
      vec3 i=floor(v+dot(v,C.yyy));
      vec3 x0=v-i+dot(i,C.xxx);
      vec3 g=step(x0.yzx,x0.xyz);
      vec3 l=1.0-g;
      vec3 i1=min(g.xyz,l.zxy);
      vec3 i2=max(g.xyz,l.zxy);
      vec3 x1=x0-i1+C.xxx;
      vec3 x2=x0-i2+C.yyy;
      vec3 x3=x0-D.yyy;
      i=mod289(i);
      vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
      float n_=0.142857142857;
      vec3 ns=n_*D.wyz-D.xzx;
      vec4 j=p-49.0*floor(p*ns.z*ns.z);
      vec4 x_=floor(j*ns.z);
      vec4 y_=floor(j-7.0*x_);
      vec4 x=x_*ns.x+ns.yyyy;
      vec4 y=y_*ns.x+ns.yyyy;
      vec4 h=1.0-abs(x)-abs(y);
      vec4 b0=vec4(x.xy,y.xy);
      vec4 b1=vec4(x.zw,y.zw);
      vec4 s0=floor(b0)*2.0+1.0;
      vec4 s1=floor(b1)*2.0+1.0;
      vec4 sh=-step(h,vec4(0.0));
      vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;
      vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
      vec3 p0=vec3(a0.xy,h.x);
      vec3 p1=vec3(a0.zw,h.y);
      vec3 p2=vec3(a1.xy,h.z);
      vec3 p3=vec3(a1.zw,h.w);
      vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
      p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
      vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);
      m=m*m;
      return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
    }`;

  const ORB_VERT = `
    uniform float uTime;
    uniform float uAmp;
    varying vec3 vN;
    varying vec3 vV;
    varying vec3 vObjN;
    varying float vD;
    ${NOISE}
    float field(vec3 p){
      return snoise(p*0.95+vec3(uTime*0.14)) * 0.85 + snoise(p*1.9-vec3(uTime*0.22)) * 0.15;
    }
    void main(){
      vec3 n = normalize(position);
      float r = length(position);
      vec3 up = abs(n.y) > 0.99 ? vec3(1.0,0.0,0.0) : vec3(0.0,1.0,0.0);
      vec3 t = normalize(cross(n, up));
      vec3 b = normalize(cross(n, t));
      float e = 0.012;
      vec3 p0 = n * (r + field(n) * uAmp);
      vec3 n1 = normalize(n + t * e);
      vec3 n2 = normalize(n + b * e);
      vec3 p1 = n1 * (r + field(n1) * uAmp);
      vec3 p2 = n2 * (r + field(n2) * uAmp);
      vec3 nn = normalize(cross(p1 - p0, p2 - p0));
      if (dot(nn, n) < 0.0) nn = -nn;
      vD = field(n);
      vObjN = nn;
      vN = normalize(normalMatrix * nn);
      vec4 mv = modelViewMatrix * vec4(p0, 1.0);
      vV = -mv.xyz;
      gl_Position = projectionMatrix * mv;
    }`;

  const ORB_FRAG = `
    uniform vec3 uC1;
    uniform vec3 uC2;
    uniform vec3 uC3;
    uniform float uLight;
    uniform float uTime;
    varying vec3 vN;
    varying vec3 vV;
    varying vec3 vObjN;
    varying float vD;
    void main(){
      vec3 n = normalize(vN);
      vec3 v = normalize(vV);
      float fres = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 2.2);
      vec3 L = normalize(vec3(-0.5, 0.8, 0.7));
      float diff = clamp(dot(n, L), 0.0, 1.0);
      vec3 H = normalize(L + v);
      float spec = pow(clamp(dot(n, H), 0.0, 1.0), 48.0);
      float g = vObjN.y * 0.5 + 0.5;
      vec3 base = mix(uC3, uC2, smoothstep(0.05, 0.6, g));
      base = mix(base, uC1, smoothstep(0.55, 1.0, g + vD * 0.35));
      vec3 irid = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.1, 0.2) + fres * 0.6 + vD * 0.5 + uTime * 0.02));
      vec3 col;
      if (uLight > 0.5) {
        col = base * (0.72 + 0.4 * diff) + irid * 0.06 + vec3(1.0) * spec * 0.7 + vec3(1.0, 0.95, 0.9) * fres * 0.35;
      } else {
        col = base * (0.18 + 0.95 * diff) + irid * 0.08 * fres + vec3(1.0, 0.9, 0.8) * spec * 0.75 + mix(uC2, uC1, 0.4) * fres * 1.1;
      }
      gl_FragColor = vec4(col, 1.0);
    }`;

  const PT_VERT = `
    attribute float aSize;
    attribute float aSeed;
    uniform float uTime;
    uniform float uPR;
    uniform vec3 uC1;
    uniform vec3 uC2;
    uniform vec3 uC3;
    varying vec3 vC;
    varying float vA;
    void main(){
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = aSize * uPR * (6.0 / -mv.z);
      gl_Position = projectionMatrix * mv;
      vC = aSeed < 0.5 ? mix(uC1, uC2, aSeed * 2.0) : mix(uC2, uC3, (aSeed - 0.5) * 2.0);
      vA = 0.35 + 0.65 * (0.5 + 0.5 * sin(uTime * 1.6 + aSeed * 60.0));
    }`;

  const PT_FRAG = `
    uniform float uOpacity;
    varying vec3 vC;
    varying float vA;
    void main(){
      float d = length(gl_PointCoord - 0.5);
      if (d > 0.5) discard;
      float a = smoothstep(0.5, 0.0, d) * vA * uOpacity;
      gl_FragColor = vec4(vC, a);
    }`;

  function init(THREE) {
    THREE.ColorManagement.enabled = false;

    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    camera.position.set(0, 0, 7.2);

    const world = new THREE.Group();
    scene.add(world);

    const colors = { c1: new THREE.Color(), c2: new THREE.Color(), c3: new THREE.Color() };
    const shared = { uC1: { value: colors.c1 }, uC2: { value: colors.c2 }, uC3: { value: colors.c3 } };

    // Orb
    const orbUniforms = Object.assign({ uTime: { value: 0 }, uAmp: { value: 0.2 }, uLight: { value: 0 } }, shared);
    const orb = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.25, 48),
      new THREE.ShaderMaterial({ vertexShader: ORB_VERT, fragmentShader: ORB_FRAG, uniforms: orbUniforms })
    );
    world.add(orb);

    // Particle shell
    const COUNT = 1400;
    const pos = new Float32Array(COUNT * 3);
    const size = new Float32Array(COUNT);
    const seed = new Float32Array(COUNT);
    for (let i = 0; i < COUNT; i++) {
      const u = Math.random() * 2 - 1;
      const th = Math.random() * Math.PI * 2;
      const r = 1.9 + Math.pow(Math.random(), 1.6) * 1.6;
      const s = Math.sqrt(1 - u * u);
      pos[i * 3] = r * s * Math.cos(th);
      pos[i * 3 + 1] = r * u * 0.85;
      pos[i * 3 + 2] = r * s * Math.sin(th);
      size[i] = 2 + Math.random() * 4.5;
      seed[i] = Math.random();
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    pGeo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    pGeo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    const ptUniforms = Object.assign(
      { uTime: { value: 0 }, uPR: { value: renderer.getPixelRatio() }, uOpacity: { value: 1 } },
      shared
    );
    const ptMat = new THREE.ShaderMaterial({
      vertexShader: PT_VERT,
      fragmentShader: PT_FRAG,
      uniforms: ptUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(pGeo, ptMat);
    world.add(points);

    // Orbit rings with satellites
    const rings = [];
    const ringSpecs = [
      { r: 1.95, tiltX: 1.2, tiltZ: 0.35, speed: 0.5, color: "c1" },
      { r: 2.35, tiltX: 1.75, tiltZ: -0.6, speed: -0.32, color: "c3" },
    ];
    ringSpecs.forEach((spec) => {
      const pts = [];
      for (let i = 0; i <= 128; i++) {
        const a = (i / 128) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * spec.r, Math.sin(a) * spec.r, 0));
      }
      const lineMat = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.28 });
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat);
      const pivot = new THREE.Group();
      pivot.rotation.x = spec.tiltX;
      pivot.rotation.z = spec.tiltZ;
      pivot.add(line);
      const satMat = new THREE.MeshBasicMaterial();
      const sat = new THREE.Mesh(new THREE.SphereGeometry(0.055, 20, 20), satMat);
      const glowMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.25, depthWrite: false });
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 20), glowMat);
      sat.add(glow);
      pivot.add(sat);
      world.add(pivot);
      rings.push({ spec, line, lineMat, sat, satMat, glowMat, angle: Math.random() * Math.PI * 2 });
    });

    // Theme colours come from CSS variables
    function applyTheme() {
      const cs = getComputedStyle(document.documentElement);
      colors.c1.set(cs.getPropertyValue("--o1").trim() || "#ffd28a");
      colors.c2.set(cs.getPropertyValue("--o2").trim() || "#ff7a2f");
      colors.c3.set(cs.getPropertyValue("--o3").trim() || "#e23b5a");
      const light = cs.getPropertyValue("--orb-light").trim() === "1";
      orbUniforms.uLight.value = light ? 1 : 0;
      ptMat.blending = light ? THREE.NormalBlending : THREE.AdditiveBlending;
      ptUniforms.uOpacity.value = light ? 0.75 : 1;
      ptMat.needsUpdate = true;
      rings.forEach((r) => {
        r.lineMat.color.copy(colors[r.spec.color]);
        r.lineMat.opacity = light ? 0.45 : 0.28;
        r.satMat.color.copy(colors[r.spec.color]);
        r.glowMat.color.copy(colors[r.spec.color]);
      });
      if (!running) renderer.render(scene, camera);
    }
    new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    // Size
    function resize() {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // Keep the orb comfortably inside narrow canvases
      camera.position.z = w / h < 0.9 ? 9.4 : 8.2;
      camera.updateProjectionMatrix();
      if (!running) renderer.render(scene, camera);
    }
    new ResizeObserver(resize).observe(canvas);

    // Pointer
    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    let hover = 0;
    window.addEventListener("pointermove", (e) => {
      mouse.tx = (e.clientX / innerWidth) * 2 - 1;
      mouse.ty = (e.clientY / innerHeight) * 2 - 1;
    }, { passive: true });
    stage.addEventListener("pointerenter", () => (hover = 1));
    stage.addEventListener("pointerleave", () => (hover = 0));

    // Loop, paused when off-screen
    let running = false;
    let visible = true;
    let last = performance.now();
    let t = 0;
    let scrollFade = 0;

    function frame(now) {
      if (!running) return;
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      t += dt;

      mouse.x += (mouse.tx - mouse.x) * 0.05;
      mouse.y += (mouse.ty - mouse.y) * 0.05;

      orbUniforms.uTime.value = t;
      ptUniforms.uTime.value = t;
      const targetAmp = 0.2 + hover * 0.1;
      orbUniforms.uAmp.value += (targetAmp - orbUniforms.uAmp.value) * 0.04;

      world.rotation.y = t * 0.08 + mouse.x * 0.45;
      world.rotation.x = mouse.y * 0.25;
      orb.rotation.z = t * 0.05;
      points.rotation.y = -t * 0.04;

      rings.forEach((r) => {
        r.angle += dt * r.spec.speed;
        r.sat.position.set(Math.cos(r.angle) * r.spec.r, Math.sin(r.angle) * r.spec.r, 0);
      });

      // Drift up and shrink slightly as the hero scrolls away
      scrollFade = Math.min(1, scrollY / (innerHeight * 0.9));
      world.position.y = scrollFade * 0.8;
      world.scale.setScalar(1 - scrollFade * 0.15);

      renderer.render(scene, camera);
      requestAnimationFrame(frame);
    }

    function start() {
      if (running || reduceMotion || !visible || document.hidden) return;
      running = true;
      last = performance.now();
      requestAnimationFrame(frame);
    }
    function stop() {
      running = false;
    }

    new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
      visible ? start() : stop();
    }).observe(stage);
    document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));

    applyTheme();
    resize();
    renderer.render(scene, camera);
    stage.classList.add("orb-ready");
    start();
  }
})();
