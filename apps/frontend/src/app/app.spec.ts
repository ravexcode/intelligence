import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';

describe('App shell', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  it('shows the wordmark and the theme toggle, and no sign-out without a session', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.brand')?.textContent).toContain('Intelligence');
    expect(el.querySelector('button[aria-label*="tema"]')).not.toBeNull();
    expect(el.textContent).not.toContain('Salir');
  });

  it('drops the header and skip link on the coming-soon landing', async () => {
    vi.spyOn(TestBed.inject(Location), 'path').mockReturnValue('/coming-soon');
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('header')).toBeNull();
    expect(el.querySelector('.skip-link')).toBeNull();
  });
});
