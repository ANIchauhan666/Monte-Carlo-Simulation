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
import type { StrikeGreekPoint, SweepPoint } from "../../types/risk";

interface GreeksChartProps {
  strikeProfile: StrikeGreekPoint[];
}

const GREEK_PANELS: Array<{
  title: string;
  mcKey: keyof StrikeGreekPoint;
  bsKey: keyof StrikeGreekPoint;
}> = [
  { title: "Delta (Δ) vs. Strike", mcKey: "mc_delta", bsKey: "bs_delta" },
  { title: "Gamma (Γ) vs. Strike", mcKey: "mc_gamma", bsKey: "bs_gamma" },
  { title: "Vega (ν / +1% vol) vs. Strike", mcKey: "mc_vega", bsKey: "bs_vega" },
  { title: "Theta (Θ / calendar day) vs. Strike", mcKey: "mc_theta", bsKey: "bs_theta" },
];

export function GreeksChart({ strikeProfile }: GreeksChartProps) {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      {GREEK_PANELS.map((panel) => (
        <div
          key={panel.title}
          className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-4"
        >
          <h3 className="mb-2 text-sm font-semibold text-[#EEF2FF]">{panel.title}</h3>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={strikeProfile}
                margin={{ top: 8, right: 16, left: 0, bottom: 8 }}
              >
                <CartesianGrid stroke="#1A2338" strokeDasharray="3 3" />
                <XAxis dataKey="strike" stroke="#7F8EA8" tick={{ fontSize: 10 }} />
                <YAxis stroke="#7F8EA8" tick={{ fontSize: 10 }} domain={["auto", "auto"]} />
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
                  dataKey={panel.mcKey}
                  name="Monte Carlo"
                  stroke="#38BDF8"
                  strokeWidth={2}
                  dot={{ r: 2.5 }}
                />
                <Line
                  type="monotone"
                  dataKey={panel.bsKey}
                  name="Black-Scholes"
                  stroke="#22C55E"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={{ r: 2 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      ))}
    </div>
  );
}

interface SensitivitySweepChartsProps {
  spotSweep: SweepPoint[];
  volSweep: SweepPoint[];
  maturitySweep: SweepPoint[];
  rateSweep: SweepPoint[];
  dividendSweep: SweepPoint[];
}

export function SensitivitySweepCharts({
  spotSweep,
  volSweep,
  maturitySweep,
  rateSweep,
  dividendSweep,
}: SensitivitySweepChartsProps) {
  const panels: Array<{
    title: string;
    data: SweepPoint[];
    formatX: (v: number) => string;
  }> = [
    { title: "Option Price vs. Underlying Spot (S₀)", data: spotSweep, formatX: (v) => v.toFixed(1) },
    { title: "Option Price vs. Volatility (σ)", data: volSweep, formatX: (v) => `${(v * 100).toFixed(0)}%` },
    { title: "Option Price vs. Maturity (T yrs)", data: maturitySweep, formatX: (v) => v.toFixed(2) },
    { title: "Option Price vs. Risk-Free Rate (r)", data: rateSweep, formatX: (v) => `${(v * 100).toFixed(1)}%` },
    { title: "Option Price vs. Dividend Yield (q)", data: dividendSweep, formatX: (v) => `${(v * 100).toFixed(1)}%` },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {panels.map((p) => (
        <div
          key={p.title}
          className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-4"
        >
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#EEF2FF]">
            {p.title}
          </h3>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={p.data} margin={{ top: 6, right: 12, left: 0, bottom: 6 }}>
                <CartesianGrid stroke="#1A2338" strokeDasharray="3 3" />
                <XAxis
                  dataKey="x"
                  stroke="#7F8EA8"
                  tick={{ fontSize: 10 }}
                  tickFormatter={p.formatX}
                />
                <YAxis stroke="#7F8EA8" tick={{ fontSize: 10 }} domain={["auto", "auto"]} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#060911",
                    borderColor: "#1A2338",
                    color: "#EEF2FF",
                    fontSize: "11px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "10px" }} />
                <Line
                  type="monotone"
                  dataKey="mc_price"
                  name="MC"
                  stroke="#38BDF8"
                  strokeWidth={2}
                  dot={{ r: 2 }}
                />
                <Line
                  type="monotone"
                  dataKey="bs_price"
                  name="BS"
                  stroke="#9B8CFF"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      ))}
    </div>
  );
}
