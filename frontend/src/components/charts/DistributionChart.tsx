import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { HistogramBin, PayoffBin } from "../../types/simulation";

interface DistributionChartProps {
  terminalHistogram: HistogramBin[];
  payoffHistogram: PayoffBin[];
  theoreticalForward: number;
  optionType: "call" | "put";
}

export function DistributionChart({
  terminalHistogram,
  payoffHistogram,
  theoreticalForward,
  optionType,
}: DistributionChartProps) {
  const nearestBin = terminalHistogram.reduce((best, curr) =>
    Math.abs(curr.bin_mid - theoreticalForward) < Math.abs(best.bin_mid - theoreticalForward)
      ? curr
      : best
  );

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <div className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#EEF2FF]">
            Terminal Price Density vs. Lognormal Theory
          </h3>
          <span className="text-xs text-[#7F8EA8]">
            E[S_T] = {theoreticalForward.toFixed(2)}
          </span>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={terminalHistogram}
              margin={{ top: 8, right: 16, left: 0, bottom: 8 }}
            >
              <CartesianGrid stroke="#1A2338" strokeDasharray="3 3" />
              <XAxis
                dataKey="bin_mid"
                stroke="#7F8EA8"
                tick={{ fontSize: 10 }}
                tickFormatter={(v: number) => v.toFixed(0)}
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
              <ReferenceLine
                x={nearestBin?.bin_mid}
                stroke="#22C55E"
                strokeDasharray="4 4"
              />
              <Bar
                dataKey="density"
                name="Simulated Density"
                fill="#38BDF8"
                fillOpacity={0.65}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="theoretical_density"
                name="Lognormal Theory"
                stroke="#EF4444"
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#EEF2FF]">
            Discounted {optionType.toUpperCase()} Payoff Distribution
          </h3>
          <span className="text-xs text-[#7F8EA8]">% of total paths per payoff bin</span>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={payoffHistogram}
              margin={{ top: 8, right: 16, left: 0, bottom: 8 }}
            >
              <CartesianGrid stroke="#1A2338" strokeDasharray="3 3" />
              <XAxis
                dataKey="bin_mid"
                stroke="#7F8EA8"
                tick={{ fontSize: 10 }}
                tickFormatter={(v: number) => v.toFixed(1)}
              />
              <YAxis stroke="#7F8EA8" tick={{ fontSize: 10 }} unit="%" />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#060911",
                  borderColor: "#1A2338",
                  color: "#EEF2FF",
                  fontSize: "11px",
                }}
                formatter={(v: number) => `${v.toFixed(2)}%`}
              />
              <Bar
                dataKey="share_pct"
                name="Path Share (%)"
                fill="#9B8CFF"
                fillOpacity={0.8}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
