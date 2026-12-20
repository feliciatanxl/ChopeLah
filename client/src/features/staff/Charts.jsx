import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar, Cell, Legend } from 'recharts';
import { tokens } from '@/tokens/tokens';

const axis = { fontSize: 12, fill: tokens.ink3, fontFamily: 'DM Sans Variable, DM Sans, sans-serif' };

function ChartTooltip({ active, payload, label, suffix = '' }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl bg-navy-900 px-3 py-2 text-xs text-white shadow-lg">
      <p className="font-semibold">{label}</p>
      {payload.map((p) => (
        <p key={p.dataKey} className="mt-0.5 flex items-center gap-2">
          <span className="size-2 rounded-full" style={{ background: p.color || p.fill }} />
          {p.name}: <strong className="num">{p.value}{suffix}</strong>
        </p>
      ))}
    </div>
  );
}

/** Weekly requests vs collections. `desc` is announced to screen readers. */
export function TrendChart({ data, height = 260, desc }) {
  return (
    <figure aria-label={desc} className="m-0">
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 12, bottom: 0, left: -18 }}>
            <defs>
              <linearGradient id="g-req" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={tokens.cobalt} stopOpacity={0.28} />
                <stop offset="1" stopColor={tokens.cobalt} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke={tokens.line} vertical={false} />
            <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={false} interval="preserveStartEnd" />
            <YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} />
            <Tooltip content={<ChartTooltip />} cursor={{ stroke: tokens.line2 }} />
            <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
            <Area type="monotone" dataKey="requests" name="Requests" stroke={tokens.cobalt} strokeWidth={2.5} fill="url(#g-req)" activeDot={{ r: 5 }} />
            <Area type="monotone" dataKey="loans" name="Collected" stroke={tokens.navy} strokeWidth={2} strokeDasharray="5 4" fill="transparent" activeDot={{ r: 4 }} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="sr-only">{desc}</figcaption>
    </figure>
  );
}

export function BarsChart({ data, dataKey, nameKey = 'name', height = 260, suffix = '', layout = 'vertical', desc, highlight = 0 }) {
  const vertical = layout === 'vertical';
  return (
    <figure aria-label={desc} className="m-0">
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout={vertical ? 'vertical' : 'horizontal'} margin={{ top: 4, right: 16, bottom: 0, left: vertical ? 8 : -18 }} barCategoryGap={vertical ? 8 : '28%'}>
            <CartesianGrid stroke={tokens.line} horizontal={!vertical} vertical={vertical} />
            {vertical ? (
              <>
                <XAxis type="number" tick={axis} tickLine={false} axisLine={false} allowDecimals={false} unit={suffix} />
                <YAxis type="category" dataKey={nameKey} tick={axis} tickLine={false} axisLine={false} width={84} />
              </>
            ) : (
              <>
                <XAxis dataKey={nameKey} tick={axis} tickLine={false} axisLine={false} interval={0} />
                <YAxis tick={axis} tickLine={false} axisLine={false} unit={suffix} allowDecimals={false} />
              </>
            )}
            <Tooltip content={<ChartTooltip suffix={suffix} />} cursor={{ fill: tokens.mist }} />
            <Bar dataKey={dataKey} name={desc?.split(' ')[0] ?? dataKey} radius={vertical ? [0, 6, 6, 0] : [6, 6, 0, 0]} maxBarSize={vertical ? 18 : 34}>
              {data.map((_, i) => (
                <Cell key={i} fill={i < highlight ? tokens.cobalt : tokens.cobalt200} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="sr-only">
        {desc}: {data.map((d) => `${d[nameKey]} ${d[dataKey]}${suffix}`).join(', ')}
      </figcaption>
    </figure>
  );
}
