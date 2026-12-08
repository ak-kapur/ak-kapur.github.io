// Hero 3D scene: an interactive "about me" globe.
// Dots form the sphere; labelled points (skills, experience, highlights) come from
// the #globe-data JSON in index.html. Drag to spin, click a point for details.
// Three.js loads from a CDN; without WebGL the CSS fallback and intro card remain.
(function () {
  const canvas = document.getElementById("orb");
  if (!canvas) return;
  const wrap = document.getElementById("globe-wrap");
  const labelLayer = document.getElementById("globe-labels");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let data = [];
  try {
    data = JSON.parse(document.getElementById("globe-data").textContent);
  } catch (e) {
    data = [];
  }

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
      gl_FragColor = vec4(mix(uC1, uC3, vT), uBase + trail * 0.95);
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
      vPulse = 0.65 + 0.35 * sin(uTime * 3.0 + aSeed * 20.0);
      gl_PointSize = 13.0 * uPR * (8.0 / -mv.z) * vPulse;
      gl_Position = projectionMatrix * mv;
    }`;

  const NODE_FRAG = `
    uniform vec3 uColor;
    varying float vPulse;
    void main(){
      float d = length(gl_PointCoord - 0.5);
      if (d > 0.5) discard;
      float core = smoothstep(0.2, 0.1, d);
      float halo = smoothstep(0.5, 0.0, d) * 0.5;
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
    scene.add(world);
    const globe = new THREE.Group();
    world.add(globe);

    const R = 1.55;
    const colors = { c1: new THREE.Color(), c2: new THREE.Color(), c3: new THREE.Color() };
    const catColor = { skill: "c2", work: "c3", high: "c1" };

    // Background dots on a Fibonacci sphere
    const COUNT = 2400;
    const golden = Math.PI * (3 - Math.sqrt(5));
    const dotPos = new Float32Array(COUNT * 3);
    const dotSize = new Float32Array(COUNT);
    for (let i = 0; i < COUNT; i++) {
      const y = 1 - (i / (COUNT - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      dotPos[i * 3] = Math.cos(i * golden) * r * R;
      dotPos[i * 3 + 1] = y * R;
      dotPos[i * 3 + 2] = Math.sin(i * golden) * r * R;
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

    // Labelled points, spread evenly and kept away from the poles
    const N = data.length;
    const points = data.map((d, i) => {
      const y = N > 1 ? 0.78 - (i / (N - 1)) * 1.56 : 0;
      const r = Math.sqrt(1 - y * y);
      const a = i * golden * 1.0 + 0.6;
      return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r).multiplyScalar(R * 1.01);
    });

    // Glowing nodes, one Points object per category
    const nodeMats = [];
    ["skill", "work", "high"].forEach((cat) => {
      const pos = [];
      const seed = [];
      data.forEach((d, i) => {
        if (d.cat === cat) {
          pos.push(points[i].x, points[i].y, points[i].z);
          seed.push(Math.random());
        }
      });
      if (!pos.length) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("aSeed", new THREE.Float32BufferAttribute(seed, 1));
      const m = new THREE.ShaderMaterial({
        vertexShader: NODE_VERT, fragmentShader: NODE_FRAG,
        uniforms: { uPR: { value: PR }, uTime: { value: 0 }, uColor: { value: colors[catColor[cat]] } },
        transparent: true, depthWrite: false,
      });
      nodeMats.push(m);
      globe.add(new THREE.Points(g, m));
    });

    // Data arcs between labelled points
    const SEG = 64;
    const arcPos = [], arcT = [], arcOff = [], arcSpd = [];
    for (let i = 0; i < N; i++) {
      [5, 7].forEach((step) => {
        const a = points[i];
        const b = points[(i + step) % N];
        const ang = a.angleTo(b);
        if (ang < 0.5 || ang > 2.3 || Math.random() < 0.35) return;
        const lift = R * (1 + 0.22 * ang);
        const mid = a.clone().add(b).normalize().multiplyScalar(R);
        const c1 = a.clone().lerp(mid, 0.5).normalize().multiplyScalar(lift);
        const c2 = b.clone().lerp(mid, 0.5).normalize().multiplyScalar(lift);
        const pts = new THREE.CubicBezierCurve3(a, c1, c2, b).getPoints(SEG);
        const off = Math.random();
        const spd = 0.18 + Math.random() * 0.22;
        for (let k = 0; k < SEG; k++) {
          arcPos.push(pts[k].x, pts[k].y, pts[k].z, pts[k + 1].x, pts[k + 1].y, pts[k + 1].z);
          arcT.push(k / SEG, (k + 1) / SEG);
          arcOff.push(off, off);
          arcSpd.push(spd, spd);
        }
      });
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

    // Atmosphere glow
    const atmoUniforms = { uC2: { value: colors.c2 }, uStrength: { value: 1 } };
    const atmoMat = new THREE.ShaderMaterial({
      vertexShader: ATMO_VERT, fragmentShader: ATMO_FRAG, uniforms: atmoUniforms,
      side: THREE.BackSide, transparent: true, depthWrite: false,
    });
    world.add(new THREE.Mesh(new THREE.SphereGeometry(R * 1.18, 64, 64), atmoMat));

    // Orbit ring with a satellite
    const ringR = R * 1.3;
    const ringPivot = new THREE.Group();
    ringPivot.rotation.x = 1.25;
    ringPivot.rotation.y = 0.35;
    const ringPts = [];
    for (let i = 0; i <= 160; i++) {
      const t = (i / 160) * Math.PI * 2;
      ringPts.push(new THREE.Vector3(Math.cos(t) * ringR, Math.sin(t) * ringR, 0));
    }
    const ringMat = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.3 });
    ringPivot.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(ringPts), ringMat));
    const satMat = new THREE.MeshBasicMaterial();
    const sat = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 16), satMat);
    ringPivot.add(sat);
    world.add(ringPivot);

    // HTML labels
    const labels = data.map((d, i) => {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "g-label " + d.cat;
      el.textContent = d.label;
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        select(i);
      });
      labelLayer.appendChild(el);
      return el;
    });

    // Info card
    const card = document.getElementById("globe-card");
    const cardDefault = card.querySelector(".gc-default");
    const cardDetail = card.querySelector(".gc-detail");
    const catNames = { skill: "Skill", work: "Experience", high: "Highlight" };
    const catVar = { skill: "var(--c2)", work: "var(--c3)", high: "var(--c1)" };
    let selected = -1;
    let focusing = false;
    let targetY = 0;
    let targetX = 0;

    function select(i) {
      const d = data[i];
      selected = i;
      labels.forEach((el, k) => el.classList.toggle("active", k === i));
      card.querySelector(".gc-cat").textContent = catNames[d.cat] || "";
      card.style.setProperty("--cat", catVar[d.cat] || "var(--c2)");
      card.querySelector(".gc-title").textContent = d.label;
      card.querySelector(".gc-text").textContent = d.text;
      const link = card.querySelector(".gc-link");
      if (d.link) {
        link.href = d.link;
        link.hidden = false;
      } else {
        link.hidden = true;
      }
      cardDefault.hidden = true;
      cardDetail.hidden = false;

      // Turn the globe so the point faces the viewer
      const p = points[i];
      let ty = Math.atan2(-p.x, p.z);
      ty += Math.round((rotY - ty) / (Math.PI * 2)) * Math.PI * 2;
      targetY = ty;
      targetX = Math.atan2(p.y, Math.hypot(p.x, p.z));
      focusing = true;
      velX = velY = 0;
    }

    function deselect() {
      selected = -1;
      focusing = false;
      labels.forEach((el) => el.classList.remove("active"));
      cardDetail.hidden = true;
      cardDefault.hidden = false;
    }
    card.querySelector(".gc-close").addEventListener("click", deselect);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && selected >= 0) deselect();
    });

    // Drag to rotate, with momentum
    let rotY = 0.4;
    let rotX = 0.15;
    let velY = 0;
    let velX = 0;
    let dragging = false;
    let hovering = false;
    let lastX = 0;
    let lastY = 0;
    const SENS = 0.0065;

    canvas.addEventListener("pointerdown", (e) => {
      dragging = true;
      focusing = false;
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
      canvas.classList.add("dragging");
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      velY = dx * SENS;
      velX = dy * SENS;
      rotY += velY;
      rotX += velX;
    });
    function endDrag() {
      dragging = false;
      canvas.classList.remove("dragging");
    }
    canvas.addEventListener("pointerup", endDrag);
    canvas.addEventListener("pointercancel", endDrag);
    wrap.addEventListener("pointerenter", () => (hovering = true));
    wrap.addEventListener("pointerleave", () => (hovering = false));

    function applyTheme() {
      const cs = getComputedStyle(document.documentElement);
      colors.c1.set(cs.getPropertyValue("--o1").trim() || "#ffd28a");
      colors.c2.set(cs.getPropertyValue("--o2").trim() || "#ff7a2f");
      colors.c3.set(cs.getPropertyValue("--o3").trim() || "#e23b5a");
      const light = cs.getPropertyValue("--orb-light").trim() === "1";
      const blend = light ? THREE.NormalBlending : THREE.AdditiveBlending;
      [dotMat, arcMat, atmoMat].concat(nodeMats).forEach((m) => {
        m.blending = blend;
        m.needsUpdate = true;
      });
      dotUniforms.uBack.value = light ? 0.16 : 0.12;
      arcUniforms.uBase.value = light ? 0.22 : 0.14;
      atmoUniforms.uStrength.value = light ? 0.55 : 1.0;
      ringMat.color.copy(colors.c2);
      ringMat.opacity = light ? 0.35 : 0.3;
      satMat.color.copy(colors.c3);
    }

    let width = 1;
    let height = 1;
    function resize() {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.position.z = width / height < 0.9 ? 9.6 : 8.2;
      camera.updateProjectionMatrix();
    }

    // Position labels over their 3D points
    const tmp = new THREE.Vector3();
    const center = new THREE.Vector3();
    const toCam = new THREE.Vector3();
    const normal = new THREE.Vector3();
    function placeLabels() {
      scene.updateMatrixWorld();
      center.setFromMatrixPosition(globe.matrixWorld);
      for (let i = 0; i < N; i++) {
        tmp.copy(points[i]).applyMatrix4(globe.matrixWorld);
        normal.copy(tmp).sub(center).normalize();
        toCam.copy(camera.position).sub(tmp).normalize();
        const facing = normal.dot(toCam);
        tmp.project(camera);
        const x = (tmp.x * 0.5 + 0.5) * width;
        const y = (-tmp.y * 0.5 + 0.5) * height;
        const o = Math.max(0, Math.min(1, (facing - 0.05) / 0.3));
        const el = labels[i];
        el.style.transform = "translate3d(" + x.toFixed(1) + "px," + y.toFixed(1) + "px,0) translate(-12px,-50%)";
        el.style.opacity = o.toFixed(2);
        el.style.zIndex = String(100 + Math.round(facing * 100));
        el.classList.toggle("hidden", o < 0.35);
      }
    }

    let running = false;
    let visible = true;
    let last = performance.now();
    let t = 0;
    let satAngle = 0;
    const AUTO = reduceMotion ? 0 : 0.12;

    function frame(now) {
      if (!running) return;
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      t += dt;

      if (focusing) {
        rotY += (targetY - rotY) * 0.08;
        rotX += (targetX - rotX) * 0.08;
      } else if (!dragging) {
        rotY += velY;
        rotX += velX;
        velY *= 0.94;
        velX *= 0.94;
        const idle = Math.abs(velY) < 0.0008 && Math.abs(velX) < 0.0008;
        if (idle && !hovering && selected < 0) rotY += dt * AUTO;
        if (idle) rotX += (0.15 - rotX) * 0.01;
      }
      rotX = Math.max(-1.1, Math.min(1.1, rotX));

      globe.rotation.y = rotY;
      world.rotation.x = rotX;

      arcUniforms.uTime.value = t;
      nodeMats.forEach((m) => (m.uniforms.uTime.value = t));
      satAngle += dt * 0.45;
      sat.position.set(Math.cos(satAngle) * ringR, Math.sin(satAngle) * ringR, 0);

      world.position.y = Math.min(1, scrollY / (innerHeight * 0.9)) * 0.7;

      renderer.render(scene, camera);
      placeLabels();
      requestAnimationFrame(frame);
    }

    function start() {
      if (running || !visible || document.hidden) return;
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
    }).observe(wrap);
    document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));

    applyTheme();
    resize();
    wrap.parentElement.classList.add("orb-ready");
    start();
  }
})();
