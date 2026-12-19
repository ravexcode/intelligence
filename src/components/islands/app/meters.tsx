import type { Usage } from '../../../lib/api';

/** Share of model calls per model, most used first. The percentage is in the text, so the bar is decorative. */
export function ModelMeters({ models, limit }: { models: Usage['models']; limit?: number }) {
  const calls = Math.max(1, models.reduce((sum, item) => sum + item.calls, 0));
  return (
    <ul class="ap-meters">
      {[...models]
        .sort((a, b) => b.calls - a.calls)
        .slice(0, limit)
        .map((item) => {
          const share = Math.round((item.calls / calls) * 100);
          return (
            <li key={`${item.provider}/${item.model}`}>
              <span>
                {item.model} {share}%
              </span>
              <span class="ap-meter" aria-hidden="true">
                <i style={{ width: `${share}%` }} />
              </span>
            </li>
          );
        })}
    </ul>
  );
}
