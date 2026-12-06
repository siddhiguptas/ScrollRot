import type { RotStage } from "@scrollrot/shared";
import { ROTTY_SPECS } from "../lib/rotty.js";

export interface RottySvgProps {
  stage: RotStage;
  size?: number;
  reclaimed?: boolean;
}

export function RottySvg({ stage, size = 28, reclaimed = false }: RottySvgProps) {
  const spec = ROTTY_SPECS[stage];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      class="shrink-0"
    >
      <path
        d="M17.5 4.2C18.6 4.7 18.8 6.4 17.8 8.7C15.9 13.1 11.7 17.1 6.7 18.8C5.2 19.3 3.9 18.9 3.7 17.7C3.6 16.8 4.4 16.0 5.7 15.3C9.2 13.5 12.6 10.2 14.3 6.2C14.9 4.7 16.2 3.7 17.5 4.2Z"
        fill={reclaimed ? "#FACC15" : spec.bodyFill}
        stroke={spec.stroke}
        stroke-width="1.6"
        stroke-linejoin="round"
      />
      <path d="M17.2 4.1L18.4 2.8" stroke="#422006" stroke-width="1.8" stroke-linecap="round" />
      {!reclaimed && spec.spotOpacity > 0 && (
        <>
          <circle cx="12.5" cy="12.5" r="1.1" fill="#451A03" opacity={spec.spotOpacity} />
          <circle cx="8.8" cy="15.8" r="0.9" fill="#451A03" opacity={spec.spotOpacity} />
        </>
      )}
      {reclaimed || spec.mood === "perk" ? (
        <>
          <circle cx="14.5" cy="8.8" r="0.8" fill="#111111" />
          <path
            d="M13.2 10.6C13.8 11.2 14.8 11.1 15.4 10.4"
            stroke="#111111"
            stroke-width="1.2"
            stroke-linecap="round"
          />
          {reclaimed && <path d="M6 6L7 4L8 6L10 7L8 8L7 10L6 8L4 7Z" fill="#22C55E" />}
        </>
      ) : spec.mood === "flat" || spec.mood === "tired" ? (
        <path
          d="M13.6 9.0H15.3M12.8 11.2H14.8"
          stroke="#111111"
          stroke-width="1.2"
          stroke-linecap="round"
        />
      ) : (
        <path
          d="M13.6 8.2L15.1 9.7M15.1 8.2L13.6 9.7"
          stroke="#FAF9F6"
          stroke-width="1.2"
          stroke-linecap="round"
        />
      )}
    </svg>
  );
}
