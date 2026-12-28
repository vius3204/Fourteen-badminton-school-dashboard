import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type TrendPoint = {
  month: string;
  pemasukan: number;
  pengeluaran: number;
};

const money = (amount: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);

export default function CashTrendChart({ data }: { data: TrendPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="incomeFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e7ae21" stopOpacity={0.28} />
            <stop offset="100%" stopColor="#e7ae21" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
        <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={56}
          tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
          tickFormatter={value => value >= 1_000_000 ? `${(value / 1_000_000).toFixed(0)}jt` : `${Math.round(value / 1_000)}rb`}
        />
        <Tooltip
          formatter={value => money(Number(value))}
          contentStyle={{ borderRadius: 14, borderColor: "var(--border)", background: "var(--card)", color: "var(--foreground)" }}
        />
        <Area type="monotone" dataKey="pemasukan" name="Pemasukan" stroke="#258fc4" fill="url(#incomeFill)" strokeWidth={2.5} />
        <Area type="monotone" dataKey="pengeluaran" name="Pengeluaran" stroke="#d6a023" fill="transparent" strokeWidth={2} />
      </AreaChart>
    </ResponsiveContainer>
  );
}
