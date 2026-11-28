import { useId } from "react";
import { SERVICES, type ServiceSlug } from "@/config/services";

interface ServiceArtProps {
  slug: ServiceSlug;
  className?: string;
}

const W = 320;
const H = 200;

/** Thermal palette, cold to hot. */
const THERMAL = ["#1e1b4b", "#4c1d95", "#86198f", "#be185d", "#ea580c", "#f59e0b", "#fde68a"];

/** Elevation palette, low to high. */
const ELEVATION = ["#1d4ed8", "#0891b2", "#10b981", "#a3e635", "#facc15", "#f97316", "#ef4444"];

function RoofInspection({ id }: { id: string }) {
  return (
    <>
      <defs>
        <pattern id={`${id}-tiles`} width="8" height="6" patternUnits="userSpaceOnUse">
          <path d="M0 6H8M4 0V6" stroke="rgba(15,23,42,0.35)" strokeWidth="0.6" />
        </pattern>
        <linearGradient id={`${id}-lawn`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0b2a2a" />
          <stop offset="1" stopColor="#0a1f24" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill={`url(#${id}-lawn)`} />
      {/* Driveway and path */}
      <path d="M0 150H70V200H0Z" fill="#1e293b" />
      <path d="M70 168H110" stroke="#1e293b" strokeWidth="10" />
      {/* Hip roof seen from above: four planes meeting at a ridge */}
      <g>
        <path d="M60 40H260L220 100H100Z" fill="#64748b" />
        <path d="M60 160H260L220 100H100Z" fill="#475569" />
        <path d="M60 40L100 100L60 160Z" fill="#525f73" />
        <path d="M260 40L220 100L260 160Z" fill="#3f4b5e" />
        <path d="M60 40H260V160H60Z" fill={`url(#${id}-tiles)`} />
        <path d="M100 100H220M60 40L100 100L60 160M260 40L220 100L260 160" stroke="#0f172a" strokeWidth="1.5" fill="none" />
        <rect x="60" y="40" width="200" height="120" fill="none" stroke="#94a3b8" strokeWidth="1.5" />
      </g>
      {/* Skylights and chimney */}
      <rect x="128" y="58" width="22" height="16" fill="#0e7490" stroke="#a5f3fc" strokeWidth="0.8" />
      <rect x="172" y="58" width="22" height="16" fill="#0e7490" stroke="#a5f3fc" strokeWidth="0.8" />
      <rect x="196" y="118" width="14" height="14" fill="#7c2d12" stroke="#0f172a" strokeWidth="1" />
      <rect x="200" y="122" width="6" height="6" fill="#0f172a" />
      {/* Survey flight path */}
      <path
        d="M72 52H248V76H72V100H248V124H72V148H248"
        fill="none"
        stroke="#22d3ee"
        strokeWidth="1.4"
        strokeDasharray="5 4"
        opacity="0.9"
      />
      {/* Defect marker */}
      <circle cx="132" cy="124" r="11" fill="rgba(251,191,36,0.18)" stroke="#fbbf24" strokeWidth="1.5" />
      <path d="M132 109V116M132 132V139M117 124H124M140 124H147" stroke="#fbbf24" strokeWidth="1.5" />
      {/* Drone */}
      <g transform="translate(248 148)" stroke="#e2e8f0" strokeWidth="1.4" fill="none">
        <path d="M-6 -6L6 6M6 -6L-6 6" />
        <circle cx="-6" cy="-6" r="3" />
        <circle cx="6" cy="-6" r="3" />
        <circle cx="-6" cy="6" r="3" />
        <circle cx="6" cy="6" r="3" />
      </g>
    </>
  );
}

function ThermalSolar({ id }: { id: string }) {
  const cols = 8;
  const rows = 4;
  const cellW = 30;
  const cellH = 34;
  const x0 = 28;
  const y0 = 28;
  const hot = { c: 5, r: 1 };
  const cells = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const distance = Math.hypot(c - hot.c, r - hot.r);
      // Deterministic variation so the array does not look flat.
      const noise = ((c * 7 + r * 13) % 5) * 0.12;
      const level = distance === 0 ? 6 : Math.max(0, Math.min(4, Math.round(3.4 - distance * 0.9 + noise)));
      cells.push({ c, r, level });
    }
  }
  return (
    <>
      <rect width={W} height={H} fill="#0c0a1f" />
      <rect x={x0 - 8} y={y0 - 8} width={cols * cellW + 14} height={rows * cellH + 14} rx="4" fill="#17132e" />
      {cells.map(({ c, r, level }) => (
        <g key={`${c}-${r}`}>
          <rect
            x={x0 + c * cellW}
            y={y0 + r * cellH}
            width={cellW - 3}
            height={cellH - 3}
            fill={THERMAL[level]}
          />
          <path
            d={`M${x0 + c * cellW + (cellW - 3) / 2} ${y0 + r * cellH}V${y0 + r * cellH + cellH - 3}M${x0 + c * cellW} ${y0 + r * cellH + (cellH - 3) / 2}H${x0 + c * cellW + cellW - 3}`}
            stroke="rgba(2,6,23,0.35)"
            strokeWidth="0.7"
          />
        </g>
      ))}
      {/* Hot cell marker */}
      <g>
        <rect
          x={x0 + hot.c * cellW - 4}
          y={y0 + hot.r * cellH - 4}
          width={cellW + 5}
          height={cellH + 5}
          fill="none"
          stroke="#ffffff"
          strokeWidth="1.5"
        />
        <path
          d={`M${x0 + hot.c * cellW + cellW + 1} ${y0 + hot.r * cellH - 4}L${x0 + hot.c * cellW + cellW + 16} ${y0 + hot.r * cellH - 16}H${x0 + hot.c * cellW + cellW + 34}`}
          fill="none"
          stroke="#ffffff"
          strokeWidth="1"
        />
      </g>
      {/* Temperature scale */}
      <defs>
        <linearGradient id={`${id}-scale`} x1="0" y1="1" x2="0" y2="0">
          {THERMAL.map((color, index) => (
            <stop key={color} offset={index / (THERMAL.length - 1)} stopColor={color} />
          ))}
        </linearGradient>
      </defs>
      <rect x="288" y="28" width="9" height="133" fill={`url(#${id}-scale)`} stroke="rgba(255,255,255,0.4)" strokeWidth="0.6" />
      <path d="M299 28H304M299 94H304M299 161H304" stroke="rgba(255,255,255,0.6)" strokeWidth="1" />
      {/* Frame ticks */}
      <path d="M14 180H286" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
      <path d="M14 176V184M82 177V183M150 177V183M218 177V183M286 176V184" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
    </>
  );
}

function ConstructionProgress({ id }: { id: string }) {
  const columns = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) columns.push({ x: 176 + c * 24, y: 42 + r * 22 });
  return (
    <>
      <defs>
        <pattern id={`${id}-earth`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <path d="M0 3H6" stroke="rgba(0,0,0,0.25)" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width={W} height={H} fill="#3b2f20" />
      <rect width={W} height={H} fill={`url(#${id}-earth)`} />
      {/* Site boundary */}
      <rect x="12" y="12" width="296" height="176" fill="none" stroke="#fbbf24" strokeWidth="1.2" strokeDasharray="7 5" />
      {/* Haul road */}
      <path d="M12 150C80 150 110 170 150 170S250 150 308 156" fill="none" stroke="#57483a" strokeWidth="16" />
      <path d="M12 150C80 150 110 170 150 170S250 150 308 156" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="1" strokeDasharray="6 8" />
      {/* Excavation with stepped contours */}
      <rect x="30" y="30" width="118" height="92" rx="14" fill="#2a2117" stroke="#6b5a45" strokeWidth="1.2" />
      <rect x="44" y="44" width="90" height="64" rx="10" fill="#211a12" stroke="#6b5a45" strokeWidth="1" />
      <rect x="60" y="58" width="58" height="36" rx="6" fill="#181209" stroke="#6b5a45" strokeWidth="1" />
      {/* Slab with column grid */}
      <rect x="164" y="30" width="122" height="92" fill="#94a3b8" stroke="#e2e8f0" strokeWidth="1" />
      <path d="M164 53H286M164 76H286M164 99H286M188 30V122M212 30V122M236 30V122M260 30V122" stroke="rgba(15,23,42,0.25)" strokeWidth="0.8" />
      {columns.map((p) => (
        <rect key={`${p.x}-${p.y}`} x={p.x - 2.5} y={p.y - 2.5} width="5" height="5" fill="#334155" />
      ))}
      {/* Tower crane from above */}
      <g>
        <circle cx="156" cy="132" r="26" fill="none" stroke="rgba(251,191,36,0.35)" strokeWidth="1" strokeDasharray="3 4" />
        <path d="M156 132L236 84" stroke="#fbbf24" strokeWidth="3.5" />
        <path d="M156 132L132 146" stroke="#fbbf24" strokeWidth="3.5" />
        <rect x="124" y="141" width="12" height="10" fill="#78716c" transform="rotate(-31 130 146)" />
        <circle cx="156" cy="132" r="5.5" fill="#fbbf24" stroke="#1c1917" strokeWidth="1.2" />
        <circle cx="212" cy="98.5" r="3" fill="#1c1917" stroke="#fbbf24" strokeWidth="1" />
      </g>
      {/* Material stacks */}
      <rect x="34" y="140" width="26" height="8" fill="#cbd5e1" />
      <rect x="34" y="151" width="26" height="8" fill="#cbd5e1" opacity="0.8" />
      <rect x="68" y="136" width="14" height="14" fill="#f97316" />
      {/* Survey control points */}
      <g stroke="#22d3ee" strokeWidth="1.2">
        <path d="M24 24H32M28 20V28M288 24H296M292 20V28M24 176H32M28 172V180M288 176H296M292 172V180" />
      </g>
    </>
  );
}

function AerialPhotography({ id }: { id: string }) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}-sea`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0e7490" />
          <stop offset="1" stopColor="#164e63" />
        </linearGradient>
        <linearGradient id={`${id}-land`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#14532d" />
          <stop offset="1" stopColor="#1a3d2b" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill={`url(#${id}-sea)`} />
      {/* Surf lines */}
      <g fill="none" stroke="rgba(236,254,255,0.35)" strokeWidth="1.2">
        <path d="M214 0C196 40 232 70 210 110S226 170 204 200" />
        <path d="M234 0C218 44 252 72 232 112S246 168 228 200" opacity="0.6" />
        <path d="M258 0C244 46 274 74 256 114S268 166 254 200" opacity="0.35" />
      </g>
      {/* Land and beach */}
      <path d="M0 0H196C178 40 214 70 192 110S208 170 186 200H0Z" fill="#e7d3a1" />
      <path d="M0 0H180C162 40 198 70 176 110S192 170 170 200H0Z" fill={`url(#${id}-land)`} />
      {/* Fields */}
      <path d="M0 0H70V58H0Z" fill="#166534" opacity="0.7" />
      <path d="M0 62H56V120H0Z" fill="#3f6212" opacity="0.6" />
      <path d="M0 62H56M0 74H56M0 86H56M0 98H56M0 110H56" stroke="rgba(0,0,0,0.18)" strokeWidth="1" />
      {/* Coast road */}
      <path d="M120 0C104 44 142 70 118 112S136 168 112 200" fill="none" stroke="#334155" strokeWidth="7" />
      <path d="M120 0C104 44 142 70 118 112S136 168 112 200" fill="none" stroke="#f8fafc" strokeWidth="0.8" strokeDasharray="5 6" />
      {/* Buildings with cast shadows */}
      <g>
        <rect x="80" y="30" width="22" height="16" fill="rgba(0,0,0,0.3)" transform="translate(3 3)" />
        <rect x="80" y="30" width="22" height="16" fill="#e2e8f0" />
        <rect x="74" y="86" width="16" height="24" fill="rgba(0,0,0,0.3)" transform="translate(3 3)" />
        <rect x="74" y="86" width="16" height="24" fill="#f1c9a5" />
        <rect x="64" y="142" width="26" height="18" fill="rgba(0,0,0,0.3)" transform="translate(3 3)" />
        <rect x="64" y="142" width="26" height="18" fill="#cbd5e1" />
        <rect x="140" y="130" width="14" height="14" fill="rgba(0,0,0,0.3)" transform="translate(3 3)" />
        <rect x="140" y="130" width="14" height="14" fill="#fca5a5" />
      </g>
      {/* Trees */}
      <g fill="#052e16">
        <circle cx="30" cy="140" r="7" />
        <circle cx="44" cy="150" r="6" />
        <circle cx="24" cy="158" r="5" />
        <circle cx="150" cy="40" r="6" />
        <circle cx="160" cy="52" r="5" />
      </g>
      {/* Boat and wake */}
      <path d="M270 132L286 142" stroke="rgba(236,254,255,0.7)" strokeWidth="1.2" />
      <path d="M262 126L270 132L264 136Z" fill="#f8fafc" />
      {/* Viewfinder */}
      <g fill="none" stroke="#f8fafc" strokeWidth="1.6">
        <path d="M16 34V16H34M286 16H304V34M304 166V184H286M34 184H16V166" />
        <path d="M152 100H168M160 92V108" strokeWidth="1" />
      </g>
      <circle cx="292" cy="28" r="3.5" fill="#ef4444" />
    </>
  );
}

/**
 * The point cloud, worked out once. Points are grouped by elevation colour and
 * each group is drawn as one path, so the drawing stays small in the page HTML
 * however many times it appears.
 */
const LIDAR_LAYERS: { d: string; color: string; size: number; opacity: number }[] = (() => {
  // A deterministic terrain: two hills and a valley, sampled as a point cloud.
  const height = (x: number, y: number) => {
    const hillA = Math.exp(-(((x - 105) / 62) ** 2 + ((y - 82) / 46) ** 2));
    const hillB = 0.72 * Math.exp(-(((x - 232) / 50) ** 2 + ((y - 124) / 40) ** 2));
    const ridge = 0.18 * Math.sin(x / 26) * Math.cos(y / 22);
    return Math.max(0, Math.min(1, hillA + hillB + ridge * 0.6));
  };
  const round = (n: number) => Math.round(n * 10) / 10;
  const groups: string[] = ELEVATION.map(() => "");
  for (let row = 0; row < 17; row++) {
    for (let col = 0; col < 28; col++) {
      const x = 8 + col * 11.2 + (row % 2 ? 5.6 : 0);
      const y = 8 + row * 11.5;
      const level = Math.min(ELEVATION.length - 1, Math.floor(height(x, y) * ELEVATION.length));
      // A zero-length line with round caps draws a dot.
      groups[level] += `M${round(x)} ${round(y)}h0`;
    }
  }
  return ELEVATION.map((color, level) => {
    const z = (level + 0.5) / ELEVATION.length;
    return { d: groups[level], color, size: round(2 * (1.5 + z * 1.9)), opacity: round(0.55 + z * 0.45) };
  }).filter((layer) => layer.d);
})();

function LidarTopographic() {
  return (
    <>
      <rect width={W} height={H} fill="#030712" />
      {LIDAR_LAYERS.map((layer) => (
        <path
          key={layer.color}
          d={layer.d}
          stroke={layer.color}
          strokeWidth={layer.size}
          strokeLinecap="round"
          opacity={layer.opacity}
        />
      ))}
      {/* Contour lines around the two summits */}
      <g fill="none" stroke="rgba(248,250,252,0.55)" strokeWidth="0.9">
        <ellipse cx="105" cy="82" rx="26" ry="19" />
        <ellipse cx="105" cy="82" rx="50" ry="37" opacity="0.6" />
        <ellipse cx="105" cy="82" rx="76" ry="56" opacity="0.3" />
        <ellipse cx="232" cy="124" rx="20" ry="16" />
        <ellipse cx="232" cy="124" rx="42" ry="33" opacity="0.5" />
      </g>
      {/* Spot heights and cross-section line */}
      <path d="M105 77V87M100 82H110M232 119V129M227 124H237" stroke="#f8fafc" strokeWidth="1.2" />
      <path d="M20 178L300 30" stroke="#22d3ee" strokeWidth="1" strokeDasharray="6 5" />
      <circle cx="20" cy="178" r="3" fill="#22d3ee" />
      <circle cx="300" cy="30" r="3" fill="#22d3ee" />
    </>
  );
}

/**
 * Top-down artwork for each service, drawn the way a drone sees the job.
 * These are illustrations, not photographs.
 */
export default function ServiceArt({ slug, className }: ServiceArtProps) {
  const id = `art${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  // Newer services borrow one of the five core drawings.
  const art = SERVICES[slug]?.artFrom ?? slug;
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMid slice"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {art === "roof-inspection" && <RoofInspection id={id} />}
      {art === "thermal-solar" && <ThermalSolar id={id} />}
      {art === "construction-progress" && <ConstructionProgress id={id} />}
      {art === "aerial-photography" && <AerialPhotography id={id} />}
      {art === "lidar-topographic" && <LidarTopographic />}
    </svg>
  );
}
