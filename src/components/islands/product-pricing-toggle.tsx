import { useState } from 'preact/hooks';
import { ArrowRight, Check } from 'lucide-preact';
import { appI18n, type LangProps } from '../../i18n/app';
import { pricing } from '../../data/site';

export default function ProductPricingToggle({ lang = 'en' }: Partial<LangProps>) {
  const { t, l } = appI18n(lang);
  const ctaHref = (plan: string) =>
    plan === 'Scale' ? 'mailto:contact@ravexcode.com?subject=Intelligence%20Scale%20plan' : l('/auth/signup');
  const [yearly, setYearly] = useState(false);

  return (
    <div class="ppt-root">
      <div class="ppt-toggle-row">
        <div class="ppt-toggle" role="group" aria-label={t('Billing period')}>
          <button
            type="button"
            class={yearly ? '' : 'on'}
            aria-pressed={!yearly}
            onClick={() => setYearly(false)}
          >
            {t('Monthly')}
          </button>
          <button
            type="button"
            class={yearly ? 'on' : ''}
            aria-pressed={yearly}
            onClick={() => setYearly(true)}
          >
            {t('Yearly')} <span class="ppt-save">−20%</span>
          </button>
        </div>
        <p class="ppt-note" aria-live="polite">
          {yearly ? t('Yearly billing · save 20%') : t('Switch to yearly and save 20%')}
        </p>
      </div>

      <div class="ppt-grid">
        {pricing.map((plan) => {
          const price = yearly ? plan.yearly : plan.price;
          const paid = price > 0;

          return (
            <article class={`ppt-card panel-1${plan.featured ? ' featured' : ''}`} key={plan.name}>
              {plan.featured && <span class="ppt-flag">{t('Most popular')}</span>}

              <header class="ppt-card-head">
                <h2>{plan.name}</h2>
                <p>{t(plan.blurb)}</p>
              </header>

              <div class="ppt-price">
                <span class="ppt-amount">${price}</span>
                <span class="ppt-per">{t('/ mo')}</span>
              </div>

              <p class="ppt-billed">
                {paid
                  ? yearly
                    ? t('Billed yearly · ${total}/yr', { total: price * 12 })
                    : t('Billed monthly')
                  : t('Free forever')}
              </p>

              <a
                href={ctaHref(plan.name)}
                class={`btn ${plan.featured ? 'btn-primary' : 'btn-ghost'} ppt-cta`}
              >
                {t(plan.cta)} <ArrowRight size={15} />
              </a>

              <ul class="ppt-features">
                {plan.features.map((feature) => (
                  <li key={feature}>
                    <Check size={15} /> {t(feature)}
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </div>
    </div>
  );
}
