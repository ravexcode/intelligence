import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';

export const routes: Routes = [
  {
    path: '',
    title: 'Intelligence',
    loadComponent: () => import('./features/home/home').then((m) => m.Home),
  },
  {
    path: 'login',
    title: 'Iniciar sesión · Intelligence',
    loadComponent: () => import('./features/login/login').then((m) => m.Login),
  },
  {
    path: 'projects',
    title: 'Proyectos · Intelligence',
    canActivate: [authGuard],
    loadComponent: () => import('./features/projects/projects').then((m) => m.Projects),
  },
  { path: '**', redirectTo: '' },
];
