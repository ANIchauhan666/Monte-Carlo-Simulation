import { useMemo, useState } from "react";
import type { HeatmapGrid } from "../../types/risk";

interface SensitivityHeatmapProps {
  grid: HeatmapGrid;
  formatX?: (v: number) => string;
  formatY?: (v: number) => string;
}

function interpolateCellColor(ratio: number): string {
  const clamped = Math.max(0, Math.min(1, ratio));
  // Dark navy (#060911) -> Primary blue (#38BDF8) -> Violet/Green accent
  const r = Math.round(12 + clamped * (76 - 12));
  const g = Math.round(21 + clamped * (157 - 21));
  const b = Math.round(35 + clamped * (255 - 35));
  const alpha = 0.25 + clamped * 0.65;
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(2)})`;
}

export function SensitivityHeatmap({
  grid,
  formatX = (v) => v.toFixed(2),
  formatY = (v) => v.toFixed(2),
}: SensitivityHeatmapProps) {
  const [hovered, setHovered] = useState<{ x: number; y: number; val: number } | null>(null);

  const { minVal, maxVal } = useMemo(() => {
    const flat = grid.values.flat();
    return {
      minVal: Math.min(...flat),
      maxVal: Math.max(...flat),
    };
  }, [grid]);

  const span = maxVal - minVal || 1;

  return (
    <div className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-[#EEF2FF]">{grid.title}</h3>
        <span className="text-xs text-[#7F8EA8]">
          {hovered
            ? `${grid.x_label}=${formatX(hovered.x)}, ${grid.y_label}=${formatY(hovered.y)} → ${hovered.val.toFixed(3)}`
            : `Range: ${minVal.toFixed(2)} – ${maxVal.toFixed(2)}`}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-center text-[11px] tabular-nums">
          <thead>
            <tr>
              <th className="border border-[#1A2338] bg-[#060911] px-2 py-1.5 text-left text-[#7F8EA8]">
                {grid.y_label} \ {grid.x_label}
              </th>
              {grid.x_values.map((xv) => (
                <th
                  key={xv}
                  className="border border-[#1A2338] bg-[#060911] px-2 py-1.5 font-medium text-[#7F8EA8]"
                >
                  {formatX(xv)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grid.y_values.map((yv, rIdx) => (
              <tr key={yv}>
                <th className="border border-[#1A2338] bg-[#060911] px-2 py-1.5 text-left font-medium text-[#7F8EA8]">
                  {formatY(yv)}
                </th>
                {grid.x_values.map((xv, cIdx) => {
                  const val = grid.values[rIdx]?.[cIdx] ?? 0;
                  const ratio = (val - minVal) / span;
                  return (
                    <td
                      key={`${yv}-${xv}`}
                      onMouseEnter={() => setHovered({ x: xv, y: yv, val })}
                      onMouseLeave={() => setHovered(null)}
                      style={{ backgroundColor: interpolateCellColor(ratio) }}
                      className="cursor-default border border-[#1A2338]/80 px-2 py-1.5 font-medium text-[#EEF2FF] transition-opacity hover:ring-1 hover:ring-[#EEF2FF]"
                    >
                      {val.toFixed(2)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
