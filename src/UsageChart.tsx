import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export default function UsageChart({ seconds }: { seconds: number }) {
  const data = [{ session: "This session", minutes: Number((seconds / 60).toFixed(1)) }];
  return (
    <div className="h-64 w-full" role="img" aria-label={`Current ChargeBoost session usage: ${Math.floor(seconds / 60)} minutes`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, left: -18, bottom: 4 }}>
          <CartesianGrid stroke="#2E2E50" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="session" stroke="#888" tickLine={false} axisLine={false} fontSize={12} />
          <YAxis stroke="#888" tickLine={false} axisLine={false} fontSize={11} unit="m" />
          <Tooltip contentStyle={{ background: "#1E1E36", border: "1px solid #2E2E50", borderRadius: 12, color: "#E0E0FF" }} formatter={(value: number) => [`${value} min`, "Active use"]} />
          <Bar dataKey="minutes" fill="#4A90D9" radius={[8, 8, 0, 0]} maxBarSize={100} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
