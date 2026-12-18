import { beforeEach, describe, expect, it } from '@jest/globals';
import { act } from 'preact/test-utils';
import { render } from 'preact';
import ProductPricingToggle from '../src/components/islands/product-pricing-toggle';

describe('ProductPricingToggle', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    document.body.innerHTML = '';
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  it('switches between monthly and yearly billing', () => {
    render(<ProductPricingToggle />, container);

    const buttons = [...container.querySelectorAll('button')];
    const monthly = buttons.find((button) => button.textContent?.includes('Monthly'));
    const yearly = buttons.find((button) => button.textContent?.includes('Yearly'));

    expect(monthly?.getAttribute('aria-pressed')).toBe('true');
    expect(yearly?.getAttribute('aria-pressed')).toBe('false');

    act(() => yearly?.click());

    expect(monthly?.getAttribute('aria-pressed')).toBe('false');
    expect(yearly?.getAttribute('aria-pressed')).toBe('true');
    expect(container.textContent).toContain('Yearly billing');
  });
});
