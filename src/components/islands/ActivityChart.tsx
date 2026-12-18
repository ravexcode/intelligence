import { useMemo, useState } from 'preact/hooks';
import { monthlyActivity } from '../../data/site';

type Metric = 'commits' | 'issues';

export default function ActivityChart() {
  const [metric, setMetric] = useState<Metric>('commits');
  const [range, setRange] = useState<6 | 12>(12);
  const [hover, setHover] = useState<number | null>(null);

  const data = useMemo(() => monthlyActivity.slice(-range), [range]);
  const values = data.map((d) => d[metric]);
  const max = Math.max(...values) * 1.18;
  const total = values.reduce((a, b) => a + b, 0);
  const prev = values.slice(0, Math.ceil(values.length / 2)).reduce((a, b) => a + b, 0);
  const now = values.slice(Math.ceil(values.length / 2)).reduce((a, b) => a + b, 0);
  const delta = prev ? Math.round(((now - prev) / prev) * 100) : 0;

  const W = 720;
  const H = 240;
  const pad = { top: 18, right: 12, bottom: 30, left: 34 };
  const iw = W - pad.left - pad.right;
  const ih = H - pad.top - pad.bottom;

  const points = values.map((v, i) => ({
    x: pad.left + (i / Math.max(values.length - 1, 1)) * iw,
    y: pad.top + ih - (v / max) * ih,
    v,
    label: data[i].month,
  }));

  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const area = `${line} L${pad.left + iw},${pad.top + ih} L${pad.left},${pad.top + ih} Z`;
  const active = hover !== null ? points[hover] : null;

  return (
    <div class="chart-card glass">
      <div class="chart-head">
        <div>
          <p class="chart-kicker">Workspace activity</p>
          <div class="chart-total">
            <strong>{total.toLocaleString()}</strong>
            <span class={`chart-delta ${delta >= 0 ? 'up' : 'down'}`}>{delta >= 0 ? '+' : ''}{delta}%</span>
          </div>
          <p class="chart-sub">{metric === 'commits' ? 'Commits' : 'Issues resolved'} over the last {range} months</p>
        </div>
        <div class="chart-controls">
          <div class="seg" role="group" aria-label="Metric">
            <button class={metric === 'commits' ? 'on' : ''} onClick={() => setMetric('commits')}>Commits</button>
            <button class={metric === 'issues' ? 'on' : ''} onClick={() => setMetric('issues')}>Issues</button>
          </div>
          <div class="seg" role="group" aria-label="Range">
            <button class={range === 6 ? 'on' : ''} onClick={() => setRange(6)}>6M</button>
            <button class={range === 12 ? 'on' : ''} onClick={() => setRange(12)}>12M</button>
          </div>
        </div>
      </div>

      <div class="chart-body">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${metric} per month`} onMouseLeave={() => setHover(null)}>
          <defs>
            <linearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#ff7a45" stop-opacity="0.32" />
              <stop offset="100%" stop-color="#ff7a45" stop-opacity="0" />
            </linearGradient>
            <linearGradient id="lineStroke" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stop-color="#9b8cff" />
              <stop offset="55%" stop-color="#ff7a45" />
              <stop offset="100%" stop-color="#ffd2bd" />
            </linearGradient>
          </defs>

          {[0, 0.25, 0.5, 0.75, 1].map((t) => (
            <g key={t}>
              <line
                x1={pad.left}
                x2={pad.left + iw}
                y1={pad.top + ih * t}
                y2={pad.top + ih * t}
                stroke="rgba(255,255,255,0.06)"
                stroke-dasharray="3 6"
              />
              <text x={pad.left - 9} y={pad.top + ih * t + 3} text-anchor="end" class="axis-label">
                {Math.round(max * (1 - t))}
              </text>
            </g>
          ))}

          <path d={area} fill="url(#areaFill)" />
          <path d={line} fill="none" stroke="url(#lineStroke)" stroke-width="2" stroke-linecap="round" />

          {points.map((p, i) => (
            <g key={p.label}>
              <rect
                x={p.x - iw / values.length / 2}
                y={pad.top}
                width={iw / values.length}
                height={ih}
                fill="transparent"
                onMouseEnter={() => setHover(i)}
              />
              {(hover === i || values.length <= 6) && <circle cx={p.x} cy={p.y} r="3.5" fill="#ff7a45" stroke="#0a0a0c" stroke-width="2" />}
              <text x={p.x} y={H - 10} text-anchor="middle" class="axis-label x">
                {p.label}
              </text>
            </g>
          ))}

          {active && (
            <g pointer-events="none">
              <line x1={active.x} x2={active.x} y1={pad.top} y2={pad.top + ih} stroke="rgba(255,255,255,0.18)" stroke-dasharray="2 4" />
              <circle cx={active.x} cy={active.y} r="5" fill="#ff7a45" opacity="0.35" />
              <circle cx={active.x} cy={active.y} r="2.6" fill="#fff" />
            </g>
          )}
        </svg>

        {active && (
          <div class="chart-tip" style={{ left: `${(active.x / W) * 100}%` }}>
            <span>{active.label} 2026</span>
            <strong>{active.v} {metric}</strong>
            <small>{metric === 'commits' ? `${data[hover!].issues} issues resolved` : `${data[hover!].commits} commits`}</small>
          </div>
        )}
      </div>
    </div>
  );
}
