import { ChangeDetectionStrategy, Component, inject, input, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { LoadingState } from '../../ui/state/state';
import { safeNext } from '../login/login';

/** GitHub sign-in lands here with the refresh cookie set: trade it for an access token. */
@Component({
  selector: 'app-auth-callback',
  imports: [LoadingState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<app-loading-state label="Iniciando sesión…" [rows]="1" />`,
})
export class AuthCallback implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly next = input<string>();

  async ngOnInit(): Promise<void> {
    const ok = await this.auth.refresh();
    await this.router.navigateByUrl(ok ? safeNext(this.next()) : '/login?error=github', {
      replaceUrl: true,
    });
  }
}
