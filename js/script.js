/* =========================================================================
   MODERN FURNITURES BY AJAY DADA — site logic
   ========================================================================= */
(function () {
  "use strict";

  const CATEGORIES = [
    { label: "Bedroom", key: "categories.bedroom" },
    { label: "Kitchens", key: "categories.kitchens" },
    { label: "Living Room & T.V. Panel", key: "categories.livingrooms" },
    { label: "Wardrobe", key: "categories.wardrobe" },
    { label: "Temple", key: "categories.temple" },
    { label: "Door & Window", key: "categories.doorwindow" },
    { label: "Office", key: "categories.office" },
    { label: "Other's", key: "categories.others" },
  ];

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const state = {
    lang: stored("md_lang") === "hi" ? "hi" : "en",
    theme: stored("md_theme") === "dark" ? "dark" : "light",
    manifest: { all: [], categories: {}, thumbs: {} },
    activeFilter: "all",
    galleryPage: 1,
    galleryPageSize: 12, // divides evenly into 2, 3 and 4 columns
    lightboxList: [],
    lightboxIndex: 0,
  };

  // localStorage can throw (private mode, blocked storage)
  function stored(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function store(key, value) {
    try { localStorage.setItem(key, value); } catch (e) { /* not persisted */ }
  }

  /* ---------------------------------------------------------------------
     MANIFEST
     ------------------------------------------------------------------- */
  async function loadManifest() {
    try {
      const res = await fetch("manifest.json", { cache: "no-cache" });
      if (!res.ok) throw new Error("manifest.json not found");
      const data = await res.json();
      state.manifest = {
        all: data.all || [],
        categories: data.categories || {},
        thumbs: data.thumbs || {},
      };
    } catch (err) {
      console.warn(
        "[Modern Furnitures] Could not load manifest.json — serve this folder over a local " +
          "server (e.g. `python3 -m http.server`) and run `node generate-manifest.mjs`.",
        err
      );
    }
  }

  const categoryImages = (label) => state.manifest.categories[label] || [];
  const thumbFor = (src) => state.manifest.thumbs[src] || src;
  // true once photos are known and this category has none to show
  const isEmpty = (label) => state.manifest.all.length > 0 && !categoryImages(label).length;
  const categoryAction = (label) =>
    `${isEmpty(label) ? "data-enquire" : "data-filter"}="${escapeHtml(label)}"`;

  /* ---------------------------------------------------------------------
     I18N
     ------------------------------------------------------------------- */
  function t(key) {
    return (TRANSLATIONS[state.lang] || TRANSLATIONS.en)[key] || TRANSLATIONS.en[key] || key;
  }

  function pick(obj) {
    if (!obj) return "";
    return obj[state.lang] || obj.en || "";
  }

  function applyLanguage(lang) {
    state.lang = lang;
    store("md_lang", lang);
    document.documentElement.setAttribute("lang", lang);

    const attrs = [
      ["data-i18n", (el, v) => { el.textContent = v; }],
      ["data-i18n-aria", (el, v) => el.setAttribute("aria-label", v)],
      ["data-i18n-alt", (el, v) => el.setAttribute("alt", v)],
      ["data-i18n-title", (el, v) => el.setAttribute("title", v)],
    ];
    attrs.forEach(([attr, apply]) => {
      $$(`[${attr}]`).forEach((el) => apply(el, t(el.getAttribute(attr))));
    });

    $$(".lang-toggle button").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.lang === lang));
    });
    updateControlLabels();

    renderCategories();
    renderFilterBar();
    renderGallery();
    renderMaterials();
    renderStats();
    renderTestimonials();
    renderVideos();
    renderFaq();
    renderFormOptions();
    renderContact();
    moveIndicator();
  }

  /* ---------------------------------------------------------------------
     THEME
     ------------------------------------------------------------------- */
  function applyTheme(theme) {
    state.theme = theme;
    store("md_theme", theme);
    document.documentElement.setAttribute("data-theme", theme);
    $('meta[name="theme-color"]').content = theme === "dark" ? "#000000" : "#ffffff";
    updateControlLabels();
  }

  function updateControlLabels() {
    $("#themeToggle").setAttribute("aria-label", t(state.theme === "dark" ? "a11y.theme.light" : "a11y.theme.dark"));
    const burger = $("#navBurger");
    burger.setAttribute("aria-label", t(burger.getAttribute("aria-expanded") === "true" ? "a11y.menu.close" : "a11y.menu.open"));
  }

  /* ---------------------------------------------------------------------
     CATEGORIES
     ------------------------------------------------------------------- */
  function renderCategories() {
    const covers = SITE_CONFIG.categoryCovers || {};
    $("#categoryGrid").innerHTML = CATEGORIES.map(({ label, key }, i) => {
      const imgs = categoryImages(label);
      const cover = imgs.includes(covers[label]) ? covers[label] : null;
      return `
      <button type="button" class="cat-card${cover ? "" : " cat-plain"}" ${categoryAction(label)} style="--i:${i}">
        ${cover ? `<img src="${escapeHtml(encodeSrc(thumbFor(cover)))}" alt="" width="720" height="720" loading="lazy" decoding="async" />` : ""}
        <span class="cat-body">
          <span class="cat-text">
            <span class="cat-name">${escapeHtml(t(key))}</span>
            <span class="cat-desc">${escapeHtml(t(key + ".d"))}</span>
            <span class="cat-count">${escapeHtml(isEmpty(label) ? t("cta.estimate") : `${imgs.length} ${t("gallery.photos")}`)}</span>
          </span>
          <span class="cat-arrow"><svg class="ico" aria-hidden="true"><use href="#i-arrow"/></svg></span>
        </span>
      </button>`;
    }).join("");

    $("#footerCategories").innerHTML = CATEGORIES.map(
      ({ label, key }) => `<li><button type="button" ${categoryAction(label)}>${escapeHtml(t(key))}</button></li>`
    ).join("");
  }

  /* ---------------------------------------------------------------------
     GALLERY + FILTERS
     ------------------------------------------------------------------- */
  function renderFilterBar() {
    const bar = $("#filterBar");
    if (!bar.children.length) {
      bar.innerHTML = [{ label: "all" }].concat(CATEGORIES)
        .map(({ label }) => `<button type="button" class="filter-chip" data-key="${escapeHtml(label)}"></button>`)
        .join("");
    }
    $$(".filter-chip", bar).forEach((chip) => {
      const cat = CATEGORIES.find((c) => c.label === chip.dataset.key);
      chip.textContent = t(cat ? cat.key : "gallery.all");
      chip.setAttribute("aria-pressed", String(chip.dataset.key === state.activeFilter));
      chip.hidden = Boolean(cat) && isEmpty(cat.label);
    });
  }

  function setFilter(key) {
    state.activeFilter = key;
    state.galleryPage = 1;
    renderFilterBar();
    renderGallery();
    // keep the chosen chip in view on narrow screens without moving the page
    const bar = $("#filterBar");
    const chip = $(`.filter-chip[aria-pressed="true"]`, bar);
    if (chip) bar.scrollTo({ left: chip.offsetLeft - (bar.clientWidth - chip.offsetWidth) / 2, behavior: scrollBehavior() });
  }

  function currentGalleryImages() {
    return state.activeFilter === "all" ? state.manifest.all : categoryImages(state.activeFilter);
  }

  // `furnitures/` and `furnitures_class/` hold separate copies, so a photo in
  // "All" usually has no category of its own.
  function categoryOf(src) {
    return CATEGORIES.find((c) =>
      state.activeFilter === "all" ? categoryImages(c.label).includes(src) : c.label === state.activeFilter
    );
  }
  const labelForImage = (src) => t(categoryOf(src)?.key || "gallery.furniture");

  function galleryItem(src, i, offset) {
    const label = labelForImage(src);
    return `
      <button type="button" class="gallery-item" data-idx="${i}" style="--i:${offset}" aria-label="${escapeHtml(`${t("gallery.view")}: ${label} ${i + 1}`)}">
        <img src="${escapeHtml(encodeSrc(thumbFor(src)))}" alt="${escapeHtml(`${label} — ${t("gallery.by")}, ${i + 1}`)}" width="720" height="900" loading="lazy" decoding="async" />
        ${categoryOf(src) ? `<span class="tag">${escapeHtml(label)}</span>` : ""}
      </button>`;
  }

  // append=true adds only the next page, so existing photos are not rebuilt
  function renderGallery(append = false) {
    const grid = $("#galleryGrid");
    const images = currentGalleryImages();
    const count = Math.min(images.length, state.galleryPageSize * state.galleryPage);
    const from = append ? grid.children.length : 0;

    if (!images.length) {
      grid.innerHTML = `<div class="gallery-empty"><h3>${escapeHtml(t("gallery.empty.title"))}</h3><p>${escapeHtml(t("gallery.empty.text"))}</p></div>`;
    } else {
      const html = images.slice(from, count).map((src, n) => galleryItem(src, from + n, n)).join("");
      if (append) grid.insertAdjacentHTML("beforeend", html);
      else grid.innerHTML = html;
    }

    $("#loadMoreBtn").hidden = count >= images.length;
    $("#galleryStatus").textContent = images.length
      ? t("gallery.count").replace("{n}", count).replace("{total}", images.length)
      : "";
  }

  /* ---------------------------------------------------------------------
     MATERIALS
     ------------------------------------------------------------------- */
  function renderMaterials() {
    $("#materialGrid").innerHTML = SITE_CONFIG.materials
      .map((m, i) => `
      <article class="material-card" style="--i:${i}">
        <div class="material-swatch swatch-${i % 6}" aria-hidden="true"></div>
        <h3>${escapeHtml(m.name)}</h3>
        <p class="material-level">${escapeHtml(pick(m.level))}</p>
        <p class="material-desc">${escapeHtml(pick(m.desc))}</p>
      </article>`)
      .join("");
  }

  /* ---------------------------------------------------------------------
     STATS
     ------------------------------------------------------------------- */
  let statsCounted = false;

  function renderStats() {
    $("#statsGrid").innerHTML = SITE_CONFIG.stats
      .map((s) => {
        const final = escapeHtml(s.end + s.suffix);
        // screen readers get the real figure, not the animation
        return `
      <div class="stat">
        <p class="stat-num"><span aria-hidden="true" data-end="${Number(s.end)}" data-suffix="${escapeHtml(s.suffix)}">${final}</span><span class="sr-only">${final}</span></p>
        <p class="stat-label">${escapeHtml(pick(s.label))}</p>
      </div>`;
      })
      .join("");
  }

  function initStats() {
    const grid = $("#statsGrid");
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || statsCounted) return;
      statsCounted = true;
      io.disconnect();
      if (!reducedMotion.matches) $$("[data-end]", grid).forEach(animateCount);
    }, { threshold: 0.4 });
    io.observe(grid);
  }

  function animateCount(el) {
    const end = Number(el.dataset.end) || 0;
    const suffix = el.dataset.suffix || "";
    const start = performance.now();
    (function tick(now) {
      const progress = Math.min(1, Math.max(0, (now - start) / 1400));
      el.textContent = Math.round((1 - Math.pow(1 - progress, 3)) * end) + suffix;
      if (progress < 1) requestAnimationFrame(tick);
    })(start);
  }

  /* ---------------------------------------------------------------------
     TESTIMONIALS
     ------------------------------------------------------------------- */
  function renderTestimonials() {
    $("#testiGrid").innerHTML = SITE_CONFIG.testimonials
      .map((item, i) => {
        const rating = Math.min(5, Math.max(0, Math.round(item.rating || 0)));
        const avatar = item.photo
          ? `<img src="${escapeHtml(encodeSrc(item.photo))}" alt="" width="44" height="44" loading="lazy" />`
          : escapeHtml((item.name || "?").charAt(0));
        return `
        <figure class="testi-card" style="--i:${i}">
          ${rating ? `<p class="testi-stars" role="img" aria-label="${rating} / 5">${"★".repeat(rating)}</p>` : ""}
          <blockquote>${escapeHtml(pick(item.text))}</blockquote>
          <figcaption>
            <span class="testi-avatar" aria-hidden="true">${avatar}</span>
            <span><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.city)}</small></span>
          </figcaption>
        </figure>`;
      })
      .join("");
  }

  /* ---------------------------------------------------------------------
     VIDEOS — only posters load until the visitor presses play
     ------------------------------------------------------------------- */
  function youtubeId(url) {
    const match = url.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([A-Za-z0-9_-]{6,})/);
    return match ? match[1] : null;
  }

  function renderVideos() {
    const grid = $("#videoGrid");
    const videos = SITE_CONFIG.videos || [];
    if (!videos.length) {
      grid.innerHTML = `<p class="video-empty">${escapeHtml(t("videos.empty"))}</p>`;
      return;
    }

    // build once; a language change must not stop a playing video
    if (!grid.children.length) {
      grid.innerHTML = videos
        .map((v, i) => {
          const id = v.youtube ? youtubeId(v.youtube) : null;
          if (!id && !v.file) return "";
          const poster = id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : encodeSrc(v.poster || "");
          return `
          <article class="video-card ${id ? "video-landscape" : "video-portrait"}" data-video="${i}" style="--i:${i}">
            <div class="video-frame">
              <button type="button" class="video-play">
                ${poster ? `<img src="${escapeHtml(poster)}" alt="" width="540" height="960" loading="lazy" decoding="async" />` : ""}
                <span class="play-disc"><svg class="ico" aria-hidden="true"><use href="#i-play"/></svg></span>
              </button>
            </div>
            <div class="video-details"><p class="video-number"></p><h3></h3><p class="video-caption"></p></div>
          </article>`;
        })
        .join("");
    }

    $$(".video-card", grid).forEach((card) => {
      const i = Number(card.dataset.video);
      const title = pick(videos[i].title);
      $(".video-number", card).textContent = `${String(i + 1).padStart(2, "0")} / ${t("videos.label")}`;
      $("h3", card).textContent = title;
      $(".video-caption", card).textContent = t("videos.caption");
      $(".video-play", card)?.setAttribute("aria-label", `${t("videos.play")}: ${title}`);
    });
  }

  function playVideo(card) {
    const v = SITE_CONFIG.videos[Number(card.dataset.video)];
    const id = v.youtube ? youtubeId(v.youtube) : null;
    const media = document.createElement(id ? "iframe" : "video");
    if (id) {
      media.src = `https://www.youtube.com/embed/${id}?autoplay=1&playsinline=1`;
      media.allow = "accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture";
      media.allowFullscreen = true;
      media.title = pick(v.title);
    } else {
      media.src = encodeSrc(v.file);
      media.controls = true;
      media.playsInline = true;
      media.poster = encodeSrc(v.poster || "");
      media.setAttribute("aria-label", pick(v.title));
      media.addEventListener("playing", () => card.classList.remove("loading"));
      card.classList.add("loading");
    }
    $(".video-frame", card).replaceChildren(media);
    if (!id) media.play().catch(() => card.classList.remove("loading"));
    media.focus();
  }

  /* ---------------------------------------------------------------------
     FAQ
     ------------------------------------------------------------------- */
  function renderFaq() {
    const list = $("#faqList");
    const open = $$("details", list).findIndex((d) => d.open);
    list.innerHTML = SITE_CONFIG.faqs
      .map((f, i) => `
      <details class="faq-item" name="furniture-faq"${i === open ? " open" : ""}>
        <summary><span>${escapeHtml(pick(f.q))}</span><span class="plus" aria-hidden="true"></span></summary>
        <p>${escapeHtml(pick(f.a))}</p>
      </details>`)
      .join("");
  }

  /* ---------------------------------------------------------------------
     CONTACT (all links come from config.js)
     ------------------------------------------------------------------- */
  const waUrl = (message) =>
    `https://wa.me/${SITE_CONFIG.whatsappNumber}?text=${encodeURIComponent(message)}`;

  function renderContact() {
    const wa = waUrl(SITE_CONFIG.whatsappMessage);
    $$("[data-wa]").forEach((el) => { el.href = wa; });
    $$("[data-tel]").forEach((el) => { el.href = `tel:${SITE_CONFIG.phoneDial}`; });
    $$("[data-phone-text]").forEach((el) => { el.textContent = SITE_CONFIG.phoneDisplay; });
    $$("[data-map]").forEach((el) => { el.href = SITE_CONFIG.mapsShareLink; });
    $$("[data-social]").forEach((el) => {
      const url = SITE_CONFIG[el.dataset.social];
      el.hidden = !url;
      if (url) el.href = url;
    });
    const lines = pick(SITE_CONFIG.addressLines) || [];
    $$("[data-address]").forEach((el) => { el.textContent = lines.join(", "); });
  }

  function initMap() {
    const frame = $("#mapFrame");
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      frame.src = SITE_CONFIG.mapsEmbedSrc;
      io.disconnect();
    }, { rootMargin: "400px" });
    io.observe(frame);
  }

  /* ---------------------------------------------------------------------
     ENQUIRY FORM — composes a WhatsApp message, nothing is stored or sent here
     ------------------------------------------------------------------- */
  function renderFormOptions() {
    const select = $("#formCategory");
    const value = select.value;
    select.innerHTML = CATEGORIES.map(
      ({ label, key }) => `<option value="${escapeHtml(label)}">${escapeHtml(t(key))}</option>`
    ).join("");
    if (value) select.value = value;
  }

  function initForm() {
    const form = $("#enquiryForm");
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const data = new FormData(form);
      const field = (name) => String(data.get(name) || "").trim();
      const nameInput = form.elements.name;
      nameInput.value = nameInput.value.trim();
      if (!form.reportValidity()) return;

      const category = CATEGORIES.find((c) => c.label === field("category"));
      const lines = [
        t("form.msg.intro"),
        `${t("form.msg.name")}: ${field("name")}`,
        field("phone") && `${t("form.msg.phone")}: ${field("phone")}`,
        category && `${t("form.msg.category")}: ${t(category.key)}`,
        field("requirements") && `${t("form.msg.requirements")}: ${field("requirements")}`,
      ].filter(Boolean);
      const url = waUrl(lines.join("\n"));

      $("#formFallback").href = url;
      $("#formStatus").hidden = false;
      window.open(url, "_blank", "noopener");
    });
  }

  /* ---------------------------------------------------------------------
     LIGHTBOX (native <dialog>: focus trap and Escape come with it)
     ------------------------------------------------------------------- */
  let lightboxTrigger = null;

  function openLightbox(list, index) {
    lightboxTrigger = document.activeElement;
    state.lightboxList = list;
    state.lightboxIndex = index;
    updateLightboxImage();
    $("#lightbox").showModal();
    document.documentElement.classList.add("locked");
  }

  function updateLightboxImage() {
    const list = state.lightboxList;
    if (!list.length) return;
    const src = list[state.lightboxIndex];
    const caption = `${labelForImage(src)} — ${state.lightboxIndex + 1} / ${list.length}`;
    const img = $("#lightboxImg");
    img.src = encodeSrc(src);
    img.alt = caption;
    $("#lightboxCaption").textContent = caption;
    // preload neighbours so stepping feels instant
    [1, -1].forEach((d) => { new Image().src = encodeSrc(list[(state.lightboxIndex + d + list.length) % list.length]); });
  }

  function lightboxStep(dir) {
    const len = state.lightboxList.length;
    if (!len) return;
    state.lightboxIndex = (state.lightboxIndex + dir + len) % len;
    updateLightboxImage();
  }

  function initLightbox() {
    const box = $("#lightbox");
    $("#lightboxClose").addEventListener("click", () => box.close());
    $("#lightboxPrev").addEventListener("click", () => lightboxStep(-1));
    $("#lightboxNext").addEventListener("click", () => lightboxStep(1));
    box.addEventListener("click", (e) => {
      if (e.target === box || e.target.tagName === "FIGURE") box.close();
    });
    box.addEventListener("close", () => {
      document.documentElement.classList.remove("locked");
      lightboxTrigger?.focus();
    });
    box.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") lightboxStep(-1);
      if (e.key === "ArrowRight") lightboxStep(1);
    });
    let startX = null;
    box.addEventListener("touchstart", (e) => { startX = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
    box.addEventListener("touchend", (e) => {
      if (startX === null) return;
      const dx = e.changedTouches[0].clientX - startX;
      if (Math.abs(dx) > 48) lightboxStep(dx < 0 ? 1 : -1);
      startX = null;
    }, { passive: true });
  }

  /* ---------------------------------------------------------------------
     NAVIGATION
     ------------------------------------------------------------------- */
  let activeSection = null;

  function moveIndicator() {
    const indicator = $("#navIndicator");
    $$("#navLinks a").forEach((a) => {
      if (a.hash === `#${activeSection}`) {
        a.setAttribute("aria-current", "true");
        indicator.style.width = `${a.offsetWidth}px`;
        indicator.style.transform = `translateX(${a.parentElement.offsetLeft}px)`;
      } else a.removeAttribute("aria-current");
    });
    indicator.style.opacity = $("#navLinks a[aria-current]") ? "1" : "0";
  }

  function setMenu(open) {
    $("#mobileNav").classList.toggle("open", open);
    $("#siteNav").classList.toggle("menu-open", open);
    document.documentElement.classList.toggle("locked", open);
    $("#navBurger").setAttribute("aria-expanded", String(open));
    $("#main").inert = open;
    $("#footer").inert = open;
    updateControlLabels();
  }

  const menuOpen = () => $("#mobileNav").classList.contains("open");

  function initNav() {
    $("#navBurger").addEventListener("click", () => setMenu(!menuOpen()));
    $("#siteNav").addEventListener("click", (e) => {
      if (menuOpen() && e.target.closest("a")) setMenu(false);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && menuOpen()) {
        setMenu(false);
        $("#navBurger").focus();
      }
    });
    window.matchMedia("(min-width: 1280px)").addEventListener("change", (e) => {
      if (e.matches && menuOpen()) setMenu(false);
      moveIndicator();
    });
    window.addEventListener("resize", moveIndicator);
    document.fonts?.ready.then(moveIndicator);

    // the section crossing the middle of the screen is the current one
    const spy = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) activeSection = entry.target.id;
        else if (activeSection === entry.target.id) activeSection = null;
      });
      moveIndicator();
    }, { rootMargin: "-45% 0px -54% 0px" });
    $$("main > section").forEach((s) => spy.observe(s));

    // floating call/WhatsApp: hidden where the page already shows those actions
    const fabs = $(".fab-stack");
    const covering = new Set();
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => covering[e.isIntersecting ? "add" : "delete"](e.target));
      fabs.hidden = covering.size > 0;
    });
    [$("#top"), $("#enquiry"), $("#contact"), $("#footer")].forEach((el) => io.observe(el));
  }

  /* ---------------------------------------------------------------------
     SCROLL REVEAL
     ------------------------------------------------------------------- */
  function initReveal() {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        // also reveal anything already scrolled past (anchor jumps)
        if (entry.isIntersecting || entry.boundingClientRect.top < 0) {
          entry.target.classList.add("in");
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: "0px 0px -6% 0px" });
    $$(".reveal").forEach((el) => io.observe(el));
  }

  /* ---------------------------------------------------------------------
     UTIL
     ------------------------------------------------------------------- */
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // manifest paths contain spaces, "&" and "'"
  function encodeSrc(path) {
    return encodeURI(path);
  }

  const scrollBehavior = () => (reducedMotion.matches ? "auto" : "smooth");

  /* ---------------------------------------------------------------------
     INIT — listeners are bound once, here
     ------------------------------------------------------------------- */
  async function init() {
    $("#year").textContent = new Date().getFullYear();
    applyTheme(state.theme);
    initNav();
    initLightbox();
    initForm();

    document.addEventListener("click", (e) => {
      const lang = e.target.closest(".lang-toggle button");
      const filterLink = e.target.closest("[data-filter]");
      const chip = e.target.closest(".filter-chip");
      const enquire = e.target.closest("[data-enquire]");
      const item = e.target.closest(".gallery-item");
      const play = e.target.closest(".video-play");
      if (lang) applyLanguage(lang.dataset.lang);
      else if (enquire) {
        $("#formCategory").value = enquire.dataset.enquire;
        $("#enquiry").scrollIntoView({ behavior: scrollBehavior() });
        $("#formCategory").focus({ preventScroll: true });
      } else if (filterLink) {
        setFilter(filterLink.dataset.filter);
        $("#gallery").scrollIntoView({ behavior: scrollBehavior() });
        $(`.filter-chip[aria-pressed="true"]`).focus({ preventScroll: true });
      } else if (chip) setFilter(chip.dataset.key);
      else if (item) openLightbox(currentGalleryImages(), Number(item.dataset.idx));
      else if (play) playVideo(play.closest(".video-card"));
    });
    $("#themeToggle").addEventListener("click", () => applyTheme(state.theme === "dark" ? "light" : "dark"));
    $("#loadMoreBtn").addEventListener("click", () => {
      const first = $("#galleryGrid").children.length;
      state.galleryPage += 1;
      renderGallery(true);
      if ($("#loadMoreBtn").hidden) $("#galleryGrid").children[first]?.focus({ preventScroll: true });
    });
    // one video at a time ("play" does not bubble, hence capture)
    document.addEventListener("play", (e) => {
      $$("video").forEach((v) => { if (v !== e.target) v.pause(); });
    }, true);
    // hide a photo that fails to load rather than showing a broken icon
    $("#galleryGrid").addEventListener("error", (e) => {
      e.target.closest(".gallery-item")?.setAttribute("hidden", "");
    }, true);

    // translated static text and links first, so nothing waits on the manifest
    applyLanguage(state.lang);
    initReveal();
    initStats();
    initMap();

    await loadManifest();
    renderCategories();
    renderFilterBar();
    renderGallery();
  }

  init();
})();
