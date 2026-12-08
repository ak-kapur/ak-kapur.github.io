// Theme toggle, mobile menu, active nav link and scroll reveal.
(function () {
  const root = document.documentElement;

  // Theme: saved choice, else system preference
  if (!localStorage.getItem("theme")) {
    const light = window.matchMedia("(prefers-color-scheme: light)").matches;
    root.setAttribute("data-theme", light ? "light" : "dark");
  }
  document.getElementById("theme-toggle").addEventListener("click", () => {
    const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
    root.setAttribute("data-theme", next);
    localStorage.setItem("theme", next);
  });

  // Mobile menu
  const links = document.getElementById("nav-links");
  document.getElementById("menu-toggle").addEventListener("click", () => {
    links.classList.toggle("open");
  });
  links.querySelectorAll("a").forEach((a) =>
    a.addEventListener("click", () => links.classList.remove("open"))
  );

  // Highlight the nav link of the section in view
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

  // Fade sections in as they scroll into view
  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("visible");
          revealObserver.unobserve(e.target);
        }
      });
    },
    { threshold: 0.12 }
  );
  document.querySelectorAll(".reveal").forEach((el) => revealObserver.observe(el));

  document.getElementById("year").textContent = new Date().getFullYear();
})();
