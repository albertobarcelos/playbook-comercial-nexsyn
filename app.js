(function () {
  "use strict";

  const CONFIG = window.BOOK_CONFIG;
  const PAGE_RATIO = 1199 / 1312; // Proporção exata das páginas do Playbook

  const flipbookEl = document.getElementById("flipbook");
  const bookStageEl = document.getElementById("bookStage");
  const bookZoomLayerEl = document.getElementById("bookZoomLayer");
  const bookWrapperEl = document.getElementById("bookWrapper");
  const coverHintEl = document.getElementById("coverHint");

  const btnPrev = document.getElementById("btnPrev");
  const btnNext = document.getElementById("btnNext");
  const btnSidePrev = document.getElementById("btnSidePrev");
  const btnSideNext = document.getElementById("btnSideNext");
  const navLabel = document.getElementById("navLabel");
  const navDots = document.getElementById("navDots");

  const btnZoomReset = document.getElementById("btnZoomReset");
  const zoomBadgeText = document.getElementById("zoomBadgeText");

  const btnToc = document.getElementById("btnToc");
  const tocDrawer = document.getElementById("tocDrawer");
  const tocDrawerList = document.getElementById("tocDrawerList");

  const btnSound = document.getElementById("btnSound");
  const iconSoundOn = document.getElementById("iconSoundOn");
  const iconSoundOff = document.getElementById("iconSoundOff");
  const soundLabel = document.getElementById("soundLabel");

  const btnFullscreen = document.getElementById("btnFullscreen");

  let pageFlip = null;
  let pageMeta = [];
  let lastSoundTs = 0;
  let hasFlippedOnce = false;
  let currentOrientation = "landscape";

  // Estado do zoom nativo direto no livro (mouse + pinch com 2 dedos no celular)
  const DEFAULT_CLICK_ZOOM = 1.85;
  const MIN_ZOOM = 1;
  const MAX_ZOOM = 3.2;
  let zoomScale = 1;
  let panX = 0;
  let panY = 0;
  let pointerDown = false;
  let pointerType = "mouse";
  let didDrag = false;
  let downClientX = 0;
  let downClientY = 0;
  let startPanX = 0;
  let startPanY = 0;
  let lastViewportWidth = window.innerWidth;
  let lastViewportHeight = window.innerHeight;

  // Multi-touch (pinch-to-zoom com 2 dedos)
  const activePointers = new Map();
  let isPinching = false;
  let wasPinching = false;
  let pinchStartDist = 0;
  let pinchStartScale = 1;
  let pinchStartPanX = 0;
  let pinchStartPanY = 0;
  let pinchStartMidX = 0;
  let pinchStartMidY = 0;

  /* ------------------------------------------------------------------------
     Utilitários
     ------------------------------------------------------------------------ */
  function triggerPaperSound(isHard) {
    const now = Date.now();
    if (now - lastSoundTs < 180) return;
    lastSoundTs = now;
    if (window.paperSound) {
      window.paperSound.playFlip(isHard);
    }
  }

  function encodeAssetPath(path) {
    return encodeURI(path);
  }

  /* ------------------------------------------------------------------------
     Zoom Nativo Direto no Livro (Click-to-Zoom + Pan + Wheel)
     ------------------------------------------------------------------------ */
  function clampPan(nextX, nextY, scale) {
    if (scale <= 1.01) return { x: 0, y: 0 };
    const stageRect = bookStageEl.getBoundingClientRect();
    const maxOffsetX = (stageRect.width * (scale - 1)) * 0.62;
    const maxOffsetY = (stageRect.height * (scale - 1)) * 0.62;
    return {
      x: Math.max(-maxOffsetX, Math.min(maxOffsetX, nextX)),
      y: Math.max(-maxOffsetY, Math.min(maxOffsetY, nextY))
    };
  }

  function applyBookTransform() {
    const clamped = clampPan(panX, panY, zoomScale);
    panX = clamped.x;
    panY = clamped.y;

    bookZoomLayerEl.style.transform = `translate3d(${panX}px, ${panY}px, 0) scale(${zoomScale})`;
    const isZoomed = zoomScale > 1.01;
    bookZoomLayerEl.classList.toggle("is-zoomed", isZoomed);
    btnZoomReset.classList.toggle("is-visible", isZoomed);
    zoomBadgeText.textContent = `${Math.round(zoomScale * 100)}%`;
  }

  function resetBookZoom() {
    zoomScale = 1;
    panX = 0;
    panY = 0;
    bookZoomLayerEl.classList.remove("is-dragging");
    applyBookTransform();
  }

  function zoomToPoint(targetScale, clientX, clientY) {
    const stageRect = bookStageEl.getBoundingClientRect();
    const centerX = stageRect.left + stageRect.width / 2;
    const centerY = stageRect.top + stageRect.height / 2;

    // Coordenada relativa ao centro do palco antes do novo zoom
    const dx = clientX - centerX;
    const dy = clientY - centerY;

    const prevScale = zoomScale;
    const nextScale = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, targetScale));

    if (nextScale <= 1.02) {
      resetBookZoom();
      return;
    }

    // Mantém o ponto clicado centralizado / sob o cursor ao ampliar
    const ratio = nextScale / prevScale;
    panX = (panX - dx) * ratio + dx * 0.18;
    panY = (panY - dy) * ratio + dy * 0.18;
    zoomScale = nextScale;
    applyBookTransform();
  }

  function getTwoPointerMetrics() {
    const pts = Array.from(activePointers.values());
    const dx = pts[1].x - pts[0].x;
    const dy = pts[1].y - pts[0].y;
    return {
      dist: Math.hypot(dx, dy) || 1,
      midX: (pts[0].x + pts[1].x) / 2,
      midY: (pts[0].y + pts[1].y) / 2
    };
  }

  // Eventos de mouse/toque para zoom, pinch com 2 dedos, arraste e swipe no celular
  bookZoomLayerEl.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    // Deixa botões, links e a lista rolável do Sumário funcionarem nativamente (com 1 dedo)
    if (activePointers.size === 0 && e.target.closest("button, a, .toc-list")) return;

    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    bookZoomLayerEl.setPointerCapture?.(e.pointerId);

    // 2 dedos na tela → inicia pinch-to-zoom fluido
    if (activePointers.size === 2) {
      const m = getTwoPointerMetrics();
      isPinching = true;
      wasPinching = true;
      pointerDown = false;
      didDrag = true;
      pinchStartDist = m.dist;
      pinchStartScale = zoomScale;
      pinchStartPanX = panX;
      pinchStartPanY = panY;
      pinchStartMidX = m.midX;
      pinchStartMidY = m.midY;
      bookZoomLayerEl.classList.add("is-dragging");
      return;
    }

    if (activePointers.size === 1) {
      pointerDown = true;
      pointerType = e.pointerType || "mouse";
      didDrag = false;
      wasPinching = false;
      downClientX = e.clientX;
      downClientY = e.clientY;
      startPanX = panX;
      startPanY = panY;

      if (zoomScale > 1.01) {
        bookZoomLayerEl.classList.add("is-dragging");
      }
    }
  });

  bookZoomLayerEl.addEventListener("pointermove", (e) => {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Pinch-to-zoom com 2 dedos em tempo real
    if (isPinching && activePointers.size >= 2) {
      const m = getTwoPointerMetrics();
      const stageRect = bookStageEl.getBoundingClientRect();
      const centerX = stageRect.left + stageRect.width / 2;
      const centerY = stageRect.top + stageRect.height / 2;

      const nextScale = Math.max(
        MIN_ZOOM,
        Math.min(MAX_ZOOM, pinchStartScale * (m.dist / pinchStartDist))
      );

      if (nextScale <= 1.01) {
        zoomScale = 1;
        panX = 0;
        panY = 0;
      } else {
        const ratio = nextScale / pinchStartScale;
        const startRelX = pinchStartMidX - centerX;
        const startRelY = pinchStartMidY - centerY;
        const moveMidX = m.midX - pinchStartMidX;
        const moveMidY = m.midY - pinchStartMidY;

        zoomScale = nextScale;
        panX = (pinchStartPanX - startRelX) * ratio + startRelX + moveMidX;
        panY = (pinchStartPanY - startRelY) * ratio + startRelY + moveMidY;
      }

      applyBookTransform();
      return;
    }

    if (!pointerDown) return;
    const moveX = e.clientX - downClientX;
    const moveY = e.clientY - downClientY;

    if (Math.hypot(moveX, moveY) > 6) {
      didDrag = true;
    }

    if (zoomScale > 1.01 && didDrag) {
      panX = startPanX + moveX;
      panY = startPanY + moveY;
      applyBookTransform();
    }
  });

  function handlePointerEnd(e) {
    if (bookZoomLayerEl.hasPointerCapture?.(e.pointerId)) {
      bookZoomLayerEl.releasePointerCapture(e.pointerId);
    }
    const hadPointer = activePointers.delete(e.pointerId);
    if (!hadPointer) return;

    // Se saiu de 2 dedos para 1 dedo, continua pan suavemente sem pular
    if (isPinching && activePointers.size === 1) {
      isPinching = false;
      const remaining = Array.from(activePointers.values())[0];
      pointerDown = true;
      didDrag = true;
      downClientX = remaining.x;
      downClientY = remaining.y;
      startPanX = panX;
      startPanY = panY;
      return;
    }

    if (activePointers.size === 0) {
      bookZoomLayerEl.classList.remove("is-dragging");
      if (isPinching || wasPinching) {
        isPinching = false;
        wasPinching = false;
        pointerDown = false;
        if (zoomScale < 1.06) {
          resetBookZoom();
        }
        return;
      }
    }

    if (!pointerDown) return;
    pointerDown = false;

    const moveX = e.clientX - downClientX;
    const moveY = e.clientY - downClientY;

    // No celular/tablet (touch), passar o dedo horizontalmente vira a página
    if (pointerType === "touch" && zoomScale <= 1.01) {
      if (Math.abs(moveX) >= 40 && Math.abs(moveX) > Math.abs(moveY) * 1.2) {
        if (moveX < 0) {
          flipNextPage();
        } else {
          flipPrevPage();
        }
        return;
      }
    }

    // Clique/toque limpo (sem arrastar): alterna zoom diretamente no livro
    if (!didDrag && !e.target.closest("button, a, .toc-list")) {
      if (zoomScale <= 1.01) {
        if (pointerType === "touch" && e.target.closest(".page--editorial")) return;
        zoomToPoint(DEFAULT_CLICK_ZOOM, e.clientX, e.clientY);
      } else {
        resetBookZoom();
      }
    }
  }

  bookZoomLayerEl.addEventListener("pointerup", handlePointerEnd);
  bookZoomLayerEl.addEventListener("pointercancel", handlePointerEnd);

  // Scroll do mouse para ajustar o nível de zoom suavemente
  bookStageEl.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.22 : -0.22;
      const next = Number((zoomScale + delta).toFixed(2));
      zoomToPoint(next, e.clientX, e.clientY);
    },
    { passive: false }
  );

  btnZoomReset.addEventListener("click", resetBookZoom);

  function getChapterImages(ch) {
    if (Array.isArray(ch.images) && ch.images.length > 0) return ch.images;
    return ch.image ? [ch.image] : [];
  }

  function getChapterStartPages() {
    let cursor = 2; // Page 0 = Capa, Page 1 = Sumário
    return CONFIG.chapters.map((ch) => {
      const startPage = cursor;
      const count = getChapterImages(ch).length;
      cursor += count;
      return { chapter: ch, startPage, pageCount: count };
    });
  }

  /* ------------------------------------------------------------------------
     Montagem das Páginas do Livro
     ------------------------------------------------------------------------ */
  function buildBookPages() {
    flipbookEl.innerHTML = "";
    pageMeta = [];

    const chapterEntries = getChapterStartPages();
    const totalChapterPages = chapterEntries.reduce((sum, item) => sum + item.pageCount, 0);

    // 1. Capa Dura Frontal (Page 0)
    const frontCover = document.createElement("div");
    frontCover.className = "page page--cover page--cover-front";
    frontCover.dataset.density = "hard";
    frontCover.innerHTML = `
      <img class="cover-art" src="${encodeAssetPath(CONFIG.frontCover)}" alt="Capa — ${CONFIG.title}" draggable="false" />
    `;
    flipbookEl.appendChild(frontCover);
    pageMeta.push({ type: "front-cover", label: "Capa" });

    // 2. Folha de Rosto + Sumário Interativo (Page 1)
    const introPage = document.createElement("div");
    introPage.className = "page page--sheet page--editorial";
    introPage.dataset.density = "soft";

    const tocItemsHtml = chapterEntries
      .map(
        ({ chapter: ch, startPage, pageCount }) => `
          <li>
            <button type="button" class="toc-item-btn" data-jump-page="${startPage}">
              <span class="toc-num">${ch.number}</span>
              <span class="toc-meta">
                <span class="toc-name">${ch.title}</span>
              </span>
              <span class="toc-arrow" aria-hidden="true">${pageCount > 1 ? `${pageCount}p →` : "→"}</span>
            </button>
          </li>
        `
      )
      .join("");

    introPage.innerHTML = `
      <div class="editorial-header">
        <span class="editorial-pill">${CONFIG.subtitle}</span>
        <h1 class="editorial-title">${CONFIG.title}</h1>
        <p class="editorial-lead">${CONFIG.tagline}. Use as setas para folhear ou clique em um capítulo abaixo.</p>
      </div>
      <div class="toc-section">
        <div class="toc-heading">Sumário</div>
        <ul class="toc-list">${tocItemsHtml}</ul>
      </div>
      <div class="editorial-footer">
        <span>Edição Interativa</span>
        <span>${CONFIG.chapters.length} capítulos • ${totalChapterPages} páginas</span>
      </div>
    `;

    introPage.querySelectorAll(".toc-item-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const targetPage = Number(btn.dataset.jumpPage);
        jumpToPage(targetPage);
      });
    });

    flipbookEl.appendChild(introPage);
    pageMeta.push({ type: "toc", label: "Sumário" });

    // 3. Capítulos Ilustrados (suporta capítulos de 1 ou mais páginas)
    chapterEntries.forEach(({ chapter: ch, pageCount }) => {
      const imgs = getChapterImages(ch);
      imgs.forEach((imgPath, partIdx) => {
        const pageEl = document.createElement("div");
        pageEl.className = "page page--sheet page--chapter";
        pageEl.dataset.density = "soft";

        const imgSrc = encodeAssetPath(imgPath);
        const partSuffix = pageCount > 1 ? ` • Pág. ${partIdx + 1}` : "";
        pageEl.innerHTML = `
          <img class="chapter-img" src="${imgSrc}" alt="Capítulo ${ch.number} — ${ch.title}${partSuffix}" draggable="false" />
          <span class="page-folio">Cap. ${ch.number}${partSuffix}</span>
        `;

        flipbookEl.appendChild(pageEl);
        pageMeta.push({
          type: "chapter",
          number: ch.number,
          title: ch.title,
          label: `Cap. ${ch.number}${partSuffix} • ${ch.title}`,
          shortLabel: `Cap. ${ch.number}${pageCount > 1 ? ` (${partIdx + 1}/${pageCount})` : ""}`
        });
      });
    });

    // 4. Garante total par de páginas antes da contracapa
    if (totalChapterPages % 2 !== 0) {
      const notesPage = document.createElement("div");
      notesPage.className = "page page--sheet page--editorial";
      notesPage.dataset.density = "soft";
      notesPage.innerHTML = `
        <div class="editorial-header">
          <span class="editorial-pill">Prática Diária</span>
          <h2 class="editorial-title">Aplicação em Campo</h2>
          <p class="editorial-lead">Revise os capítulos antes de cada reunião comercial e transforme método em consistência.</p>
        </div>
        <div class="editorial-footer">
          <span>${CONFIG.title}</span>
          <span>${CONFIG.subtitle}</span>
        </div>
      `;
      flipbookEl.appendChild(notesPage);
      pageMeta.push({ type: "notes", label: "Prática Diária" });
    }

    const colophonPage = document.createElement("div");
    colophonPage.className = "page page--sheet page--colophon";
    colophonPage.dataset.density = "soft";
    colophonPage.innerHTML = `
      <div class="colophon-badge" aria-hidden="true">★</div>
      <h2 class="colophon-title">Pronto para a próxima reunião?</h2>
      <p class="colophon-quote">
        <strong>Tenha liberdade na conversa, mas disciplina no processo.</strong><br />
        Sua responsabilidade não é arrancar um SIM — é conduzir o cliente a uma decisão consciente.
      </p>
      <div class="colophon-actions">
        <button type="button" class="paper-btn" data-action="restart">Voltar à Capa</button>
        <button type="button" class="paper-btn paper-btn--ghost" data-action="toc">Ver Sumário</button>
      </div>
    `;

    colophonPage.querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (btn.dataset.action === "restart") {
          jumpToPage(0);
        } else {
          jumpToPage(1);
        }
      });
    });

    flipbookEl.appendChild(colophonPage);
    pageMeta.push({ type: "colophon", label: "Encerramento" });

    // 5. Contracapa Dura (Última Página)
    const backCover = document.createElement("div");
    backCover.className = "page page--cover page--cover-back";
    backCover.dataset.density = "hard";
    backCover.innerHTML = `
      <img class="cover-art" src="${encodeAssetPath(CONFIG.backCover)}" alt="Contracapa — ${CONFIG.title}" draggable="false" />
    `;
    flipbookEl.appendChild(backCover);
    pageMeta.push({ type: "back-cover", label: "Contracapa" });
  }

  /* ------------------------------------------------------------------------
     Menu Flutuante de Capítulos & Pontos de Progresso
     ------------------------------------------------------------------------ */
  function buildNavigationUI() {
    tocDrawerList.innerHTML = "";
    const chapterEntries = getChapterStartPages();
    const drawerEntries = [
      { badge: "Capa", title: "Capa do Playbook", page: 0 },
      { badge: "Índice", title: "Folha de Rosto & Sumário", page: 1 },
      ...chapterEntries.map(({ chapter: ch, startPage, pageCount }) => ({
        badge: `Cap. ${ch.number}`,
        title: pageCount > 1 ? `${ch.title} (${pageCount} págs)` : ch.title,
        page: startPage
      })),
      { badge: "Fim", title: "Contracapa", page: pageMeta.length - 1 }
    ];

    drawerEntries.forEach((item) => {
      const li = document.createElement("li");
      li.innerHTML = `
        <button type="button" class="toc-drawer-btn" data-page="${item.page}">
          <span class="toc-drawer-badge">${item.badge}</span>
          <span>${item.title}</span>
        </button>
      `;
      li.querySelector("button").addEventListener("click", () => {
        closeTocDrawer();
        jumpToPage(item.page);
      });
      tocDrawerList.appendChild(li);
    });

    rebuildDots();
  }

  function getSpreadStops() {
    const last = pageMeta.length - 1;
    if (currentOrientation === "portrait") {
      return pageMeta.map((_, idx) => idx);
    }
    const stops = [0];
    for (let i = 1; i < last; i += 2) {
      stops.push(i);
    }
    stops.push(last);
    return stops;
  }

  function rebuildDots() {
    navDots.innerHTML = "";
    const stops = getSpreadStops();
    stops.forEach((pageIdx) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "nav-dot";
      dot.dataset.page = String(pageIdx);
      dot.setAttribute("aria-label", pageMeta[pageIdx]?.label || `Página ${pageIdx + 1}`);
      dot.addEventListener("click", () => jumpToPage(pageIdx));
      navDots.appendChild(dot);
    });
  }

  /* ------------------------------------------------------------------------
     Cálculo de Dimensões Ideais para o Palco
     ------------------------------------------------------------------------ */
  function computeBookDimensions() {
    const rect = bookStageEl.getBoundingClientRect();
    const isMobile = window.innerWidth <= 820;

    if (isMobile) {
      // Aproveita quase toda a tela do celular para visualização grande e confortável
      const availW = Math.max(260, rect.width - 10);
      const availH = Math.max(300, rect.height - 8);
      let pageW = Math.floor(availW);
      let pageH = Math.round(pageW / PAGE_RATIO);

      if (pageH > availH) {
        pageH = Math.floor(availH);
        pageW = Math.round(pageH * PAGE_RATIO);
      }

      return {
        width: Math.max(240, pageW),
        height: Math.max(262, pageH),
        isMobile: true
      };
    }

    const availW = Math.max(280, rect.width - 128);
    const availH = Math.max(320, rect.height - 18);

    let pageH = Math.min(availH, 740);
    let pageW = Math.round(pageH * PAGE_RATIO);

    if (pageW * 2 > availW) {
      pageW = Math.floor(availW / 2);
      pageH = Math.round(pageW / PAGE_RATIO);
    }

    return {
      width: Math.max(260, pageW),
      height: Math.max(285, pageH),
      isMobile: false
    };
  }

  /* ------------------------------------------------------------------------
     Inicialização do StPageFlip (Virada EXCLUSIVA por setas / navegação)
     ------------------------------------------------------------------------ */
  function initFlipbook(startPage = 0) {
    resetBookZoom();

    if (pageFlip) {
      try {
        pageFlip.destroy();
      } catch (_) {}
      pageFlip = null;
    }

    buildBookPages();
    const dims = computeBookDimensions();
    currentOrientation = dims.isMobile ? "portrait" : "landscape";

    pageFlip = new St.PageFlip(flipbookEl, {
      width: dims.width,
      height: dims.height,
      size: "fixed",
      minWidth: 240,
      maxWidth: 720,
      minHeight: 262,
      maxHeight: 788,
      drawShadow: true,
      maxShadowOpacity: 0.48,
      showCover: true,
      mobileScrollSupport: false,
      usePortrait: dims.isMobile,
      startPage: startPage,
      flippingTime: 820,
      showPageCorners: false,
      disableFlipByClick: false,
      useMouseEvents: false
    });

    pageFlip.loadFromHTML(flipbookEl.querySelectorAll(".page"));

    pageFlip.on("flip", (e) => {
      const idx = e.data;
      const last = pageMeta.length - 1;
      const isHard = idx === 0 || idx === 1 || idx === last || idx === last - 1;
      triggerPaperSound(isHard);

      if (!hasFlippedOnce && idx > 0) {
        hasFlippedOnce = true;
        coverHintEl.classList.add("is-hidden");
      }

      updateUIState(idx);
    });

    pageFlip.on("changeOrientation", (e) => {
      currentOrientation = e.data;
      rebuildDots();
      updateUIState(pageFlip.getCurrentPageIndex());
    });

    buildNavigationUI();
    updateUIState(startPage);

    // Atualiza texto da dica inicial conforme dispositivo
    const isTouch = window.matchMedia?.("(pointer: coarse)").matches || dims.isMobile;
    if (coverHintEl) {
      coverHintEl.innerHTML = isTouch
        ? "<span>Deslize para folhear • Pinça com 2 dedos para zoom</span>"
        : "<span>Use as setas para folhear • Clique no livro para dar zoom</span>";
    }
  }

  /* ------------------------------------------------------------------------
     Atualização de Estado (Centralização da Capa, Rótulos, Setas, Dots)
     ------------------------------------------------------------------------ */
  function updateUIState(pageIndex) {
    const last = pageMeta.length - 1;

    bookWrapperEl.classList.remove("state-front-cover", "state-back-cover");
    if (currentOrientation === "landscape") {
      if (pageIndex === 0) {
        bookWrapperEl.classList.add("state-front-cover");
      } else if (pageIndex === last) {
        bookWrapperEl.classList.add("state-back-cover");
      }
    }

    if (pageIndex === 0 && !hasFlippedOnce) {
      coverHintEl.classList.remove("is-hidden");
    } else {
      coverHintEl.classList.add("is-hidden");
    }

    const atStart = pageIndex <= 0;
    const atEnd = pageIndex >= last;
    btnPrev.disabled = atStart;
    btnNext.disabled = atEnd;
    btnSidePrev.disabled = atStart;
    btnSideNext.disabled = atEnd;

    if (pageIndex === 0) {
      navLabel.textContent = "Capa";
    } else if (pageIndex === last) {
      navLabel.textContent = "Contracapa";
    } else if (currentOrientation === "portrait") {
      navLabel.textContent = pageMeta[pageIndex]?.label || `Página ${pageIndex + 1}`;
    } else {
      const leftIdx = pageIndex % 2 === 1 ? pageIndex : pageIndex - 1;
      const rightIdx = Math.min(last, leftIdx + 1);
      const leftMeta = pageMeta[leftIdx];
      const rightMeta = pageMeta[rightIdx];

      if (leftMeta?.type === "toc" && rightMeta?.type === "chapter") {
        navLabel.textContent = `Sumário • ${rightMeta.shortLabel}`;
      } else if (leftMeta?.type === "chapter" && rightMeta?.type === "chapter") {
        navLabel.textContent = `${leftMeta.shortLabel} – ${rightMeta.shortLabel}`;
      } else if (leftMeta?.type === "chapter" && rightMeta?.type === "colophon") {
        navLabel.textContent = `${leftMeta.shortLabel} • Encerramento`;
      } else {
        navLabel.textContent = `${leftMeta?.label || ""} • ${rightMeta?.label || ""}`;
      }
    }

    const activeStop =
      currentOrientation === "portrait"
        ? pageIndex
        : pageIndex === 0
        ? 0
        : pageIndex === last
        ? last
        : pageIndex % 2 === 1
        ? pageIndex
        : pageIndex - 1;

    navDots.querySelectorAll(".nav-dot").forEach((dot) => {
      dot.classList.toggle("is-active", Number(dot.dataset.page) === activeStop);
    });

    tocDrawerList.querySelectorAll(".toc-drawer-btn").forEach((btn) => {
      const p = Number(btn.dataset.page);
      const isCurrent =
        p === pageIndex ||
        (currentOrientation === "landscape" &&
          pageIndex > 0 &&
          pageIndex < last &&
          (p === activeStop || p === activeStop + 1));
      btn.classList.toggle("is-current", isCurrent);
    });
  }

  function flipPrevPage() {
    if (!pageFlip) return;
    if (zoomScale > 1.01) resetBookZoom();
    pageFlip.flipPrev();
  }

  function flipNextPage() {
    if (!pageFlip) return;
    if (zoomScale > 1.01) resetBookZoom();
    pageFlip.flipNext();
  }

  function jumpToPage(targetPage) {
    if (!pageFlip) return;
    if (zoomScale > 1.01) resetBookZoom();

    const current = pageFlip.getCurrentPageIndex();
    if (targetPage === current) return;

    const last = pageMeta.length - 1;
    const isHard = targetPage === 0 || targetPage === last || current === 0 || current === last;
    triggerPaperSound(isHard);
    pageFlip.flip(targetPage);
  }

  /* ------------------------------------------------------------------------
     Controles: Setas, Teclado, Som, Sumário e Tela Cheia
     ------------------------------------------------------------------------ */
  btnPrev.addEventListener("click", flipPrevPage);
  btnNext.addEventListener("click", flipNextPage);
  btnSidePrev.addEventListener("click", flipPrevPage);
  btnSideNext.addEventListener("click", flipNextPage);

  btnSound.addEventListener("click", () => {
    const enabled = window.paperSound.toggle();
    iconSoundOn.style.display = enabled ? "" : "none";
    iconSoundOff.style.display = enabled ? "none" : "";
    soundLabel.textContent = enabled ? "Som" : "Mudo";
    btnSound.classList.toggle("is-muted", !enabled);
    if (enabled) {
      window.paperSound.playFlip(false);
    }
  });

  function closeTocDrawer() {
    tocDrawer.classList.remove("is-open");
    btnToc.setAttribute("aria-expanded", "false");
  }

  btnToc.addEventListener("click", (e) => {
    e.stopPropagation();
    const open = tocDrawer.classList.toggle("is-open");
    btnToc.setAttribute("aria-expanded", String(open));
  });

  document.addEventListener("click", (e) => {
    if (!tocDrawer.contains(e.target) && e.target !== btnToc) {
      closeTocDrawer();
    }
  });

  btnFullscreen.addEventListener("click", () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (zoomScale > 1.01) {
        resetBookZoom();
      } else {
        closeTocDrawer();
      }
      return;
    }

    if (e.key === "ArrowRight" || e.key === "PageDown") {
      e.preventDefault();
      flipNextPage();
    } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
      e.preventDefault();
      flipPrevPage();
    } else if (e.key === "Home") {
      e.preventDefault();
      jumpToPage(0);
    } else if (e.key === "End") {
      e.preventDefault();
      jumpToPage(pageMeta.length - 1);
    }
  });

  let resizeTimer = null;
  window.addEventListener("resize", () => {
    // Evita reiniciar o livro no Android quando apenas a barra de endereço do navegador aparece/some
    const widthChanged = Math.abs(window.innerWidth - lastViewportWidth) > 2;
    const bigHeightChange = Math.abs(window.innerHeight - lastViewportHeight) > 120;
    if (!widthChanged && !bigHeightChange) return;

    lastViewportWidth = window.innerWidth;
    lastViewportHeight = window.innerHeight;

    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const currentPage = pageFlip ? pageFlip.getCurrentPageIndex() : 0;
      initFlipbook(currentPage);
    }, 220);
  });

  window.addEventListener("DOMContentLoaded", () => {
    initFlipbook(0);
  });
})();
