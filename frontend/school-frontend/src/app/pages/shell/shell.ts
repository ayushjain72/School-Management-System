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
    { label: 'Students', link: '/students' },
    { label: 'Teachers', link: '/teachers' },
    { label: 'Attendance', link: '/attendance' },
    { label: 'Fees', link: '/fees' },
  ];

  constructor(private auth: AuthService, private router: Router) {
    this.admin = this.auth.getAdmin();
  }

  logout() {
    this.auth.logout();
    this.router.navigate(['/login']);
  }
}
