import { Routes } from '@angular/router';
import { Login } from './pages/login/login';
import { Shell } from './pages/shell/shell';
import { Dashboard } from './pages/dashboard/dashboard';
import { Students } from './pages/students/students';
import { Teachers } from './pages/teachers/teachers';
import { Attendance } from './pages/attendance/attendance';
import { Fees } from './pages/fees/fees';
import { authGuard } from './guards/auth-guard';

export const routes: Routes = [
  { path: 'login', component: Login },
  {
    path: '',
    component: Shell,
    canActivate: [authGuard],
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', component: Dashboard },
      { path: 'students', component: Students },
      { path: 'teachers', component: Teachers },
      { path: 'attendance', component: Attendance },
      { path: 'fees', component: Fees },
    ],
  },
];
