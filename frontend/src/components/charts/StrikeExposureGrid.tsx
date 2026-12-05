import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { ExpiryPricingResult } from "../../types/pricing";

interface StrikeExposureGridProps {
  symbol: string;
  spot: number;
  currency: string;
  expiryResult: ExpiryPricingResult;
}

const TOOLTIP_STYLE = {
  backgroundColor: "#090E1A",
  borderColor: "#1A2338",
  color: "#EEF2FF",
  fontSize: "11px",
};

export function StrikeExposureGrid({
  symbol,
  spot,
  currency,
  expiryResult,
}: StrikeExposureGridProps) {
  const rows = [...expiryResult.rows].sort((a, b) => b.strike - a.strike);
  const ascending = [...expiryResult.rows].sort((a, b) => a.strike - b.strike);
  const nearestStrike = ascending.reduce(
    (best, curr) =>
      Math.abs(curr.strike - spot) < Math.abs(best.strike - spot) ? curr : best,
    ascending[0]
  )?.strike;

  const verticalData = rows.map((row) => ({
    strikeLabel: row.strike.toFixed(0),
    strike: row.strike,
    mc_euro: Number(row.mc_euro.toFixed(4)),
    bs_euro: Number(row.bs_euro.toFixed(4)),
    mc_american: Number(row.mc_american.toFixed(4)),
    mkt_or_diff: Number((row.mkt_price ?? row.early_ex_premium).toFixed(4)),
    mc_delta: Number(row.mc_delta.toFixed(4)),
    iv_pct: Number((row.iv * 100).toFixed(2)),
  }));

  const areaData = ascending.map((row) => ({
    strikeLabel: row.strike.toFixed(0),
    strike: row.strike,
    mc_euro: Number(row.mc_euro.toFixed(4)),
    mc_american: Number(row.mc_american.toFixed(4)),
    early_ex: Number(row.early_ex_premium.toFixed(4)),
  }));

  const nearestLabel = nearestStrike !== undefined ? nearestStrike.toFixed(0) : undefined;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-4">
        <div className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-3">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-xs font-semibold text-[#EEF2FF]">
              {symbol} MC vs BS ({currency})
            </h3>
            <span className="text-[10px] text-[#7F8EA8]">{expiryResult.meta.expiry}</span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={verticalData} layout="vertical" margin={{ top: 4, right: 8, left: 0, bottom: 4 }}>
                <CartesianGrid stroke="#1A2338" strokeDasharray="3 3" />
                <XAxis type="number" stroke="#7F8EA8" tick={{ fill: "#7F8EA8", fontSize: 10 }} />
                <YAxis
                  type="category"
                  dataKey="strikeLabel"
                  width={44}
                  stroke="#7F8EA8"
                  tick={{ fill: "#7F8EA8", fontSize: 10 }}
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: "10px" }} />
                {nearestLabel && (
                  <ReferenceLine y={nearestLabel} stroke="#F59E0B" strokeDasharray="4 4" />
                )}
                <Bar dataKey="mc_euro" name="MC Euro" fill="#22C55E" radius={[0, 2, 2, 0]} />
                <Bar dataKey="bs_euro" name="BS Euro" fill="#38BDF8" radius={[0, 2, 2, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-3">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-xs font-semibold text-[#EEF2FF]">
              {symbol} American vs Premium
            </h3>
            <span className="text-[10px] text-[#7F8EA8]">LSM Lattice Check</span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={verticalData} layout="vertical" margin={{ top: 4, right: 8, left: 0, bottom: 4 }}>
                <CartesianGrid stroke="#1A2338" strokeDasharray="3 3" />
                <XAxis type="number" stroke="#7F8EA8" tick={{ fill: "#7F8EA8", fontSize: 10 }} />
                <YAxis
                  type="category"
                  dataKey="strikeLabel"
                  width={44}
                  stroke="#7F8EA8"
                  tick={{ fill: "#7F8EA8", fontSize: 10 }}
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: "10px" }} />
                {nearestLabel && (
                  <ReferenceLine y={nearestLabel} stroke="#F59E0B" strokeDasharray="4 4" />
                )}
                <Bar dataKey="mc_american" name="MC Amer" fill="#7C5CFF" radius={[0, 2, 2, 0]} />
                <Bar dataKey="mkt_or_diff" name="Mkt / Early Ex" fill="#EF4444" radius={[0, 2, 2, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-3">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-xs font-semibold text-[#EEF2FF]">
              {symbol} Delta Exposure (Δ)
            </h3>
            <span className="text-[10px] text-[#7F8EA8]">Pathwise MC</span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={verticalData} layout="vertical" margin={{ top: 4, right: 8, left: 0, bottom: 4 }}>
                <CartesianGrid stroke="#1A2338" strokeDasharray="3 3" />
                <XAxis type="number" stroke="#7F8EA8" tick={{ fill: "#7F8EA8", fontSize: 10 }} />
                <YAxis
                  type="category"
                  dataKey="strikeLabel"
                  width={44}
                  stroke="#7F8EA8"
                  tick={{ fill: "#7F8EA8", fontSize: 10 }}
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: "10px" }} />
                {nearestLabel && (
                  <ReferenceLine y={nearestLabel} stroke="#F59E0B" strokeDasharray="4 4" />
                )}
                <Bar dataKey="mc_delta" name="MC Delta" fill="#38BDF8" radius={[0, 2, 2, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-3">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-xs font-semibold text-[#EEF2FF]">
              {symbol} Implied Vol Smile (%)
            </h3>
            <span className="text-[10px] text-[#7F8EA8]">{expiryResult.meta.vol_source}</span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={verticalData} layout="vertical" margin={{ top: 4, right: 8, left: 0, bottom: 4 }}>
                <CartesianGrid stroke="#1A2338" strokeDasharray="3 3" />
                <XAxis type="number" unit="%" stroke="#7F8EA8" tick={{ fill: "#7F8EA8", fontSize: 10 }} />
                <YAxis
                  type="category"
                  dataKey="strikeLabel"
                  width={44}
                  stroke="#7F8EA8"
                  tick={{ fill: "#7F8EA8", fontSize: 10 }}
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: "10px" }} />
                {nearestLabel && (
                  <ReferenceLine y={nearestLabel} stroke="#F59E0B" strokeDasharray="4 4" />
                )}
                <Line
                  type="monotone"
                  dataKey="iv_pct"
                  name="Implied Vol (%)"
                  stroke="#22C55E"
                  strokeWidth={2}
                  dot={{ r: 3, fill: "#22C55E" }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#EEF2FF]">
              Aggregate Option Valuation by Strike · {symbol}
            </h3>
            <p className="text-[11px] text-[#7F8EA8]">
              MC European & American option curves across strike grid ({expiryResult.meta.paths.toLocaleString()} paths,{" "}
              {expiryResult.meta.days} DTE)
            </p>
          </div>
          {nearestLabel && (
            <span className="rounded border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-2 py-0.5 font-mono text-[11px] text-[#F59E0B]">
              Spot @ {spot.toFixed(2)} {currency}
            </span>
          )}
        </div>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={areaData} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
              <defs>
                <linearGradient id="mcAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.38} />
                  <stop offset="95%" stopColor="#38BDF8" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#1A2338" strokeDasharray="3 3" />
              <XAxis dataKey="strikeLabel" stroke="#7F8EA8" tick={{ fill: "#7F8EA8", fontSize: 11 }} />
              <YAxis stroke="#7F8EA8" tick={{ fill: "#7F8EA8", fontSize: 11 }} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Legend wrapperStyle={{ fontSize: "11px" }} />
              {nearestLabel && (
                <ReferenceLine
                  x={nearestLabel}
                  stroke="#F59E0B"
                  strokeDasharray="4 4"
                  label={{ value: `Spot ${spot.toFixed(1)}`, fill: "#F59E0B", fontSize: 10, position: "top" }}
                />
              )}
              <Area
                type="monotone"
                dataKey="mc_euro"
                name="MC European"
                stroke="#38BDF8"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#mcAreaGrad)"
              />
              <Line
                type="monotone"
                dataKey="mc_american"
                name="MC American (LSM)"
                stroke="#7C5CFF"
                strokeWidth={2}
                dot={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
