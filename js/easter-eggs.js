(function (ns) {
  "use strict";

  const resolveAssetUrl = ns.resolveAssetUrl || ((src) => src);

const SCRATCH_STORAGE_KEY = "friendship_archive_scratch_v1";
const LETTER_STORAGE_KEY = "friendship_archive_letter_v1";
const NOTES_STORAGE_KEY = "friendship_archive_notes_v1";

const FX_PALETTE = [
  "#E5A952",
  "#F4D38E",
  "#F6C978",
  "#ECC6B0",
  "#B8C9B9",
  "#B9CAD8",
  "#D1C4D9",
  "#FF9F6E",
  "#F7F3EB"
];

const MORANDI_NOTE_COLORS = [
  { id: "sand", label: "暖沙黄", value: "#EFE3B8" },
  { id: "peach", label: "蜜桃粉", value: "#ECC6B0" },
  { id: "sage", label: "鼠尾草绿", value: "#B8C9B9" },
  { id: "mist", label: "雾霾蓝", value: "#B9CAD8" },
  { id: "lavender", label: "香芋紫", value: "#D1C4D9" }
];

const MOOD_STICKERS = ["🎵", "✨", "🍜", "📸", "🍻", "💌", "🔥"];

function readStorageJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeStorageJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 忽略无痕模式或存储配额限制
  }
}

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

/**
 * 复制文本到剪贴板（含不支持 Clipboard API 时的降级方案）
 */
async function copyTextSafe(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // 回退到 textarea 方案
    }
  }

  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-9999px";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

/**
 * 构建 HTML5 Canvas 烟花与纸屑特效引擎（无粒子时自动停止 rAF）
 */
function createFxEngine(canvas) {
  if (!canvas) {
    return {
      launchFireworks: () => {},
      launchConfetti: () => {}
    };
  }

  const ctx = canvas.getContext("2d");
  const supportsPopover = typeof canvas.showPopover === "function" && typeof canvas.hidePopover === "function";
  if (supportsPopover) {
    canvas.setAttribute("popover", "manual");
    canvas.style.margin = "0";
    canvas.style.padding = "0";
    canvas.style.border = "none";
    canvas.style.background = "transparent";
  }

  let viewW = window.innerWidth;
  let viewH = window.innerHeight;
  let dpr = 1;
  let rafId = null;
  let lastFrameTs = 0;
  let fireworkEndTs = 0;
  let nextRocketTs = 0;

  const rockets = [];
  const particles = [];

  function resize() {
    viewW = window.innerWidth || 1280;
    viewH = window.innerHeight || 720;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(viewW * dpr);
    canvas.height = Math.floor(viewH * dpr);
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  resize();
  window.addEventListener("resize", resize);

  function promoteToTopLayerIfModalOpen() {
    if (!supportsPopover) return;
    const hasOpenModal = Boolean(document.querySelector("dialog[open]"));
    if (hasOpenModal) {
      try {
        if (canvas.matches(":popover-open")) {
          canvas.hidePopover();
        }
        canvas.showPopover();
      } catch {
        // 忽略环境差异
      }
    }
  }

  function hideTopLayer() {
    if (!supportsPopover) return;
    try {
      if (canvas.matches(":popover-open")) {
        canvas.hidePopover();
      }
    } catch {
      // 忽略环境差异
    }
  }

  function spawnRocket() {
    const startX = randomBetween(viewW * 0.18, viewW * 0.82);
    const targetY = randomBetween(viewH * 0.16, viewH * 0.44);
    const color = FX_PALETTE[Math.floor(Math.random() * FX_PALETTE.length)];
    rockets.push({
      x: startX,
      y: viewH + 12,
      vx: randomBetween(-1.1, 1.1),
      vy: -randomBetween(9.5, 13.2),
      targetY,
      color
    });
  }

  function explodeFirework(x, y, baseColor) {
    const count = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 22 : 46;
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + randomBetween(-0.12, 0.12);
      const speed = randomBetween(1.8, 6.4);
      const color = Math.random() < 0.38
        ? "#F4D38E"
        : Math.random() < 0.65
          ? baseColor
          : FX_PALETTE[Math.floor(Math.random() * FX_PALETTE.length)];
      particles.push({
        kind: "spark",
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: randomBetween(1.6, 3.2),
        color,
        alpha: 1,
        decay: randomBetween(0.012, 0.022),
        gravity: 0.065,
        drag: 0.972
      });
    }
  }

  function spawnConfettiBurst(originX, originY) {
    const count = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 24 : 56;
    for (let i = 0; i < count; i += 1) {
      const angle = randomBetween(-Math.PI * 0.92, -Math.PI * 0.08);
      const speed = randomBetween(3.2, 9.6);
      const color = FX_PALETTE[Math.floor(Math.random() * FX_PALETTE.length)];
      particles.push({
        kind: "confetti",
        x: originX + randomBetween(-18, 18),
        y: originY + randomBetween(-10, 10),
        vx: Math.cos(angle) * speed + randomBetween(-1.2, 1.2),
        vy: Math.sin(angle) * speed - randomBetween(0.5, 2.2),
        w: randomBetween(6, 10),
        h: randomBetween(3.5, 6.2),
        tilt: randomBetween(0, Math.PI * 2),
        tiltSpeed: randomBetween(0.09, 0.22),
        rotation: randomBetween(0, Math.PI * 2),
        rotSpeed: randomBetween(-0.12, 0.12),
        color,
        alpha: 1,
        decay: randomBetween(0.008, 0.015),
        gravity: 0.15,
        drag: 0.984
      });
    }
  }

  function ensureLoop() {
    if (rafId !== null) return;
    lastFrameTs = performance.now();
    rafId = window.requestAnimationFrame(tick);
  }

  function tick(now) {
    const dtScale = clamp((now - lastFrameTs) / 16.67, 0.4, 2.4);
    lastFrameTs = now;

    if (!ctx) {
      rafId = null;
      return;
    }

    ctx.clearRect(0, 0, viewW, viewH);

    if (now < fireworkEndTs && now >= nextRocketTs) {
      spawnRocket();
      if (Math.random() < 0.35) {
        spawnRocket();
      }
      nextRocketTs = now + randomBetween(320, 560);
    }

    // 更新上升火箭
    for (let i = rockets.length - 1; i >= 0; i -= 1) {
      const r = rockets[i];
      r.x += r.vx * dtScale;
      r.y += r.vy * dtScale;
      r.vy += 0.12 * dtScale;

      ctx.save();
      ctx.beginPath();
      ctx.arc(r.x, r.y, 2.6, 0, Math.PI * 2);
      ctx.fillStyle = "#F4D38E";
      ctx.shadowColor = r.color;
      ctx.shadowBlur = 10;
      ctx.fill();
      ctx.restore();

      if (r.y <= r.targetY || r.vy >= -1.2) {
        explodeFirework(r.x, r.y, r.color);
        rockets.splice(i, 1);
      }
    }

    // 更新火花与纸屑粒子
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.vx *= Math.pow(p.drag, dtScale);
      p.vy *= Math.pow(p.drag, dtScale);
      p.vy += p.gravity * dtScale;
      p.x += p.vx * dtScale;
      p.y += p.vy * dtScale;
      p.alpha -= p.decay * dtScale;

      if (p.alpha <= 0.02 || p.y > viewH + 40) {
        particles.splice(i, 1);
        continue;
      }

      ctx.save();
      ctx.globalAlpha = clamp(p.alpha, 0, 1);
      if (p.kind === "spark") {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 8;
        ctx.fill();
      } else {
        p.tilt += p.tiltSpeed * dtScale;
        p.rotation += p.rotSpeed * dtScale;
        const scaleY = Math.cos(p.tilt);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.scale(1, Math.abs(scaleY) < 0.2 ? 0.2 : scaleY);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      }
      ctx.restore();
    }

    if (particles.length === 0 && rockets.length === 0 && now >= fireworkEndTs) {
      ctx.clearRect(0, 0, viewW, viewH);
      rafId = null;
      hideTopLayer();
      return;
    }

    rafId = window.requestAnimationFrame(tick);
  }

  function launchFireworks(durationMs = 3600) {
    const now = performance.now();
    const safeDuration = Math.max(600, durationMs);
    fireworkEndTs = Math.max(fireworkEndTs, now + safeDuration);
    nextRocketTs = now;
    promoteToTopLayerIfModalOpen();
    spawnRocket();
    ensureLoop();
  }

  function launchConfetti(originX, originY) {
    const x = Number.isFinite(originX) ? originX : viewW * 0.5;
    const y = Number.isFinite(originY) ? originY : viewH * 0.44;
    promoteToTopLayerIfModalOpen();
    spawnConfettiBurst(x, y);
    ensureLoop();
  }

  return {
    launchFireworks,
    launchConfetti
  };
}

/**
 * 创建四大互动彩蛋模块与烟花引擎
 */
function createEasterEggs({
  config,
  getPhotos,
  onOpenPhotoInViewer,
  onToast,
  onModalStateChange
} = {}) {
  const fxCanvas = document.getElementById("fx-fireworks-canvas");
  const { launchFireworks, launchConfetti } = createFxEngine(fxCanvas);

  // 统一管理弹窗打开状态，保证背景 3D 自动旋转正确暂停/恢复
  const openDialogs = new Set();

  function bindDialogLifecycle(dialog, closeBtn, onAfterClose) {
    if (!dialog) return;

    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) {
        dialog.close();
      }
    });

    dialog.addEventListener("close", () => {
      const had = openDialogs.delete(dialog);
      if (had && openDialogs.size === 0) {
        onModalStateChange?.(false);
      }
      onAfterClose?.();
    });

    closeBtn?.addEventListener("click", () => {
      if (dialog.open) dialog.close();
    });
  }

  function showModalTracked(dialog) {
    if (!dialog) return;
    if (!dialog.open) {
      const prevSize = openDialogs.size;
      openDialogs.add(dialog);
      dialog.showModal();
      if (prevSize === 0) {
        onModalStateChange?.(true);
      }
    }
  }

  function getElementCenter(el) {
    if (!el) return { x: window.innerWidth * 0.5, y: window.innerHeight * 0.45 };
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      return { x: window.innerWidth * 0.5, y: window.innerHeight * 0.45 };
    }
    return {
      x: rect.left + rect.width * 0.5,
      y: rect.top + rect.height * 0.5
    };
  }

  // =========================================================================
  // 1. 随机回忆盲盒 (#btn-egg-gacha -> #gacha-dialog)
  // =========================================================================
  const gachaBtn = document.getElementById("btn-egg-gacha");
  const gachaDialog = document.getElementById("gacha-dialog");
  const gachaCloseBtn = document.getElementById("gacha-close-btn");
  const gachaStage = document.getElementById("gacha-stage");
  const gachaCardSlot = document.getElementById("gacha-card-slot");
  const gachaStatusText = document.getElementById("gacha-status-text");
  const gachaInspectBtn = document.getElementById("gacha-inspect-btn");
  const gachaAgainBtn = document.getElementById("gacha-again-btn");

  const seenPhotoIds = new Set();
  let lastDrawnPhotoId = null;
  let currentDrawnPhoto = null;
  let gachaShuffleTimer = null;

  function renderGachaPolaroid(photo, isMystery = false) {
    if (!gachaCardSlot || !photo) return;
    gachaCardSlot.textContent = "";

    const card = document.createElement("div");
    card.className = "gacha-polaroid";

    const img = document.createElement("img");
    img.src = resolveAssetUrl(photo.src);
    img.alt = isMystery ? "洗牌中的回忆" : (photo.title || "回忆照片");

    const title = document.createElement("h3");
    title.textContent = isMystery ? "正在洗牌记忆碎片..." : (photo.title || "");

    const meta = document.createElement("p");
    meta.textContent = isMystery
      ? "请稍候 · 命运抽卡中"
      : `${photo.date || ""} · ${photo.location || ""}`;

    card.appendChild(img);
    card.appendChild(title);
    card.appendChild(meta);
    gachaCardSlot.appendChild(card);
  }

  function pickNextGachaPhoto(photos) {
    if (!Array.isArray(photos) || photos.length === 0) return null;
    let pool = photos.filter((p) => !seenPhotoIds.has(p.id));
    if (pool.length === 0) {
      seenPhotoIds.clear();
      pool = photos.length > 1
        ? photos.filter((p) => p.id !== lastDrawnPhotoId)
        : photos;
    }
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    seenPhotoIds.add(chosen.id);
    lastDrawnPhotoId = chosen.id;
    return chosen;
  }

  function clearGachaTimer() {
    if (gachaShuffleTimer !== null) {
      window.clearTimeout(gachaShuffleTimer);
      gachaShuffleTimer = null;
    }
    gachaStage?.classList.remove("is-shuffling");
  }

  function runGachaDraw() {
    const photos = getPhotos?.() || [];
    if (photos.length === 0) {
      onToast?.("当前筛选下还没有可抽取的回忆哦");
      return;
    }

    clearGachaTimer();
    const targetPhoto = pickNextGachaPhoto(photos);
    if (!targetPhoto) return;

    currentDrawnPhoto = null;
    if (gachaInspectBtn) gachaInspectBtn.disabled = true;
    if (gachaAgainBtn) gachaAgainBtn.disabled = true;

    const previewPhoto = photos[Math.floor(Math.random() * photos.length)];
    renderGachaPolaroid(previewPhoto, true);
    gachaStage?.classList.add("is-shuffling");

    if (gachaStatusText) {
      gachaStatusText.textContent = "正在洗牌中，优先抽取还未细看的回忆...";
    }

    gachaShuffleTimer = window.setTimeout(() => {
      gachaShuffleTimer = null;
      gachaStage?.classList.remove("is-shuffling");
      currentDrawnPhoto = targetPhoto;
      renderGachaPolaroid(targetPhoto, false);

      const remainingCount = photos.filter((p) => !seenPhotoIds.has(p.id)).length;
      if (gachaStatusText) {
        gachaStatusText.textContent = remainingCount > 0
          ? `抽中了 ${targetPhoto.date} 的瞬间（本轮还剩 ${remainingCount} 张未拆）`
          : "本轮回忆已全部抽过一遍，下一抽将重新洗牌 ✨";
      }

      if (gachaInspectBtn) gachaInspectBtn.disabled = false;
      if (gachaAgainBtn) gachaAgainBtn.disabled = false;

      const center = getElementCenter(gachaStage);
      launchConfetti(center.x, center.y);
    }, 740);
  }

  function openGacha() {
    if (!gachaDialog) return;
    showModalTracked(gachaDialog);
    runGachaDraw();
  }

  bindDialogLifecycle(gachaDialog, gachaCloseBtn, clearGachaTimer);
  gachaBtn?.addEventListener("click", openGacha);
  gachaAgainBtn?.addEventListener("click", runGachaDraw);
  gachaInspectBtn?.addEventListener("click", () => {
    if (!currentDrawnPhoto) return;
    const picked = currentDrawnPhoto;
    if (gachaDialog?.open) gachaDialog.close();
    onOpenPhotoInViewer?.(picked, { startFlipped: false });
  });

  // =========================================================================
  // 2. Canvas 刮刮乐隐藏彩蛋 (#btn-egg-scratch -> #scratch-dialog)
  // =========================================================================
  const scratchBtn = document.getElementById("btn-egg-scratch");
  const scratchBadge = document.getElementById("scratch-badge");
  const scratchDialog = document.getElementById("scratch-dialog");
  const scratchCloseBtn = document.getElementById("scratch-close-btn");
  const scratchTabs = document.getElementById("scratch-tabs");
  const scratchHintText = document.getElementById("scratch-hint-text");
  const scratchFrame = document.getElementById("scratch-card-frame");
  const scratchSecretImg = document.getElementById("scratch-secret-img");
  const scratchCanvas = document.getElementById("scratch-canvas");
  const scratchProgressFill = document.getElementById("scratch-progress-fill");
  const scratchProgressText = document.getElementById("scratch-progress-text");
  const scratchCaptionBox = document.getElementById("scratch-caption-box");
  const scratchSecretTitle = document.getElementById("scratch-secret-title");
  const scratchSecretCaption = document.getElementById("scratch-secret-caption");
  const scratchResetBtn = document.getElementById("scratch-reset-btn");

  const scratchCards = Array.isArray(config?.scratchCards) ? config.scratchCards : [];
  const unlockedScratchIds = new Set(
    Array.isArray(readStorageJson(SCRATCH_STORAGE_KEY, []))
      ? readStorageJson(SCRATCH_STORAGE_KEY, [])
      : []
  );

  let activeScratchIndex = 0;
  let isScratching = false;
  let isCardRevealed = false;
  let lastScratchPt = null;
  let lastProgressCheckTs = 0;
  let scratchDpr = 1;

  function updateScratchBadge() {
    if (!scratchBadge) return;
    const remaining = scratchCards.filter((c) => !unlockedScratchIds.has(c.id)).length;
    if (remaining > 0) {
      scratchBadge.hidden = false;
      scratchBadge.textContent = remaining === scratchCards.length ? "NEW" : String(remaining);
    } else {
      scratchBadge.hidden = true;
    }
  }

  function setScratchProgressUI(pct) {
    const safePct = clamp(Math.round(pct), 0, 100);
    if (scratchProgressFill) scratchProgressFill.style.width = `${safePct}%`;
    if (scratchProgressText) scratchProgressText.textContent = `${safePct}%`;
  }

  function renderScratchTabs() {
    if (!scratchTabs) return;
    scratchTabs.textContent = "";
    scratchCards.forEach((card, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "scratch-tab-btn";
      btn.setAttribute("role", "tab");
      const isActive = idx === activeScratchIndex;
      const isDone = unlockedScratchIds.has(card.id);
      btn.classList.toggle("is-active", isActive);
      btn.setAttribute("aria-selected", String(isActive));
      btn.textContent = isDone ? `彩蛋 #${idx + 1} ✓` : `彩蛋 #${idx + 1}`;
      btn.addEventListener("click", () => selectScratchCard(idx));
      scratchTabs.appendChild(btn);
    });
  }

  function paintScratchFoil() {
    if (!scratchCanvas || !scratchFrame) return;
    const rect = scratchFrame.getBoundingClientRect();
    const cssW = scratchFrame.clientWidth > 0 ? scratchFrame.clientWidth : (rect.width > 0 ? rect.width : 480);
    const cssH = scratchFrame.clientHeight > 0 ? scratchFrame.clientHeight : (rect.height > 0 ? rect.height : 300);
    scratchDpr = Math.min(window.devicePixelRatio || 1, 2);

    const w = Math.floor(cssW * scratchDpr);
    const h = Math.floor(cssH * scratchDpr);
    scratchCanvas.width = w;
    scratchCanvas.height = h;

    const ctx = scratchCanvas.getContext("2d");
    if (!ctx) return;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "source-over";

    // 香槟金拉丝金属涂层底色
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, "#D9BC84");
    grad.addColorStop(0.28, "#F2DFB4");
    grad.addColorStop(0.55, "#C79C55");
    grad.addColorStop(0.8, "#E8D09B");
    grad.addColorStop(1, "#B88940");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 细腻斜向光泽与拉丝纹理
    ctx.save();
    for (let i = -h; i < w + h; i += 18 * scratchDpr) {
      ctx.fillStyle = i % 36 === 0 ? "rgba(255, 255, 255, 0.09)" : "rgba(92, 60, 18, 0.05)";
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 8 * scratchDpr, 0);
      ctx.lineTo(i - h * 0.45 + 8 * scratchDpr, h);
      ctx.lineTo(i - h * 0.45, h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 虚线描边装饰框
    const inset = 14 * scratchDpr;
    ctx.save();
    ctx.strokeStyle = "rgba(84, 56, 18, 0.34)";
    ctx.lineWidth = 1.5 * scratchDpr;
    ctx.setLineDash([6 * scratchDpr, 5 * scratchDpr]);
    ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
    ctx.restore();

    // 居中提示文字
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#4A3416";
    ctx.font = `600 ${Math.round(18 * scratchDpr)}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.fillText("用鼠标或手指刮开涂层", w / 2, h / 2 - 10 * scratchDpr);
    ctx.fillStyle = "rgba(74, 52, 22, 0.68)";
    ctx.font = `500 ${Math.round(11 * scratchDpr)}px "JetBrains Mono", monospace`;
    ctx.fillText("SECRET ARCHIVE · SCRATCH 52%", w / 2, h / 2 + 16 * scratchDpr);
    ctx.restore();
  }

  function revealCurrentScratchCard(silent = false) {
    const card = scratchCards[activeScratchIndex];
    if (!card) return;
    isCardRevealed = true;
    isScratching = false;
    scratchCanvas?.classList.add("is-revealed");
    if (scratchCaptionBox) scratchCaptionBox.hidden = false;
    setScratchProgressUI(100);

    if (!unlockedScratchIds.has(card.id)) {
      unlockedScratchIds.add(card.id);
      writeStorageJson(SCRATCH_STORAGE_KEY, Array.from(unlockedScratchIds));
      updateScratchBadge();
      renderScratchTabs();
    }

    if (!silent) {
      const center = getElementCenter(scratchFrame);
      launchConfetti(center.x, center.y);
      onToast?.(`已解锁隐藏彩蛋：${card.title}`);
    }
  }

  function selectScratchCard(index, forcePaintFresh = false) {
    if (scratchCards.length === 0) return;
    activeScratchIndex = clamp(index, 0, scratchCards.length - 1);
    const card = scratchCards[activeScratchIndex];

    renderScratchTabs();

    if (scratchHintText) {
      scratchHintText.textContent = card.hint || "用手指或鼠标涂抹香槟金涂层，刮开 52% 即解锁！";
    }
    if (scratchSecretImg) {
      scratchSecretImg.src = resolveAssetUrl(card.src);
      scratchSecretImg.alt = card.title || "隐藏彩蛋照片";
    }
    if (scratchSecretTitle) scratchSecretTitle.textContent = card.title || "";
    if (scratchSecretCaption) scratchSecretCaption.textContent = card.caption || "";

    const alreadyUnlocked = !forcePaintFresh && unlockedScratchIds.has(card.id);
    if (alreadyUnlocked) {
      revealCurrentScratchCard(true);
    } else {
      isCardRevealed = false;
      isScratching = false;
      scratchCanvas?.classList.remove("is-revealed");
      if (scratchCaptionBox) scratchCaptionBox.hidden = true;
      setScratchProgressUI(0);
      paintScratchFoil();
    }
  }

  function getScratchPoint(event) {
    const rect = scratchCanvas.getBoundingClientRect();
    const scaleX = rect.width > 0 ? scratchCanvas.width / rect.width : 1;
    const scaleY = rect.height > 0 ? scratchCanvas.height / rect.height : 1;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY
    };
  }

  function eraseAtPoint(fromPt, toPt, brushRadius = 22) {
    const ctx = scratchCanvas?.getContext("2d");
    if (!ctx) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "destination-out";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = brushRadius * 2 * scratchDpr;
    ctx.beginPath();
    ctx.moveTo(fromPt.x, fromPt.y);
    ctx.lineTo(toPt.x, toPt.y);
    ctx.stroke();

    // 起笔点补圆，确保轻点也能刮开
    ctx.beginPath();
    ctx.arc(toPt.x, toPt.y, brushRadius * scratchDpr, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function checkScratchProgress(force = false) {
    if (!scratchCanvas || isCardRevealed) return;
    const now = performance.now();
    if (!force && now - lastProgressCheckTs < 120) return;
    lastProgressCheckTs = now;

    const ctx = scratchCanvas.getContext("2d");
    if (!ctx || scratchCanvas.width === 0 || scratchCanvas.height === 0) return;

    const { width, height } = scratchCanvas;
    const data = ctx.getImageData(0, 0, width, height).data;
    const step = 8;
    let sampled = 0;
    let cleared = 0;

    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < width; x += step) {
        const alphaIdx = (y * width + x) * 4 + 3;
        sampled += 1;
        if (data[alphaIdx] < 128) {
          cleared += 1;
        }
      }
    }

    const ratio = sampled > 0 ? cleared / sampled : 0;
    setScratchProgressUI(ratio * 100);

    if (ratio >= 0.52) {
      revealCurrentScratchCard(false);
    }
  }

  if (scratchCanvas) {
    scratchCanvas.addEventListener("pointerdown", (event) => {
      if (isCardRevealed) return;
      event.preventDefault();
      try {
        scratchCanvas.setPointerCapture(event.pointerId);
      } catch {
        // 忽略合成事件或不支持指针捕获的环境
      }
      isScratching = true;
      const brushRadius = event.pointerType === "touch" ? 28 : 22;
      const pt = getScratchPoint(event);
      lastScratchPt = pt;
      eraseAtPoint(pt, pt, brushRadius);
      checkScratchProgress(false);
    });

    scratchCanvas.addEventListener("pointermove", (event) => {
      if (!isScratching || isCardRevealed || !lastScratchPt) return;
      const brushRadius = event.pointerType === "touch" ? 28 : 22;
      const pt = getScratchPoint(event);
      eraseAtPoint(lastScratchPt, pt, brushRadius);
      lastScratchPt = pt;
      checkScratchProgress(false);
    });

    const stopScratch = () => {
      if (!isScratching) return;
      isScratching = false;
      lastScratchPt = null;
      checkScratchProgress(true);
    };

    scratchCanvas.addEventListener("pointerup", stopScratch);
    scratchCanvas.addEventListener("pointercancel", stopScratch);
  }

  scratchResetBtn?.addEventListener("click", () => {
    selectScratchCard(activeScratchIndex, true);
  });

  function openScratch() {
    if (!scratchDialog) return;
    showModalTracked(scratchDialog);
    selectScratchCard(activeScratchIndex, false);
  }

  bindDialogLifecycle(scratchDialog, scratchCloseBtn, () => {
    isScratching = false;
    lastScratchPt = null;
  });
  scratchBtn?.addEventListener("click", openScratch);
  updateScratchBadge();

  // =========================================================================
  // 3. 火漆封口默契长信 (#btn-egg-letter -> #letter-dialog)
  // =========================================================================
  const letterBtn = document.getElementById("btn-egg-letter");
  const letterBadge = document.getElementById("letter-badge");
  const letterDialog = document.getElementById("letter-dialog");
  const letterCloseBtn = document.getElementById("letter-close-btn");
  const envelopeScene = document.getElementById("envelope-scene");
  const envelopeTip = envelopeScene?.querySelector(".envelope-tip");
  const waxSealBtn = document.getElementById("wax-seal-btn");
  const waxSealCaption = waxSealBtn?.querySelector(".wax-seal-caption");

  const quizPanel = document.getElementById("quiz-panel");
  const quizQuestionText = document.getElementById("quiz-question-text");
  const quizOptions = document.getElementById("quiz-options");
  const quizHintBtn = document.getElementById("quiz-hint-btn");
  const quizFeedback = document.getElementById("quiz-feedback");
  const quizHintText = document.getElementById("quiz-hint-text");

  const letterPaperPanel = document.getElementById("letter-paper-panel");
  const letterTitle = document.getElementById("letter-title");
  const letterBody = document.getElementById("letter-body");
  const letterSignature = document.getElementById("letter-signature");
  const letterReplayFxBtn = document.getElementById("letter-replay-fx-btn");

  const letterConfig = config?.secretLetter || {};
  const letterQuestions = Array.isArray(letterConfig.questions) ? letterConfig.questions : [];
  let isLetterUnlocked = Boolean(readStorageJson(LETTER_STORAGE_KEY, false));
  let currentQuestionIdx = 0;
  let letterRevealTimer = null;
  let quizAdvanceTimer = null;

  const WITTY_WRONG_FEEDBACKS = [
    "差一点点！再回忆一下咱俩的黑历史~",
    "选错啦，是不是太久没一起干饭忘掉啦？",
    "警报！默契值短暂掉线，再试一次~"
  ];

  function updateLetterBadge() {
    if (!letterBadge) return;
    if (isLetterUnlocked) {
      letterBadge.hidden = true;
    } else {
      letterBadge.hidden = false;
      letterBadge.textContent = "1";
    }
  }

  function clearLetterTimers() {
    if (letterRevealTimer !== null) {
      window.clearTimeout(letterRevealTimer);
      letterRevealTimer = null;
    }
    if (quizAdvanceTimer !== null) {
      window.clearTimeout(quizAdvanceTimer);
      quizAdvanceTimer = null;
    }
  }

  function renderLetterPaper() {
    if (letterTitle) {
      letterTitle.textContent = letterConfig.letterTitle || "致我最好的朋友：";
    }
    if (letterSignature) {
      letterSignature.textContent = letterConfig.signature || "";
    }
    if (letterBody) {
      letterBody.textContent = "";
      const paragraphs = Array.isArray(letterConfig.paragraphs) ? letterConfig.paragraphs : [];
      paragraphs.forEach((text, idx) => {
        const p = document.createElement("p");
        p.textContent = text;
        p.style.opacity = "0";
        p.style.transform = "translateY(8px)";
        p.style.transition = "opacity 0.5s ease, transform 0.5s ease";
        letterBody.appendChild(p);
        window.setTimeout(() => {
          p.style.opacity = "1";
          p.style.transform = "translateY(0)";
        }, 90 + idx * 140);
      });
    }
  }

  function openEnvelopeAndRevealLetter(isFirstUnlock = false) {
    clearLetterTimers();
    if (quizPanel) quizPanel.hidden = true;
    envelopeScene?.classList.add("is-opened");

    if (!isLetterUnlocked) {
      isLetterUnlocked = true;
      writeStorageJson(LETTER_STORAGE_KEY, true);
      updateLetterBadge();
    }

    letterRevealTimer = window.setTimeout(() => {
      letterRevealTimer = null;
      renderLetterPaper();
      if (letterPaperPanel) letterPaperPanel.hidden = false;
      launchFireworks(4200);
      if (isFirstUnlock) {
        onToast?.("默契验证通过，火漆长信已拆封 🎆");
      }
    }, 640);
  }

  function renderQuizQuestion(idx) {
    const q = letterQuestions[idx];
    if (!q) {
      openEnvelopeAndRevealLetter(true);
      return;
    }

    if (quizQuestionText) quizQuestionText.textContent = q.prompt || "";
    if (quizFeedback) quizFeedback.textContent = "";
    if (quizHintText) {
      quizHintText.hidden = true;
      quizHintText.textContent = q.hint || "凭咱俩的默契选最真实的那一项！";
    }

    if (!quizOptions) return;
    quizOptions.textContent = "";

    const options = Array.isArray(q.options) ? q.options : [];
    options.forEach((optText, optIndex) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "quiz-option-btn";
      btn.textContent = optText;

      btn.addEventListener("click", () => {
        if (optIndex === q.correctIndex) {
          btn.classList.add("is-correct");
          quizOptions.querySelectorAll("button").forEach((b) => {
            b.disabled = true;
          });
          if (quizFeedback) {
            quizFeedback.textContent = idx + 1 < letterQuestions.length
              ? "默契满分！下一题 →"
              : "暗号全中！正在拆开火漆印...";
          }
          quizAdvanceTimer = window.setTimeout(() => {
            quizAdvanceTimer = null;
            if (idx + 1 < letterQuestions.length) {
              currentQuestionIdx = idx + 1;
              renderQuizQuestion(currentQuestionIdx);
            } else {
              openEnvelopeAndRevealLetter(true);
            }
          }, 480);
        } else {
          btn.classList.add("is-wrong");
          btn.animate?.(
            [
              { transform: "translateX(0)" },
              { transform: "translateX(-6px)" },
              { transform: "translateX(6px)" },
              { transform: "translateX(-4px)" },
              { transform: "translateX(0)" }
            ],
            { duration: 300, easing: "ease-out" }
          );
          if (quizFeedback) {
            const msg = WITTY_WRONG_FEEDBACKS[Math.floor(Math.random() * WITTY_WRONG_FEEDBACKS.length)];
            quizFeedback.textContent = msg;
          }
        }
      });

      quizOptions.appendChild(btn);
    });
  }

  function resetLetterScene() {
    clearLetterTimers();
    currentQuestionIdx = 0;
    envelopeScene?.classList.remove("is-opened");
    if (quizPanel) quizPanel.hidden = true;
    if (letterPaperPanel) letterPaperPanel.hidden = true;

    if (waxSealCaption) {
      waxSealCaption.textContent = isLetterUnlocked ? "重温" : "拆封";
    }
    if (envelopeTip) {
      envelopeTip.textContent = isLetterUnlocked
        ? "暗号已解锁，点击火漆印可直接重温长信与烟花"
        : "点击暗金火漆印，通过默契暗号即可拆开这封信";
    }
  }

  waxSealBtn?.addEventListener("click", () => {
    if (isLetterUnlocked || letterQuestions.length === 0) {
      openEnvelopeAndRevealLetter(false);
      return;
    }
    if (quizPanel) {
      quizPanel.hidden = false;
      renderQuizQuestion(currentQuestionIdx);
    }
  });

  quizHintBtn?.addEventListener("click", () => {
    if (!quizHintText) return;
    quizHintText.hidden = !quizHintText.hidden;
  });

  letterReplayFxBtn?.addEventListener("click", () => {
    launchFireworks(3200);
  });

  function openLetter() {
    if (!letterDialog) return;
    resetLetterScene();
    showModalTracked(letterDialog);
  }

  bindDialogLifecycle(letterDialog, letterCloseBtn, clearLetterTimers);
  letterBtn?.addEventListener("click", openLetter);
  updateLetterBadge();

  // =========================================================================
  // 4. 互动便利贴留言墙 (#btn-egg-notes -> #notes-dialog)
  // =========================================================================
  const notesBtn = document.getElementById("btn-egg-notes");
  const notesBadge = document.getElementById("notes-badge");
  const notesDialog = document.getElementById("notes-dialog");
  const notesCloseBtn = document.getElementById("notes-close-btn");
  const noteComposerToggle = document.getElementById("note-composer-toggle");
  const notesExportBtn = document.getElementById("notes-export-btn");
  const noteComposer = document.getElementById("note-composer");
  const noteAuthorInput = document.getElementById("note-author-input");
  const noteColorPicker = document.getElementById("note-color-picker");
  const noteStickerPicker = document.getElementById("note-sticker-picker");
  const noteTextInput = document.getElementById("note-text-input");
  const notesBoard = document.getElementById("notes-board");

  const initialNotesConfig = Array.isArray(config?.initialNotes) ? config.initialNotes : [];
  let notesState = loadMergedNotesState();
  let selectedNoteColor = MORANDI_NOTE_COLORS[0].value;
  let selectedNoteSticker = MOOD_STICKERS[0];
  let topNoteZIndex = 10;

  function loadMergedNotesState() {
    const saved = readStorageJson(NOTES_STORAGE_KEY, {});
    const positions = saved && typeof saved.positions === "object" && saved.positions !== null
      ? saved.positions
      : {};
    const customNotes = Array.isArray(saved?.customNotes) ? saved.customNotes : [];

    const mergedInitial = initialNotesConfig.map((note) => {
      const pos = positions[note.id];
      return {
        ...note,
        x: pos && Number.isFinite(pos.x) ? pos.x : note.x,
        y: pos && Number.isFinite(pos.y) ? pos.y : note.y,
        isCustom: false
      };
    });

    const initialIds = new Set(mergedInitial.map((n) => n.id));
    const mergedCustom = customNotes
      .filter((note) => note && typeof note.id === "string" && !initialIds.has(note.id))
      .map((note) => {
        const pos = positions[note.id];
        return {
          ...note,
          x: pos && Number.isFinite(pos.x) ? pos.x : note.x,
          y: pos && Number.isFinite(pos.y) ? pos.y : note.y,
          isCustom: true
        };
      });

    return {
      positions,
      notes: [...mergedInitial, ...mergedCustom]
    };
  }

  function persistNotesState() {
    const customNotes = notesState.notes
      .filter((n) => n.isCustom)
      .map(({ isCustom, ...rest }) => rest);

    writeStorageJson(NOTES_STORAGE_KEY, {
      positions: notesState.positions,
      customNotes
    });
  }

  function updateNotesBadge() {
    if (!notesBadge) return;
    const count = notesState.notes.length;
    notesBadge.hidden = count === 0;
    notesBadge.textContent = String(count);
  }

  function renderNotePickers() {
    if (noteColorPicker) {
      noteColorPicker.textContent = "";
      MORANDI_NOTE_COLORS.forEach((item) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "color-swatch-btn";
        btn.style.backgroundColor = item.value;
        btn.title = item.label;
        btn.setAttribute("role", "radio");
        const active = item.value === selectedNoteColor;
        btn.classList.toggle("is-selected", active);
        btn.setAttribute("aria-checked", String(active));
        btn.setAttribute("aria-label", item.label);
        btn.addEventListener("click", () => {
          selectedNoteColor = item.value;
          renderNotePickers();
        });
        noteColorPicker.appendChild(btn);
      });
    }

    if (noteStickerPicker) {
      noteStickerPicker.textContent = "";
      MOOD_STICKERS.forEach((sticker) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "sticker-pick-btn";
        btn.textContent = sticker;
        btn.setAttribute("role", "radio");
        const active = sticker === selectedNoteSticker;
        btn.classList.toggle("is-selected", active);
        btn.setAttribute("aria-checked", String(active));
        btn.setAttribute("aria-label", `贴纸 ${sticker}`);
        btn.addEventListener("click", () => {
          selectedNoteSticker = sticker;
          renderNotePickers();
        });
        noteStickerPicker.appendChild(btn);
      });
    }
  }

  function getBoardBoundsForCard(cardEl) {
    if (!notesBoard || !cardEl) {
      return { boardWidth: 1, boardHeight: 1, maxLeftPx: 0, maxTopPx: 0 };
    }
    const boardWidth = Math.max(1, notesBoard.clientWidth || notesBoard.getBoundingClientRect().width || 1);
    const boardHeight = Math.max(1, notesBoard.clientHeight || notesBoard.getBoundingClientRect().height || 1);
    const cardW = cardEl.offsetWidth || cardEl.getBoundingClientRect().width || 150;
    const cardH = cardEl.offsetHeight || cardEl.getBoundingClientRect().height || 100;
    const pad = 4;
    const maxLeftPx = Math.max(0, boardWidth - cardW - pad);
    const maxTopPx = Math.max(0, boardHeight - cardH - pad);
    return { boardWidth, boardHeight, maxLeftPx, maxTopPx };
  }

  function clampRenderedNotesToBoard() {
    if (!notesBoard) return;
    const cards = notesBoard.querySelectorAll(".sticky-note");
    cards.forEach((card) => {
      const { boardWidth, boardHeight, maxLeftPx, maxTopPx } = getBoardBoundsForCard(card);
      if (boardWidth <= 1 || boardHeight <= 1) return;
      const note = notesState.notes.find((n) => n.id === card.dataset.noteId);
      const rawLeftPct = note ? Number(note.x) || 8 : parseFloat(card.style.left) || 8;
      const rawTopPct = note ? Number(note.y) || 10 : parseFloat(card.style.top) || 10;
      const clampedLeftPx = clamp((rawLeftPct / 100) * boardWidth, 4, maxLeftPx);
      const clampedTopPx = clamp((rawTopPct / 100) * boardHeight, 4, maxTopPx);
      card.style.left = `${((clampedLeftPx / boardWidth) * 100).toFixed(2)}%`;
      card.style.top = `${((clampedTopPx / boardHeight) * 100).toFixed(2)}%`;
    });
  }

  function attachNoteDrag(noteEl, noteData) {
    let dragging = false;
    let startClientX = 0;
    let startClientY = 0;
    let startLeftPx = 0;
    let startTopPx = 0;
    let boardWidth = 1;
    let boardHeight = 1;
    let maxLeftPx = 0;
    let maxTopPx = 0;

    noteEl.addEventListener("pointerdown", (event) => {
      if (!notesBoard) return;
      event.preventDefault();
      try {
        noteEl.setPointerCapture(event.pointerId);
      } catch {
        // 忽略合成事件或不支持指针捕获的环境
      }
      dragging = true;
      noteEl.classList.add("is-dragging");
      topNoteZIndex += 1;
      noteEl.style.zIndex = String(topNoteZIndex);

      const bounds = getBoardBoundsForCard(noteEl);
      boardWidth = bounds.boardWidth;
      boardHeight = bounds.boardHeight;
      maxLeftPx = bounds.maxLeftPx;
      maxTopPx = bounds.maxTopPx;

      startClientX = event.clientX;
      startClientY = event.clientY;
      startLeftPx = noteEl.offsetLeft;
      startTopPx = noteEl.offsetTop;
    });

    noteEl.addEventListener("pointermove", (event) => {
      if (!dragging) return;
      const dx = event.clientX - startClientX;
      const dy = event.clientY - startClientY;
      const nextLeft = clamp(startLeftPx + dx, 4, Math.max(4, maxLeftPx));
      const nextTop = clamp(startTopPx + dy, 4, Math.max(4, maxTopPx));

      const xPct = Number(((nextLeft / boardWidth) * 100).toFixed(2));
      const yPct = Number(((nextTop / boardHeight) * 100).toFixed(2));

      noteData.x = xPct;
      noteData.y = yPct;
      noteEl.style.left = `${xPct}%`;
      noteEl.style.top = `${yPct}%`;
    });

    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      noteEl.classList.remove("is-dragging");
      notesState.positions[noteData.id] = { x: noteData.x, y: noteData.y };
      persistNotesState();
    };

    noteEl.addEventListener("pointerup", endDrag);
    noteEl.addEventListener("pointercancel", endDrag);
  }

  function renderNotesBoard() {
    if (!notesBoard) return;
    notesBoard.textContent = "";

    notesState.notes.forEach((note) => {
      const card = document.createElement("article");
      card.className = "sticky-note";
      card.dataset.noteId = note.id;
      card.style.backgroundColor = note.color || MORANDI_NOTE_COLORS[0].value;
      card.style.left = `${clamp(Number(note.x) || 8, 2, 82)}%`;
      card.style.top = `${clamp(Number(note.y) || 10, 2, 82)}%`;
      card.style.transform = `rotate(${Number(note.rotate) || 0}deg)`;

      const head = document.createElement("div");
      head.className = "sticky-note-head";

      const authorSpan = document.createElement("span");
      authorSpan.textContent = note.author || "匿名损友";

      const stickerSpan = document.createElement("span");
      stickerSpan.textContent = note.sticker || "✨";

      head.appendChild(authorSpan);
      head.appendChild(stickerSpan);

      const body = document.createElement("p");
      body.className = "sticky-note-text";
      body.textContent = note.text || "";

      card.appendChild(head);
      card.appendChild(body);
      attachNoteDrag(card, note);
      notesBoard.appendChild(card);
    });

    clampRenderedNotesToBoard();
  }

  noteComposerToggle?.addEventListener("click", () => {
    if (!noteComposer) return;
    noteComposer.hidden = !noteComposer.hidden;
    if (!noteComposer.hidden) {
      noteAuthorInput?.focus();
    }
  });

  noteComposer?.addEventListener("submit", (event) => {
    event.preventDefault();
    const author = noteAuthorInput?.value.trim() || "";
    const text = noteTextInput?.value.trim() || "";

    if (!author) {
      onToast?.("先签上你的大名或外号再贴吧~");
      noteAuthorInput?.focus();
      return;
    }
    if (!text) {
      onToast?.("请写下一句想留下的话哦~");
      noteTextInput?.focus();
      return;
    }

    const newNote = {
      id: `u-${Date.now().toString(36)}`,
      author,
      color: selectedNoteColor,
      sticker: selectedNoteSticker,
      text,
      x: Number(randomBetween(10, 64).toFixed(1)),
      y: Number(randomBetween(12, 60).toFixed(1)),
      rotate: Number(randomBetween(-4.5, 4.5).toFixed(1)),
      isCustom: true
    };

    notesState.notes.push(newNote);
    notesState.positions[newNote.id] = { x: newNote.x, y: newNote.y };
    persistNotesState();
    renderNotesBoard();
    updateNotesBadge();

    if (noteTextInput) noteTextInput.value = "";
    noteComposer.hidden = true;
    onToast?.("便签已钉上留言墙 ✨");
  });

  async function exportUserNotes() {
    const cleanNotes = notesState.notes.map(({ isCustom, ...rest }) => rest);
    const customCount = notesState.notes.filter((n) => n.isCustom).length;
    const snippet = `initialNotes: ${JSON.stringify(cleanNotes, null, 2)}`;

    const copied = await copyTextSafe(snippet);
    if (copied) {
      onToast?.(
        customCount > 0
          ? `已复制 ${customCount} 条新留言与排版，可直接粘贴进 memories.config.js`
          : `已复制 ${cleanNotes.length} 条便签排版，可直接粘贴进 memories.config.js`
      );
    } else {
      onToast?.("未能自动写入剪贴板，请检查浏览器权限");
    }
    return copied;
  }

  notesExportBtn?.addEventListener("click", exportUserNotes);

  function openNotes() {
    if (!notesDialog) return;
    showModalTracked(notesDialog);
    renderNotePickers();
    renderNotesBoard();
  }

  window.addEventListener("resize", () => {
    if (notesDialog?.open) {
      clampRenderedNotesToBoard();
    }
  });

  bindDialogLifecycle(notesDialog, notesCloseBtn);
  notesBtn?.addEventListener("click", openNotes);
  updateNotesBadge();

  function removeStorageKey(key) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // 忽略无痕模式或存储异常
    }
  }

  function resetScratch() {
    removeStorageKey(SCRATCH_STORAGE_KEY);
    unlockedScratchIds.clear();
    activeScratchIndex = 0;
    isCardRevealed = false;
    isScratching = false;
    lastScratchPt = null;
    updateScratchBadge();
    selectScratchCard(0, true);
  }

  function resetLetter() {
    removeStorageKey(LETTER_STORAGE_KEY);
    isLetterUnlocked = false;
    updateLetterBadge();
    resetLetterScene();
  }

  function resetNotes() {
    removeStorageKey(NOTES_STORAGE_KEY);
    notesState = loadMergedNotesState();
    topNoteZIndex = 10;
    if (noteComposer) noteComposer.hidden = true;
    updateNotesBadge();
    renderNotesBoard();
  }

  function resetGachaHistory() {
    clearGachaTimer();
    seenPhotoIds.clear();
    lastDrawnPhotoId = null;
    currentDrawnPhoto = null;
  }

  function unlockAllForPreview() {
    scratchCards.forEach((card) => {
      if (card?.id) unlockedScratchIds.add(card.id);
    });
    writeStorageJson(SCRATCH_STORAGE_KEY, Array.from(unlockedScratchIds));
    updateScratchBadge();
    if (scratchDialog?.open) {
      selectScratchCard(activeScratchIndex, false);
    } else {
      renderScratchTabs();
    }

    isLetterUnlocked = true;
    writeStorageJson(LETTER_STORAGE_KEY, true);
    updateLetterBadge();
    if (!letterDialog?.open) {
      resetLetterScene();
    } else if (waxSealCaption) {
      waxSealCaption.textContent = "重温";
    }
  }

  function getStats() {
    return {
      scratchUnlocked: unlockedScratchIds.size,
      scratchTotal: scratchCards.length,
      letterUnlocked: isLetterUnlocked,
      notesTotal: notesState.notes.length,
      userNotesCount: notesState.notes.filter((n) => n.isCustom).length
    };
  }

  function closeAllDialogs() {
    [gachaDialog, scratchDialog, letterDialog, notesDialog].forEach((dlg) => {
      if (dlg?.open) dlg.close();
    });
  }

  return {
    launchFireworks,
    launchConfetti,
    openGacha,
    openScratch,
    openLetter,
    openNotes,
    resetScratch,
    resetLetter,
    resetNotes,
    resetGachaHistory,
    unlockAllForPreview,
    getStats,
    exportUserNotes,
    closeAllDialogs
  };
}

  ns.createEasterEggs = createEasterEggs;
})(window.FriendshipArchive = window.FriendshipArchive || {});
