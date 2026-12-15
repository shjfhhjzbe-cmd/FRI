(function (ns) {
  "use strict";

  const resolveAssetUrl = ns.resolveAssetUrl || ((src) => src);

const STAMPS_STORAGE_KEY = "friendship_archive_stamps_v1";

/**
 * 从 localStorage 读取照片背面印章记录
 * @returns {Record<string, string[]>}
 */
function loadStampStore() {
  try {
    const raw = window.localStorage.getItem(STAMPS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * 持久化印章记录到 localStorage
 * @param {Record<string, string[]>} store
 */
function saveStampStore(store) {
  try {
    window.localStorage.setItem(STAMPS_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // 忽略无痕模式或存储配额异常
  }
}

/**
 * 从日期字符串提取四位年份
 * @param {string} dateStr
 * @returns {string}
 */
function extractYear(dateStr) {
  if (typeof dateStr !== "string") return "";
  const match = dateStr.match(/\d{4}/);
  return match ? match[0] : "";
}

/**
 * 根据印章 ID 生成稳定的微倾角度
 * @param {string} stampId
 * @param {number} index
 * @returns {number}
 */
function getStampRotation(stampId, index) {
  const presets = [-6, 4, -3.5, 5.5, -5];
  let hash = index;
  for (let i = 0; i < stampId.length; i += 1) {
    hash += stampId.charCodeAt(i);
  }
  return presets[hash % presets.length];
}

/**
 * 创建照片聚焦与 3D 双面翻转查看器
 */
function createCardViewer({ stamps = [], onToast, onOpenChange } = {}) {
  const dialog = document.getElementById("photo-viewer-dialog");
  const indexBadge = document.getElementById("viewer-index-badge");
  const closeBtn = document.getElementById("viewer-close-btn");
  const prevBtn = document.getElementById("viewer-prev-btn");
  const nextBtn = document.getElementById("viewer-next-btn");
  const flipCard = document.getElementById("viewer-flip-card");

  const frontImg = document.getElementById("viewer-front-img");
  const frontYear = document.getElementById("viewer-front-year");
  const frontTag = document.getElementById("viewer-front-tag");
  const frontTitle = document.getElementById("viewer-front-title");
  const frontFlipBtn = document.getElementById("viewer-flip-btn");

  const backDate = document.getElementById("viewer-back-date");
  const backLocation = document.getElementById("viewer-back-location");
  const backStory = document.getElementById("viewer-back-story");
  const backFlipBtn = document.getElementById("viewer-back-flip-btn");
  const stampedMarksEl = document.getElementById("viewer-stamped-marks");
  const stampRackEl = document.getElementById("viewer-stamp-rack");

  let photoList = [];
  let currentIndex = 0;
  let isFlipped = false;
  let wasOpen = false;
  let lastSwipeTs = 0;
  const stampStore = loadStampStore();
  const stampMap = new Map(stamps.map((item) => [item.id, item]));

  function setFlipped(nextFlipped) {
    isFlipped = Boolean(nextFlipped);
    flipCard?.classList.toggle("is-flipped", isFlipped);
  }

  function renderStampedMarks(photoId) {
    if (!stampedMarksEl) return;
    stampedMarksEl.textContent = "";
    const activeIds = Array.isArray(stampStore[photoId]) ? stampStore[photoId] : [];

    activeIds.forEach((stampId, idx) => {
      const stamp = stampMap.get(stampId);
      if (!stamp) return;
      const rot = getStampRotation(stamp.id, idx);
      const badge = document.createElement("span");
      badge.className = "stamp-imprint";
      badge.textContent = stamp.label;
      badge.style.color = stamp.color || "#B83B3B";
      badge.style.setProperty("--stamp-rot", `${rot}deg`);
      badge.style.transform = `rotate(${rot}deg)`;
      stampedMarksEl.appendChild(badge);
    });
  }

  function renderStampRack(photoId) {
    if (!stampRackEl) return;
    stampRackEl.textContent = "";
    const activeSet = new Set(Array.isArray(stampStore[photoId]) ? stampStore[photoId] : []);

    stamps.forEach((stamp) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "stamp-rack-btn";
      btn.dataset.stampId = stamp.id;
      btn.textContent = stamp.label;

      const isActive = activeSet.has(stamp.id);
      btn.classList.toggle("is-stamped", isActive);
      btn.setAttribute("aria-pressed", String(isActive));

      btn.addEventListener("click", (event) => {
        event.stopPropagation();
        toggleStamp(photoId, stamp);
      });

      stampRackEl.appendChild(btn);
    });
  }

  function toggleStamp(photoId, stamp) {
    if (!photoId || !stamp) return;
    const current = Array.isArray(stampStore[photoId]) ? [...stampStore[photoId]] : [];
    const idx = current.indexOf(stamp.id);
    let added = false;

    if (idx >= 0) {
      current.splice(idx, 1);
    } else {
      current.push(stamp.id);
      added = true;
    }

    if (current.length > 0) {
      stampStore[photoId] = current;
    } else {
      delete stampStore[photoId];
    }

    saveStampStore(stampStore);
    renderStampedMarks(photoId);
    renderStampRack(photoId);

    onToast?.(
      added ? `已盖下「${stamp.label}」印章` : `已揭下「${stamp.label}」印章`
    );
  }

  function renderCurrentPhoto() {
    if (photoList.length === 0) return;
    const photo = photoList[currentIndex];
    const totalStr = String(photoList.length).padStart(2, "0");
    const curStr = String(currentIndex + 1).padStart(2, "0");

    if (indexBadge) {
      indexBadge.textContent = `${curStr} / ${totalStr}`;
    }

    if (frontImg) {
      frontImg.src = resolveAssetUrl(photo.src);
      frontImg.alt = photo.title || "回忆照片";
    }
    if (frontYear) {
      frontYear.textContent = extractYear(photo.date) || "MEMORY";
    }
    if (frontTag) {
      frontTag.textContent = photo.tag || "回忆";
    }
    if (frontTitle) {
      frontTitle.textContent = photo.title || "";
    }

    if (backDate) {
      backDate.textContent = photo.date || "";
    }
    if (backLocation) {
      backLocation.textContent = photo.location || "";
    }
    if (backStory) {
      backStory.textContent = photo.story || "";
    }

    const disableNav = photoList.length <= 1;
    if (prevBtn) prevBtn.disabled = disableNav;
    if (nextBtn) nextBtn.disabled = disableNav;

    renderStampedMarks(photo.id);
    renderStampRack(photo.id);
  }

  function showAt(index) {
    if (photoList.length === 0) return;
    const len = photoList.length;
    currentIndex = ((index % len) + len) % len;
    setFlipped(false);
    renderCurrentPhoto();
  }

  function open(list, startIndex = 0, options = {}) {
    if (!dialog || !Array.isArray(list) || list.length === 0) return;
    photoList = list;
    const len = photoList.length;
    const safeStart = Number.isFinite(startIndex) ? Math.trunc(startIndex) : 0;
    currentIndex = ((safeStart % len) + len) % len;

    setFlipped(Boolean(options.startFlipped));
    renderCurrentPhoto();

    if (!dialog.open) {
      dialog.showModal();
      wasOpen = true;
      onOpenChange?.(true);
    }
  }

  function close() {
    if (!dialog?.open) return;
    dialog.close();
  }

  function isOpen() {
    return Boolean(dialog?.open);
  }

  function clearAllStamps() {
    Object.keys(stampStore).forEach((key) => {
      delete stampStore[key];
    });
    try {
      window.localStorage.removeItem(STAMPS_STORAGE_KEY);
    } catch {
      // 忽略无痕模式或存储异常
    }
    if (photoList.length > 0) {
      renderCurrentPhoto();
    }
  }

  function getStampStats() {
    let totalStamps = 0;
    let stampedPhotos = 0;
    Object.values(stampStore).forEach((arr) => {
      if (Array.isArray(arr) && arr.length > 0) {
        stampedPhotos += 1;
        totalStamps += arr.length;
      }
    });
    return { totalStamps, stampedPhotos };
  }

  if (dialog) {
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) {
        close();
      }
    });

    dialog.addEventListener("close", () => {
      if (wasOpen) {
        wasOpen = false;
        onOpenChange?.(false);
      }
    });
  }

  closeBtn?.addEventListener("click", close);
  prevBtn?.addEventListener("click", () => showAt(currentIndex - 1));
  nextBtn?.addEventListener("click", () => showAt(currentIndex + 1));

  frontFlipBtn?.addEventListener("click", (event) => {
    event.stopPropagation();
    setFlipped(true);
  });

  backFlipBtn?.addEventListener("click", (event) => {
    event.stopPropagation();
    setFlipped(false);
  });

  flipCard?.addEventListener("click", (event) => {
    if (performance.now() - lastSwipeTs < 350) {
      return;
    }
    if (event.target.closest("button, a, input, textarea, select, .stamp-rack")) {
      return;
    }
    setFlipped(!isFlipped);
  });

  // 移动端横滑切换上一张 / 下一张（兼容 TouchEvent 与 PointerEvent）
  if (dialog) {
    let touchStartX = null;
    let touchStartY = null;
    let touchActive = false;

    let ptrId = null;
    let ptrStartX = 0;
    let ptrStartY = 0;

    const handleSwipeDelta = (dx, dy) => {
      if (photoList.length <= 1) return false;
      if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        lastSwipeTs = performance.now();
        if (dx < 0) {
          showAt(currentIndex + 1);
        } else {
          showAt(currentIndex - 1);
        }
        return true;
      }
      return false;
    };

    dialog.addEventListener(
      "touchstart",
      (event) => {
        if (!dialog.open || event.touches.length !== 1) {
          touchActive = false;
          return;
        }
        const target = event.target;
        if (target instanceof HTMLElement && target.closest("button, a, input, textarea, select, .stamp-rack")) {
          touchActive = false;
          return;
        }
        const t = event.touches[0];
        touchStartX = t.clientX;
        touchStartY = t.clientY;
        touchActive = true;
      },
      { passive: true }
    );

    dialog.addEventListener(
      "touchend",
      (event) => {
        if (!touchActive || touchStartX === null || touchStartY === null) return;
        touchActive = false;
        const t = event.changedTouches?.[0];
        if (!t) return;
        const dx = t.clientX - touchStartX;
        const dy = t.clientY - touchStartY;
        touchStartX = null;
        touchStartY = null;
        handleSwipeDelta(dx, dy);
      },
      { passive: true }
    );

    dialog.addEventListener("touchcancel", () => {
      touchActive = false;
      touchStartX = null;
      touchStartY = null;
    });

    dialog.addEventListener("pointerdown", (event) => {
      if (!dialog.open || event.pointerType !== "touch") return;
      const target = event.target;
      if (target instanceof HTMLElement && target.closest("button, a, input, textarea, select, .stamp-rack")) {
        return;
      }
      ptrId = event.pointerId;
      ptrStartX = event.clientX;
      ptrStartY = event.clientY;
    });

    dialog.addEventListener("pointerup", (event) => {
      if (ptrId === null || event.pointerId !== ptrId || event.pointerType !== "touch") return;
      ptrId = null;
      if (performance.now() - lastSwipeTs < 120) return;
      const dx = event.clientX - ptrStartX;
      const dy = event.clientY - ptrStartY;
      handleSwipeDelta(dx, dy);
    });

    dialog.addEventListener("pointercancel", () => {
      ptrId = null;
    });
  }

  document.addEventListener("keydown", (event) => {
    if (!dialog?.open) return;
    if (event.target instanceof HTMLElement && event.target.closest("input, textarea, select")) {
      return;
    }

    if (event.key === "ArrowLeft") {
      event.preventDefault();
      showAt(currentIndex - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      showAt(currentIndex + 1);
    } else if (event.code === "Space" || event.key === " ") {
      event.preventDefault();
      setFlipped(!isFlipped);
    }
  });

  return {
    open,
    close,
    isOpen,
    clearAllStamps,
    getStampStats
  };
}

  ns.createCardViewer = createCardViewer;
})(window.FriendshipArchive = window.FriendshipArchive || {});
