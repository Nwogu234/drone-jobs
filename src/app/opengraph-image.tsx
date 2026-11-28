import { ImageResponse } from "next/og";
import { MARKET_LIST } from "@/config/markets";
import { SERVICE_LIST } from "@/config/services";
import { SITE } from "@/config/site";

export const alt = `${SITE.name}: get 3 quotes from licensed, insured local drone pilots`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Default share image for every page that has no image of its own. */
export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "radial-gradient(ellipse at top left, #0e4f5c 0%, #020617 60%)",
          color: "white",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <svg width="72" height="72" viewBox="0 0 64 64">
            <g fill="none" stroke="#22d3ee" strokeWidth="4" strokeLinecap="round">
              <circle cx="14" cy="14" r="9" />
              <circle cx="50" cy="14" r="9" />
              <circle cx="14" cy="50" r="9" />
              <circle cx="50" cy="50" r="9" />
              <path d="M21 21l22 22M43 21L21 43" />
            </g>
            <rect x="24" y="24" width="16" height="16" rx="4" fill="#22d3ee" />
          </svg>
          <div style={{ fontSize: 44, fontWeight: 800 }}>{SITE.name}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 68, fontWeight: 800, lineHeight: 1.05, maxWidth: 980 }}>
            Get 3 quotes from licensed, insured local drone pilots
          </div>
          <div style={{ fontSize: 30, color: "#94a3b8" }}>
            {`${SERVICE_LIST.length} drone services · ${MARKET_LIST.length} countries · free to request`}
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 24, color: "#22d3ee", letterSpacing: 4 }}>
          DISPATCH DESK OPEN
        </div>
      </div>
    ),
    size,
  );
}
