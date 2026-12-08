// Hero 3D scene: a "neural globe" made of dots, with data arcs and travelling pulses.
// Three.js is loaded from a CDN on demand; without WebGL the CSS fallback stays visible.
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

  const DOT_VERT = `
    attribute float aSize;
    uniform float uPR;
    uniform float uRadius;
    uniform vec3 uC1;
    uniform vec3 uC2;
    uniform vec3 uC3;
    varying vec3 vC;
    varying float vFacing;
    void main(){
      vec3 n = normalize(normalMatrix * position);
      vFacing = n.z;
      float h = position.y / uRadius * 0.5 + 0.5;
      vC = h > 0.5 ? mix(uC2, uC1, (h - 0.5) * 2.0) : mix(uC3, uC2, h * 2.0);
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = aSize * uPR * (8.0 / -mv.z) * (0.75 + 0.35 * max(vFacing, 0.0));
      gl_Position = projectionMatrix * mv;
    }`;

  const DOT_FRAG = `
    uniform float uBack;
    varying vec3 vC;
    varying float vFacing;
    void main(){
      float d = length(gl_PointCoord - 0.5);
      if (d > 0.5) discard;
      float a = smoothstep(0.5, 0.15, d);
      a *= mix(uBack, 1.0, smoothstep(-0.25, 0.35, vFacing));
      gl_FragColor = vec4(vC, a);
    }`;

  const ARC_VERT = `
    attribute float aT;
    attribute float aOff;
    attribute float aSpd;
    varying float vT;
    varying float vOff;
    varying float vSpd;
    void main(){
      vT = aT; vOff = aOff; vSpd = aSpd;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`;

  const ARC_FRAG = `
    uniform float uTime;
    uniform float uBase;
    uniform vec3 uC1;
    uniform vec3 uC3;
    varying float vT;
    varying float vOff;
    varying float vSpd;
    void main(){
      float head = fract(uTime * vSpd + vOff) * 1.3 - 0.15;
      float d = head - vT;
      float trail = (d >= 0.0 && d < 0.22) ? pow(1.0 - d / 0.22, 2.0) : 0.0;
      float a = uBase + trail * 0.95;
      gl_FragColor = vec4(mix(uC1, uC3, vT), a);
    }`;

  const ATMO_VERT = `
    varying vec3 vN;
    void main(){
      vN = normalize(normalMatrix * normal);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`;

  const ATMO_FRAG = `
    uniform vec3 uC2;
    uniform float uStrength;
    varying vec3 vN;
    void main(){
      // Back faces: z = -1 at the centre of the disk, 0 at the outer rim.
      float z = -vN.z;
      float i = pow(clamp(1.0 - z, 0.0, 1.0), 2.5) * smoothstep(0.0, 0.3, z);
      gl_FragColor = vec4(uC2, i * 0.9 * uStrength);
    }`;

  const NODE_VERT = `
    uniform float uPR;
    uniform float uTime;
    attribute float aSeed;
    varying float vPulse;
    void main(){
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vPulse = 0.6 + 0.4 * sin(uTime * 3.0 + aSeed * 20.0);
      gl_PointSize = 9.0 * uPR * (8.0 / -mv.z) * vPulse;
      gl_Position = projectionMatrix * mv;
    }`;

  const NODE_FRAG = `
    uniform vec3 uColor;
    varying float vPulse;
    void main(){
      float d = length(gl_PointCoord - 0.5);
      if (d > 0.5) discard;
      float core = smoothstep(0.22, 0.12, d);
      float halo = smoothstep(0.5, 0.0, d) * 0.45;
      gl_FragColor = vec4(uColor, (core + halo) * vPulse);
    }`;

  function init(THREE) {
    THREE.ColorManagement.enabled = false;

    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    const PR = renderer.getPixelRatio();

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    camera.position.set(0, 0, 8.2);

    const world = new THREE.Group();
    world.rotation.z = -0.28;
    scene.add(world);
    const globe = new THREE.Group();
    world.add(globe);

    const R = 1.55;
    const colors = { c1: new THREE.Color(), c2: new THREE.Color(), c3: new THREE.Color() };

    // Dots on a Fibonacci sphere
    const COUNT = 2400;
    const dotPos = new Float32Array(COUNT * 3);
    const dotSize = new Float32Array(COUNT);
    const sphere = [];
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < COUNT; i++) {
      const y = 1 - (i / (COUNT - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      const v = new THREE.Vector3(Math.cos(i * golden) * r, y, Math.sin(i * golden) * r).multiplyScalar(R);
      sphere.push(v);
      dotPos.set([v.x, v.y, v.z], i * 3);
      dotSize[i] = 1.6 + Math.random() * 1.6;
    }
    const dotGeo = new THREE.BufferGeometry();
    dotGeo.setAttribute("position", new THREE.BufferAttribute(dotPos, 3));
    dotGeo.setAttribute("aSize", new THREE.BufferAttribute(dotSize, 1));
    const dotUniforms = {
      uPR: { value: PR }, uRadius: { value: R }, uBack: { value: 0.12 },
      uC1: { value: colors.c1 }, uC2: { value: colors.c2 }, uC3: { value: colors.c3 },
    };
    const dotMat = new THREE.ShaderMaterial({
      vertexShader: DOT_VERT, fragmentShader: DOT_FRAG, uniforms: dotUniforms,
      transparent: true, depthWrite: false,
    });
    globe.add(new THREE.Points(dotGeo, dotMat));

    // Data arcs between random points, lifted off the surface
    const ARCS = 18;
    const SEG = 64;
    const arcPos = [], arcT = [], arcOff = [], arcSpd = [];
    const curves = [];
    const nodePos = [];
    const nodeSeed = [];
    for (let k = 0; k < ARCS; k++) {
      let a, b, ang;
      do {
        a = sphere[(Math.random() * COUNT) | 0];
        b = sphere[(Math.random() * COUNT) | 0];
        ang = a.angleTo(b);
      } while (ang < 0.6 || ang > 2.2);
      const lift = R * (1 + 0.22 * ang);
      const mid = a.clone().add(b).normalize();
      const c1 = a.clone().lerp(mid.clone().multiplyScalar(R), 0.5).normalize().multiplyScalar(lift);
      const c2 = b.clone().lerp(mid.clone().multiplyScalar(R), 0.5).normalize().multiplyScalar(lift);
      const curve = new THREE.CubicBezierCurve3(a, c1, c2, b);
      const off = Math.random();
      const spd = 0.18 + Math.random() * 0.22;
      curves.push({ curve, off, spd });
      const pts = curve.getPoints(SEG);
      for (let i = 0; i < SEG; i++) {
        arcPos.push(pts[i].x, pts[i].y, pts[i].z, pts[i + 1].x, pts[i + 1].y, pts[i + 1].z);
        arcT.push(i / SEG, (i + 1) / SEG);
        arcOff.push(off, off);
        arcSpd.push(spd, spd);
      }
      nodePos.push(a.x, a.y, a.z, b.x, b.y, b.z);
      nodeSeed.push(Math.random(), Math.random());
    }
    const arcGeo = new THREE.BufferGeometry();
    arcGeo.setAttribute("position", new THREE.Float32BufferAttribute(arcPos, 3));
    arcGeo.setAttribute("aT", new THREE.Float32BufferAttribute(arcT, 1));
    arcGeo.setAttribute("aOff", new THREE.Float32BufferAttribute(arcOff, 1));
    arcGeo.setAttribute("aSpd", new THREE.Float32BufferAttribute(arcSpd, 1));
    const arcUniforms = { uTime: { value: 0 }, uBase: { value: 0.14 }, uC1: { value: colors.c1 }, uC3: { value: colors.c3 } };
    const arcMat = new THREE.ShaderMaterial({
      vertexShader: ARC_VERT, fragmentShader: ARC_FRAG, uniforms: arcUniforms,
      transparent: true, depthWrite: false,
    });
    globe.add(new THREE.LineSegments(arcGeo, arcMat));

    // Glowing endpoint nodes
    const nodeGeo = new THREE.BufferGeometry();
    nodeGeo.setAttribute("position", new THREE.Float32BufferAttribute(nodePos, 3));
    nodeGeo.setAttribute("aSeed", new THREE.Float32BufferAttribute(nodeSeed, 1));
    const nodeUniforms = { uPR: { value: PR }, uTime: { value: 0 }, uColor: { value: colors.c2 } };
    const nodeMat = new THREE.ShaderMaterial({
      vertexShader: NODE_VERT, fragmentShader: NODE_FRAG, uniforms: nodeUniforms,
      transparent: true, depthWrite: false,
    });
    globe.add(new THREE.Points(nodeGeo, nodeMat));

    // Atmosphere glow
    const atmoUniforms = { uC2: { value: colors.c2 }, uStrength: { value: 1 } };
    const atmoMat = new THREE.ShaderMaterial({
      vertexShader: ATMO_VERT, fragmentShader: ATMO_FRAG, uniforms: atmoUniforms,
      side: THREE.BackSide, transparent: true, depthWrite: false,
    });
    const atmo = new THREE.Mesh(new THREE.SphereGeometry(R * 1.18, 64, 64), atmoMat);
    world.add(atmo);

    // One orbit ring with a satellite
    const ringPivot = new THREE.Group();
    ringPivot.rotation.x = 1.25;
    ringPivot.rotation.y = 0.35;
    const ringPts = [];
    for (let i = 0; i <= 160; i++) {
      const t = (i / 160) * Math.PI * 2;
      ringPts.push(new THREE.Vector3(Math.cos(t) * R * 1.3, Math.sin(t) * R * 1.3, 0));
    }
    const ringMat = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.3 });
    ringPivot.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(ringPts), ringMat));
    const satMat = new THREE.MeshBasicMaterial();
    const sat = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 16), satMat);
    ringPivot.add(sat);
    world.add(ringPivot);

    function applyTheme() {
      const cs = getComputedStyle(document.documentElement);
      colors.c1.set(cs.getPropertyValue("--o1").trim() || "#ffd28a");
      colors.c2.set(cs.getPropertyValue("--o2").trim() || "#ff7a2f");
      colors.c3.set(cs.getPropertyValue("--o3").trim() || "#e23b5a");
      const light = cs.getPropertyValue("--orb-light").trim() === "1";
      const blend = light ? THREE.NormalBlending : THREE.AdditiveBlending;
      [dotMat, arcMat, nodeMat, atmoMat].forEach((m) => {
        m.blending = blend;
        m.needsUpdate = true;
      });
      dotUniforms.uBack.value = light ? 0.16 : 0.12;
      arcUniforms.uBase.value = light ? 0.22 : 0.14;
      atmoUniforms.uStrength.value = light ? 0.55 : 1.0;
      ringMat.color.copy(colors.c2);
      ringMat.opacity = light ? 0.35 : 0.3;
      satMat.color.copy(colors.c3);
      if (!running) renderer.render(scene, camera);
    }

    function resize() {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.position.z = w / h < 0.9 ? 9.6 : 8.2;
      camera.updateProjectionMatrix();
      if (!running) renderer.render(scene, camera);
    }

    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    let hover = 0;
    let spin = 0;
    window.addEventListener("pointermove", (e) => {
      mouse.tx = (e.clientX / innerWidth) * 2 - 1;
      mouse.ty = (e.clientY / innerHeight) * 2 - 1;
    }, { passive: true });
    stage.addEventListener("pointerenter", () => (hover = 1));
    stage.addEventListener("pointerleave", () => (hover = 0));

    let running = false;
    let visible = true;
    let last = performance.now();
    let t = 0;
    let satAngle = 0;
    let spinSpeed = 0.12;

    function frame(now) {
      if (!running) return;
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      t += dt;

      mouse.x += (mouse.tx - mouse.x) * 0.05;
      mouse.y += (mouse.ty - mouse.y) * 0.05;
      spinSpeed += ((hover ? 0.35 : 0.12) - spinSpeed) * 0.04;
      spin += dt * spinSpeed;

      arcUniforms.uTime.value = t;
      nodeUniforms.uTime.value = t;
      globe.rotation.y = spin + mouse.x * 0.5;
      world.rotation.x = mouse.y * 0.2;

      satAngle += dt * 0.45;
      sat.position.set(Math.cos(satAngle) * R * 1.3, Math.sin(satAngle) * R * 1.3, 0);

      const fade = Math.min(1, scrollY / (innerHeight * 0.9));
      world.position.y = fade * 0.7;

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

    new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    new ResizeObserver(resize).observe(canvas);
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
