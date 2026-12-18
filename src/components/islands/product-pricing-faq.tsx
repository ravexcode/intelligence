import { useState } from 'preact/hooks';
import { ChevronDown } from 'lucide-preact';

export interface FaqItem {
  q: string;
  a: string;
}

interface Props {
  items: FaqItem[];
}

export default function ProductPricingFaq({ items }: Props) {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <div class="pfaq-list">
      {items.map((item, index) => {
        const isOpen = open === index;

        return (
          <div class={`pfaq-item${isOpen ? ' open' : ''}`} key={item.q}>
            <h3>
              <button
                type="button"
                class="pfaq-q"
                id={`pfaq-btn-${index}`}
                aria-expanded={isOpen}
                aria-controls={`pfaq-panel-${index}`}
                onClick={() => setOpen(isOpen ? null : index)}
              >
                <span>{item.q}</span>
                <ChevronDown size={17} class="pfaq-chev" />
              </button>
            </h3>
            <div
              class="pfaq-a"
              id={`pfaq-panel-${index}`}
              role="region"
              aria-labelledby={`pfaq-btn-${index}`}
              hidden={!isOpen}
            >
              <p>{item.a}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
