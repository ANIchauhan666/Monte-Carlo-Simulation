import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

interface GBMChartProps {
  daysGrid: number[];
  samplePaths: number[][];
  S0: number;
  K: number;
  totalPaths: number;
}

const PATH_COLORS = [
  "#38BDF8",
  "#9B8CFF",
  "#22C55E",
  "#EF4444",
  "#5EC2F2",
  "#B5A8FF",
  "#66D9A6",
  "#F59E0B",
];

export function GBMChart({
  daysGrid,
  samplePaths,
  S0,
  K,
  totalPaths,
}: GBMChartProps) {
  const data = daysGrid.map((day, idx) => {
    const row: Record<string, number> = { day };
    samplePaths.forEach((path, pIdx) => {
      row[`p${pIdx}`] = path[idx] ?? S0;
    });
    return row;
  });

  return (
    <div className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-[#EEF2FF]">
          Simulated GBM Sample Paths ({samplePaths.length} of {totalPaths.toLocaleString()})
        </h3>
        <span className="text-xs text-[#7F8EA8]">
          Solid dashed: S₀={S0.toFixed(2)} • Strike K={K.toFixed(2)}
        </span>
      </div>
      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
            <CartesianGrid stroke="#1A2338" strokeDasharray="3 3" />
            <XAxis
              dataKey="day"
              stroke="#7F8EA8"
              tick={{ fontSize: 11 }}
              unit="d"
            />
            <YAxis
              stroke="#7F8EA8"
              tick={{ fontSize: 11 }}
              domain={["auto", "auto"]}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "#060911",
                borderColor: "#1A2338",
                color: "#EEF2FF",
                fontSize: "11px",
              }}
              formatter={(value: number) => value.toFixed(2)}
              labelFormatter={(label) => `Day ${label}`}
            />
            <ReferenceLine
              y={S0}
              stroke="#EEF2FF"
              strokeDasharray="4 4"
              strokeWidth={1.5}
            />
            <ReferenceLine
              y={K}
              stroke="#EF4444"
              strokeDasharray="2 4"
              strokeWidth={1.2}
            />
            {samplePaths.map((_, idx) => (
              <Line
                key={`p${idx}`}
                type="monotone"
                dataKey={`p${idx}`}
                stroke={PATH_COLORS[idx % PATH_COLORS.length]}
                strokeOpacity={0.7}
                strokeWidth={1.3}
                dot={false}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
