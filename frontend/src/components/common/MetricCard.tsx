import type { ReactNode } from "react";

interface MetricCardProps {
  label: string;
  value: string;
  sublabel?: string;
  tone?: "default" | "positive" | "negative" | "blue" | "violet";
  icon?: ReactNode;
}

const TONE_CLASSES: Record<NonNullable<MetricCardProps["tone"]>, string> = {
  default: "text-[#EEF2FF]",
  positive: "text-[#22C55E]",
  negative: "text-[#EF4444]",
  blue: "text-[#38BDF8]",
  violet: "text-[#A78BFA]",
};

export function MetricCard({
  label,
  value,
  sublabel,
  tone = "default",
  icon,
}: MetricCardProps) {
  return (
    <div className="rounded-lg border border-[#1A2338] bg-[#0D1322] px-4 py-3 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#7F8EA8]">
          {label}
        </span>
        {icon && <span className="text-[#7F8EA8]">{icon}</span>}
      </div>
      <div className={`mt-1.5 text-lg font-semibold tabular-nums ${TONE_CLASSES[tone]}`}>
        {value}
      </div>
      {sublabel && (
        <div className="mt-0.5 truncate text-[11px] text-[#7F8EA8]" title={sublabel}>
          {sublabel}
        </div>
      )}
    </div>
  );
}
