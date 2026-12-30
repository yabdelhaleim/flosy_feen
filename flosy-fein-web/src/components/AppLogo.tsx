import Image from "next/image";

export default function AppLogo({
  size = "md",
  showWordmark = true,
}: {
  size?: "sm" | "md" | "lg";
  showWordmark?: boolean;
}) {
  const iconDim = size === "lg" ? 96 : size === "sm" ? 36 : 52;
  const radius = size === "sm" ? "rounded-xl" : "rounded-2xl";

  return (
    <div className="inline-flex items-center gap-2.5 select-none" dir="ltr">
      <div
        className={`relative overflow-hidden ${radius} border border-[#C4FF00]/40 shadow-[0_0_20px_rgba(196,255,0,0.2)] bg-[#0B0B0B] shrink-0`}
        style={{ width: iconDim, height: iconDim }}
      >
        <Image
          src="/vanta-logo.jpg"
          alt="VANTA"
          width={iconDim}
          height={iconDim}
          className="w-full h-full object-cover"
          priority
        />
      </div>

      {showWordmark && (
        <div className="flex flex-col text-left leading-none">
          <span
            className={`font-black tracking-tight text-white font-display ${
              size === "lg" ? "text-3xl" : size === "sm" ? "text-lg" : "text-xl"
            }`}
          >
            <span className="text-[#C4FF00]">V</span>ANTA
          </span>
          {size !== "sm" && (
            <span className="text-[9px] font-bold tracking-[0.22em] text-[#9A9A9A] uppercase mt-1">
              BETTER THAN YESTERDAY
            </span>
          )}
        </div>
      )}
    </div>
  );
}