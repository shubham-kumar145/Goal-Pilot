import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { inr } from '@shared/format';

export const PALETTE = ['#2F5BFF', '#FFC83D', '#12B886', '#7C3AED', '#F76707', '#0EA5E9', '#E03131', '#5B6178'];
const axis = { fontSize: 11, fill: '#8A90A8' };
const money = (v: number) => (v >= 100000 ? `₹${(v / 100000).toFixed(1)}L` : v >= 1000 ? `₹${Math.round(v / 1000)}k` : `₹${v}`);
const tip = { contentStyle: { borderRadius: 10, border: '1px solid #E3E6F0', fontSize: 12 }, formatter: (v: number, n: string) => [/revenue|amount|spend|value/i.test(n) ? inr(v) : v.toLocaleString('en-IN'), n] };

export function RevenueArea({ data, x = 'key', y = 'revenue', height = 260, color = '#2F5BFF' }: { data: any[]; x?: string; y?: string; height?: number; color?: string }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ left: 0, right: 8, top: 8 }}>
        <defs><linearGradient id={`rev${color.slice(1)}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} stopOpacity={0.35} /><stop offset="1" stopColor={color} stopOpacity={0} /></linearGradient></defs>
        <CartesianGrid stroke="#8A90A8" strokeOpacity={0.15} vertical={false} />
        <XAxis dataKey={x} tick={axis} tickFormatter={(v) => String(v).slice(5)} minTickGap={20} />
        <YAxis tick={axis} tickFormatter={money} width={54} />
        <Tooltip {...tip} />
        <Area type="monotone" dataKey={y} stroke={color} strokeWidth={2} fill={`url(#rev${color.slice(1)})`} name="revenue" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function Bars({ data, x = 'key', ys = ['revenue'], height = 260, horizontal, moneyAxis = true, color }: { data: any[]; x?: string; ys?: string[]; height?: number; horizontal?: boolean; moneyAxis?: boolean; color?: string }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ left: horizontal ? 8 : 0, right: 12, top: 8 }}>
        <CartesianGrid stroke="#8A90A8" strokeOpacity={0.15} vertical={!!horizontal} horizontal={!horizontal} />
        {horizontal ? (
          <>
            <XAxis type="number" tick={axis} tickFormatter={moneyAxis ? money : undefined} />
            <YAxis type="category" dataKey={x} tick={axis} width={130} />
          </>
        ) : (
          <>
            <XAxis dataKey={x} tick={axis} interval={0} angle={data.length > 6 ? -25 : 0} textAnchor={data.length > 6 ? 'end' : 'middle'} height={data.length > 6 ? 60 : 30} />
            <YAxis tick={axis} tickFormatter={moneyAxis ? money : undefined} width={54} />
          </>
        )}
        <Tooltip {...tip} />
        {ys.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
        {ys.map((y, i) => <Bar key={y} dataKey={y} fill={i === 0 && color ? color : PALETTE[i]} radius={horizontal ? [0, 6, 6, 0] : [6, 6, 0, 0]} maxBarSize={42} />)}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function Lines({ data, x = 'key', ys, height = 240 }: { data: any[]; x?: string; ys: string[]; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ left: 0, right: 8, top: 8 }}>
        <CartesianGrid stroke="#8A90A8" strokeOpacity={0.15} vertical={false} />
        <XAxis dataKey={x} tick={axis} tickFormatter={(v) => String(v).slice(5)} />
        <YAxis tick={axis} width={40} />
        <Tooltip {...tip} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        {ys.map((y, i) => <Line key={y} type="monotone" dataKey={y} stroke={[PALETTE[2], PALETTE[6], PALETTE[1]][i] ?? PALETTE[i]} strokeWidth={2} dot={false} />)}
      </LineChart>
    </ResponsiveContainer>
  );
}

export function Donut({ data, height = 220 }: { data: { name: string; value: number }[]; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="85%" paddingAngle={2} stroke="none">
          {data.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
        </Pie>
        <Tooltip formatter={(v: number) => v.toLocaleString('en-IN')} contentStyle={{ borderRadius: 10, fontSize: 12 }} />
        <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
      </PieChart>
    </ResponsiveContainer>
  );
}
