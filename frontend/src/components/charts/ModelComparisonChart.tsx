import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  ModelMetricRow,
  StrikeComparisonPoint,
} from "../../types/compare";

interface ModelComparisonChartProps {
  models: ModelMetricRow[];
  strikeComparison: StrikeComparisonPoint[];
}

export function ModelComparisonChart({
  models,
  strikeComparison,
}: ModelComparisonChartProps) {
  const runtimeData = models.map((m) => ({
    model: m.model.split(" (")[0],
    execution_time_ms: m.execution_time_ms,
  }));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#EEF2FF]">
              Model Price Comparison Across Strikes
            </h3>
            <span className="text-xs text-[#7F8EA8]">European & American</span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={strikeComparison}
                margin={{ top: 8, right: 16, left: 0, bottom: 8 }}
              >
                <CartesianGrid stroke="#1A2338" strokeDasharray="3 3" />
                <XAxis dataKey="strike" stroke="#7F8EA8" tick={{ fontSize: 10 }} />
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
                <Line type="monotone" dataKey="mc_euro" name="MC Euro" stroke="#38BDF8" strokeWidth={2} dot={{ r: 2.5 }} />
                <Line type="monotone" dataKey="bs_euro" name="BS Euro" stroke="#22C55E" strokeWidth={2} strokeDasharray="4 4" dot={false} />
                <Line type="monotone" dataKey="mc_american" name="LSM Amer" stroke="#9B8CFF" strokeWidth={2} dot={{ r: 2.5 }} />
                <Line type="monotone" dataKey="crr_american" name="CRR Amer" stroke="#EF4444" strokeWidth={2} strokeDasharray="3 3" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#EEF2FF]">
              Absolute Pricing Error vs. Benchmark
            </h3>
            <span className="text-xs text-[#7F8EA8]">|MC Euro − BS| & |LSM − CRR|</span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={strikeComparison}
                margin={{ top: 8, right: 16, left: 0, bottom: 8 }}
              >
                <CartesianGrid stroke="#1A2338" strokeDasharray="3 3" />
                <XAxis dataKey="strike" stroke="#7F8EA8" tick={{ fontSize: 10 }} />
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
                <Bar dataKey="euro_abs_error" name="|MC Euro − BS|" fill="#38BDF8" />
                <Bar dataKey="amer_abs_error" name="|LSM − CRR|" fill="#9B8CFF" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#EEF2FF]">
            Execution Time by Model (ms)
          </h3>
          <span className="text-xs text-[#7F8EA8]">Single contract wall-clock benchmark</span>
        </div>
        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={runtimeData}
              margin={{ top: 8, right: 16, left: 0, bottom: 8 }}
            >
              <CartesianGrid stroke="#1A2338" strokeDasharray="3 3" />
              <XAxis dataKey="model" stroke="#7F8EA8" tick={{ fontSize: 11 }} />
              <YAxis stroke="#7F8EA8" tick={{ fontSize: 11 }} unit=" ms" />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#060911",
                  borderColor: "#1A2338",
                  color: "#EEF2FF",
                  fontSize: "11px",
                }}
              />
              <Bar dataKey="execution_time_ms" name="Execution Time (ms)" fill="#22C55E" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
