import { dimText, type Layout, type PlacedRoom } from '@ghartrack/core';

const FILL: Record<string, string> = {
  living: '#f4f4f5', dining: '#f4f4f5', kitchen: '#eef2f7', pooja: '#fdf3e3', bath: '#e8f1fd', bedroom: '#eef0fb', lounge: '#f4f4f5',
  study: '#eef6f0', store: '#f1f1f2', utility: '#f1f1f2', stairs: '#e4e4e7', lobby: '#fafafa', balcony: '#f7f4ef', garden: '#e3f0e1', parking: '#ececee',
};

export function FloorPlan({ layout, floor, highlight, onSelect }: { layout: Layout; floor: number; highlight: string[]; onSelect: (r: PlacedRoom) => void }) {
  const { plot, footprint: fp } = layout;
  const pad = 6;
  const W = plot.w + pad * 2, H = plot.d + pad * 2 + 6;
  const Y = (y: number) => pad + plot.d - y;
  const rooms = (floor === 0 ? layout.outdoor : []).concat(layout.floors[floor]?.rooms || []);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full" role="img" aria-label={`Floor plan, ${floor === 0 ? 'ground' : 'floor ' + floor}`}>
      <rect x={pad} y={pad} width={plot.w} height={plot.d} fill="#fafafa" stroke="#a1a1aa" strokeWidth={0.3} strokeDasharray="1 0.6" />
      <rect x={pad + fp.x} y={Y(fp.y + fp.d)} width={fp.w} height={fp.d} fill="#fff" stroke="#3a3a3a" strokeWidth={0.6} />
      {rooms.map((r) => {
        const hl = highlight.includes(r.id);
        const fs = Math.max(0.9, Math.min(1.6, Math.min(r.w, r.d) / 5.5));
        return (
          <g key={r.id} onClick={() => onSelect(r)} className="cursor-pointer">
            <rect x={pad + r.x} y={Y(r.y + r.d)} width={r.w} height={r.d} fill={FILL[r.type] || '#eee'} stroke={hl ? '#2563eb' : '#3f3f46'} strokeWidth={hl ? 0.8 : 0.35} />
            <text x={pad + r.x + r.w / 2} y={Y(r.y + r.d / 2) - fs * 0.15} fontSize={fs} textAnchor="middle" fontWeight={600} fill="#18181b">{r.name}</text>
            {r.type !== 'garden' && <text x={pad + r.x + r.w / 2} y={Y(r.y + r.d / 2) + fs * 1.05} fontSize={fs * 0.8} textAnchor="middle" fill="#71717a">{dimText(r)}</text>}
          </g>
        );
      })}
      <text x={pad + plot.w / 2} y={H - 1.5} fontSize={1.6} textAnchor="middle" fill="#71717a" letterSpacing={0.4}>▲ ROAD / FRONT · plot {plot.w}′ × {plot.d}′</text>
    </svg>
  );
}
