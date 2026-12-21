import { Routes } from '@angular/router';
import { Login } from './pages/login/login';
import { Shell } from './pages/shell/shell';
import { authGuard } from './guards/auth-guard';

export const routes: Routes = [
  { path: 'login', component: Login },
  {
    path: '',
    component: Shell,
    canActivate: [authGuard],
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', loadComponent: () => import('./pages/dashboard/dashboard').then((m) => m.Dashboard) },
      { path: 'students', loadComponent: () => import('./pages/students/students').then((m) => m.Students) },
      { path: 'teachers', loadComponent: () => import('./pages/teachers/teachers').then((m) => m.Teachers) },
      { path: 'classes', loadComponent: () => import('./pages/classes/classes').then((m) => m.Classes) },
      { path: 'sessions', loadComponent: () => import('./pages/sessions/sessions').then((m) => m.Sessions) },
      { path: 'attendance', loadComponent: () => import('./pages/attendance/attendance').then((m) => m.Attendance) },
      { path: 'fees', loadComponent: () => import('./pages/fees/fees').then((m) => m.Fees) },
      { path: 'exams', loadComponent: () => import('./pages/exams/exams').then((m) => m.Exams) },
      { path: 'timetable', loadComponent: () => import('./pages/timetable/timetable').then((m) => m.Timetable) },
      { path: 'notices', loadComponent: () => import('./pages/notices/notices').then((m) => m.Notices) },
    ],
  },
];
