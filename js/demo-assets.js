/**
 * =========================================================================
 * 内置艺术演示资源生成器 (demo-assets.js)
 * =========================================================================
 * 1. resolveAssetUrl(src): 将 "demo://01"~"demo://20" 与 "demo://secret-1/2"
 *    合成为 22 张风格各异的暖调复古胶片风插画 Data URI，零外部图床依赖即可开箱欣赏。
 * 2. LOFI_SYNTH_TRACKS: 为 audio-engine.js 提供 2 首温暖复古 Lo-Fi 和弦与旋律数据。
 */

(function (ns) {
  "use strict";

  const DEMO_SCENES = {
  "01": { bg1: "#231E2E", bg2: "#D98A4E", sun: "#F6C978", accent: "#E76F51", motif: "street", label: "NIGHT WALK · 01" },
  "02": { bg1: "#182635", bg2: "#4B6B82", sun: "#C9D9E4", accent: "#E5A952", motif: "rain", label: "RAINY DAY · 02" },
  "03": { bg1: "#121324", bg2: "#3B2846", sun: "#F4D38E", accent: "#FF9F68", motif: "fireworks", label: "NEW YEAR · 03" },
  "04": { bg1: "#161B26", bg2: "#304258", sun: "#F2C166", accent: "#E78257", motif: "store", label: "02:30 AM · 04" },
  "05": { bg1: "#1F2233", bg2: "#C8795B", sun: "#FAD49B", accent: "#88A89A", motif: "train", label: "RAILWAY · 05" },
  "06": { bg1: "#1A322D", bg2: "#6CA082", sun: "#F6DDA0", accent: "#E59852", motif: "bike", label: "GREENWAY · 06" },
  "07": { bg1: "#2A1F2D", bg2: "#C46B5C", sun: "#FFD18B", accent: "#F2E2C4", motif: "window", label: "SUNSET · 07" },
  "08": { bg1: "#111B2E", bg2: "#294D6E", sun: "#F7C873", accent: "#FF856D", motif: "sea", label: "SEASIDE · 08" },
  "09": { bg1: "#281C18", bg2: "#8E4A2F", sun: "#F4C26B", accent: "#E8D5B7", motif: "noodle", label: "NOODLES · 09" },
  "10": { bg1: "#26211F", bg2: "#7D6150", sun: "#F2D4A6", accent: "#D98E73", motif: "cat", label: "CAT CAFE · 10" },
  "11": { bg1: "#1D2432", bg2: "#56687E", sun: "#F3E8D6", accent: "#D95D48", motif: "snow", label: "HOTPOT · 11" },
  "12": { bg1: "#19152E", bg2: "#4A276B", sun: "#F5B85D", accent: "#5CE1E6", motif: "arcade", label: "ARCADE · 12" },
  "13": { bg1: "#152622", bg2: "#3B6251", sun: "#F4D08A", accent: "#E27D5F", motif: "camp", label: "CAMPING · 13" },
  "14": { bg1: "#1C1224", bg2: "#68264F", sun: "#F5B864", accent: "#FF6B8B", motif: "concert", label: "LIVEHOUSE · 14" },
  "15": { bg1: "#141D2E", bg2: "#394D6C", sun: "#FAE09A", accent: "#E59652", motif: "moon", label: "MID-AUTUMN · 15" },
  "16": { bg1: "#2E2417", bg2: "#9C752D", sun: "#F8DC88", accent: "#D96B43", motif: "ginkgo", label: "AUTUMN · 16" },
  "17": { bg1: "#141A29", bg2: "#73586E", sun: "#FFD18E", accent: "#9EC1CF", motif: "bus", label: "DAWN BUS · 17" },
  "18": { bg1: "#182034", bg2: "#3B4F78", sun: "#F5D993", accent: "#C690D8", motif: "puzzle", label: "STARRY NIGHT · 18" },
  "19": { bg1: "#28181E", bg2: "#8F3B4A", sun: "#F7C572", accent: "#7DC99F", motif: "lantern", label: "NIGHT MARKET · 19" },
  "20": { bg1: "#1A191E", bg2: "#513E2C", sun: "#F4D38E", accent: "#E5A952", motif: "vinyl", label: "SIDE A · 20" },
  "secret-1": { bg1: "#23141E", bg2: "#7D2C43", sun: "#F6D48F", accent: "#FF9F6E", motif: "secret1", label: "TOP SECRET #01" },
  "secret-2": { bg1: "#1C211B", bg2: "#4A6143", sun: "#F4D38E", accent: "#E77A5C", motif: "secret2", label: "TOP SECRET #02" }
};

function renderMotifShapes(motif, cfg) {
  const { sun, accent } = cfg;
  switch (motif) {
    case "street":
      return `
        <circle cx="310" cy="110" r="46" fill="${sun}" opacity="0.88"/>
        <path d="M0 245 Q160 220 480 250 L480 360 L0 360 Z" fill="#131118"/>
        <rect x="65" y="135" width="52" height="115" rx="3" fill="#1E1B26"/>
        <rect x="130" y="108" width="66" height="142" rx="3" fill="#26202E"/>
        <rect x="372" y="128" width="64" height="124" rx="3" fill="#1F1B26"/>
        <circle cx="91" cy="162" r="5" fill="${sun}"/>
        <circle cx="152" cy="138" r="5" fill="${sun}"/>
        <circle cx="174" cy="138" r="5" fill="${accent}"/>
        <path d="M210 360 L256 246 L278 246 L318 360 Z" fill="${sun}" opacity="0.22"/>
      `;
    case "rain":
      return `
        <circle cx="240" cy="155" r="76" fill="${sun}" opacity="0.16"/>
        <path d="M135 205 C145 128 335 128 345 205 Z" fill="${accent}" opacity="0.92"/>
        <line x1="240" y1="138" x2="240" y2="295" stroke="#F7F3EB" stroke-width="5" stroke-linecap="round"/>
        <path d="M240 295 Q240 315 256 312" fill="none" stroke="#F7F3EB" stroke-width="5" stroke-linecap="round"/>
        <g stroke="#D9E6F2" stroke-width="2" stroke-linecap="round" opacity="0.55">
          <line x1="78" y1="45" x2="62" y2="95"/><line x1="150" y1="30" x2="134" y2="80"/>
          <line x1="340" y1="42" x2="324" y2="92"/><line x1="412" y1="68" x2="396" y2="118"/>
          <line x1="92" y1="240" x2="76" y2="290"/><line x1="395" y1="230" x2="379" y2="280"/>
        </g>
      `;
    case "fireworks":
      return `
        <g stroke="${sun}" stroke-width="2.5" stroke-linecap="round">
          <line x1="240" y1="135" x2="240" y2="66"/><line x1="240" y1="135" x2="292" y2="84"/>
          <line x1="240" y1="135" x2="310" y2="135"/><line x1="240" y1="135" x2="292" y2="186"/>
          <line x1="240" y1="135" x2="188" y2="84"/><line x1="240" y1="135" x2="170" y2="135"/>
          <line x1="240" y1="135" x2="188" y2="186"/>
        </g>
        <circle cx="240" cy="135" r="10" fill="${accent}"/>
        <circle cx="122" cy="95" r="4" fill="${sun}"/><circle cx="366" cy="90" r="5" fill="${accent}"/>
        <path d="M0 285 L90 250 L170 278 L255 240 L345 274 L480 245 L480 360 L0 360 Z" fill="#10111C"/>
      `;
    case "store":
      return `
        <rect x="82" y="96" width="316" height="196" rx="10" fill="#121620" stroke="${sun}" stroke-width="3"/>
        <rect x="82" y="96" width="316" height="36" rx="8" fill="${accent}"/>
        <rect x="108" y="150" width="264" height="114" rx="4" fill="#F6C978" opacity="0.22"/>
        <rect x="130" y="176" width="54" height="62" rx="4" fill="${sun}" opacity="0.72"/>
        <rect x="206" y="186" width="138" height="18" rx="4" fill="#F7F3EB" opacity="0.45"/>
        <circle cx="157" cy="204" r="10" fill="${accent}"/>
        <rect x="0" y="292" width="480" height="68" fill="#0E1118"/>
      `;
    case "train":
      return `
        <circle cx="348" cy="128" r="54" fill="${sun}" opacity="0.86"/>
        <path d="M0 240 Q180 198 480 232 L480 360 L0 360 Z" fill="#211D29"/>
        <rect x="52" y="156" width="290" height="86" rx="14" fill="#2E3648" stroke="#F4D38E" stroke-width="2"/>
        <rect x="78" y="174" width="48" height="34" rx="5" fill="${sun}" opacity="0.85"/>
        <rect x="142" y="174" width="48" height="34" rx="5" fill="${sun}" opacity="0.85"/>
        <rect x="206" y="174" width="48" height="34" rx="5" fill="${sun}" opacity="0.85"/>
        <rect x="270" y="174" width="48" height="34" rx="5" fill="${accent}" opacity="0.85"/>
        <line x1="0" y1="252" x2="480" y2="252" stroke="${sun}" stroke-width="2" opacity="0.5"/>
      `;
    case "bike":
      return `
        <circle cx="110" cy="96" r="44" fill="${sun}" opacity="0.85"/>
        <path d="M0 250 Q220 210 480 252 L480 360 L0 360 Z" fill="#172A25"/>
        <circle cx="168" cy="238" r="42" fill="none" stroke="#F7F3EB" stroke-width="5"/>
        <circle cx="312" cy="238" r="42" fill="none" stroke="#F7F3EB" stroke-width="5"/>
        <path d="M168 238 L228 186 L286 186 L312 238 M228 186 L246 238 L168 238" fill="none" stroke="${accent}" stroke-width="5" stroke-linejoin="round"/>
      `;
    case "window":
      return `
        <rect x="115" y="54" width="250" height="236" rx="10" fill="${sun}" opacity="0.88"/>
        <line x1="240" y1="54" x2="240" y2="290" stroke="#2A1F2D" stroke-width="10"/>
        <line x1="115" y1="172" x2="365" y2="172" stroke="#2A1F2D" stroke-width="10"/>
        <circle cx="295" cy="112" r="24" fill="${accent}" opacity="0.75"/>
        <rect x="145" y="246" width="60" height="44" rx="6" fill="#2A1F2D" opacity="0.75"/>
      `;
    case "sea":
      return `
        <circle cx="240" cy="164" r="56" fill="${sun}" opacity="0.9"/>
        <path d="M0 205 Q120 192 240 205 T480 205 L480 360 L0 360 Z" fill="#152B42"/>
        <path d="M30 236 Q135 224 240 236 T450 236" fill="none" stroke="${sun}" stroke-width="3" opacity="0.5"/>
        <path d="M75 266 Q165 256 255 266 T425 266" fill="none" stroke="${accent}" stroke-width="3" opacity="0.45"/>
      `;
    case "noodle":
      return `
        <path d="M130 185 C130 278 350 278 350 185 Z" fill="#F7F3EB"/>
        <rect x="176" y="256" width="128" height="18" rx="6" fill="${accent}"/>
        <path d="M168 182 Q240 162 312 182" fill="none" stroke="${sun}" stroke-width="10" stroke-linecap="round"/>
        <line x1="286" y1="114" x2="364" y2="174" stroke="${sun}" stroke-width="6" stroke-linecap="round"/>
        <line x1="302" y1="102" x2="376" y2="162" stroke="${sun}" stroke-width="6" stroke-linecap="round"/>
        <path d="M195 148 Q180 118 202 92 M238 142 Q256 112 234 86" fill="none" stroke="#F7F3EB" stroke-width="3" stroke-linecap="round" opacity="0.72"/>
      `;
    case "cat":
      return `
        <circle cx="240" cy="185" r="78" fill="${sun}" opacity="0.24"/>
        <path d="M170 250 L170 156 L196 112 L222 146 L258 146 L284 112 L310 156 L310 250 Z" fill="#F4DFC4"/>
        <circle cx="212" cy="184" r="7" fill="#2A211C"/>
        <circle cx="268" cy="184" r="7" fill="#2A211C"/>
        <polygon points="234,202 246,202 240,210" fill="${accent}"/>
        <path d="M310 236 Q356 218 344 176" fill="none" stroke="#F4DFC4" stroke-width="14" stroke-linecap="round"/>
      `;
    case "snow":
      return `
        <circle cx="240" cy="212" r="68" fill="${accent}" stroke="${sun}" stroke-width="6"/>
        <circle cx="240" cy="212" r="36" fill="${sun}" opacity="0.82"/>
        <g fill="#F7F3EB" opacity="0.82">
          <circle cx="96" cy="76" r="5"/><circle cx="152" cy="112" r="3"/><circle cx="342" cy="84" r="6"/>
          <circle cx="395" cy="142" r="4"/><circle cx="115" cy="224" r="4"/><circle cx="372" cy="238" r="5"/>
        </g>
      `;
    case "arcade":
      return `
        <rect x="138" y="84" width="204" height="196" rx="18" fill="#1D1635" stroke="${accent}" stroke-width="4"/>
        <circle cx="240" cy="158" r="44" fill="none" stroke="${sun}" stroke-width="6"/>
        <circle cx="240" cy="158" r="20" fill="${accent}"/>
        <circle cx="186" cy="242" r="10" fill="${sun}"/><circle cx="294" cy="242" r="10" fill="${accent}"/>
      `;
    case "camp":
      return `
        <circle cx="354" cy="96" r="34" fill="${sun}" opacity="0.9"/>
        <polygon points="120,256 240,104 360,256" fill="${accent}"/>
        <polygon points="204,256 240,162 276,256" fill="#15201D"/>
        <path d="M0 256 L480 256 L480 360 L0 360 Z" fill="#101C18"/>
      `;
    case "concert":
      return `
        <path d="M90 360 L205 110 L275 110 L390 360 Z" fill="${sun}" opacity="0.18"/>
        <circle cx="240" cy="145" r="24" fill="${sun}"/>
        <g stroke="${accent}" stroke-width="7" stroke-linecap="round">
          <line x1="126" y1="286" x2="146" y2="232"/><line x1="186" y1="292" x2="196" y2="236"/>
          <line x1="294" y1="292" x2="284" y2="236"/><line x1="354" y1="286" x2="334" y2="232"/>
        </g>
      `;
    case "moon":
      return `
        <circle cx="240" cy="134" r="58" fill="${sun}" opacity="0.92"/>
        <path d="M0 240 Q130 226 240 240 T480 240 L480 360 L0 360 Z" fill="#141F32"/>
        <rect x="166" y="206" width="38" height="46" rx="4" fill="${accent}"/>
        <rect x="276" y="206" width="38" height="46" rx="4" fill="${accent}"/>
      `;
    case "ginkgo":
      return `
        <path d="M240 264 L240 165" stroke="#4D371B" stroke-width="10" stroke-linecap="round"/>
        <circle cx="240" cy="145" r="78" fill="${sun}" opacity="0.88"/>
        <circle cx="176" cy="175" r="52" fill="#E8B84E" opacity="0.85"/>
        <circle cx="304" cy="175" r="52" fill="${accent}" opacity="0.72"/>
        <path d="M0 284 Q240 256 480 284 L480 360 L0 360 Z" fill="#D4A244" opacity="0.48"/>
      `;
    case "bus":
      return `
        <circle cx="372" cy="108" r="46" fill="${sun}" opacity="0.88"/>
        <rect x="92" y="138" width="296" height="122" rx="18" fill="#2A344B" stroke="${sun}" stroke-width="3"/>
        <rect x="116" y="162" width="66" height="46" rx="6" fill="${sun}" opacity="0.82"/>
        <rect x="196" y="162" width="66" height="46" rx="6" fill="${sun}" opacity="0.82"/>
        <rect x="276" y="162" width="84" height="46" rx="6" fill="${accent}" opacity="0.85"/>
        <circle cx="152" cy="264" r="22" fill="#12161F" stroke="#F7F3EB" stroke-width="4"/>
        <circle cx="328" cy="264" r="22" fill="#12161F" stroke="#F7F3EB" stroke-width="4"/>
      `;
    case "puzzle":
      return `
        <circle cx="240" cy="170" r="88" fill="${sun}" opacity="0.22"/>
        <rect x="148" y="106" width="84" height="84" rx="10" fill="${sun}" opacity="0.85"/>
        <rect x="248" y="106" width="84" height="84" rx="10" fill="${accent}" opacity="0.85"/>
        <rect x="148" y="206" width="84" height="84" rx="10" fill="${accent}" opacity="0.7"/>
        <rect x="258" y="216" width="70" height="70" rx="10" fill="none" stroke="#F7F3EB" stroke-width="3" stroke-dasharray="8 6"/>
      `;
    case "lantern":
      return `
        <line x1="40" y1="88" x2="440" y2="88" stroke="#F7F3EB" stroke-width="2" opacity="0.45"/>
        <ellipse cx="140" cy="144" rx="34" ry="44" fill="${accent}"/>
        <ellipse cx="240" cy="150" rx="38" ry="48" fill="${sun}"/>
        <ellipse cx="340" cy="144" rx="34" ry="44" fill="${accent}"/>
        <rect x="95" y="246" width="290" height="32" rx="6" fill="#20151A"/>
      `;
    case "vinyl":
      return `
        <circle cx="240" cy="176" r="96" fill="#101218" stroke="${sun}" stroke-width="3"/>
        <circle cx="240" cy="176" r="74" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="2"/>
        <circle cx="240" cy="176" r="56" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="2"/>
        <circle cx="240" cy="176" r="34" fill="${sun}"/>
        <circle cx="240" cy="176" r="7" fill="#101218"/>
      `;
    case "secret1":
      return `
        <circle cx="240" cy="168" r="88" fill="${sun}" opacity="0.24"/>
        <rect x="128" y="102" width="224" height="148" rx="14" fill="#F7F3EB" transform="rotate(-4 240 176)"/>
        <rect x="148" y="122" width="184" height="92" rx="6" fill="${accent}" transform="rotate(-4 240 176)"/>
        <text x="240" y="176" text-anchor="middle" fill="#F7F3EB" font-size="26" font-weight="bold" font-family="serif">绝版名场面</text>
      `;
    default:
      return `
        <circle cx="240" cy="168" r="88" fill="${sun}" opacity="0.24"/>
        <polygon points="240,86 276,154 352,164 296,216 310,290 240,254 170,290 184,216 128,164 204,154" fill="${sun}" opacity="0.9"/>
        <text x="240" y="190" text-anchor="middle" fill="#24211E" font-size="22" font-weight="bold" font-family="serif">深夜铁证</text>
      `;
  }
}

function buildDemoSvgDataUri(key) {
  const cfg = DEMO_SCENES[key] || DEMO_SCENES["01"];
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360">
      <defs>
        <linearGradient id="sky" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${cfg.bg1}"/>
          <stop offset="100%" stop-color="${cfg.bg2}"/>
        </linearGradient>
      </defs>
      <rect width="480" height="360" fill="url(#sky)"/>
      <circle cx="72" cy="54" r="2" fill="#FFF" opacity="0.6"/>
      <circle cx="408" cy="48" r="2.5" fill="#FFF" opacity="0.5"/>
      <circle cx="192" cy="42" r="1.8" fill="#FFF" opacity="0.65"/>
      ${renderMotifShapes(cfg.motif, cfg)}
      <rect x="18" y="18" width="444" height="324" fill="none" stroke="rgba(247,243,235,0.22)" stroke-width="1.5"/>
      <text x="32" y="324" fill="#F4D38E" font-size="13" letter-spacing="2.5" font-family="monospace">${cfg.label}</text>
    </svg>
  `.replace(/\s+/g, " ").trim();

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const _svgCache = new Map();

/**
 * 解析资源路径：若是 demo://xx 则生成并缓存复古胶片 SVG Data URI；否则原样返回本地路径。
 */
function resolveAssetUrl(src) {
  if (!src || typeof src !== "string") {
    return buildDemoSvgDataUri("01");
  }
  if (!src.startsWith("demo://")) {
    return src;
  }
  const key = src.slice("demo://".length);
  if (!_svgCache.has(key)) {
    _svgCache.set(key, buildDemoSvgDataUri(key));
  }
  return _svgCache.get(key);
}

/**
 * 内置 Lo-Fi 合成器乐谱（供 audio-engine.js 在无本地 mp3 时实时合成温暖旋律）
 */
const LOFI_SYNTH_TRACKS = {
  "synth://warm-lofi-1": {
    bpm: 72,
    chords: [
      [261.63, 329.63, 392.00, 493.88], // Cmaj7
      [220.00, 261.63, 329.63, 392.00], // Am7
      [174.61, 220.00, 261.63, 329.63], // Fmaj7
      [196.00, 246.94, 293.66, 349.23]  // G7
    ],
    melody: [659.25, 587.33, 523.25, 493.88, 523.25, 659.25, 587.33, 392.00]
  },
  "synth://warm-lofi-2": {
    bpm: 80,
    chords: [
      [293.66, 349.23, 440.00, 523.25], // Dm7
      [196.00, 246.94, 293.66, 349.23], // G7
      [261.63, 329.63, 392.00, 493.88], // Cmaj7
      [220.00, 261.63, 329.63, 440.00]  // Am7
    ],
    melody: [523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 440.00]
  }
};

  ns.resolveAssetUrl = resolveAssetUrl;
  ns.LOFI_SYNTH_TRACKS = LOFI_SYNTH_TRACKS;
})(window.FriendshipArchive = window.FriendshipArchive || {});
