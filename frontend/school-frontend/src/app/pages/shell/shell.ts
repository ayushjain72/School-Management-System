import { Component } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../services/auth';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './shell.html',
  styleUrl: './shell.css',
})
export class Shell {
  admin: any;
  menu = [
    { label: 'Dashboard', link: '/dashboard' },
    { label: 'Students & Admissions', link: '/students' },
    { label: 'Teachers & Staff', link: '/teachers' },
    { label: 'Classes & Subjects', link: '/classes' },
    { label: 'Academic Sessions', link: '/sessions' },
    { label: 'Attendance & Leaves', link: '/attendance' },
    { label: 'Fees & Accounting', link: '/fees' },
    { label: 'Exams & Results', link: '/exams' },
    { label: 'Timetable', link: '/timetable' },
    { label: 'Notices', link: '/notices' },
  ];

  constructor(private auth: AuthService, private router: Router) {
    this.admin = this.auth.getAdmin();
  }

  logout() {
    this.auth.logout();
    this.router.navigate(['/login']);
  }
}
