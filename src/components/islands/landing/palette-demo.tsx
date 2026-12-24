import { ArrowUpRight, Bot, CircleCheck, Globe, Split, Zap } from 'lucide-preact';

import { appI18n, type LangProps } from '../../../i18n/app';
import type { NodeType } from '../../../lib/api';
import { ADD_STEP_EVENT, PALETTE } from '../../../lib/landing-demo';
import { useHydrated } from './demo-ui';

const ICONS: Partial<Record<NodeType, typeof Zap>> = {
  trigger: Zap,
  agent: Bot,
  condition: Split,
  http: Globe,
  human_approval: CircleCheck,
  output: ArrowUpRight,
};

/** The node type list doubles as the palette of the example canvas next to it. */
export default function LandingPalette({ lang = 'en' }: Partial<LangProps>) {
  const { t } = appI18n(lang);
  const hydrated = useHydrated();
  return (
    <div class="ld-palette">
      <ul class="ld-nodes" aria-label={t('Node types')}>
        {PALETTE.map((type) => {
          const Icon = ICONS[type]!;
          return (
            <li key={type}>
              <button
                type="button"
                disabled={!hydrated}
                onClick={() => window.dispatchEvent(new CustomEvent(ADD_STEP_EVENT, { detail: type }))}
              >
                <Icon size={15} aria-hidden="true" />
                <span class="sr-only">{t('Add to the example canvas:')}</span>
                <code>{type}</code>
              </button>
            </li>
          );
        })}
      </ul>
      <p class="ld-note">{t('Choose a type to add it to the example canvas.')}</p>
    </div>
  );
}
