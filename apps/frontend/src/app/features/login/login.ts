import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { Logo } from '../../ui/logo/logo';

@Component({
  selector: 'app-login',
  imports: [Logo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card login">
      <app-logo [size]="48" />
      <h1>Iniciar Sesión</h1>
      <p class="muted">Issues, workflows, repos y revisión antes de merge, en un solo lugar.</p>

      @if (error() === 'github') {
        <p class="form-error" role="alert">
          No se completó el inicio de sesión con GitHub. Inténtalo de nuevo.
        </p>
      }

      @if (auth.providers().github) {
        <button
          type="button"
          class="button primary block"
          (click)="auth.signInWithGithub(next() ?? '/')"
        >
          Continuar con GitHub
        </button>
      } @else {
        <p class="muted small">
          El inicio de sesión con GitHub aún no está configurado en este servidor (<code
            >GITHUB_CLIENT_ID</code
          >
          / <code>GITHUB_CLIENT_SECRET</code>).
        </p>
      }

      @if (auth.providers().devLogin) {
        <form class="dev" (submit)="devLogin($event)">
          <label for="dev-user">Acceso local de desarrollo (usuario ficticio)</label>
          <div class="row">
            <input
              id="dev-user"
              name="username"
              autocomplete="off"
              pattern="[a-z0-9-]{3,39}"
              [value]="username()"
              (input)="username.set($any($event.target).value)"
            />
            <button type="submit" class="button" [disabled]="busy()">
              {{ busy() ? 'Entrando…' : 'Entrar' }}
            </button>
          </div>
          @if (devError()) {
            <p class="form-error" role="alert">{{ devError() }}</p>
          }
        </form>
      }
    </section>
  `,
  styles: `
    .login {
      display: grid;
      gap: 1rem;
      max-inline-size: 26rem;
      margin: 4rem auto;
      padding: 2rem;
    }
    h1 {
      margin: 0;
    }
    .dev {
      display: grid;
      gap: 0.5rem;
      padding-block-start: 1rem;
      border-block-start: 1px solid var(--color-border);
    }
  `,
})
export class Login {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly next = input<string>();
  readonly error = input<string>();

  protected readonly username = signal('dev-user');
  protected readonly busy = signal(false);
  protected readonly devError = signal<string | null>(null);

  protected async devLogin(event: Event): Promise<void> {
    event.preventDefault();
    this.busy.set(true);
    this.devError.set(null);
    try {
      await this.auth.devLogin(this.username().trim());
      await this.router.navigateByUrl(safeNext(this.next()));
    } catch {
      this.devError.set('No se pudo iniciar sesión. Usa 3-39 caracteres: a-z, 0-9 y guiones.');
    } finally {
      this.busy.set(false);
    }
  }
}

/** Only internal paths: never redirect to another site. */
export function safeNext(next: string | undefined): string {
  return next && /^\/(?!\/)/.test(next) ? next : '/';
}
