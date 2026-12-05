import {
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
import type { ConvergencePoint } from "../../types/simulation";

interface ConvergenceChartProps {
  points: ConvergencePoint[];
  bsPrice: number;
  optionType: "call" | "put";
}

export function ConvergenceChart({
  points,
  bsPrice,
  optionType,
}: ConvergenceChartProps) {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <div className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#EEF2FF]">
            MC {optionType.toUpperCase()} Convergence & 95% Confidence Band
          </h3>
          <span className="text-xs text-[#22C55E]">BS = {bsPrice.toFixed(4)}</span>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={points} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
              <CartesianGrid stroke="#1A2338" strokeDasharray="3 3" />
              <XAxis
                dataKey="pairs"
                stroke="#7F8EA8"
                tick={{ fontSize: 10 }}
                tickFormatter={(v: number) => v.toLocaleString()}
              />
              <YAxis
                stroke="#7F8EA8"
                tick={{ fontSize: 10 }}
                domain={["auto", "auto"]}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#060911",
                  borderColor: "#1A2338",
                  color: "#EEF2FF",
                  fontSize: "11px",
                }}
              />
              <Legend wrapperStyle={{ fontSize: "11px" }} />
              <ReferenceLine
                y={bsPrice}
                stroke="#22C55E"
                strokeDasharray="4 4"
                strokeWidth={1.5}
              />
              <Line
                type="monotone"
                dataKey="ci_upper"
                name="95% CI Upper"
                stroke="#9B8CFF"
                strokeDasharray="3 3"
                strokeWidth={1.2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="mc_price"
                name="MC Price"
                stroke="#38BDF8"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
              <Line
                type="monotone"
                dataKey="ci_lower"
                name="95% CI Lower"
                stroke="#9B8CFF"
                strokeDasharray="3 3"
                strokeWidth={1.2}
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#EEF2FF]">
            Standard Error Decay vs. Antithetic Pairs
          </h3>
          <span className="text-xs text-[#7F8EA8]">Expected scaling: O(1/√N)</span>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={points} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
              <CartesianGrid stroke="#1A2338" strokeDasharray="3 3" />
              <XAxis
                dataKey="pairs"
                stroke="#7F8EA8"
                tick={{ fontSize: 10 }}
                tickFormatter={(v: number) => v.toLocaleString()}
              />
              <YAxis stroke="#7F8EA8" tick={{ fontSize: 10 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#060911",
                  borderColor: "#1A2338",
                  color: "#EEF2FF",
                  fontSize: "11px",
                }}
              />
              <Legend wrapperStyle={{ fontSize: "11px" }} />
              <Line
                type="monotone"
                dataKey="se"
                name="Standard Error"
                stroke="#EF4444"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
              <Line
                type="monotone"
                dataKey="abs_error"
                name="Abs Error vs BS"
                stroke="#22C55E"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
