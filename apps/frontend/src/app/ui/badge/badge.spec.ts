import { TestBed } from '@angular/core/testing';
import { Badge } from './badge';

describe('Badge', () => {
  it('translates values and marks "in review" as the strong accent', async () => {
    const fixture = TestBed.createComponent(Badge);
    fixture.componentRef.setInput('value', 'in_review');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent?.trim()).toBe('En revisión');
    expect(el.classList).toContain('strong');
  });

  it('labels the origin for assistive tech', async () => {
    const fixture = TestBed.createComponent(Badge);
    fixture.componentRef.setInput('value', 'mcp');
    fixture.componentRef.setInput('kind', 'origin');
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).getAttribute('title')).toBe('Origen: MCP');
  });
});
