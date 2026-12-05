import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ExerciseStyle, StrikeRow } from "../../types/pricing";

interface PricesByStrikeChartProps {
  rows: StrikeRow[];
  currency: string;
  exerciseStyle?: ExerciseStyle;
}

export function PricesByStrikeChart({
  rows,
  currency,
  exerciseStyle = "both",
}: PricesByStrikeChartProps) {
  const chartData = rows.map((r) => ({
    strike: r.strike,
    mc_euro: r.mc_euro,
    bs_euro: r.bs_euro,
    mc_american: r.mc_american,
    mkt_price: r.mkt_price,
    iv_pct: Number((r.iv * 100).toFixed(2)),
  }));

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <div className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#EEF2FF]">
            Option Prices by Strike ({currency})
          </h3>
          <span className="text-xs text-[#7F8EA8]">MC Euro vs BS vs LSM American</span>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
              <CartesianGrid stroke="#1A2338" strokeDasharray="3 3" />
              <XAxis dataKey="strike" stroke="#7F8EA8" tick={{ fontSize: 11 }} />
              <YAxis stroke="#7F8EA8" tick={{ fontSize: 11 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#060911",
                  borderColor: "#1A2338",
                  color: "#EEF2FF",
                  fontSize: "12px",
                }}
              />
              <Legend wrapperStyle={{ fontSize: "11px" }} />
              {exerciseStyle !== "american" && (
                <>
                  <Line type="monotone" dataKey="mc_euro" name="MC European" stroke="#38BDF8" strokeWidth={2} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="bs_euro" name="BS European" stroke="#22C55E" strokeWidth={2} strokeDasharray="4 4" dot={{ r: 2 }} />
                </>
              )}
              {exerciseStyle !== "european" && (
                <Line type="monotone" dataKey="mc_american" name="MC American" stroke="#9B8CFF" strokeWidth={2} dot={{ r: 3 }} />
              )}
              <Line type="monotone" dataKey="mkt_price" name="Market Quote" stroke="#EEF2FF" strokeWidth={0} dot={{ r: 4, fill: "#EF4444" }} connectNulls={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#EEF2FF]">
            Volatility Used by Strike (%)
          </h3>
          <span className="text-xs text-[#7F8EA8]">Market OTM IV Smile / Model Vol</span>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
              <CartesianGrid stroke="#1A2338" strokeDasharray="3 3" />
              <XAxis dataKey="strike" stroke="#7F8EA8" tick={{ fontSize: 11 }} />
              <YAxis stroke="#7F8EA8" tick={{ fontSize: 11 }} unit="%" />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#060911",
                  borderColor: "#1A2338",
                  color: "#EEF2FF",
                  fontSize: "12px",
                }}
              />
              <Legend wrapperStyle={{ fontSize: "11px" }} />
              <Line type="monotone" dataKey="iv_pct" name="Volatility (%)" stroke="#9B8CFF" strokeWidth={2} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
