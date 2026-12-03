import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { AuthService } from './core/auth/auth.service';
import { ThemeService } from './core/theme/theme.service';
import { OrganizationsService } from './services/organizations/organizations.service';
import { Logo } from './ui/logo/logo';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, Logo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
  styleUrl: './app.css',
  host: { '[class.bare]': 'bare()' },
})
export class App {
  protected readonly auth = inject(AuthService);
  protected readonly theme = inject(ThemeService);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  protected readonly organizations = inject(OrganizationsService).list(this.auth.isAuthenticated);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );
  /** Organization in the URL (/o/:orgId/...), for the switcher. */
  protected readonly currentOrgId = computed(() => /^\/o\/([^/?#]+)/.exec(this.url())?.[1] ?? '');

  /**
   * Standalone landing pages render without header or page container. Before the first
   * navigation ends the router still says '/', so the browser path is read instead.
   */
  protected readonly bare = computed(() => {
    const url = this.router.navigated ? this.url() : this.location.path();
    return /^\/coming-soon\/?([?#;]|$)/.test(url);
  });

  protected switchOrg(orgId: string): void {
    if (orgId) void this.router.navigate(['/o', orgId]);
  }

  protected async signOut(): Promise<void> {
    await this.auth.signOut();
    await this.router.navigateByUrl('/login');
  }
}
