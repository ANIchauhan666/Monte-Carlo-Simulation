import { useEffect, useMemo, useRef, useState } from "react";

interface GBMChartProps {
  daysGrid: number[];
  samplePaths: number[][];
  S0: number;
  K: number;
  totalPaths: number;
}

interface HoverSnapshot {
  day: number;
  xPx: number;
  median: number;
  p5: number;
  p95: number;
  min: number;
  max: number;
}

const PATH_COLORS = [
  "#38BDF8",
  "#7C5CFF",
  "#22C55E",
  "#A78BFA",
  "#F59E0B",
  "#EF4444",
];

function quantileSorted(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  const frac = pos - lo;
  return sorted[lo] * (1 - frac) + sorted[hi] * frac;
}

export function GBMChart({
  daysGrid,
  samplePaths,
  S0,
  K,
  totalPaths,
}: GBMChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [width, setWidth] = useState(720);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const height = 310;
  const pad = { top: 16, right: 18, bottom: 28, left: 54 };

  const stats = useMemo(() => {
    const nSteps = daysGrid.length;
    let minVal = Math.min(S0, K);
    let maxVal = Math.max(S0, K);

    const p5Line: number[] = new Array(nSteps);
    const p50Line: number[] = new Array(nSteps);
    const p95Line: number[] = new Array(nSteps);
    const minLine: number[] = new Array(nSteps);
    const maxLine: number[] = new Array(nSteps);

    for (let s = 0; s < nSteps; s += 1) {
      const col: number[] = new Array(samplePaths.length);
      for (let p = 0; p < samplePaths.length; p += 1) {
        const v = samplePaths[p]?.[s] ?? S0;
        col[p] = v;
        if (v < minVal) minVal = v;
        if (v > maxVal) maxVal = v;
      }
      if (col.length > 0) {
        col.sort((a, b) => a - b);
        minLine[s] = col[0];
        maxLine[s] = col[col.length - 1];
        p5Line[s] = quantileSorted(col, 0.05);
        p50Line[s] = quantileSorted(col, 0.5);
        p95Line[s] = quantileSorted(col, 0.95);
      } else {
        minLine[s] = S0;
        maxLine[s] = S0;
        p5Line[s] = S0;
        p50Line[s] = S0;
        p95Line[s] = S0;
      }
    }

    const span = Math.max(maxVal - minVal, 1e-6);
    const yMin = minVal - span * 0.05;
    const yMax = maxVal + span * 0.05;

    return { yMin, yMax, p5Line, p50Line, p95Line, minLine, maxLine };
  }, [daysGrid, samplePaths, S0, K]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateWidth = () => {
      const w = el.clientWidth;
      if (w > 0) setWidth(w);
    };
    updateWidth();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const plotW = Math.max(10, width - pad.left - pad.right);
    const plotH = Math.max(10, height - pad.top - pad.bottom);
    const nSteps = daysGrid.length;
    const xFor = (idx: number) =>
      pad.left + (nSteps <= 1 ? 0 : (idx / (nSteps - 1)) * plotW);
    const yFor = (val: number) =>
      pad.top + ((stats.yMax - val) / Math.max(stats.yMax - stats.yMin, 1e-9)) * plotH;

    ctx.clearRect(0, 0, width, height);

    // Subtle horizontal & vertical grid
    ctx.lineWidth = 1;
    ctx.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
    for (let i = 0; i <= 4; i += 1) {
      const frac = i / 4;
      const y = pad.top + frac * plotH;
      const val = stats.yMax - frac * (stats.yMax - stats.yMin);
      ctx.strokeStyle = "rgba(26, 35, 56, 0.85)";
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(width - pad.right, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#7F8EA8";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(val.toFixed(1), pad.left - 6, y);
    }

    if (nSteps > 1) {
      const xTicks = 5;
      for (let i = 0; i <= xTicks; i += 1) {
        const sIdx = Math.round((i / xTicks) * (nSteps - 1));
        const x = xFor(sIdx);
        ctx.fillStyle = "#7F8EA8";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(`${Math.round(daysGrid[sIdx] ?? 0)}d`, x, height - pad.bottom + 7);
      }
    }

    // Clip path trajectories inside plot box
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad.left, pad.top, plotW, plotH);
    ctx.clip();

    const nPaths = samplePaths.length;
    const alpha = nPaths <= 40 ? 0.68 : Math.max(0.03, Math.min(0.42, 9 / nPaths));
    ctx.lineWidth = nPaths <= 100 ? 1.3 : 1.0;

    for (let p = 0; p < nPaths; p += 1) {
      const path = samplePaths[p];
      if (!path || path.length === 0) continue;
      ctx.strokeStyle = PATH_COLORS[p % PATH_COLORS.length];
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      for (let s = 0; s < path.length; s += 1) {
        const x = xFor(s);
        const y = yFor(path[s]);
        if (s === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1.0;

    // Reference lines S0 and K
    ctx.lineWidth = 1.4;
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = "#EEF2FF";
    ctx.beginPath();
    ctx.moveTo(pad.left, yFor(S0));
    ctx.lineTo(width - pad.right, yFor(S0));
    ctx.stroke();

    if (Math.abs(K - S0) > 1e-6) {
      ctx.strokeStyle = "#EF4444";
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(pad.left, yFor(K));
      ctx.lineTo(width - pad.right, yFor(K));
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Percentile tunnel overlay when rendering dense populations
    if (nPaths >= 20 && nSteps > 1) {
      const drawCurve = (vals: number[], color: string, dashed: boolean) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = dashed ? 1.4 : 2.0;
        ctx.setLineDash(dashed ? [4, 4] : []);
        ctx.beginPath();
        for (let s = 0; s < vals.length; s += 1) {
          const x = xFor(s);
          const y = yFor(vals[s]);
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.setLineDash([]);
      };
      drawCurve(stats.p5Line, "#F59E0B", true);
      drawCurve(stats.p95Line, "#F59E0B", true);
      drawCurve(stats.p50Line, "#22C55E", false);
    }

    if (hoverIdx !== null && hoverIdx >= 0 && hoverIdx < nSteps) {
      const hx = xFor(hoverIdx);
      ctx.strokeStyle = "rgba(124, 92, 255, 0.8)";
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 2]);
      ctx.beginPath();
      ctx.moveTo(hx, pad.top);
      ctx.lineTo(hx, pad.top + plotH);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();
  }, [daysGrid, hoverIdx, height, K, S0, samplePaths, stats, width]);

  const hoverInfo: HoverSnapshot | null = useMemo(() => {
    if (hoverIdx === null || hoverIdx < 0 || hoverIdx >= daysGrid.length) return null;
    const plotW = Math.max(10, width - pad.left - pad.right);
    const xPx =
      pad.left + (daysGrid.length <= 1 ? 0 : (hoverIdx / (daysGrid.length - 1)) * plotW);
    return {
      day: daysGrid[hoverIdx] ?? 0,
      xPx,
      median: stats.p50Line[hoverIdx] ?? S0,
      p5: stats.p5Line[hoverIdx] ?? S0,
      p95: stats.p95Line[hoverIdx] ?? S0,
      min: stats.minLine[hoverIdx] ?? S0,
      max: stats.maxLine[hoverIdx] ?? S0,
    };
  }, [daysGrid, hoverIdx, S0, stats, width]);

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const plotW = Math.max(10, width - pad.left - pad.right);
    if (x < pad.left || x > width - pad.right || daysGrid.length <= 1) {
      setHoverIdx(null);
      return;
    }
    const frac = (x - pad.left) / plotW;
    const idx = Math.max(0, Math.min(daysGrid.length - 1, Math.round(frac * (daysGrid.length - 1))));
    setHoverIdx(idx);
  };

  return (
    <div className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-[#EEF2FF]">
          Simulated GBM Paths ({samplePaths.length.toLocaleString()} of {totalPaths.toLocaleString()})
        </h3>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#7F8EA8]">
          <span>S₀={S0.toFixed(2)}</span>
          {Math.abs(K - S0) > 1e-6 && <span className="text-[#EF4444]">K={K.toFixed(2)}</span>}
          {samplePaths.length >= 20 && (
            <>
              <span className="text-[#22C55E]">— Median (P50)</span>
              <span className="text-[#F59E0B]">--- P5 / P95 Envelope</span>
            </>
          )}
        </div>
      </div>
      <div ref={containerRef} className="relative h-[310px] w-full">
        <canvas
          ref={canvasRef}
          aria-label="Monte Carlo simulated paths canvas"
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverIdx(null)}
          style={{ width: "100%", height: `${height}px` }}
          className="block cursor-crosshair"
        />
        {hoverInfo && (
          <div
            style={{
              left: `${Math.min(Math.max(hoverInfo.xPx + 10, 60), Math.max(60, width - 190))}px`,
            }}
            className="pointer-events-none absolute top-3 rounded border border-[#1A2338] bg-[#060911]/95 px-2.5 py-1.5 font-mono text-[10px] text-[#EEF2FF] shadow-lg"
          >
            <div className="font-semibold text-[#A78BFA]">Day {hoverInfo.day.toFixed(1)}</div>
            <div>P95: {hoverInfo.p95.toFixed(2)} · Max: {hoverInfo.max.toFixed(2)}</div>
            <div className="text-[#22C55E]">Median: {hoverInfo.median.toFixed(2)}</div>
            <div>P5: {hoverInfo.p5.toFixed(2)} · Min: {hoverInfo.min.toFixed(2)}</div>
          </div>
        )}
      </div>
    </div>
  );
}
