import { TestBed } from '@angular/core/testing';
import { ThemeService } from '../../core/theme/theme.service';
import { ComingSoon, emailError } from './coming-soon';
import { detectLang } from './coming-soon.i18n';

describe('emailError', () => {
  it('accepts a plausible address', () => {
    expect(emailError(' ana@ejemplo.com ')).toBeNull();
  });

  it.each(['', '   ', 'ana', 'ana@ejemplo', 'ana @ejemplo.com'])('rejects "%s"', (value) => {
    expect(emailError(value)).not.toBeNull();
  });
});

describe('detectLang', () => {
  it('prefers the remembered choice', () => {
    expect(detectLang('en', ['es-ES'])).toBe('en');
  });

  it('takes the first supported browser language, else English', () => {
    expect(detectLang(null, ['es-NI', 'en'])).toBe('es');
    expect(detectLang(null, ['fr', 'es'])).toBe('es');
    expect(detectLang('xx', ['de-DE'])).toBe('en');
  });
});

describe('ComingSoon', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['es-ES']);
  });
  afterEach(() => vi.restoreAllMocks());

  async function render() {
    const fixture = TestBed.createComponent(ComingSoon);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const input = el.querySelector('input')!;
    const submit = async (value: string) => {
      input.value = value;
      input.dispatchEvent(new Event('input'));
      el.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
      await fixture.whenStable();
    };
    const click = async (selector: string) => {
      el.querySelector<HTMLButtonElement>(selector)!.click();
      await fixture.whenStable();
    };
    const text = (selector: string) => el.querySelector(selector)?.textContent?.trim();
    return { fixture, el, input, submit, click, text };
  }

  it('labels the email field', async () => {
    const { input, text } = await render();
    expect(text(`label[for="${input.id}"]`)).toBe('Tu correo');
  });

  it('has a single heading and the button inside the field pill', async () => {
    const { el } = await render();
    expect(el.querySelectorAll('h1, h2, h3, h4, h5, h6')).toHaveLength(1);
    expect(el.querySelector('.pill input')).not.toBeNull();
    expect(el.querySelector('.pill button[type="submit"]')).not.toBeNull();
  });

  it('flags an invalid address and links the message to the field', async () => {
    const { input, submit, text } = await render();
    await submit('ana');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe('waitlist-error');
    expect(text('[role="alert"]')).toContain('correo válido');
    expect(text('[role="status"]')).toBe('');
  });

  it('says sign-ups are not open and that nothing was saved', async () => {
    const { input, submit, text } = await render();
    await submit('ana@ejemplo.com');
    expect(input.getAttribute('aria-invalid')).toBe('false');
    expect(text('[role="status"]')).toContain('aún no están abiertas');
    expect(text('[role="status"]')).toContain('No hemos guardado tu correo');
  });

  it('switches copy, messages, title and <html lang>, and remembers it', async () => {
    const { fixture, input, submit, click, text } = await render();
    await submit('ana');
    await click('button[lang="en"]');
    expect(text('h1')).toBe('Coming Soon');
    expect(text('.submit')).toBe('Join the Waitlist');
    expect(input.placeholder).toBe('name@example.com');
    expect(text('[role="alert"]')).toBe('Enter a valid email, like name@example.com.');
    expect(document.documentElement.lang).toBe('en');
    expect(document.title).toBe('Coming Soon · Intelligence');
    fixture.destroy();
    expect(document.documentElement.lang).not.toBe('en');
    expect((await render()).text('h1')).toBe('Coming Soon');
  });

  it('toggles the theme through the app theme service', async () => {
    const { el, click } = await render();
    const theme = TestBed.inject(ThemeService);
    const toggle = vi.spyOn(theme, 'toggle');
    expect(el.querySelector('button.theme')?.getAttribute('aria-label')).toContain('tema');
    await click('button.theme');
    expect(toggle).toHaveBeenCalledOnce();
  });
});
