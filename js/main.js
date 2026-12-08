// Theme, nav, scroll effects, spotlight cards, tilt, counters, clock, copy email.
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
        // Drop the stagger delay afterwards so hover effects respond instantly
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

  /* Cursor spotlight on glass cards */
  if (finePointer) {
    document.querySelectorAll(".spot").forEach((card) => {
      card.addEventListener("pointermove", (e) => {
        const r = card.getBoundingClientRect();
        card.style.setProperty("--mx", e.clientX - r.left + "px");
        card.style.setProperty("--my", e.clientY - r.top + "px");
      });
    });
  }

  /* 3D tilt on the hero card */
  const tilt = document.getElementById("tilt");
  if (tilt && finePointer && !reduceMotion) {
    const area = tilt.parentElement;
    area.addEventListener("pointermove", (e) => {
      const r = area.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      tilt.style.transform = "rotateY(" + x * 10 + "deg) rotateX(" + -y * 10 + "deg)";
    });
    area.addEventListener("pointerleave", () => {
      tilt.style.transform = "";
    });
  }

  /* Count-up stats */
  const counters = document.querySelectorAll(".count");
  const countObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        countObserver.unobserve(e.target);
        const el = e.target;
        const target = parseFloat(el.dataset.count);
        const decimals = parseInt(el.dataset.decimals || "0", 10);
        const suffix = el.dataset.suffix || "";
        if (reduceMotion) return;
        const start = performance.now();
        const dur = 1400;
        (function step(now) {
          const t = Math.min(1, (now - start) / dur);
          const eased = 1 - Math.pow(1 - t, 4);
          el.textContent = (target * eased).toFixed(decimals) + suffix;
          if (t < 1) requestAnimationFrame(step);
        })(start);
      });
    },
    { threshold: 0.6 }
  );
  counters.forEach((c) => countObserver.observe(c));

  /* Live IST clock */
  const clock = document.getElementById("clock");
  function tick() {
    const t = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Kolkata",
    }).format(new Date());
    clock.textContent = t + " IST";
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
