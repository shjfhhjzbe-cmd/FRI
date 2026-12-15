(function (ns) {
  "use strict";

  const resolveAssetUrl = ns.resolveAssetUrl || ((src) => src);

const DESKTOP_MODE_HINTS = {
  ring: "左右拖拽旋转星轨 · 滚轮缩放景深 · 点击拍立得翻看背面故事",
  helix: "上下拖拽或滚轮穿梭时光塔 · 点击右侧年份定位 · 点击拍立得翻看背面",
  desk: "自由拖拽摆放桌面的每一张拍立得 · 轻点任意照片翻看背面故事"
};

const TOUCH_MODE_HINTS = {
  ring: "左右滑动旋转 · 双指缩放 · 点击拍立得翻转看背面",
  helix: "上下滑动穿梭时光塔 · 双指缩放 · 点击拍立得翻转看背面",
  desk: "单指拖拽摆放拍立得 · 轻点照片翻转看背面故事"
};

const VALID_MODES = new Set(["ring", "helix", "desk"]);

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function extractYear(dateStr) {
  if (typeof dateStr !== "string") return "----";
  const match = dateStr.match(/\d{4}/);
  return match ? match[0] : "----";
}

function parseDateWeight(dateStr, fallbackIdx) {
  if (typeof dateStr !== "string") return fallbackIdx;
  const nums = dateStr.match(/\d+/g);
  if (!nums || nums.length === 0) return fallbackIdx;
  const y = Number(nums[0] || 0);
  const m = Number(nums[1] || 1);
  const d = Number(nums[2] || 1);
  return y * 10000 + m * 100 + d;
}

function shortestAngleDelta(fromDeg, toDeg) {
  return ((toDeg - fromDeg + 540) % 360) - 180;
}

/**
 * 创建 3D 记忆画廊舞台（支持 3D 星轨 / 螺旋时光塔 / 自由拍立得桌面三模式）
 */
function createPhotoStage({
  photos = [],
  onCardClick,
  onModeChange
} = {}) {
  const viewportEl = document.getElementById("gallery-viewport");
  const sceneEl = document.getElementById("gallery-scene");
  const modeSwitcherEl = document.getElementById("mode-switcher");
  const modeButtons = modeSwitcherEl ? Array.from(modeSwitcherEl.querySelectorAll(".mode-btn")) : [];
  const helixScrubberEl = document.getElementById("helix-scrubber");
  const deskToolbarEl = document.getElementById("desk-toolbar");
  const deskShuffleBtn = document.getElementById("desk-shuffle-btn");
  const deskTidyBtn = document.getElementById("desk-tidy-btn");
  const deskResetBtn = document.getElementById("desk-reset-btn");
  const stageHintEl = document.getElementById("stage-hint");

  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  let prefersReducedMotion = reducedMotionQuery.matches;
  reducedMotionQuery.addEventListener?.("change", (event) => {
    prefersReducedMotion = event.matches;
  });

  const coarsePointerQuery = window.matchMedia?.("(pointer: coarse)");
  const finePointerQuery = window.matchMedia?.("(pointer: fine)");
  function isTouchCapable() {
    if (coarsePointerQuery?.matches) return true;
    if (finePointerQuery?.matches && window.innerWidth > 768) return false;
    return Boolean(
      (navigator.maxTouchPoints && navigator.maxTouchPoints > 0) ||
      window.innerWidth <= 768
    );
  }
  coarsePointerQuery?.addEventListener?.("change", () => {
    updateStageHint(currentMode);
  });
  finePointerQuery?.addEventListener?.("change", () => {
    updateStageHint(currentMode);
  });

  // 核心状态
  let currentMode = "ring";
  let currentFilterTag = "all";
  let isPaused = false;
  let rafId = 0;
  let lastFrameTime = performance.now();
  let lastBreakpointBucket = window.innerWidth <= 480 ? "compact" : window.innerWidth <= 768 ? "mobile" : "desktop";

  // Ring 模式物理状态
  let ringRotY = 0;
  let ringTargetRotY = null;
  let ringVelY = 0;
  let ringTiltX = -4;
  let ringTargetTiltX = -4;
  let ringCameraZ = window.innerWidth <= 768 ? -260 : -130;
  let ringTargetCameraZ = ringCameraZ;
  let isHoveringCard = false;

  // Helix 模式状态
  let helixScrollY = 0;
  let helixTargetY = 0;
  let helixRotY = 0;
  let helixManualYaw = 0;
  let helixTargetManualYaw = 0;
  let helixCameraZ = window.innerWidth <= 768 ? -200 : -80;
  let helixTargetCameraZ = helixCameraZ;
  let helixFocusedYear = null;
  let helixVerticalStep = 92;
  let helixAngleStep = 32;

  // Desk 模式状态
  let deskTopZ = 20;
  let deskIsTidy = false;
  let deskInitialized = false;
  let activeDraggingCard = null;

  // 舞台交互拖拽与双指缩放追踪（Map 追踪多点触控）
  const activePointers = new Map();
  let stagePointerId = null;
  let stageStartX = 0;
  let stageStartY = 0;
  let stageLastX = 0;
  let stageLastY = 0;
  let stageMaxTravel = 0;
  let stageDownCardItem = null;
  let isPinching = false;
  let pinchStartDist = 0;
  let pinchStartCameraZ = 0;

  // 构建所有照片卡片实例
  const cardItems = photos.map((photo, originalIndex) => {
    const year = extractYear(photo.date);
    const el = document.createElement("article");
    el.className = "photo-card";
    el.dataset.photoId = photo.id;
    el.setAttribute("tabindex", "0");
    el.setAttribute("role", "button");
    el.setAttribute("aria-label", `${photo.title}（${photo.date}）`);

    const thumbWrap = document.createElement("div");
    thumbWrap.className = "photo-thumb-wrap";

    const img = document.createElement("img");
    img.src = resolveAssetUrl(photo.src);
    img.alt = photo.title || "回忆照片";
    img.loading = "lazy";
    img.decoding = "async";
    img.draggable = false;

    const yearBadge = document.createElement("span");
    yearBadge.className = "photo-year-badge mono-tabular";
    yearBadge.textContent = year;

    thumbWrap.append(img, yearBadge);

    const footer = document.createElement("div");
    footer.className = "photo-card-footer";

    const titleEl = document.createElement("h3");
    titleEl.className = "photo-card-title";
    titleEl.textContent = photo.title || "未命名瞬间";

    const metaRow = document.createElement("div");
    metaRow.className = "photo-card-meta";

    const dateSpan = document.createElement("span");
    dateSpan.className = "mono-tabular";
    dateSpan.textContent = photo.date || "";

    const tagSpan = document.createElement("span");
    tagSpan.className = "photo-card-tag";
    tagSpan.textContent = photo.tag || "回忆";

    metaRow.append(dateSpan, tagSpan);
    footer.append(titleEl, metaRow);
    el.append(thumbWrap, footer);

    const item = {
      photo,
      originalIndex,
      year,
      sortWeight: parseDateWeight(photo.date, originalIndex),
      el,
      visible: true,
      // 3D 布局目标
      ringAngle: 0,
      ringY: 0,
      ringRadius: 400,
      ringTiltZ: 0,
      helixAngle: 0,
      helixY: 0,
      helixRadius: 320,
      // Desk 2D 状态（当前值与目标值平滑插值）
      deskX: 0,
      deskY: 0,
      deskRot: 0,
      deskTargetX: 0,
      deskTargetY: 0,
      deskTargetRot: 0,
      deskZ: 10 + originalIndex,
      deskPositioned: false
    };

    wireCardEvents(item);
    sceneEl?.appendChild(el);
    return item;
  });

  function getOrderedVisibleItems() {
    const active = cardItems.filter((item) => item.visible);
    if (currentMode === "helix") {
      return [...active].sort((a, b) => a.sortWeight - b.sortWeight || a.originalIndex - b.originalIndex);
    }
    return active;
  }

  function getVisiblePhotos() {
    return getOrderedVisibleItems().map((item) => item.photo);
  }

  function triggerCardClick(item) {
    if (typeof onCardClick !== "function") return;
    const ordered = getOrderedVisibleItems();
    const visibleIndex = ordered.indexOf(item);
    onCardClick(item.photo, visibleIndex >= 0 ? visibleIndex : 0);
  }

  function getViewportMetrics() {
    const vw = viewportEl?.clientWidth || window.innerWidth;
    const vh = viewportEl?.clientHeight || window.innerHeight;
    const isMobile = vw <= 768;
    const isCompact = vw <= 480;
    const cardW = isCompact ? 150 : isMobile ? 174 : 224;
    const cardH = Math.round(cardW * 1.18);
    const topSafe = vw <= 768 ? 142 : vw <= 900 ? 156 : 138;
    const bottomSafe = vw <= 768 ? 204 : vw <= 900 ? 204 : 166;
    const sideSafe = isCompact ? 18 : isMobile ? 22 : 36;

    return { vw, vh, isMobile, isCompact, cardW, cardH, topSafe, bottomSafe, sideSafe };
  }

  function computeRingLayout() {
    const items = getOrderedVisibleItems();
    const n = items.length;
    if (n === 0) return;

    const { vw, isMobile, isCompact } = getViewportMetrics();
    const singleTierLimit = 16;

    if (n <= singleTierLimit) {
      const cardStep = isCompact ? 176 : isMobile ? 204 : 286;
      const rawRadius = n <= 1 ? 0 : (n * cardStep) / (2 * Math.PI);
      const minR = isCompact ? 185 : isMobile ? 210 : 300;
      const maxR = isMobile ? Math.max(250, vw * 0.68) : 640;
      const radius = n <= 1 ? 0 : clamp(rawRadius, minR, maxR);

      items.forEach((item, i) => {
        item.ringAngle = (i / n) * 360;
        item.ringRadius = radius;
        item.ringY = Math.sin((i / n) * Math.PI * 4) * (isMobile ? 12 : 24);
        item.ringTiltZ = Math.sin(i * 1.73) * 2.4;
      });
    } else {
      // > 16 张：上下错层双环星轨，保持 20~35 张照片通透无遮挡
      const upperCount = Math.ceil(n / 2);
      const lowerCount = Math.floor(n / 2);
      const cardStep = isCompact ? 176 : isMobile ? 204 : 284;
      const rawRadius = (upperCount * cardStep) / (2 * Math.PI);
      const minR = isCompact ? 210 : isMobile ? 235 : 330;
      const maxR = isMobile ? Math.max(280, vw * 0.76) : 640;
      const radius = clamp(rawRadius, minR, maxR);
      const tierOffsetY = isCompact ? 94 : isMobile ? 106 : 148;

      items.forEach((item, i) => {
        const isUpper = i % 2 === 0;
        const idxInTier = Math.floor(i / 2);
        const tierTotal = isUpper ? upperCount : lowerCount;
        const stagger = isUpper ? 0 : 0.5;

        item.ringAngle = ((idxInTier + stagger) / Math.max(1, tierTotal)) * 360;
        item.ringRadius = radius;
        item.ringY = (isUpper ? -tierOffsetY : tierOffsetY) + Math.sin(idxInTier * 1.45) * (isMobile ? 10 : 14);
        item.ringTiltZ = (isUpper ? -1 : 1) * 1.8 + Math.cos(i * 1.3) * 1.4;
      });
    }
  }

  function computeHelixLayout() {
    const items = getOrderedVisibleItems();
    const n = items.length;
    const { isMobile, isCompact } = getViewportMetrics();

    helixVerticalStep = isCompact ? 68 : isMobile ? 78 : 94;
    helixAngleStep = isMobile ? 38 : 32;
    const radius = isCompact ? 155 : isMobile ? 205 : 335;
    const mid = (n - 1) / 2;

    items.forEach((item, i) => {
      item.helixY = (i - mid) * helixVerticalStep;
      item.helixAngle = i * helixAngleStep;
      item.helixRadius = radius;
    });

    const maxExtent = Math.max(0, mid * helixVerticalStep);
    helixTargetY = clamp(helixTargetY, -maxExtent, maxExtent);
    helixScrollY = clamp(helixScrollY, -maxExtent, maxExtent);

    renderHelixScrubber(items);
    updateHelixDimming();
  }

  function renderHelixScrubber(sortedItems) {
    if (!helixScrubberEl) return;

    helixScrubberEl.innerHTML = "";
    const seenYears = [];
    sortedItems.forEach((item) => {
      if (!seenYears.includes(item.year)) {
        seenYears.push(item.year);
      }
    });

    seenYears.forEach((year) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "scrubber-year-btn";
      btn.dataset.year = year;
      btn.textContent = year;
      if (helixFocusedYear === year) {
        btn.classList.add("is-active");
      }
      btn.addEventListener("click", () => {
        focusHelixYear(year);
      });
      helixScrubberEl.appendChild(btn);
    });
  }

  function updateHelixScrubberActive(activeYear) {
    if (!helixScrubberEl) return;
    const buttons = helixScrubberEl.querySelectorAll(".scrubber-year-btn");
    buttons.forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.year === activeYear);
    });
  }

  function updateHelixDimming() {
    cardItems.forEach((item) => {
      if (currentMode !== "helix" || !item.visible || !helixFocusedYear) {
        item.el.classList.remove("is-dimmed");
        return;
      }
      const diff = Math.abs(Number(item.year) - Number(helixFocusedYear));
      const isDistant = Number.isNaN(diff) ? item.year !== helixFocusedYear : diff >= 1;
      item.el.classList.toggle("is-dimmed", isDistant);
    });
  }

  function focusHelixYear(year) {
    const items = getOrderedVisibleItems();
    const matches = items.filter((item) => item.year === year);
    if (matches.length === 0) return;

    const targetItem = matches[Math.floor(matches.length / 2)];
    helixFocusedYear = year;
    helixTargetY = -targetItem.helixY;
    helixTargetManualYaw = 0;

    updateHelixScrubberActive(year);
    updateHelixDimming();
  }

  function syncHelixYearFromScroll() {
    if (currentMode !== "helix") return;
    const items = getOrderedVisibleItems();
    if (items.length === 0) return;

    const centerY = -helixScrollY;
    let closest = items[0];
    let minDiff = Math.abs(items[0].helixY - centerY);
    for (let i = 1; i < items.length; i += 1) {
      const diff = Math.abs(items[i].helixY - centerY);
      if (diff < minDiff) {
        minDiff = diff;
        closest = items[i];
      }
    }

    if (closest) {
      updateHelixScrubberActive(closest.year);
      if (helixFocusedYear && Math.abs(Number(closest.year) - Number(helixFocusedYear)) >= 1) {
        helixFocusedYear = closest.year;
        updateHelixDimming();
      }
    }
  }

  function clearDeskScrollBounds() {
    if (sceneEl) {
      sceneEl.style.height = "";
      sceneEl.style.width = "";
    }
    if (viewportEl) {
      viewportEl.scrollTop = 0;
      viewportEl.style.overflowY = "";
      viewportEl.style.overflowX = "";
    }
  }

  function assignBalancedDeskSlot(item, idx, totalCount, layoutParams, snap) {
    const { sideSafe, topSafe, usableW, usableH, maxX, maxY, cols, rows } = layoutParams;
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const fx = cols <= 1 ? 0.5 : col / (cols - 1);
    const fy = rows <= 1 ? 0.5 : row / (rows - 1);

    const jitterX = (Math.sin(item.originalIndex * 2.13 + 0.7) * 0.5) * Math.min(54, usableW * 0.14);
    const jitterY = (Math.cos(item.originalIndex * 1.71 + 0.4) * 0.5) * Math.min(44, usableH * 0.16);

    item.deskTargetX = clamp(sideSafe + fx * usableW + jitterX, sideSafe, maxX);
    item.deskTargetY = clamp(topSafe + fy * usableH + jitterY, topSafe, maxY);
    item.deskTargetRot = Number((Math.sin(item.originalIndex * 2.47) * 9.5).toFixed(2));
    item.deskPositioned = true;

    if (snap) {
      item.deskX = item.deskTargetX;
      item.deskY = item.deskTargetY;
      item.deskRot = item.deskTargetRot;
    }
    void totalCount;
  }

  function getDeskGridParams(itemCount) {
    const { vw, vh, cardW, cardH, topSafe, bottomSafe, sideSafe } = getViewportMetrics();
    const usableW = Math.max(cardW, vw - sideSafe * 2 - cardW);
    const usableH = Math.max(cardH, vh - topSafe - bottomSafe - cardH);
    const maxX = Math.max(sideSafe, vw - sideSafe - cardW);
    const maxY = Math.max(topSafe, vh - bottomSafe - cardH);
    const cols = Math.max(2, Math.ceil(Math.sqrt(Math.max(1, itemCount) * (vw / Math.max(1, vh)))));
    const rows = Math.max(1, Math.ceil(Math.max(1, itemCount) / cols));
    return { sideSafe, topSafe, usableW, usableH, maxX, maxY, cols, rows };
  }

  function layoutDeskBalanced({ snap = false } = {}) {
    deskIsTidy = false;
    clearDeskScrollBounds();

    const items = getOrderedVisibleItems();
    const params = getDeskGridParams(items.length);

    items.forEach((item, idx) => {
      assignBalancedDeskSlot(item, idx, items.length, params, snap);
      item.deskZ = 10 + idx;
    });

    deskTopZ = 10 + items.length + 2;
    deskInitialized = true;
  }

  function layoutDeskShuffle() {
    deskIsTidy = false;
    clearDeskScrollBounds();

    const items = getOrderedVisibleItems();
    const { vw, vh, cardW, cardH, topSafe, bottomSafe, sideSafe } = getViewportMetrics();
    const maxX = Math.max(sideSafe, vw - sideSafe - cardW);
    const maxY = Math.max(topSafe, vh - bottomSafe - cardH);

    items.forEach((item, idx) => {
      item.deskTargetX = sideSafe + Math.random() * Math.max(0, maxX - sideSafe);
      item.deskTargetY = topSafe + Math.random() * Math.max(0, maxY - topSafe);
      item.deskTargetRot = Number(((Math.random() * 2 - 1) * 11).toFixed(2));
      item.deskZ = 10 + idx;
      item.deskPositioned = true;
    });

    deskTopZ = 10 + items.length + 2;
    deskInitialized = true;
  }

  function layoutDeskTidy() {
    deskIsTidy = true;
    const items = [...getOrderedVisibleItems()].sort(
      (a, b) => a.sortWeight - b.sortWeight || a.originalIndex - b.originalIndex
    );

    const { vw, vh, isMobile, isCompact, cardW, cardH, topSafe, bottomSafe, sideSafe } = getViewportMetrics();
    const gapX = isCompact ? 12 : isMobile ? 14 : 24;
    const gapY = isMobile ? 14 : 24;
    const maxContainerW = Math.min(vw - sideSafe * 2, 1280);
    const cols = Math.max(1, Math.floor((maxContainerW + gapX) / (cardW + gapX)));
    const gridW = cols * cardW + (cols - 1) * gapX;
    const startX = Math.max(sideSafe, (vw - gridW) * 0.5);

    let maxBottom = topSafe;
    items.forEach((item, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = startX + col * (cardW + gapX);
      const y = topSafe + row * (cardH + gapY);

      item.deskTargetX = x;
      item.deskTargetY = y;
      item.deskTargetRot = Number((Math.sin(idx * 1.3) * 1.4).toFixed(2));
      item.deskZ = 10 + idx;
      item.deskPositioned = true;
      maxBottom = Math.max(maxBottom, y + cardH);
    });

    deskTopZ = 10 + items.length + 2;
    deskInitialized = true;

    const neededHeight = maxBottom + bottomSafe;
    if (viewportEl && sceneEl) {
      sceneEl.style.width = "100%";
      viewportEl.style.overflowX = "hidden";
      if (neededHeight > vh) {
        sceneEl.style.height = `${neededHeight}px`;
        viewportEl.style.overflowY = "auto";
      } else {
        clearDeskScrollBounds();
      }
    }
  }

  function applyCardTransforms(dt) {
    const lerpFactor = prefersReducedMotion ? 1 : 1 - Math.exp(-12 * dt);

    if (currentMode === "ring") {
      if (sceneEl) {
        sceneEl.style.transform = `translate3d(0, 0, ${ringCameraZ.toFixed(1)}px) rotateX(${ringTiltX.toFixed(2)}deg) rotateY(${ringRotY.toFixed(2)}deg)`;
      }

      cardItems.forEach((item) => {
        if (!item.visible) return;
        item.el.style.zIndex = "";
        item.el.style.transform = `translate3d(0, ${item.ringY.toFixed(1)}px, 0) rotateY(${item.ringAngle.toFixed(2)}deg) translateZ(${item.ringRadius.toFixed(1)}px) rotateZ(${item.ringTiltZ.toFixed(2)}deg) translate(-50%, -50%)`;
      });
    } else if (currentMode === "helix") {
      if (sceneEl) {
        sceneEl.style.transform = `translate3d(0, ${helixScrollY.toFixed(1)}px, ${helixCameraZ.toFixed(1)}px) rotateX(-5deg) rotateY(${helixRotY.toFixed(2)}deg)`;
      }

      cardItems.forEach((item) => {
        if (!item.visible) return;
        item.el.style.zIndex = "";
        item.el.style.transform = `translate3d(0, ${item.helixY.toFixed(1)}px, 0) rotateY(${item.helixAngle.toFixed(2)}deg) translateZ(${item.helixRadius.toFixed(1)}px) translate(-50%, -50%)`;
      });
    } else {
      // Desk 模式：平面铺展与自由拖拽
      if (sceneEl) {
        sceneEl.style.transform = "none";
      }

      cardItems.forEach((item) => {
        if (!item.visible) return;
        if (activeDraggingCard !== item) {
          item.deskX += (item.deskTargetX - item.deskX) * lerpFactor;
          item.deskY += (item.deskTargetY - item.deskY) * lerpFactor;
          item.deskRot += (item.deskTargetRot - item.deskRot) * lerpFactor;
        }
        item.el.style.zIndex = String(item.deskZ);
        item.el.style.transform = `translate3d(${item.deskX.toFixed(1)}px, ${item.deskY.toFixed(1)}px, 0) rotate(${item.deskRot.toFixed(2)}deg)`;
      });
    }
  }

  function tick(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
    lastFrameTime = now;

    if (currentMode === "ring") {
      const damping = Math.pow(0.94, dt * 60);

      if (ringTargetRotY !== null) {
        const diff = ringTargetRotY - ringRotY;
        ringRotY += diff * (prefersReducedMotion ? 1 : 1 - Math.exp(-8 * dt));
        if (Math.abs(diff) < 0.08) {
          ringRotY = ringTargetRotY;
          ringTargetRotY = null;
        }
      } else if (stagePointerId === null) {
        ringRotY += ringVelY * (dt * 60);
        ringVelY *= damping;
        if (Math.abs(ringVelY) < 0.004) ringVelY = 0;

        if (!isHoveringCard && !isPaused && !prefersReducedMotion && Math.abs(ringVelY) < 0.04) {
          ringRotY += 0.11 * (dt * 60);
        }
      }

      const smooth = prefersReducedMotion ? 1 : 1 - Math.exp(-9 * dt);
      ringTiltX += (ringTargetTiltX - ringTiltX) * smooth;
      ringCameraZ += (ringTargetCameraZ - ringCameraZ) * smooth;
    } else if (currentMode === "helix") {
      const items = getOrderedVisibleItems();
      const mid = (items.length - 1) / 2;
      const smooth = prefersReducedMotion ? 1 : 1 - Math.exp(-9 * dt);

      helixScrollY += (helixTargetY - helixScrollY) * smooth;
      helixManualYaw += (helixTargetManualYaw - helixManualYaw) * smooth;
      helixCameraZ += (helixTargetCameraZ - helixCameraZ) * smooth;

      const currentIdxFloat = mid - helixScrollY / Math.max(1, helixVerticalStep);
      const targetRot = -currentIdxFloat * helixAngleStep + helixManualYaw;
      helixRotY += (targetRot - helixRotY) * smooth;

      syncHelixYearFromScroll();
    }

    applyCardTransforms(dt);
    rafId = window.requestAnimationFrame(tick);
  }

  function wireCardEvents(item) {
    const { el } = item;

    el.addEventListener("pointerenter", () => {
      if (currentMode === "ring") {
        isHoveringCard = true;
      }
    });

    el.addEventListener("pointerleave", () => {
      if (currentMode === "ring") {
        isHoveringCard = false;
      }
    });

    // Desk 模式单卡自由拖拽（Desktop 鼠标 + Mobile 单指触摸）
    let cardPtrId = null;
    let startClientX = 0;
    let startClientY = 0;
    let startCardX = 0;
    let startCardY = 0;
    let maxTravel = 0;

    el.addEventListener("pointerdown", (event) => {
      if (currentMode !== "desk") return;
      if (event.button !== undefined && event.button !== 0 && event.pointerType === "mouse") return;

      event.stopPropagation();
      cardPtrId = event.pointerId;
      startClientX = event.clientX;
      startClientY = event.clientY;
      startCardX = item.deskX;
      startCardY = item.deskY;
      maxTravel = 0;

      activeDraggingCard = item;
      item.deskZ = ++deskTopZ;
      el.classList.add("is-dragging");
      el.style.zIndex = String(item.deskZ);

      try {
        el.setPointerCapture(cardPtrId);
      } catch {
        // 忽略
      }
    });

    el.addEventListener("pointermove", (event) => {
      if (currentMode !== "desk" || cardPtrId === null || event.pointerId !== cardPtrId) return;

      const dx = event.clientX - startClientX;
      const dy = event.clientY - startClientY;
      maxTravel = Math.max(maxTravel, Math.hypot(dx, dy));

      const { vw, vh, cardW, cardH, topSafe, sideSafe } = getViewportMetrics();
      const maxScrollH = Math.max(vh, sceneEl?.scrollHeight || vh);
      const clampedX = clamp(startCardX + dx, sideSafe, Math.max(sideSafe, vw - cardW - sideSafe));
      const clampedY = clamp(startCardY + dy, Math.max(12, topSafe - 24), Math.max(topSafe, maxScrollH - cardH - 16));

      item.deskX = clampedX;
      item.deskY = clampedY;
      item.deskTargetX = clampedX;
      item.deskTargetY = clampedY;

      el.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0) rotate(${item.deskRot.toFixed(2)}deg)`;
      void sideSafe;
    });

    const finishCardDrag = (event) => {
      if (currentMode !== "desk" || cardPtrId === null || event.pointerId !== cardPtrId) return;

      try {
        if (el.hasPointerCapture?.(cardPtrId)) {
          el.releasePointerCapture(cardPtrId);
        }
      } catch {
        // 忽略
      }

      cardPtrId = null;
      if (activeDraggingCard === item) {
        activeDraggingCard = null;
      }
      el.classList.remove("is-dragging");

      if (maxTravel < 7) {
        triggerCardClick(item);
      }
    };

    el.addEventListener("pointerup", finishCardDrag);
    el.addEventListener("pointercancel", finishCardDrag);

    el.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        triggerCardClick(item);
      }
    });
  }

  function getTwoPointerDistance() {
    if (activePointers.size < 2) return 0;
    const iter = activePointers.values();
    const p1 = iter.next().value;
    const p2 = iter.next().value;
    return Math.hypot(p1.x - p2.x, p1.y - p2.y);
  }

  function resetStagePointers() {
    activePointers.clear();
    stagePointerId = null;
    stageDownCardItem = null;
    isPinching = false;
    pinchStartDist = 0;
    viewportEl?.classList.remove("is-panning");
  }

  function wireStageInteraction() {
    if (!viewportEl) return;

    viewportEl.addEventListener("pointerdown", (event) => {
      if (currentMode === "desk") return;
      if (event.button !== undefined && event.button !== 0 && event.pointerType === "mouse") return;

      activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

      try {
        viewportEl.setPointerCapture(event.pointerId);
      } catch {
        // 忽略
      }

      if (activePointers.size === 1) {
        isPinching = false;
        stagePointerId = event.pointerId;
        stageStartX = event.clientX;
        stageStartY = event.clientY;
        stageLastX = event.clientX;
        stageLastY = event.clientY;
        stageMaxTravel = 0;

        const cardEl = event.target?.closest?.(".photo-card");
        stageDownCardItem = cardEl ? cardItems.find((item) => item.el === cardEl) || null : null;

        ringTargetRotY = null;
        ringVelY = 0;
        viewportEl.classList.add("is-panning");
      } else if (activePointers.size === 2) {
        isPinching = true;
        stageDownCardItem = null;
        stageMaxTravel = 999;
        ringVelY = 0;
        pinchStartDist = Math.max(10, getTwoPointerDistance());
        pinchStartCameraZ = currentMode === "ring" ? ringTargetCameraZ : helixTargetCameraZ;
      }
    });

    viewportEl.addEventListener("pointermove", (event) => {
      if (currentMode === "desk" || !activePointers.has(event.pointerId)) return;

      activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

      if (activePointers.size >= 2) {
        const dist = getTwoPointerDistance();
        if (!isPinching || pinchStartDist <= 0) {
          isPinching = true;
          pinchStartDist = Math.max(10, dist);
          pinchStartCameraZ = currentMode === "ring" ? ringTargetCameraZ : helixTargetCameraZ;
        }
        const deltaDist = dist - pinchStartDist;
        if (currentMode === "ring") {
          ringTargetCameraZ = clamp(pinchStartCameraZ + deltaDist * 1.6, -680, 220);
        } else if (currentMode === "helix") {
          helixTargetCameraZ = clamp(pinchStartCameraZ + deltaDist * 1.5, -560, 180);
        }
        return;
      }

      if (isPinching || stagePointerId === null || event.pointerId !== stagePointerId) return;

      const dx = event.clientX - stageLastX;
      const dy = event.clientY - stageLastY;
      stageLastX = event.clientX;
      stageLastY = event.clientY;
      stageMaxTravel = Math.max(stageMaxTravel, Math.hypot(event.clientX - stageStartX, event.clientY - stageStartY));

      if (currentMode === "ring") {
        const yawDelta = dx * 0.28;
        ringRotY += yawDelta;
        ringVelY = clamp(yawDelta * 0.85, -5.5, 5.5);
        ringTargetTiltX = clamp(ringTargetTiltX - dy * 0.08, -18, 14);
      } else if (currentMode === "helix") {
        const items = getOrderedVisibleItems();
        const maxExtent = Math.max(0, ((items.length - 1) / 2) * helixVerticalStep);
        helixTargetY = clamp(helixTargetY + dy * 1.15, -maxExtent, maxExtent);
        helixTargetManualYaw = clamp(helixTargetManualYaw + dx * 0.25, -75, 75);
      }
    });

    const finishStagePan = (event) => {
      if (!activePointers.has(event.pointerId)) return;
      activePointers.delete(event.pointerId);

      try {
        if (viewportEl.hasPointerCapture?.(event.pointerId)) {
          viewportEl.releasePointerCapture(event.pointerId);
        }
      } catch {
        // 忽略
      }

      if (activePointers.size === 1) {
        // 从双指缩放平稳退回单指拖拽，重设锚点避免画面跳变
        const [remainingId, remainingPt] = activePointers.entries().next().value;
        stagePointerId = remainingId;
        stageStartX = remainingPt.x;
        stageStartY = remainingPt.y;
        stageLastX = remainingPt.x;
        stageLastY = remainingPt.y;
        stageDownCardItem = null;
        isPinching = false;
        pinchStartDist = 0;
        return;
      }

      if (activePointers.size === 0) {
        const clickedCard = !isPinching && event.pointerId === stagePointerId && stageMaxTravel < 7
          ? stageDownCardItem
          : null;
        stagePointerId = null;
        stageDownCardItem = null;
        isPinching = false;
        pinchStartDist = 0;
        viewportEl.classList.remove("is-panning");

        if (clickedCard && clickedCard.visible) {
          triggerCardClick(clickedCard);
        }
      }
    };

    viewportEl.addEventListener("pointerup", finishStagePan);
    viewportEl.addEventListener("pointercancel", finishStagePan);

    viewportEl.addEventListener(
      "wheel",
      (event) => {
        if (currentMode === "ring") {
          event.preventDefault();
          ringTargetCameraZ = clamp(ringTargetCameraZ - event.deltaY * 0.48, -680, 220);
        } else if (currentMode === "helix") {
          event.preventDefault();
          const items = getOrderedVisibleItems();
          const maxExtent = Math.max(0, ((items.length - 1) / 2) * helixVerticalStep);
          helixTargetY = clamp(helixTargetY - event.deltaY * 0.72, -maxExtent, maxExtent);
        }
      },
      { passive: false }
    );
  }

  function wireControls() {
    modeButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = btn.dataset.mode;
        if (mode) setMode(mode);
      });
    });

    deskShuffleBtn?.addEventListener("click", () => {
      if (currentMode !== "desk") return;
      layoutDeskShuffle();
    });

    deskTidyBtn?.addEventListener("click", () => {
      if (currentMode !== "desk") return;
      layoutDeskTidy();
    });

    deskResetBtn?.addEventListener("click", () => {
      if (currentMode !== "desk") return;
      layoutDeskBalanced({ snap: false });
    });

    let resizeTimer = 0;
    window.addEventListener("resize", () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        refreshLayout();
      }, 120);
    });
  }

  function updateStageHint(mode) {
    if (!stageHintEl) return;
    const hintMap = isTouchCapable() ? TOUCH_MODE_HINTS : DESKTOP_MODE_HINTS;
    stageHintEl.textContent = hintMap[mode] || hintMap.ring;
  }

  function updateModeChrome(mode) {
    document.body.classList.remove("mode-ring", "mode-helix", "mode-desk");
    document.body.classList.add(`mode-${mode}`);

    modeButtons.forEach((btn) => {
      const isMatch = btn.dataset.mode === mode;
      btn.classList.toggle("is-active", isMatch);
      btn.setAttribute("aria-selected", String(isMatch));
    });

    if (helixScrubberEl) {
      helixScrubberEl.hidden = mode !== "helix";
    }
    if (deskToolbarEl) {
      deskToolbarEl.hidden = mode !== "desk";
    }
    updateStageHint(mode);
  }

  function setMode(mode) {
    const nextMode = VALID_MODES.has(mode) ? mode : "ring";
    const prevMode = currentMode;
    currentMode = nextMode;

    resetStagePointers();

    if (prevMode === "desk" && nextMode !== "desk") {
      clearDeskScrollBounds();
    }

    updateModeChrome(nextMode);
    refreshLayout();

    if (nextMode === "helix") {
      const items = getOrderedVisibleItems();
      if (items.length > 0 && !helixFocusedYear) {
        helixTargetY = -items[0].helixY;
        helixTargetManualYaw = 0;
      }
      updateHelixDimming();
    } else {
      helixFocusedYear = null;
      updateHelixDimming();
    }

    if (typeof onModeChange === "function" && prevMode !== nextMode) {
      onModeChange(nextMode);
    }
  }

  function setFilterTag(tag) {
    const normalized = !tag || tag === "all" ? "all" : String(tag);
    currentFilterTag = normalized;

    cardItems.forEach((item) => {
      const matches = normalized === "all" || item.photo.tag === normalized;
      item.visible = matches;
      item.el.hidden = !matches;
      item.el.classList.toggle("is-filtered-out", !matches);
    });

    helixFocusedYear = null;
    refreshLayout();
  }

  function focusPhotoById(id) {
    let targetItem = cardItems.find((item) => item.photo.id === id);
    if (!targetItem) return;

    if (!targetItem.visible) {
      setFilterTag("all");
      targetItem = cardItems.find((item) => item.photo.id === id);
      if (!targetItem) return;
    }

    if (currentMode === "ring") {
      const desiredFrontRot = -targetItem.ringAngle;
      const delta = shortestAngleDelta(ringRotY, desiredFrontRot);
      ringTargetRotY = ringRotY + delta;
      ringTargetTiltX = -4;
      ringVelY = 0;
    } else if (currentMode === "helix") {
      helixFocusedYear = targetItem.year;
      helixTargetY = -targetItem.helixY;
      helixTargetManualYaw = 0;
      updateHelixScrubberActive(targetItem.year);
      updateHelixDimming();
    } else if (currentMode === "desk") {
      targetItem.deskZ = ++deskTopZ;
      targetItem.el.style.zIndex = String(targetItem.deskZ);
      if (viewportEl && viewportEl.scrollHeight > viewportEl.clientHeight) {
        const targetScroll = Math.max(0, targetItem.deskY - viewportEl.clientHeight * 0.32);
        viewportEl.scrollTo({ top: targetScroll, behavior: prefersReducedMotion ? "auto" : "smooth" });
      }
    }
  }

  function clampDeskCardsToViewport() {
    const visibleItems = getOrderedVisibleItems();
    const params = getDeskGridParams(visibleItems.length);
    const { sideSafe, topSafe, maxX, maxY } = params;

    visibleItems.forEach((item, idx) => {
      if (!item.deskPositioned) {
        assignBalancedDeskSlot(item, idx, visibleItems.length, params, true);
        item.deskZ = ++deskTopZ;
      } else {
        item.deskTargetX = clamp(item.deskTargetX, sideSafe, maxX);
        item.deskTargetY = clamp(item.deskTargetY, topSafe, maxY);
      }
    });
  }

  function refreshLayout() {
    const { vw, isMobile, isCompact } = getViewportMetrics();
    const bucket = isCompact ? "compact" : isMobile ? "mobile" : "desktop";
    const bucketChanged = bucket !== lastBreakpointBucket;
    lastBreakpointBucket = bucket;

    if (viewportEl) {
      viewportEl.style.perspective = currentMode === "desk" ? "none" : isMobile ? "980px" : "1350px";
    }
    updateStageHint(currentMode);

    if (currentMode === "ring") {
      if (bucketChanged) {
        ringTargetCameraZ = isMobile ? -260 : -130;
      }
      ringTargetCameraZ = clamp(ringTargetCameraZ, -680, 220);
      computeRingLayout();
    } else if (currentMode === "helix") {
      if (bucketChanged) {
        helixTargetCameraZ = isMobile ? -200 : -80;
      }
      helixTargetCameraZ = clamp(helixTargetCameraZ, -560, 180);
      computeHelixLayout();
    } else if (currentMode === "desk") {
      if (deskIsTidy) {
        layoutDeskTidy();
      } else if (!deskInitialized) {
        layoutDeskBalanced({ snap: true });
      } else {
        clearDeskScrollBounds();
        clampDeskCardsToViewport();
      }
    }
    void vw;
  }

  function setPaused(paused) {
    isPaused = Boolean(paused);
  }

  function resetStage() {
    const { isMobile } = getViewportMetrics();
    resetStagePointers();
    clearDeskScrollBounds();

    currentFilterTag = "all";
    cardItems.forEach((item, idx) => {
      item.visible = true;
      item.el.hidden = false;
      item.el.classList.remove("is-filtered-out", "is-dimmed", "is-dragging");
      item.deskPositioned = false;
      item.deskZ = 10 + idx;
    });

    ringRotY = 0;
    ringTargetRotY = null;
    ringVelY = 0;
    ringTiltX = -4;
    ringTargetTiltX = -4;
    ringCameraZ = isMobile ? -260 : -130;
    ringTargetCameraZ = ringCameraZ;
    isHoveringCard = false;

    helixScrollY = 0;
    helixTargetY = 0;
    helixRotY = 0;
    helixManualYaw = 0;
    helixTargetManualYaw = 0;
    helixCameraZ = isMobile ? -200 : -80;
    helixTargetCameraZ = helixCameraZ;
    helixFocusedYear = null;

    deskIsTidy = false;
    deskInitialized = false;
    activeDraggingCard = null;
    deskTopZ = 20;

    setMode("ring");
    applyCardTransforms(1);
  }

  // 初始化舞台
  updateModeChrome(currentMode);
  wireStageInteraction();
  wireControls();
  refreshLayout();
  applyCardTransforms(1);
  rafId = window.requestAnimationFrame(tick);

  return {
    setMode,
    setFilterTag,
    focusPhotoById,
    getVisiblePhotos,
    refreshLayout,
    setPaused,
    resetStage
  };
}

  ns.createPhotoStage = createPhotoStage;
})(window.FriendshipArchive = window.FriendshipArchive || {});
