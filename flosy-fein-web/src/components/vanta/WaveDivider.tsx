"use client";

/**
 * فاصل موجي SVG قابل لإعادة الاستخدام — يعطي الكروت هويتها المقسومة نصين مع حركة ناعمة
 */
export function WaveDivider({
  topColor = "#1D1D1D",
  bottomColor = "#141414",
  height = 18,
  parallax = false,
  parallaxColor,
}: {
  topColor?: string;
  bottomColor?: string;
  height?: number;
  parallax?: boolean;
  parallaxColor?: string;
}) {
  return (
    <div
      className="relative w-full overflow-hidden -my-[1px]"
      style={{ height, backgroundColor: topColor }}
      aria-hidden="true"
    >
      {parallax && (
        <svg
          className="vanta-wave-track-slow absolute bottom-0 left-0"
          style={{ height }}
          viewBox="0 0 1200 48"
          preserveAspectRatio="none"
        >
          <path
            d="M0,24 C150,48 300,2 450,24 C600,46 750,2 900,24 C1050,46 1125,12 1200,24 L1200,48 L0,48 Z"
            fill={parallaxColor || bottomColor}
            fillOpacity="0.28"
          />
        </svg>
      )}
      <svg
        className="vanta-wave-track absolute bottom-0 left-0"
        style={{ height: Math.max(12, height - 2) }}
        viewBox="0 0 1200 48"
        preserveAspectRatio="none"
      >
        <path
          d="M0,22 C130,46 270,0 400,22 C530,44 670,2 800,22 C930,42 1065,8 1200,22 L1200,48 L0,48 Z"
          fill={bottomColor}
        />
      </svg>
    </div>
  );
}
