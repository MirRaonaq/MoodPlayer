import { ImageResponse } from "next/og";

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
          background: "linear-gradient(135deg, #7c3aed, #db2777)",
          color: "white",
          fontSize: size * 0.55,
        }}
      >
        ♪
      </div>
    ),
    { width: size, height: size },
  );
}
