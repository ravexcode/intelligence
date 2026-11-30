import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { Router } from '@angular/router';
import { UsersService } from '../../services/users/users.service';
import { EmptyState, ErrorState, LoadingState } from '../../ui/state/state';

/** Entry point after sign-in: opens the first organization the user belongs to. */
@Component({
  selector: 'app-home',
  imports: [LoadingState, ErrorState, EmptyState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (me.error()) {
      <app-error-state [error]="$any(me.error())" (retry)="me.reload()" />
    } @else if (me.hasValue() && me.value().organizations.length === 0) {
      <app-empty-state
        title="Aún no perteneces a ninguna organización"
        hint="Pide a un owner que te agregue, o vuelve a iniciar sesión para crear tu organización personal."
      />
    } @else {
      <app-loading-state label="Abriendo tu organización…" [rows]="2" />
    }
  `,
})
export class Home {
  private readonly router = inject(Router);
  protected readonly me = inject(UsersService).me();

  constructor() {
    effect(() => {
      const first = this.me.hasValue() ? this.me.value().organizations[0] : undefined;
      if (first) void this.router.navigate(['/o', first.id], { replaceUrl: true });
    });
  }
}
