interface StatusBadgeProps {
  label: string;
  variant?: "neutral" | "positive" | "negative" | "blue" | "violet";
}

const VARIANT_CLASSES: Record<NonNullable<StatusBadgeProps["variant"]>, string> = {
  neutral: "border-[#1A2338] bg-[#090E1A] text-[#7F8EA8]",
  positive: "border-[#22C55E]/40 bg-[#22C55E]/10 text-[#22C55E]",
  negative: "border-[#EF4444]/40 bg-[#EF4444]/10 text-[#EF4444]",
  blue: "border-[#38BDF8]/40 bg-[#38BDF8]/10 text-[#38BDF8]",
  violet: "border-[#7C5CFF]/45 bg-[#7C5CFF]/15 text-[#C4B5FD]",
};

export function StatusBadge({ label, variant = "neutral" }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-medium ${VARIANT_CLASSES[variant]}`}
    >
      {label}
    </span>
  );
}
