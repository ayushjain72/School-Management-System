import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth';

@Component({
  selector: 'app-login',
  imports: [FormsModule],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login {
  email = '';
  password = '';
  error = '';
  errors: any = {};
  loading = false;

  constructor(private auth: AuthService, private router: Router) {}

  validate(): boolean {
    const e: any = {};
    if (!this.email.trim()) e.email = 'Email ज़रूरी है';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email.trim())) e.email = 'Email सही नहीं है';
    if (!this.password) e.password = 'Password ज़रूरी है';
    this.errors = e;
    return Object.keys(e).length === 0;
  }

  onLogin() {
    this.error = '';
    if (!this.validate()) return;
    this.loading = true;
    this.auth.login(this.email.trim(), this.password).subscribe({
      next: () => this.router.navigate(['/dashboard']),
      error: (err) => {
        this.error = err.error?.message || 'Server से connect नहीं हो पाया';
        this.loading = false;
      },
    });
  }
}
