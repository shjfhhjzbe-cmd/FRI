(function (ns) {
  "use strict";

  const ARCHIVE_CONFIG = ns.ARCHIVE_CONFIG || window.ARCHIVE_CONFIG || {};
  const resolveAssetUrl = ns.resolveAssetUrl || ((src) => src);
  const createAudioEngine = ns.createAudioEngine;
  const createPhotoStage = ns.createPhotoStage;
  const createCardViewer = ns.createCardViewer;
  const createEasterEggs = ns.createEasterEggs;

function pad2(num) {
  return String(Math.max(0, Math.floor(num))).padStart(2, "0");
}

function parseIsoDateSafe(value) {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * 按真实日历年计算两个时间点之间的精确差值（from <= to）
 */
function calcCalendarDiff(fromDate, toDate) {
  let years = toDate.getFullYear() - fromDate.getFullYear();
  let anchor = new Date(fromDate);
  anchor.setFullYear(fromDate.getFullYear() + years);

  if (anchor > toDate) {
    years -= 1;
    anchor = new Date(fromDate);
    anchor.setFullYear(fromDate.getFullYear() + years);
  }

  const diffMs = Math.max(0, toDate.getTime() - anchor.getTime());
  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  return { years, days, hours, minutes, seconds };
}

/**
 * 轻量 Toast 提示（最多同时堆叠 3 条，约 2.8 秒后自动消失）
 */
function createToastManager(regionEl) {
  const MAX_TOASTS = 3;
  const DURATION_MS = 2800;

  return function showToast(message) {
    if (!regionEl || !message) return;

    while (regionEl.children.length >= MAX_TOASTS) {
      regionEl.firstElementChild?.remove();
    }

    const item = document.createElement("div");
    item.className = "toast-item";
    item.textContent = String(message);
    regionEl.appendChild(item);

    window.setTimeout(() => {
      item.style.transition = "opacity 0.25s ease, transform 0.25s ease";
      item.style.opacity = "0";
      item.style.transform = "translateY(-6px) scale(0.97)";
      window.setTimeout(() => {
        item.remove();
      }, 260);
    }, DURATION_MS);
  };
}

/**
 * 暗房暖金浮尘粒子画布（随音频能量轻轻呼吸，切后台自动休眠）
 */
function createAmbientDustCanvas(canvas) {
  if (!canvas) {
    return {
      setEnergy: () => {},
      resize: () => {}
    };
  }

  const ctx = canvas.getContext("2d");
  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  let prefersReducedMotion = reducedMotionQuery.matches;

  let width = window.innerWidth || 1280;
  let height = window.innerHeight || 720;
  let dpr = 1;
  let audioEnergy = 0;
  let targetEnergy = 0;
  let rafId = 0;
  let lastTs = performance.now();

  const particles = [];

  function initParticles() {
    particles.length = 0;
    const areaCount = Math.round((width * height) / 28000);
    const count = prefersReducedMotion
      ? Math.min(18, Math.max(10, Math.floor(areaCount * 0.45)))
      : Math.min(54, Math.max(22, areaCount));

    for (let i = 0; i < count; i += 1) {
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        radius: 0.7 + Math.random() * 1.65,
        baseAlpha: 0.12 + Math.random() * 0.32,
        vx: (Math.random() - 0.5) * 9,
        vy: -(4 + Math.random() * 10),
        phase: Math.random() * Math.PI * 2,
        phaseSpeed: 0.4 + Math.random() * 0.8,
        warmTint: Math.random() < 0.7 ? "244, 211, 142" : "229, 169, 82"
      });
    }
  }

  function resize() {
    width = window.innerWidth || 1280;
    height = window.innerHeight || 720;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (particles.length === 0) {
      initParticles();
    } else {
      for (const p of particles) {
        if (p.x > width) p.x = Math.random() * width;
        if (p.y > height) p.y = Math.random() * height;
      }
    }

    if (prefersReducedMotion) {
      drawFrame(0);
    }
  }

  function drawFrame(dt) {
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);

    audioEnergy += (targetEnergy - audioEnergy) * Math.min(1, dt * 8);
    const speedBoost = prefersReducedMotion ? 0.15 : 1 + audioEnergy * 1.15;
    const alphaBoost = 1 + audioEnergy * 0.7;

    for (const p of particles) {
      if (!prefersReducedMotion) {
        p.phase += p.phaseSpeed * dt;
        p.x += (p.vx + Math.sin(p.phase) * 5) * speedBoost * dt;
        p.y += p.vy * speedBoost * dt;

        if (p.y < -12) {
          p.y = height + 12;
          p.x = Math.random() * width;
        }
        if (p.x < -12) p.x = width + 12;
        if (p.x > width + 12) p.x = -12;
      }

      const twinkle = 0.72 + 0.28 * Math.sin(p.phase * 1.4);
      const alpha = Math.min(0.85, p.baseAlpha * twinkle * alphaBoost);
      const radius = p.radius * (1 + audioEnergy * 0.28);

      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${p.warmTint}, ${alpha.toFixed(3)})`;
      ctx.fill();
    }
  }

  function tick(now) {
    if (document.visibilityState === "hidden" || prefersReducedMotion) {
      rafId = 0;
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    drawFrame(dt);
    rafId = window.requestAnimationFrame(tick);
  }

  function startLoop() {
    if (rafId || document.visibilityState === "hidden") return;
    if (prefersReducedMotion) {
      drawFrame(0);
      return;
    }
    lastTs = performance.now();
    rafId = window.requestAnimationFrame(tick);
  }

  function stopLoop() {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      stopLoop();
    } else {
      startLoop();
    }
  });

  reducedMotionQuery.addEventListener?.("change", (event) => {
    prefersReducedMotion = event.matches;
    initParticles();
    if (prefersReducedMotion) {
      stopLoop();
      drawFrame(0);
    } else {
      startLoop();
    }
  });

  resize();
  startLoop();

  return {
    setEnergy(energy) {
      const val = Number(energy);
      targetEnergy = Number.isFinite(val) ? Math.max(0, Math.min(1, val)) : 0;
    },
    resize
  };
}

/**
 * 填充页面基础元信息
 */
function hydratePageMeta(meta = {}) {
  const siteTitle = meta.siteTitle || "SIDE A · 挚友时光唱片馆";
  const subtitle = meta.subtitle || "致我们未完待续的青春 B 面";

  document.title = siteTitle;

  const siteTitleEl = document.getElementById("site-title");
  if (siteTitleEl) siteTitleEl.textContent = siteTitle;

  const siteSubtitleEl = document.getElementById("site-subtitle");
  if (siteSubtitleEl) siteSubtitleEl.textContent = subtitle;
}

/**
 * 填充开场幕布外围柔焦拍立得剪影与桌面视差漂移
 */
function initIntroAmbientPolaroids(photos = []) {
  const containerEl = document.getElementById("intro-ambient-polaroids");
  const curtainEl = document.getElementById("vinyl-curtain");
  if (!containerEl || !Array.isArray(photos) || photos.length === 0) return;

  containerEl.textContent = "";
  const samplePhotos = photos.slice(0, 6);

  samplePhotos.forEach((photo, idx) => {
    const card = document.createElement("div");
    card.className = `ambient-polaroid ambient-polaroid--${idx + 1}`;

    const frame = document.createElement("div");
    frame.className = "ambient-polaroid-frame";

    const img = document.createElement("img");
    img.src = resolveAssetUrl(photo.src);
    img.alt = "";
    img.loading = "eager";
    img.decoding = "async";
    img.draggable = false;

    frame.appendChild(img);
    card.appendChild(frame);
    containerEl.appendChild(card);
  });

  if (!curtainEl) return;

  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointerQuery = window.matchMedia("(pointer: fine)");

  curtainEl.addEventListener("pointermove", (event) => {
    if (
      reducedMotionQuery.matches ||
      !finePointerQuery.matches ||
      event.pointerType !== "mouse" ||
      curtainEl.classList.contains("is-dismissed") ||
      curtainEl.classList.contains("is-launching")
    ) {
      return;
    }

    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    const normX = (event.clientX / vw - 0.5) * 2;
    const normY = (event.clientY / vh - 0.5) * 2;
    containerEl.style.setProperty("--parallax-x", `${(-normX * 10).toFixed(2)}px`);
    containerEl.style.setProperty("--parallax-y", `${(-normY * 10).toFixed(2)}px`);
  });

  curtainEl.addEventListener("pointerleave", () => {
    containerEl.style.setProperty("--parallax-x", "0px");
    containerEl.style.setProperty("--parallax-y", "0px");
  });
}

/**
 * 初始化实时相识计时器与下一个里程碑浮层
 */
function initFriendshipCounter(meta = {}) {
  const timerTextEl = document.getElementById("friendship-timer");
  const toggleBtn = document.getElementById("timer-toggle-btn");
  const popoverEl = document.getElementById("milestone-popover");
  const milestoneTitleEl = document.getElementById("milestone-title");
  const milestoneCountdownEl = document.getElementById("milestone-countdown");

  const metDate = parseIsoDateSafe(meta.metDate);
  const milestoneTitle = meta.nextMilestone?.title || "下一个重要纪念日";
  const milestoneDate = parseIsoDateSafe(meta.nextMilestone?.date);

  if (milestoneTitleEl) {
    milestoneTitleEl.textContent = milestoneTitle;
  }

  function updateClock() {
    const now = new Date();

    if (timerTextEl) {
      if (!metDate) {
        timerTextEl.textContent = "相识时光 · 持续加载中";
      } else if (now >= metDate) {
        const { years, days, hours, minutes, seconds } = calcCalendarDiff(metDate, now);
        timerTextEl.textContent = `已相识 ${years} 年 ${days} 天 ${pad2(hours)} 时 ${pad2(minutes)} 分 ${pad2(seconds)} 秒`;
      } else {
        const { years, days, hours, minutes, seconds } = calcCalendarDiff(now, metDate);
        const prefix = years > 0 ? `${years} 年 ${days} 天` : `${days} 天`;
        timerTextEl.textContent = `距离约定相遇还有 ${prefix} ${pad2(hours)} 时 ${pad2(minutes)} 分 ${pad2(seconds)} 秒`;
      }
    }

    if (milestoneCountdownEl) {
      if (!milestoneDate) {
        milestoneCountdownEl.textContent = "等待设定下一个纪念日";
      } else if (milestoneDate > now) {
        const { years, days, hours, minutes, seconds } = calcCalendarDiff(now, milestoneDate);
        const yearPart = years > 0 ? `${years} 年 ` : "";
        milestoneCountdownEl.textContent = `还有 ${yearPart}${days} 天 ${pad2(hours)} 时 ${pad2(minutes)} 分 ${pad2(seconds)} 秒`;
      } else {
        milestoneCountdownEl.textContent = "🎉 里程碑已达成，新的篇章正在开启！";
      }
    }
  }

  updateClock();
  window.setInterval(updateClock, 1000);

  function setPopoverOpen(open) {
    if (!popoverEl || !toggleBtn) return;
    popoverEl.hidden = !open;
    toggleBtn.setAttribute("aria-expanded", String(open));
  }

  toggleBtn?.addEventListener("click", (event) => {
    event.stopPropagation();
    setPopoverOpen(Boolean(popoverEl?.hidden));
  });

  document.addEventListener("click", (event) => {
    if (!popoverEl || popoverEl.hidden) return;
    const target = event.target;
    if (popoverEl.contains(target) || toggleBtn?.contains(target)) return;
    setPopoverOpen(false);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && popoverEl && !popoverEl.hidden) {
      setPopoverOpen(false);
      toggleBtn?.focus();
    }
  });

  return {
    closePopover: () => setPopoverOpen(false)
  };
}

/**
 * 动态生成顶部分类标签筛选栏
 */
function initTagFilterBar(photos = [], onSelectTag) {
  const barEl = document.getElementById("tag-filter-bar");
  if (!barEl) return { resetToAll: () => {} };

  const seen = new Set();
  const tags = [];
  for (const photo of photos) {
    const tag = typeof photo?.tag === "string" ? photo.tag.trim() : "";
    if (tag && !seen.has(tag)) {
      seen.add(tag);
      tags.push(tag);
    }
  }

  const options = [
    { label: "全部", value: "all" },
    ...tags.map((tag) => ({ label: tag, value: tag }))
  ];

  barEl.textContent = "";
  const buttons = [];

  function setActive(selectedValue) {
    buttons.forEach((btn) => {
      const active = btn.dataset.tag === selectedValue;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
  }

  options.forEach((opt, index) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "tag-chip";
    btn.dataset.tag = opt.value;
    btn.textContent = opt.label;

    const isDefault = index === 0;
    btn.classList.toggle("is-active", isDefault);
    btn.setAttribute("aria-pressed", String(isDefault));

    btn.addEventListener("click", () => {
      setActive(opt.value);
      onSelectTag?.(opt.value);
    });

    buttons.push(btn);
    barEl.appendChild(btn);
  });

  return {
    resetToAll: () => setActive("all")
  };
}

/**
 * 标题三连击隐藏彩蛋
 */
function initTitleSecretEgg(easterEggs, showToast, shouldSuppressClick) {
  const titleEl = document.getElementById("site-title");
  if (!titleEl) return;

  let clickTimes = [];
  const WINDOW_MS = 1500;

  titleEl.addEventListener("click", () => {
    if (typeof shouldSuppressClick === "function" && shouldSuppressClick()) {
      return;
    }
    const now = performance.now();
    clickTimes = clickTimes.filter((ts) => now - ts <= WINDOW_MS);
    clickTimes.push(now);

    if (clickTimes.length >= 3) {
      clickTimes = [];
      const rect = titleEl.getBoundingClientRect();
      easterEggs.launchConfetti(
        rect.left + rect.width * 0.5,
        rect.bottom + 24
      );
      showToast("🎉 被你发现隐藏彩蛋啦！愿我们永远鲜活、永远有聊不完的废话！");
    }
  });
}

/**
 * 隐形管理员调试与一键复位台（?admin=1 / Alt+Shift+A / 2.5s 长按）
 */
function initAdminConsole({
  audioEngine,
  photoStage,
  cardViewer,
  easterEggs,
  tagFilterBar,
  friendshipCounter,
  showToast,
  onModalStateChange
}) {
  const adminDialog = document.getElementById("admin-dialog");
  const adminCloseBtn = document.getElementById("admin-close-btn");
  const adminTriggerBtn = document.getElementById("admin-trigger-btn");
  const pressRingEl = document.getElementById("admin-press-ring");
  const pressRingFill = pressRingEl?.querySelector(".press-ring-fill") || null;

  const statScratchEl = document.getElementById("admin-stat-scratch");
  const statLetterEl = document.getElementById("admin-stat-letter");
  const statStampsEl = document.getElementById("admin-stat-stamps");
  const statNotesEl = document.getElementById("admin-stat-notes");
  const adminFeedbackEl = document.getElementById("admin-feedback");

  const resetAllBtn = document.getElementById("admin-reset-all-btn");
  const resetCurtainBtn = document.getElementById("admin-reset-curtain-btn");
  const resetScratchBtn = document.getElementById("admin-reset-scratch-btn");
  const resetLetterBtn = document.getElementById("admin-reset-letter-btn");
  const resetStampsNotesBtn = document.getElementById("admin-reset-stamps-notes-btn");
  const unlockAllBtn = document.getElementById("admin-unlock-all-btn");
  const exportNotesBtn = document.getElementById("admin-export-notes-btn");

  const RESET_ALL_DEFAULT_LABEL = "↺ 一键复位全部互动状态";
  const RESET_ALL_CONFIRM_LABEL = "⚠️ 再次点击确认全部复位";
  const RING_CIRCUMFERENCE = 125.66;

  let isResetConfirmPending = false;
  let resetConfirmTimer = null;
  let feedbackTimer = null;
  let suppressTitleClickUntil = 0;

  function clearResetConfirm() {
    isResetConfirmPending = false;
    if (resetConfirmTimer !== null) {
      window.clearTimeout(resetConfirmTimer);
      resetConfirmTimer = null;
    }
    if (resetAllBtn) {
      resetAllBtn.textContent = RESET_ALL_DEFAULT_LABEL;
      resetAllBtn.classList.remove("is-confirming");
    }
  }

  function showAdminFeedback(msg) {
    if (!adminFeedbackEl) return;
    if (feedbackTimer !== null) {
      window.clearTimeout(feedbackTimer);
      feedbackTimer = null;
    }
    if (!msg) {
      adminFeedbackEl.hidden = true;
      adminFeedbackEl.textContent = "";
      return;
    }
    adminFeedbackEl.textContent = msg;
    adminFeedbackEl.hidden = false;
    feedbackTimer = window.setTimeout(() => {
      feedbackTimer = null;
      adminFeedbackEl.hidden = true;
    }, 3200);
  }

  function refreshAdminStats() {
    const eggStats = easterEggs.getStats();
    const stampStats = cardViewer.getStampStats();

    if (statScratchEl) {
      statScratchEl.textContent = `${eggStats.scratchUnlocked} / ${eggStats.scratchTotal}`;
    }
    if (statLetterEl) {
      statLetterEl.textContent = eggStats.letterUnlocked ? "已拆封" : "未拆封";
    }
    if (statStampsEl) {
      statStampsEl.textContent = stampStats.totalStamps > 0
        ? `${stampStats.totalStamps} 枚 (${stampStats.stampedPhotos}张)`
        : "0 枚";
    }
    if (statNotesEl) {
      statNotesEl.textContent = eggStats.userNotesCount > 0
        ? `${eggStats.notesTotal} 条 (+${eggStats.userNotesCount})`
        : `${eggStats.notesTotal} 条`;
    }
  }

  function openAdminDialog() {
    if (!adminDialog) return;
    clearResetConfirm();
    showAdminFeedback("");
    refreshAdminStats();
    if (!adminDialog.open) {
      adminDialog.showModal();
      onModalStateChange?.(true);
    }
  }

  function closeAdminDialog() {
    if (!adminDialog?.open) return;
    clearResetConfirm();
    adminDialog.close();
  }

  function toggleAdminDialog(forceOpen) {
    if (!adminDialog) return;
    const willOpen = typeof forceOpen === "boolean" ? forceOpen : !adminDialog.open;
    if (willOpen) {
      openAdminDialog();
    } else {
      closeAdminDialog();
    }
  }

  if (adminDialog) {
    adminDialog.addEventListener("click", (event) => {
      if (event.target === adminDialog) {
        closeAdminDialog();
      }
    });

    adminDialog.addEventListener("close", () => {
      clearResetConfirm();
      onModalStateChange?.(false);
    });
  }

  adminCloseBtn?.addEventListener("click", closeAdminDialog);

  // 通道 A：URL 参数 ?admin=1 或 #admin
  const urlParams = new URLSearchParams(window.location.search);
  const hasAdminQuery = urlParams.get("admin") === "1" || window.location.hash === "#admin";
  if (adminTriggerBtn) {
    adminTriggerBtn.hidden = !hasAdminQuery;
    adminTriggerBtn.addEventListener("click", () => {
      openAdminDialog();
    });
  }

  // 通道 B：桌面快捷键 Alt + Shift + A
  document.addEventListener("keydown", (event) => {
    if (
      event.altKey &&
      event.shiftKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      (event.code === "KeyA" || (typeof event.key === "string" && event.key.toLowerCase() === "a"))
    ) {
      const target = event.target;
      if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) {
        return;
      }
      event.preventDefault();
      toggleAdminDialog();
    }
  });

  // 通道 C：跨端通用 2.5s 长按（#mini-turntable / #site-title / .tonearm-pivot）
  function attachLongPressTrigger(targetEl, { isTitle = false } = {}) {
    if (!targetEl) return;

    const HOLD_MS = 2500;
    const RING_DELAY_MS = 250;
    const MOVE_LIMIT_PX = 10;

    let activePtrId = null;
    let startX = 0;
    let startY = 0;
    let startTs = 0;
    let showTimer = null;
    let triggerTimer = null;
    let rafId = 0;

    const hideRing = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (pressRingEl) {
        pressRingEl.classList.remove("is-active");
        pressRingEl.hidden = true;
      }
      if (pressRingFill) {
        pressRingFill.style.strokeDashoffset = String(RING_CIRCUMFERENCE);
      }
    };

    const cancelHold = () => {
      activePtrId = null;
      if (showTimer !== null) {
        window.clearTimeout(showTimer);
        showTimer = null;
      }
      if (triggerTimer !== null) {
        window.clearTimeout(triggerTimer);
        triggerTimer = null;
      }
      hideRing();
    };

    const updateRingFrame = () => {
      if (activePtrId === null) return;
      const elapsed = performance.now() - startTs;
      const progress = Math.max(0, Math.min(1, elapsed / HOLD_MS));
      if (pressRingFill) {
        pressRingFill.style.strokeDashoffset = (RING_CIRCUMFERENCE * (1 - progress)).toFixed(2);
      }
      if (progress < 1) {
        rafId = window.requestAnimationFrame(updateRingFrame);
      }
    };

    targetEl.addEventListener("pointerdown", (event) => {
      if (event.button !== undefined && event.button !== 0 && event.pointerType === "mouse") return;
      cancelHold();

      activePtrId = event.pointerId;
      startX = event.clientX;
      startY = event.clientY;
      startTs = performance.now();

      showTimer = window.setTimeout(() => {
        showTimer = null;
        if (activePtrId === null || !pressRingEl) return;
        const vw = window.innerWidth || 1280;
        const vh = window.innerHeight || 720;
        const ringX = Math.max(30, Math.min(vw - 30, startX));
        const ringY = Math.max(30, Math.min(vh - 30, startY));
        pressRingEl.style.left = `${ringX}px`;
        pressRingEl.style.top = `${ringY}px`;
        pressRingEl.hidden = false;
        pressRingEl.classList.add("is-active");
        rafId = window.requestAnimationFrame(updateRingFrame);
      }, RING_DELAY_MS);

      triggerTimer = window.setTimeout(() => {
        triggerTimer = null;
        if (activePtrId === null) return;
        if (isTitle) {
          suppressTitleClickUntil = performance.now() + 450;
        }
        cancelHold();
        openAdminDialog();
      }, HOLD_MS);
    });

    targetEl.addEventListener("pointermove", (event) => {
      if (activePtrId === null || event.pointerId !== activePtrId) return;
      if (Math.hypot(event.clientX - startX, event.clientY - startY) >= MOVE_LIMIT_PX) {
        cancelHold();
      }
    });

    const handleEnd = (event) => {
      if (activePtrId === null || event.pointerId !== activePtrId) return;
      if (isTitle && performance.now() - startTs >= 450) {
        suppressTitleClickUntil = performance.now() + 300;
      }
      cancelHold();
    };

    targetEl.addEventListener("pointerup", handleEnd);
    targetEl.addEventListener("pointercancel", handleEnd);
  }

  attachLongPressTrigger(document.getElementById("mini-turntable"));
  attachLongPressTrigger(document.getElementById("site-title"), { isTitle: true });
  attachLongPressTrigger(document.querySelector(".tonearm-pivot"));

  // 主复位按钮（3.5s 内二次确认）
  resetAllBtn?.addEventListener("click", () => {
    if (!isResetConfirmPending) {
      isResetConfirmPending = true;
      resetAllBtn.textContent = RESET_ALL_CONFIRM_LABEL;
      resetAllBtn.classList.add("is-confirming");
      resetConfirmTimer = window.setTimeout(() => {
        clearResetConfirm();
      }, 3500);
      return;
    }

    clearResetConfirm();
    closeAdminDialog();
    cardViewer.close();
    easterEggs.closeAllDialogs();
    friendshipCounter?.closePopover?.();

    easterEggs.resetScratch();
    easterEggs.resetLetter();
    easterEggs.resetNotes();
    easterEggs.resetGachaHistory();
    cardViewer.clearAllStamps();
    photoStage.resetStage();
    tagFilterBar?.resetToAll?.();
    audioEngine.resetToCurtain();

    showToast("已复位全部互动状态，回到最初的黑胶开场 ✨");
  });

  // 单项精准复位
  resetCurtainBtn?.addEventListener("click", () => {
    closeAdminDialog();
    friendshipCounter?.closePopover?.();
    audioEngine.resetToCurtain();
    showToast("已重回黑胶开场仪式 💿");
  });

  resetScratchBtn?.addEventListener("click", () => {
    easterEggs.resetScratch();
    refreshAdminStats();
    showAdminFeedback("已重涂全部刮刮乐涂层");
  });

  resetLetterBtn?.addEventListener("click", () => {
    easterEggs.resetLetter();
    refreshAdminStats();
    showAdminFeedback("已重新上锁火漆密码信");
  });

  resetStampsNotesBtn?.addEventListener("click", () => {
    cardViewer.clearAllStamps();
    easterEggs.resetNotes();
    refreshAdminStats();
    showAdminFeedback("已清空照片印章并恢复初始便利贴");
  });

  // 管理员预览与导出
  unlockAllBtn?.addEventListener("click", () => {
    easterEggs.unlockAllForPreview();
    refreshAdminStats();
    showAdminFeedback("已解锁全部刮刮乐与密码信，可供预览 🔓");
  });

  exportNotesBtn?.addEventListener("click", async () => {
    const ok = await easterEggs.exportUserNotes();
    showAdminFeedback(ok ? "已复制朋友留言配置到剪贴板 📋" : "剪贴板写入失败，请检查浏览器权限");
  });

  return {
    shouldSuppressTitleClick: () => performance.now() < suppressTitleClickUntil
  };
}

function bootstrap() {
  const config = ARCHIVE_CONFIG || {};
  const photos = Array.isArray(config.photos) ? config.photos : [];

  hydratePageMeta(config.meta);
  initIntroAmbientPolaroids(photos);
  const friendshipCounter = initFriendshipCounter(config.meta);

  const showToast = createToastManager(document.getElementById("toast-region"));
  const ambientDust = createAmbientDustCanvas(document.getElementById("ambient-particles-canvas"));

  let isViewerOpen = false;
  let isEggModalOpen = false;
  let isAdminModalOpen = false;
  let photoStage = null;

  function syncStagePaused() {
    photoStage?.setPaused(isViewerOpen || isEggModalOpen || isAdminModalOpen);
  }

  const cardViewer = createCardViewer({
    stamps: config.stamps || [],
    onToast: showToast,
    onOpenChange: (open) => {
      isViewerOpen = open;
      syncStagePaused();
    }
  });

  photoStage = createPhotoStage({
    photos,
    onCardClick: (_photo, visibleIndex) => {
      const visiblePhotos = photoStage.getVisiblePhotos();
      cardViewer.open(visiblePhotos, visibleIndex);
    }
  });

  const miniVinylLabelEl = document.querySelector(".mini-vinyl-label");
  const miniTurntableEl = document.getElementById("mini-turntable");

  const audioEngine = createAudioEngine({
    playlist: config.playlist || [],
    onEnergyChange: (energy) => {
      ambientDust.setEnergy(energy);
    },
    onTrackChange: (track) => {
      if (track?.coverColor) {
        document.documentElement.style.setProperty("--track-accent-color", track.coverColor);
        if (miniVinylLabelEl) {
          miniVinylLabelEl.style.backgroundColor = track.coverColor;
        }
        if (miniTurntableEl) {
          miniTurntableEl.style.boxShadow = `0 0 18px ${track.coverColor}3D`;
        }
      }
    },
    onToast: showToast
  });

  const easterEggs = createEasterEggs({
    config,
    getPhotos: () => config.photos || [],
    onOpenPhotoInViewer: (photo, options) => {
      const allPhotos = config.photos || [];
      const index = allPhotos.findIndex((item) => item.id === photo?.id);
      cardViewer.open(allPhotos, index >= 0 ? index : 0, options);
    },
    onToast: showToast,
    onModalStateChange: (open) => {
      isEggModalOpen = open;
      syncStagePaused();
    }
  });

  const tagFilterBar = initTagFilterBar(photos, (tag) => {
    photoStage.setFilterTag(tag);
  });

  const adminConsole = initAdminConsole({
    audioEngine,
    photoStage,
    cardViewer,
    easterEggs,
    tagFilterBar,
    friendshipCounter,
    showToast,
    onModalStateChange: (open) => {
      isAdminModalOpen = open;
      syncStagePaused();
    }
  });

  initTitleSecretEgg(easterEggs, showToast, adminConsole.shouldSuppressTitleClick);

  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      ambientDust.resize();
      photoStage.refreshLayout();
    }, 150);
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootstrap, { once: true });
} else {
  bootstrap();
}
})(window.FriendshipArchive = window.FriendshipArchive || {});
