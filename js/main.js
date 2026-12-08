// Theme, nav, scroll effects, spotlight + 3D tilt cards, tag sphere, counters, clock, copy email.
(function () {
  const root = document.documentElement;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(pointer: fine)").matches;

  /* Theme toggle */
  document.getElementById("theme-toggle").addEventListener("click", () => {
    const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
    root.setAttribute("data-theme", next);
    localStorage.setItem("theme", next);
  });

  /* Mobile menu */
  const links = document.getElementById("nav-links");
  const menuBtn = document.getElementById("menu-toggle");
  menuBtn.addEventListener("click", () => {
    const open = links.classList.toggle("open");
    menuBtn.setAttribute("aria-expanded", String(open));
  });
  links.querySelectorAll("a").forEach((a) =>
    a.addEventListener("click", () => {
      links.classList.remove("open");
      menuBtn.setAttribute("aria-expanded", "false");
    })
  );

  /* Active nav link for the section in view */
  const navMap = new Map(
    [...links.querySelectorAll("a")].map((a) => [a.getAttribute("href").slice(1), a])
  );
  const sectionObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        navMap.forEach((a) => a.classList.remove("active"));
        const a = navMap.get(e.target.id);
        if (a) a.classList.add("active");
      });
    },
    { rootMargin: "-45% 0px -50% 0px" }
  );
  document.querySelectorAll("section[id]").forEach((s) => sectionObserver.observe(s));

  /* Reveal on scroll, staggered among siblings */
  const reveals = document.querySelectorAll(".reveal");
  const groups = new Map();
  reveals.forEach((el) => {
    const i = groups.get(el.parentElement) || 0;
    groups.set(el.parentElement, i + 1);
    el.style.setProperty("--d", Math.min(i, 6) * 90 + "ms");
  });
  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        const el = e.target;
        el.classList.add("visible");
        revealObserver.unobserve(el);
        setTimeout(() => el.style.setProperty("--d", "0ms"), 1500);
      });
    },
    { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
  );
  reveals.forEach((el) => revealObserver.observe(el));

  /* Scroll progress, nav state and timeline fill */
  const progress = document.querySelector(".progress");
  const nav = document.querySelector(".nav");
  const timeline = document.getElementById("timeline");
  let ticking = false;
  function onScroll() {
    const max = document.documentElement.scrollHeight - innerHeight;
    progress.style.transform = "scaleX(" + (max > 0 ? scrollY / max : 0) + ")";
    nav.classList.toggle("scrolled", scrollY > 20);
    const r = timeline.getBoundingClientRect();
    const fill = (innerHeight * 0.7 - r.top) / r.height;
    timeline.style.setProperty("--fill", Math.max(0, Math.min(1, fill)).toFixed(3));
    ticking = false;
  }
  addEventListener("scroll", () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(onScroll);
    }
  }, { passive: true });
  addEventListener("resize", onScroll);
  onScroll();

  if (finePointer) {
    /* Cursor spotlight on glass cards */
    document.querySelectorAll(".spot").forEach((card) => {
      card.addEventListener("pointermove", (e) => {
        const r = card.getBoundingClientRect();
        card.style.setProperty("--mx", e.clientX - r.left + "px");
        card.style.setProperty("--my", e.clientY - r.top + "px");
      });
    });

    if (!reduceMotion) {
      /* Soft glow that trails the cursor */
      const glow = document.querySelector(".cursor-glow");
      let gx = innerWidth / 2, gy = innerHeight / 2, tx = gx, ty = gy, glowOn = false;
      addEventListener("pointermove", (e) => {
        tx = e.clientX;
        ty = e.clientY;
        if (!glowOn) {
          glowOn = true;
          glow.classList.add("on");
          requestAnimationFrame(moveGlow);
        }
      }, { passive: true });
      document.addEventListener("pointerleave", () => {
        glowOn = false;
        glow.classList.remove("on");
      });
      function moveGlow() {
        gx += (tx - gx) * 0.12;
        gy += (ty - gy) * 0.12;
        glow.style.transform = "translate(" + gx + "px," + gy + "px)";
        if (glowOn) requestAnimationFrame(moveGlow);
      }

      /* 3D tilt */
      document.querySelectorAll("[data-tilt]").forEach((el) => {
        const max = el.dataset.tilt === "soft" ? 4 : 9;
        el.addEventListener("pointermove", (e) => {
          const r = el.getBoundingClientRect();
          const x = (e.clientX - r.left) / r.width - 0.5;
          const y = (e.clientY - r.top) / r.height - 0.5;
          el.style.transition = "transform 0.12s ease-out";
          el.style.transform =
            "perspective(1000px) rotateX(" + (-y * max).toFixed(2) + "deg) rotateY(" + (x * max).toFixed(2) + "deg) translateY(-4px)";
        });
        el.addEventListener("pointerleave", () => {
          el.style.transition = "transform 0.6s cubic-bezier(0.2, 0.8, 0.2, 1)";
          el.style.transform = "";
        });
      });

      /* Magnetic buttons */
      document.querySelectorAll(".magnetic").forEach((btn) => {
        btn.addEventListener("pointermove", (e) => {
          const r = btn.getBoundingClientRect();
          const x = e.clientX - r.left - r.width / 2;
          const y = e.clientY - r.top - r.height / 2;
          btn.style.transform = "translate(" + x * 0.25 + "px," + y * 0.35 + "px)";
        });
        btn.addEventListener("pointerleave", () => {
          btn.style.transform = "";
        });
      });
    }
  }

  /* 3D tag sphere */
  const sphere = document.getElementById("tagsphere");
  if (sphere) {
    const tags = [...sphere.children];
    const n = tags.length;
    const golden = Math.PI * (3 - Math.sqrt(5));
    const pts = tags.map((_, i) => {
      const y = 1 - (i / (n - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      return { x: Math.cos(i * golden) * r, y, z: Math.sin(i * golden) * r };
    });
    let ax = 0.3, ay = 0, vx = 0.0025, vy = 0.004, radius = 120, running = false;
    let pointerX = 0, pointerY = 0, inside = false;

    function measure() {
      radius = Math.min(sphere.clientWidth, sphere.clientHeight) * 0.42;
    }
    measure();
    new ResizeObserver(measure).observe(sphere);

    sphere.addEventListener("pointermove", (e) => {
      const r = sphere.getBoundingClientRect();
      pointerX = (e.clientX - r.left) / r.width - 0.5;
      pointerY = (e.clientY - r.top) / r.height - 0.5;
      inside = true;
    });
    sphere.addEventListener("pointerleave", () => (inside = false));

    function render() {
      const cx = Math.cos(ax), sx = Math.sin(ax), cy = Math.cos(ay), sy = Math.sin(ay);
      for (let i = 0; i < n; i++) {
        const p = pts[i];
        // rotate around Y, then X
        const x1 = p.x * cy + p.z * sy;
        const z1 = -p.x * sy + p.z * cy;
        const y2 = p.y * cx - z1 * sx;
        const z2 = p.y * sx + z1 * cx;
        const depth = (z2 + 1) / 2; // 0 back, 1 front
        const s = 0.6 + depth * 0.55;
        const el = tags[i];
        el.style.transform =
          "translate(-50%,-50%) translate3d(" + (x1 * radius).toFixed(1) + "px," + (y2 * radius).toFixed(1) + "px,0) scale(" + s.toFixed(3) + ")";
        el.style.opacity = (0.25 + depth * 0.75).toFixed(2);
        el.style.zIndex = Math.round(depth * 100);
        el.style.filter = depth < 0.35 ? "blur(1px)" : "none";
      }
    }
    function loop() {
      if (!running) return;
      const targetVy = inside ? pointerX * 0.03 : 0.004;
      const targetVx = inside ? -pointerY * 0.03 : 0.0015;
      vy += (targetVy - vy) * 0.05;
      vx += (targetVx - vx) * 0.05;
      ay += vy;
      ax += vx;
      render();
      requestAnimationFrame(loop);
    }
    render();
    if (!reduceMotion) {
      new IntersectionObserver((entries) => {
        const vis = entries[0].isIntersecting;
        if (vis && !running) {
          running = true;
          requestAnimationFrame(loop);
        } else if (!vis) {
          running = false;
        }
      }).observe(sphere);
    }
  }

  /* Count-up stats */
  const countObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        countObserver.unobserve(e.target);
        if (reduceMotion) return;
        const el = e.target;
        const target = parseFloat(el.dataset.count);
        const decimals = parseInt(el.dataset.decimals || "0", 10);
        const suffix = el.dataset.suffix || "";
        const start = performance.now();
        (function step(now) {
          const t = Math.min(1, (now - start) / 1400);
          const eased = 1 - Math.pow(1 - t, 4);
          el.textContent = (target * eased).toFixed(decimals) + suffix;
          if (t < 1) requestAnimationFrame(step);
        })(start);
      });
    },
    { threshold: 0.6 }
  );
  document.querySelectorAll(".count").forEach((c) => countObserver.observe(c));

  /* Live IST clock */
  const clock = document.getElementById("clock");
  function tick() {
    clock.textContent =
      new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date()) + " IST";
  }
  tick();
  setInterval(tick, 30000);

  /* Copy email */
  const copyBtn = document.getElementById("copy-email");
  copyBtn.addEventListener("click", async () => {
    const label = copyBtn.querySelector("span");
    try {
      await navigator.clipboard.writeText(copyBtn.dataset.email);
      label.textContent = "Copied!";
    } catch (err) {
      label.textContent = copyBtn.dataset.email;
    }
    copyBtn.classList.add("copied");
    setTimeout(() => {
      label.textContent = "Copy email";
      copyBtn.classList.remove("copied");
    }, 2000);
  });

  document.getElementById("year").textContent = new Date().getFullYear();
})();
