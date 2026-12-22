import { ImageResponse } from "next/og";
import { LOGO_GRADIENT, LOGO_WAVE_PATH } from "@/lib/logo";

// Full-bleed square: iOS and Android apply their own corner masks.
export function renderAppIcon(size: number) {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: `linear-gradient(135deg, ${LOGO_GRADIENT[0]} 0%, ${LOGO_GRADIENT[1]} 55%, ${LOGO_GRADIENT[2]} 100%)`,
        }}
      >
        <svg width={size} height={size} viewBox="0 0 100 100">
          <path
            d={LOGO_WAVE_PATH}
            fill="none"
            stroke="white"
            strokeWidth="10"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    ),
    { width: size, height: size },
  );
}