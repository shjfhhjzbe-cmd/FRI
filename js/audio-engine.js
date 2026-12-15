(function (ns) {
  "use strict";

  const LOFI_SYNTH_TRACKS = ns.LOFI_SYNTH_TRACKS || {};

const DEFAULT_PLAYLIST = [
  {
    id: "track-1",
    title: "深夜便利店的晚风 (Demo)",
    artist: "Side A Lo-Fi Synth",
    src: "synth://warm-lofi-1",
    coverColor: "#E5A952"
  }
];

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function normalizeTrackIndex(index, len) {
  if (len <= 0) return 0;
  return ((index % len) + len) % len;
}

/**
 * 创建黑胶唱机开场仪式与双模音频引擎（支持本地 MP3 与内置 Lo-Fi 合成器）
 */
function createAudioEngine({
  playlist = [],
  onEnergyChange,
  onTrackChange,
  onToast
} = {}) {
  const tracks = Array.isArray(playlist) && playlist.length > 0 ? playlist : DEFAULT_PLAYLIST;

  // DOM 引用
  const curtainEl = document.getElementById("vinyl-curtain");
  const introTurntableEl = document.getElementById("intro-turntable");
  const introVinylBtn = document.getElementById("intro-vinyl");
  const introTonearmEl = document.getElementById("intro-tonearm");
  const introTonearmArm = introTonearmEl?.querySelector(".tonearm-arm") || null;
  const introTonearmPivot = introTonearmEl?.querySelector(".tonearm-pivot") || null;
  const introSkipBtn = document.getElementById("intro-skip-btn");

  const miniVinylEl = document.getElementById("mini-vinyl");
  const trackTitleEl = document.getElementById("track-title");
  const trackArtistEl = document.getElementById("track-artist");
  const prevBtn = document.getElementById("btn-prev-track");
  const playPauseBtn = document.getElementById("btn-play-pause");
  const nextBtn = document.getElementById("btn-next-track");
  const playlistBtn = document.getElementById("btn-playlist");
  const playlistPopover = document.getElementById("playlist-popover");
  const playlistListEl = document.getElementById("playlist-list");
  const visualizerEl = document.getElementById("audio-visualizer");
  const vizBars = visualizerEl ? Array.from(visualizerEl.querySelectorAll(".viz-bar")) : [];

  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  let prefersReducedMotion = reducedMotionQuery.matches;
  reducedMotionQuery.addEventListener?.("change", (event) => {
    prefersReducedMotion = event.matches;
  });

  // 播放器状态
  let currentIndex = 0;
  let isPlaying = false;
  let isCurtainDismissed = false;
  let isLaunching = false;
  let playSessionId = 0;
  let launchAudioTimerId = null;
  let launchCurtainTimerId = null;
  let pauseStopTimerId = null;

  // Web Audio 图与资源
  let audioCtx = null;
  let masterGain = null;
  let analyser = null;
  let freqData = null;

  // HTMLAudioElement 通道（用于本地 mp3 等音频文件）
  let audioEl = null;
  let mediaSourceNode = null;
  let mediaGainNode = null;
  let mediaAnalyserAvailable = false;

  // 内置 Lo-Fi 合成器通道
  let synthBus = null;
  let synthFilter = null;
  let synthDelay = null;
  let synthDelayFeedback = null;
  let synthSchedulerId = null;
  let synthVinylNode = null;
  let synthVinylGain = null;
  let synthStep = 0;
  let synthNextNoteTime = 0;
  const activeSynthNodes = new Set();

  // 动画帧与律动平滑状态
  let vizRafId = 0;
  const barLevels = new Float32Array(Math.max(12, vizBars.length));
  let smoothedEnergy = 0;
  let simTime = 0;
  let lastFrameTime = 0;

  function emitToast(msg) {
    if (typeof onToast === "function" && msg) {
      onToast(msg);
    }
  }

  function emitEnergy(value) {
    if (typeof onEnergyChange === "function") {
      onEnergyChange(clamp(value, 0, 1));
    }
  }

  function getCurrentTrack() {
    return tracks[currentIndex] || tracks[0];
  }

  function isSynthTrack(track) {
    return Boolean(track && typeof track.src === "string" && track.src.startsWith("synth://"));
  }

  function ensureAudioContext() {
    try {
      if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;

        audioCtx = new Ctx();
        masterGain = audioCtx.createGain();
        masterGain.gain.value = 0.0001;

        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 128;
        analyser.smoothingTimeConstant = 0.82;
        freqData = new Uint8Array(analyser.frequencyBinCount);

        masterGain.connect(analyser);
        analyser.connect(audioCtx.destination);
      }

      if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    } catch {
      return null;
    }
  }

  function ensureNoiseBuffer(ctx, durationSec = 1.5, crackleDensity = 0.0022) {
    const sampleRate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    let lastOut = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      // 温润粉红/棕噪近似
      lastOut = (lastOut + 0.04 * white) / 1.04;
      let sample = lastOut * 2.4;
      if (Math.random() < crackleDensity) {
        sample += (Math.random() * 2 - 1) * 0.65;
      }
      data[i] = clamp(sample, -1, 1);
    }
    return buffer;
  }

  /**
   * 播放 0.6 秒温润黑胶落针沙沙声
   */
  function playNeedleDropCrackle() {
    const ctx = ensureAudioContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const duration = 0.62;

      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = ensureNoiseBuffer(ctx, duration, 0.0085);

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = "bandpass";
      bandpass.frequency.setValueAtTime(1450, now);
      bandpass.Q.setValueAtTime(0.85, now);

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = "lowpass";
      lowpass.frequency.setValueAtTime(2800, now);

      const envGain = ctx.createGain();
      envGain.gain.setValueAtTime(0.0001, now);
      envGain.gain.exponentialRampToValueAtTime(0.09, now + 0.06);
      envGain.gain.exponentialRampToValueAtTime(0.045, now + 0.28);
      envGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      // 轻微落针低频触盘闷响
      const thudOsc = ctx.createOscillator();
      const thudGain = ctx.createGain();
      thudOsc.type = "sine";
      thudOsc.frequency.setValueAtTime(98, now + 0.03);
      thudOsc.frequency.exponentialRampToValueAtTime(42, now + 0.16);
      thudGain.gain.setValueAtTime(0.0001, now);
      thudGain.gain.linearRampToValueAtTime(0.08, now + 0.04);
      thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);

      noiseSrc.connect(bandpass);
      bandpass.connect(lowpass);
      lowpass.connect(envGain);
      envGain.connect(ctx.destination);

      thudOsc.connect(thudGain);
      thudGain.connect(ctx.destination);

      noiseSrc.start(now);
      noiseSrc.stop(now + duration + 0.02);
      thudOsc.start(now + 0.02);
      thudOsc.stop(now + 0.22);
    } catch {
      // 忽略部分受限环境下的 Web Audio 初始化异常
    }
  }

  function ensureSynthBus(ctx) {
    if (synthBus) return;

    synthBus = ctx.createGain();
    synthBus.gain.value = 0.85;

    synthFilter = ctx.createBiquadFilter();
    synthFilter.type = "lowpass";
    synthFilter.frequency.value = 1280;
    synthFilter.Q.value = 0.65;

    // 柔和暖延迟氛围
    synthDelay = ctx.createDelay(1.0);
    synthDelay.delayTime.value = 0.29;
    synthDelayFeedback = ctx.createGain();
    synthDelayFeedback.gain.value = 0.24;

    const delayTone = ctx.createBiquadFilter();
    delayTone.type = "lowpass";
    delayTone.frequency.value = 820;

    const delayWet = ctx.createGain();
    delayWet.gain.value = 0.22;

    synthBus.connect(synthFilter);
    synthFilter.connect(masterGain);

    synthFilter.connect(synthDelay);
    synthDelay.connect(delayTone);
    delayTone.connect(synthDelayFeedback);
    synthDelayFeedback.connect(synthDelay);
    delayTone.connect(delayWet);
    delayWet.connect(masterGain);
  }

  function trackSynthNode(node) {
    activeSynthNodes.add(node);
    if ("onended" in node) {
      node.onended = () => {
        activeSynthNodes.delete(node);
        try {
          node.disconnect();
        } catch {
          // 忽略已断开节点
        }
      };
    }
  }

  function scheduleRhodesChord(ctx, freqs, startTime, durationSec) {
    freqs.forEach((freq, idx) => {
      const offset = idx * 0.024;
      const t0 = startTime + offset;
      const tEnd = startTime + durationSec;

      const oscMain = ctx.createOscillator();
      const oscWarm = ctx.createOscillator();
      const voiceGain = ctx.createGain();

      oscMain.type = "triangle";
      oscMain.frequency.setValueAtTime(freq, t0);
      oscMain.detune.setValueAtTime((Math.random() - 0.5) * 4, t0);

      oscWarm.type = "sine";
      oscWarm.frequency.setValueAtTime(freq, t0);
      oscWarm.detune.setValueAtTime(3.2, t0);

      voiceGain.gain.setValueAtTime(0.0001, t0);
      voiceGain.gain.linearRampToValueAtTime(0.036, t0 + 0.085);
      voiceGain.gain.exponentialRampToValueAtTime(0.022, t0 + Math.max(0.25, durationSec * 0.65));
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, tEnd);

      oscMain.connect(voiceGain);
      oscWarm.connect(voiceGain);
      voiceGain.connect(synthBus);

      trackSynthNode(oscMain);
      trackSynthNode(oscWarm);

      oscMain.start(t0);
      oscWarm.start(t0);
      oscMain.stop(tEnd + 0.04);
      oscWarm.stop(tEnd + 0.04);
    });
  }

  function scheduleSineBass(ctx, rootFreq, startTime, durationSec) {
    let bassFreq = rootFreq * 0.25;
    if (bassFreq < 52) bassFreq *= 2;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(bassFreq, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(0.115, startTime + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.055, startTime + durationSec * 0.72);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    osc.connect(gain);
    gain.connect(synthBus);

    trackSynthNode(osc);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.04);
  }

  function scheduleFeltMelody(ctx, freq, startTime, durationSec) {
    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, startTime);

    overtone.type = "triangle";
    overtone.frequency.setValueAtTime(freq, startTime);
    overtone.detune.setValueAtTime(-2.5, startTime);

    const overtoneGain = ctx.createGain();
    overtoneGain.gain.value = 0.25;

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(0.05, startTime + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.018, startTime + durationSec * 0.55);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    osc.connect(gain);
    overtone.connect(overtoneGain);
    overtoneGain.connect(gain);
    gain.connect(synthBus);

    trackSynthNode(osc);
    trackSynthNode(overtone);

    osc.start(startTime);
    overtone.start(startTime);
    osc.stop(startTime + durationSec + 0.04);
    overtone.stop(startTime + durationSec + 0.04);
  }

  function scheduleSoftPulse(ctx, startTime, beatInBar) {
    // 第 1、3 拍极柔和底鼓温度，偶数半拍轻扫砂纸
    if (beatInBar === 0 || beatInBar === 2) {
      const kick = ctx.createOscillator();
      const kickGain = ctx.createGain();
      kick.type = "sine";
      kick.frequency.setValueAtTime(108, startTime);
      kick.frequency.exponentialRampToValueAtTime(46, startTime + 0.13);

      kickGain.gain.setValueAtTime(0.0001, startTime);
      kickGain.gain.linearRampToValueAtTime(0.095, startTime + 0.012);
      kickGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.18);

      kick.connect(kickGain);
      kickGain.connect(synthBus);
      trackSynthNode(kick);
      kick.start(startTime);
      kick.stop(startTime + 0.2);
    }

    if (beatInBar % 2 === 1) {
      const hat = ctx.createBufferSource();
      hat.buffer = ensureNoiseBuffer(ctx, 0.04, 0);
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 3400;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 6200;

      const hatGain = ctx.createGain();
      hatGain.gain.setValueAtTime(0.014, startTime);
      hatGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.036);

      hat.connect(hp);
      hp.connect(lp);
      lp.connect(hatGain);
      hatGain.connect(synthBus);
      trackSynthNode(hat);
      hat.start(startTime);
      hat.stop(startTime + 0.04);
    }
  }

  function startVinylBed(ctx) {
    stopVinylBed();
    const src = ctx.createBufferSource();
    src.buffer = ensureNoiseBuffer(ctx, 2.5, 0.003);
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1150;
    filter.Q.value = 0.7;

    const gain = ctx.createGain();
    gain.gain.value = 0.009;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    src.start(ctx.currentTime);

    synthVinylNode = src;
    synthVinylGain = gain;
  }

  function stopVinylBed() {
    if (synthVinylNode) {
      try {
        synthVinylNode.stop();
        synthVinylNode.disconnect();
      } catch {
        // 忽略已停止节点
      }
      synthVinylNode = null;
    }
    if (synthVinylGain) {
      try {
        synthVinylGain.disconnect();
      } catch {
        // 忽略
      }
      synthVinylGain = null;
    }
  }

  function stopSynth() {
    if (synthSchedulerId) {
      window.clearInterval(synthSchedulerId);
      synthSchedulerId = null;
    }
    stopVinylBed();

    activeSynthNodes.forEach((node) => {
      try {
        node.stop();
      } catch {
        // 忽略尚未开始或已停止的节点
      }
      try {
        node.disconnect();
      } catch {
        // 忽略
      }
    });
    activeSynthNodes.clear();
  }

  function startSynth(track) {
    const ctx = ensureAudioContext();
    if (!ctx) return;

    stopSynth();
    ensureSynthBus(ctx);

    const score = LOFI_SYNTH_TRACKS[track.src] || Object.values(LOFI_SYNTH_TRACKS)[0];
    const bpm = score?.bpm || 74;
    const chords = score?.chords || [[261.63, 329.63, 392.0, 493.88]];
    const melody = score?.melody || [523.25, 587.33, 659.25, 523.25];
    const eighthSec = 60 / bpm / 2;

    synthStep = 0;
    synthNextNoteTime = ctx.currentTime + 0.06;
    startVinylBed(ctx);

    const scheduleAhead = () => {
      if (!isPlaying || !audioCtx) return;

      const lookAheadUntil = audioCtx.currentTime + 0.36;
      while (synthNextNoteTime < lookAheadUntil) {
        const stepInBar = synthStep % 8; // 8 个八分音符 = 1 小节 (4/4)
        const barIndex = Math.floor(synthStep / 8);
        const chord = chords[barIndex % chords.length];

        if (stepInBar === 0) {
          scheduleRhodesChord(ctx, chord, synthNextNoteTime, eighthSec * 7.6);
          scheduleSineBass(ctx, chord[0], synthNextNoteTime, eighthSec * 7.4);
        } else if (stepInBar === 4) {
          // 第三拍轻补柔和根音，增添律动呼吸感
          scheduleSineBass(ctx, chord[0], synthNextNoteTime, eighthSec * 3.6);
        }

        if (stepInBar % 2 === 0) {
          scheduleSoftPulse(ctx, synthNextNoteTime, stepInBar / 2);
        }

        // 留白的呼吸感旋律：第 0, 2, 3, 5, 6 步触发，其余留白
        if (stepInBar === 0 || stepInBar === 2 || stepInBar === 3 || stepInBar === 5 || stepInBar === 6) {
          const melodyNote = melody[(barIndex * 5 + stepInBar) % melody.length];
          const noteDur = stepInBar === 6 ? eighthSec * 2.4 : eighthSec * 1.65;
          scheduleFeltMelody(ctx, melodyNote, synthNextNoteTime + 0.015, noteDur);
        }

        synthNextNoteTime += eighthSec;
        synthStep += 1;
      }
    };

    scheduleAhead();
    synthSchedulerId = window.setInterval(scheduleAhead, 110);
  }

  function ensureMediaAudioElement() {
    if (audioEl) return audioEl;

    audioEl = new Audio();
    audioEl.preload = "auto";

    audioEl.addEventListener("ended", () => {
      if (isPlaying) {
        nextTrack(true);
      }
    });

    audioEl.addEventListener("error", () => {
      if (!isPlaying) return;
      const track = getCurrentTrack();
      if (!isSynthTrack(track)) {
        emitToast(`音频 ${track.title} 加载失败，已切换至下一首`);
        if (tracks.length > 1) {
          nextTrack(true);
        } else {
          pause();
        }
      }
    });

    return audioEl;
  }

  function connectMediaToAudioGraph(el) {
    if (window.location.protocol === "file:") {
      // file:// 协议下跳过 MediaElementSource，避免被浏览器的跨域策略静音，同时保持模拟律动
      mediaAnalyserAvailable = false;
      return;
    }

    const ctx = ensureAudioContext();
    if (!ctx || mediaSourceNode) return;

    try {
      mediaSourceNode = ctx.createMediaElementSource(el);
      mediaGainNode = ctx.createGain();
      mediaGainNode.gain.value = 0.85;
      mediaSourceNode.connect(mediaGainNode);
      mediaGainNode.connect(analyser);
      mediaAnalyserAvailable = true;
    } catch {
      mediaAnalyserAvailable = false;
    }
  }

  function stopMediaAudio() {
    if (audioEl) {
      try {
        audioEl.pause();
      } catch {
        // 忽略
      }
    }
  }

  function fadeMasterGain(targetValue, durationSec = 0.65) {
    if (!audioCtx || !masterGain) return;
    const now = audioCtx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
    masterGain.gain.linearRampToValueAtTime(Math.max(0.0001, targetValue), now + durationSec);
  }

  function renderPlaylist() {
    if (!playlistListEl) return;

    playlistListEl.innerHTML = "";
    tracks.forEach((track, idx) => {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "playlist-item-btn";
      if (idx === currentIndex) {
        btn.classList.add("is-playing");
      }

      const metaWrap = document.createElement("span");
      const titleSpan = document.createElement("span");
      titleSpan.className = "playlist-item-title";
      titleSpan.textContent = track.title;
      const artistSpan = document.createElement("span");
      artistSpan.className = "playlist-item-artist";
      artistSpan.textContent = track.artist || "Side A";
      metaWrap.append(titleSpan, artistSpan);

      const badgeSpan = document.createElement("span");
      badgeSpan.className = "mono-tabular";
      badgeSpan.style.fontSize = "0.72rem";
      badgeSpan.textContent = idx === currentIndex ? (isPlaying ? "PLAYING" : "READY") : `0${idx + 1}`;

      btn.append(metaWrap, badgeSpan);
      btn.addEventListener("click", () => {
        selectTrack(idx, { autoplay: true });
        togglePlaylistPopover(false);
      });

      li.appendChild(btn);
      playlistListEl.appendChild(li);
    });
  }

  function syncPlayerUI() {
    const track = getCurrentTrack();

    if (trackTitleEl) {
      trackTitleEl.textContent = track?.title || "未配置曲目";
    }
    if (trackArtistEl) {
      trackArtistEl.textContent = track?.artist || "Side A Lo-Fi";
    }
    if (miniVinylEl) {
      miniVinylEl.classList.toggle("is-spinning", isPlaying && !prefersReducedMotion);
    }
    if (playPauseBtn) {
      playPauseBtn.textContent = isPlaying ? "⏸" : "▶";
      playPauseBtn.setAttribute("aria-label", isPlaying ? "暂停" : "播放");
      playPauseBtn.setAttribute("aria-pressed", String(isPlaying));
    }

    renderPlaylist();
  }

  function startVisualizerLoop() {
    if (vizRafId) return;
    lastFrameTime = performance.now();

    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
      lastFrameTime = now;
      simTime += dt;

      let activeAnalyserHasSignal = false;
      let frameEnergy = 0;

      if (isPlaying && analyser && freqData) {
        const track = getCurrentTrack();
        const canReadRealAnalyser = isSynthTrack(track) || mediaAnalyserAvailable;
        if (canReadRealAnalyser) {
          analyser.getByteFrequencyData(freqData);
          let sum = 0;
          const bins = Math.min(freqData.length, 32);
          for (let i = 0; i < bins; i += 1) {
            sum += freqData[i];
          }
          if (sum > 8) {
            activeAnalyserHasSignal = true;
          }
        }
      }

      if (isPlaying) {
        if (activeAnalyserHasSignal) {
          let energyAcc = 0;
          const usableBins = Math.min(freqData.length, 28);
          for (let i = 0; i < barLevels.length; i += 1) {
            const binStart = Math.floor((i / barLevels.length) * usableBins);
            const binEnd = Math.max(binStart + 1, Math.floor(((i + 1) / barLevels.length) * usableBins));
            let peak = 0;
            for (let b = binStart; b < binEnd; b += 1) {
              if (freqData[b] > peak) peak = freqData[b];
            }
            // 低频柔和限幅、高频适度提亮，确保 12 根律动条平衡美观
            const boosted = clamp((peak / 255) * (1.1 + i * 0.08), 0.08, 1);
            barLevels[i] += (boosted - barLevels[i]) * 0.28;
            energyAcc += barLevels[i];
          }
          frameEnergy = energyAcc / barLevels.length;
        } else {
          // 跨域/策略限制 MediaElementSource 时的平滑模拟律动兜底
          let energyAcc = 0;
          for (let i = 0; i < barLevels.length; i += 1) {
            const wave =
              0.42 +
              0.24 * Math.sin(simTime * (3.2 + i * 0.35) + i * 0.9) +
              0.16 * Math.cos(simTime * 5.4 - i * 0.6);
            const target = clamp(wave, 0.12, 0.92);
            barLevels[i] += (target - barLevels[i]) * 0.2;
            energyAcc += barLevels[i];
          }
          frameEnergy = energyAcc / barLevels.length;
        }

        smoothedEnergy += (frameEnergy - smoothedEnergy) * 0.22;
        emitEnergy(prefersReducedMotion ? smoothedEnergy * 0.45 : smoothedEnergy);
      } else {
        // 暂停后平滑归位
        let maxRemaining = 0;
        for (let i = 0; i < barLevels.length; i += 1) {
          barLevels[i] *= 0.84;
          if (barLevels[i] < 0.01) barLevels[i] = 0;
          if (barLevels[i] > maxRemaining) maxRemaining = barLevels[i];
        }
        smoothedEnergy *= 0.82;
        if (smoothedEnergy < 0.005) smoothedEnergy = 0;
        emitEnergy(smoothedEnergy);

        if (maxRemaining === 0 && smoothedEnergy === 0) {
          applyBarsToDom();
          vizRafId = 0;
          return;
        }
      }

      applyBarsToDom();
      vizRafId = window.requestAnimationFrame(tick);
    };

    vizRafId = window.requestAnimationFrame(tick);
  }

  function applyBarsToDom() {
    if (vizBars.length === 0) return;

    for (let i = 0; i < vizBars.length; i += 1) {
      const bar = vizBars[i];
      const level = prefersReducedMotion ? barLevels[i] * 0.4 : barLevels[i];
      const heightPx = 4 + level * 19;
      bar.style.height = `${heightPx.toFixed(1)}px`;
      bar.style.opacity = (0.5 + level * 0.5).toFixed(2);
    }
  }

  async function play({ fadeInSec = 0.75 } = {}) {
    const track = getCurrentTrack();
    if (!track) return;

    const session = ++playSessionId;
    const ctx = ensureAudioContext();
    if (ctx && ctx.state === "suspended") {
      try {
        await ctx.resume();
      } catch {
        // 浏览器策略受限时忽略，后续用户交互可恢复
      }
    }
    if (session !== playSessionId) return;

    stopSynth();
    stopMediaAudio();

    isPlaying = true;
    syncPlayerUI();

    if (isSynthTrack(track)) {
      startSynth(track);
      fadeMasterGain(0.85, fadeInSec);
    } else {
      const el = ensureMediaAudioElement();
      if (track.src && track.src.startsWith("http")) {
        el.crossOrigin = "anonymous";
      } else {
        el.removeAttribute("crossorigin");
      }
      if (el.getAttribute("data-track-src") !== track.src) {
        el.src = track.src;
        el.setAttribute("data-track-src", track.src);
      }
      connectMediaToAudioGraph(el);
      fadeMasterGain(0.88, fadeInSec);
      el.volume = 0.88;

      try {
        await el.play();
      } catch {
        if (session === playSessionId) {
          emitToast("当前浏览器拦截了音频播放，可再次点击 ▶ 播放");
          pause();
          return;
        }
      }
    }

    if (typeof onTrackChange === "function") {
      onTrackChange(track, currentIndex);
    }
    startVisualizerLoop();
  }

  function pause() {
    playSessionId += 1;
    if (!isPlaying) return;

    isPlaying = false;
    fadeMasterGain(0.0001, 0.18);

    if (pauseStopTimerId !== null) {
      window.clearTimeout(pauseStopTimerId);
    }
    pauseStopTimerId = window.setTimeout(() => {
      pauseStopTimerId = null;
      if (!isPlaying) {
        stopSynth();
        stopMediaAudio();
      }
    }, 190);

    syncPlayerUI();
    emitEnergy(0);
    startVisualizerLoop();
  }

  function togglePlay() {
    if (isPlaying) {
      pause();
    } else {
      play({ fadeInSec: 0.45 });
    }
  }

  function selectTrack(index, { autoplay = true } = {}) {
    const nextIdx = normalizeTrackIndex(index, tracks.length);
    const changed = nextIdx !== currentIndex;
    currentIndex = nextIdx;

    if (autoplay) {
      play({ fadeInSec: 0.55 });
    } else {
      if (isPlaying) {
        play({ fadeInSec: 0.45 });
      } else {
        syncPlayerUI();
        if (changed && typeof onTrackChange === "function") {
          onTrackChange(getCurrentTrack(), currentIndex);
        }
      }
    }
  }

  function nextTrack(forcePlay = false) {
    const shouldPlay = forcePlay === true || isPlaying;
    selectTrack(currentIndex + 1, { autoplay: shouldPlay });
  }

  function prevTrack(forcePlay = false) {
    const shouldPlay = forcePlay === true || isPlaying;
    selectTrack(currentIndex - 1, { autoplay: shouldPlay });
  }

  function clearLaunchTimers() {
    if (launchAudioTimerId !== null) {
      window.clearTimeout(launchAudioTimerId);
      launchAudioTimerId = null;
    }
    if (launchCurtainTimerId !== null) {
      window.clearTimeout(launchCurtainTimerId);
      launchCurtainTimerId = null;
    }
  }

  function dismissCurtain() {
    if (isCurtainDismissed) return;
    isCurtainDismissed = true;

    if (curtainEl) {
      curtainEl.classList.add("is-dismissed");
      curtainEl.setAttribute("aria-hidden", "true");
    }
    document.body.classList.remove("is-curtain-active");
  }

  function launchFromCurtain() {
    if (isLaunching || isCurtainDismissed) return;
    isLaunching = true;
    clearLaunchTimers();

    if (curtainEl) {
      curtainEl.classList.add("is-launching");
    }

    if (introTonearmEl) {
      introTonearmEl.classList.remove("is-dragging");
      introTonearmEl.classList.add("is-dropped");
      introTonearmEl.setAttribute("aria-valuenow", "1");
    }
    if (introTonearmArm) {
      introTonearmArm.style.transform = "";
    }
    if (introVinylBtn) {
      introVinylBtn.classList.add("is-spinning");
    }

    playNeedleDropCrackle();

    const audioDelay = prefersReducedMotion ? 80 : 380;
    const curtainDelay = prefersReducedMotion ? 160 : 860;

    launchAudioTimerId = window.setTimeout(() => {
      launchAudioTimerId = null;
      if (isLaunching) {
        play({ fadeInSec: 0.9 });
      }
    }, audioDelay);

    launchCurtainTimerId = window.setTimeout(() => {
      launchCurtainTimerId = null;
      isLaunching = false;
      dismissCurtain();
    }, curtainDelay);
  }

  function enterQuietly() {
    if (isLaunching || isCurtainDismissed) return;
    if (curtainEl) {
      curtainEl.classList.add("is-launching");
    }
    dismissCurtain();
    syncPlayerUI();
    emitEnergy(0);
    emitToast("已静音进入时光唱片馆，随时可在左下角开启 BGM");
  }

  function resetToCurtain() {
    clearLaunchTimers();
    if (pauseStopTimerId !== null) {
      window.clearTimeout(pauseStopTimerId);
      pauseStopTimerId = null;
    }

    playSessionId += 1;
    isLaunching = false;
    isCurtainDismissed = false;
    isPlaying = false;

    fadeMasterGain(0.0001, 0.08);
    stopSynth();
    stopMediaAudio();
    if (audioEl) {
      try {
        audioEl.currentTime = 0;
      } catch {
        // 忽略尚未加载完成时的重置异常
      }
    }

    syncPlayerUI();
    emitEnergy(0);
    startVisualizerLoop();
    togglePlaylistPopover(false);

    if (introTonearmEl) {
      introTonearmEl.classList.remove("is-dropped", "is-dragging");
      introTonearmEl.setAttribute("aria-valuenow", "0");
    }
    if (introTonearmArm) {
      introTonearmArm.style.transform = "";
    }
    if (introVinylBtn) {
      introVinylBtn.classList.remove("is-spinning");
    }
    if (curtainEl) {
      curtainEl.classList.remove("is-dismissed", "is-launching");
      curtainEl.removeAttribute("aria-hidden");
    }
    document.body.classList.add("is-curtain-active");
  }

  function togglePlaylistPopover(forceState) {
    if (!playlistPopover || !playlistBtn) return;
    const willOpen = typeof forceState === "boolean" ? forceState : playlistPopover.hidden;
    playlistPopover.hidden = !willOpen;
    playlistBtn.setAttribute("aria-expanded", String(willOpen));
  }

  function wireTonearmInteraction() {
    if (!introTonearmEl) return;

    let pointerId = null;
    let startX = 0;
    let startY = 0;
    let downTimestamp = 0;
    let pressedPivot = false;
    let hasMoved = false;
    let currentAngle = -6;

    const getAngleFromPointer = (clientX, clientY) => {
      const pivotRect = (introTonearmPivot || introTonearmEl).getBoundingClientRect();
      const pivotX = pivotRect.left + pivotRect.width * 0.5;
      const pivotY = pivotRect.top + pivotRect.height * 0.5;
      const dx = clientX - pivotX;
      const dy = Math.max(24, clientY - pivotY);
      const deg = Math.atan2(-dx, dy) * (180 / Math.PI);
      return clamp(deg, -12, 34);
    };

    introTonearmEl.addEventListener("pointerdown", (event) => {
      if (isLaunching || isCurtainDismissed) return;
      if (event.button !== undefined && event.button !== 0 && event.pointerType === "mouse") return;

      pointerId = event.pointerId;
      startX = event.clientX;
      startY = event.clientY;
      downTimestamp = performance.now();
      pressedPivot = Boolean(
        introTonearmPivot &&
        event.target instanceof Node &&
        introTonearmPivot.contains(event.target)
      );
      hasMoved = false;
      currentAngle = -6;

      introTonearmEl.classList.add("is-dragging");
      try {
        introTonearmEl.setPointerCapture(pointerId);
      } catch {
        // 忽略不支持指针捕获的极端环境
      }
    });

    introTonearmEl.addEventListener("pointermove", (event) => {
      if (pointerId === null || event.pointerId !== pointerId) return;

      const dist = Math.hypot(event.clientX - startX, event.clientY - startY);
      if (dist > 5) {
        hasMoved = true;
      }

      if (!hasMoved && pressedPivot) {
        return;
      }

      currentAngle = getAngleFromPointer(event.clientX, event.clientY);
      if (introTonearmArm) {
        introTonearmArm.style.transform = `translateX(-50%) rotate(${currentAngle.toFixed(1)}deg)`;
      }
      const progress = clamp((currentAngle + 6) / 34, 0, 1);
      introTonearmEl.setAttribute("aria-valuenow", progress.toFixed(2));
    });

    const finishDrag = (event) => {
      if (pointerId === null || event.pointerId !== pointerId) return;
      try {
        if (introTonearmEl.hasPointerCapture?.(pointerId)) {
          introTonearmEl.releasePointerCapture(pointerId);
        }
      } catch {
        // 忽略
      }

      const holdMs = performance.now() - downTimestamp;
      pointerId = null;
      introTonearmEl.classList.remove("is-dragging");
      if (introTonearmArm) {
        introTonearmArm.style.transform = "";
      }

      const shouldDrop = hasMoved
        ? currentAngle >= 8
        : !(pressedPivot && holdMs >= 450);

      if (shouldDrop) {
        launchFromCurtain();
      } else {
        introTonearmEl.setAttribute("aria-valuenow", "0");
      }
    };

    introTonearmEl.addEventListener("pointerup", finishDrag);
    introTonearmEl.addEventListener("pointercancel", finishDrag);

    introTonearmEl.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " " || event.key === "ArrowRight" || event.key === "ArrowDown") {
        event.preventDefault();
        launchFromCurtain();
      }
    });
  }

  function wireControls() {
    if (introTurntableEl) {
      introTurntableEl.addEventListener("click", (event) => {
        if (event.target instanceof Element && event.target.closest("#intro-tonearm")) {
          return;
        }
        launchFromCurtain();
      });
    } else {
      introVinylBtn?.addEventListener("click", launchFromCurtain);
    }
    introSkipBtn?.addEventListener("click", enterQuietly);
    wireTonearmInteraction();

    prevBtn?.addEventListener("click", () => prevTrack(false));
    nextBtn?.addEventListener("click", () => nextTrack(false));
    playPauseBtn?.addEventListener("click", togglePlay);

    playlistBtn?.addEventListener("click", (event) => {
      event.stopPropagation();
      togglePlaylistPopover();
    });

    document.addEventListener("click", (event) => {
      if (!playlistPopover || playlistPopover.hidden) return;
      const target = event.target;
      if (playlistPopover.contains(target) || playlistBtn?.contains(target)) return;
      togglePlaylistPopover(false);
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && playlistPopover && !playlistPopover.hidden) {
        togglePlaylistPopover(false);
      }
    });
  }

  function getState() {
    const track = getCurrentTrack();
    return {
      isPlaying,
      currentIndex,
      currentTrack: track,
      isSynth: isSynthTrack(track),
      isCurtainDismissed,
      playlist: tracks
    };
  }

  // 初始化 UI 与事件绑定
  wireControls();
  syncPlayerUI();
  if (typeof onTrackChange === "function") {
    onTrackChange(getCurrentTrack(), currentIndex);
  }

  return {
    play,
    pause,
    togglePlay,
    nextTrack,
    prevTrack,
    selectTrack,
    getState,
    enterQuietly,
    resetToCurtain
  };
}

  ns.createAudioEngine = createAudioEngine;
})(window.FriendshipArchive = window.FriendshipArchive || {});
