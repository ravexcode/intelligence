import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { Reveal } from '../../core/motion/reveal';

@Component({
  selector: 'app-login',
  imports: [Reveal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card narrow" appReveal>
      <h1>Inicia sesión</h1>
      @switch (auth.mode()) {
        @case ('supabase') {
          <p class="muted">Usa tu cuenta de GitHub para conectar tus repositorios.</p>
          <button
            type="button"
            class="button primary block"
            (click)="auth.signInWithOAuth('github')"
          >
            Continuar con GitHub
          </button>
        }
        @case ('dev') {
          <p class="muted">
            Modo local: genera un token con
            <code>pnpm --filter backend token:dev</code> y pégalo aquí.
          </p>
          <form (submit)="useDevToken($event)">
            <label for="token">Token de desarrollo</label>
            <textarea
              id="token"
              name="token"
              rows="4"
              required
              [value]="token()"
              (input)="token.set($any($event.target).value)"
              autocomplete="off"
              spellcheck="false"
            ></textarea>
            <button type="submit" class="button primary block" [disabled]="!token().trim()">
              Entrar
            </button>
          </form>
        }
        @default {
          <p class="notice" role="status">
            La autenticación no está configurada. Define <code>supabaseUrl</code> y
            <code>supabaseAnonKey</code> en <code>config.json</code>.
          </p>
        }
      }
    </section>
  `,
})
export class Login {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly token = signal('');

  protected useDevToken(event: Event): void {
    event.preventDefault();
    this.auth.useDevToken(this.token());
    const next = this.route.snapshot.queryParamMap.get('next');
    // Only same-app paths: never redirect to an absolute/external URL.
    void this.router.navigateByUrl(
      next?.startsWith('/') && !next.startsWith('//') ? next : '/projects',
    );
  }
}
