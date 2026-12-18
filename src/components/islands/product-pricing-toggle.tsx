import { useState } from 'preact/hooks';
import { ArrowRight, Check } from 'lucide-preact';
import { pricing } from '../../data/site';

const ctaHref = (plan: string) =>
  plan === 'Scale' ? 'mailto:contact@ravexcode.com?subject=Intelligence%20Scale%20plan' : '/auth/signup';

export default function ProductPricingToggle() {
  const [yearly, setYearly] = useState(false);

  return (
    <div class="ppt-root">
      <div class="ppt-toggle-row">
        <div class="ppt-toggle" role="group" aria-label="Billing period">
          <button
            type="button"
            class={yearly ? '' : 'on'}
            aria-pressed={!yearly}
            onClick={() => setYearly(false)}
          >
            Monthly
          </button>
          <button
            type="button"
            class={yearly ? 'on' : ''}
            aria-pressed={yearly}
            onClick={() => setYearly(true)}
          >
            Yearly <span class="ppt-save">−20%</span>
          </button>
        </div>
        <p class="ppt-note" aria-live="polite">
          {yearly ? 'Yearly billing · two months free' : 'Switch to yearly and save 20%'}
        </p>
      </div>

      <div class="ppt-grid">
        {pricing.map((plan) => {
          const price = yearly ? plan.yearly : plan.price;
          const paid = price > 0;

          return (
            <article class={`ppt-card glass${plan.featured ? ' featured' : ''}`} key={plan.name}>
              {plan.featured && <span class="ppt-flag">Most popular</span>}

              <header class="ppt-card-head">
                <h2>{plan.name}</h2>
                <p>{plan.blurb}</p>
              </header>

              <div class="ppt-price">
                <span class="ppt-amount">${price}</span>
                <span class="ppt-per">/ mo</span>
              </div>

              <p class="ppt-billed">
                {paid
                  ? yearly
                    ? `Billed yearly · $${price * 12}/yr`
                    : 'Billed monthly'
                  : 'Free forever'}
              </p>

              <a
                href={ctaHref(plan.name)}
                class={`btn ${plan.featured ? 'btn-primary' : 'btn-ghost'} ppt-cta`}
              >
                {plan.cta} <ArrowRight size={15} />
              </a>

              <ul class="ppt-features">
                {plan.features.map((feature) => (
                  <li key={feature}>
                    <Check size={15} /> {feature}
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
