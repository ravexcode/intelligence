import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EmptyState } from '../../ui/state/state';

@Component({
  selector: 'app-not-found',
  imports: [EmptyState, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-empty-state title="Página No Encontrada" hint="El enlace no existe o ya no tienes acceso.">
      <a routerLink="/" class="button">Ir al inicio</a>
    </app-empty-state>
  `,
})
export class NotFound {}
