import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth.guard';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Intelligence',
    canActivate: [authGuard],
    loadComponent: () => import('./features/home/home').then((m) => m.Home),
  },
  {
    path: 'login',
    title: 'Iniciar Sesión · Intelligence',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/login/login').then((m) => m.Login),
  },
  {
    path: 'auth/callback',
    title: 'Iniciando sesión · Intelligence',
    loadComponent: () =>
      import('./features/auth-callback/auth-callback').then((m) => m.AuthCallback),
  },
  {
    path: 'o/:orgId',
    canActivate: [authGuard],
    children: [
      {
        path: '',
        title: 'Proyectos · Intelligence',
        loadComponent: () =>
          import('./features/organization/organization-page').then((m) => m.OrganizationPage),
      },
      {
        path: 'p/:projectId',
        title: 'Proyecto · Intelligence',
        loadComponent: () => import('./features/project/project-page').then((m) => m.ProjectPage),
      },
      {
        path: 'issues/:issueId',
        title: 'Issue · Intelligence',
        loadComponent: () => import('./features/issue/issue-page').then((m) => m.IssuePage),
      },
    ],
  },
  {
    path: 'coming-soon',
    // No static title: the page sets it in the visitor's language.
    loadComponent: () => import('./features/coming-soon/coming-soon').then((m) => m.ComingSoon),
  },
  {
    path: '**',
    title: 'No encontrado · Intelligence',
    loadComponent: () => import('./features/not-found/not-found').then((m) => m.NotFound),
  },
];
