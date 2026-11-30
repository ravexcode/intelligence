import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { Reveal } from '../../core/motion/reveal';
import { HealthService } from '../../services/health/health.service';

@Component({
  selector: 'app-home',
  imports: [RouterLink, Reveal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="hero" appReveal>
      <p class="eyebrow">Intelligence by Ravexcode</p>
      <h1>Issues, workflows y repos.<br /><span class="accent">Un solo lugar.</span></h1>
      <p class="lead">
        La AI ya escribe código rápido. Intelligence ordena lo demás: qué se construye, en qué orden
        y si está listo para salir, con revisión humana antes de cada merge.
      </p>
      <div class="actions">
        <a class="button primary" [routerLink]="auth.isAuthenticated() ? '/projects' : '/login'">
          {{ auth.isAuthenticated() ? 'Ir a mis proyectos' : 'Comenzar' }}
        </a>
        <button type="button" class="button ghost" (click)="ready.reload()">
          <span class="dot" [attr.data-state]="apiState()"></span>
          {{ apiLabel() }}
        </button>
      </div>
    </section>
  `,
})
export class Home {
  protected readonly auth = inject(AuthService);
  protected readonly ready = inject(HealthService).ready();

  protected readonly apiState = computed(() => {
    if (this.ready.isLoading()) return 'loading';
    return this.ready.hasValue() && this.ready.value().status === 'ok' ? 'up' : 'down';
  });
  protected readonly apiLabel = computed(
    () =>
      ({
        loading: 'Comprobando API…',
        up: 'API y base de datos en línea',
        down: 'API no disponible',
      })[this.apiState()],
  );
}
