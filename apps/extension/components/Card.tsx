import type { ComponentChildren } from "preact";

export interface CardProps {
  children: ComponentChildren;
  variant?: "dark" | "paper";
  className?: string;
}

export function Card({ children, variant = "dark", className = "" }: CardProps) {
  const base =
    variant === "paper"
      ? "bg-[#FAF9F6] text-[#111111] border-2 border-[#111111] shadow-[4px_4px_0px_#000]"
      : "bg-[#111111] text-[#FAF9F6] border-2 border-[#FAF9F6] shadow-[4px_4px_0px_#000]";
  return <section class={`rounded-lg p-4 ${base} ${className}`}>{children}</section>;
}
