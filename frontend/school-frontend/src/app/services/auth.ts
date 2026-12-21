import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { tap } from 'rxjs/operators';
import { ApiService } from './api';

@Injectable({ providedIn: 'root' })
export class AuthService {
  constructor(private http: HttpClient, private apiSvc: ApiService) {}

  login(email: string, password: string) {
    return this.http.post<any>(`${this.apiSvc.base}/auth/login`, { email, password }).pipe(
      tap((res) => {
        localStorage.setItem('token', res.token);
        localStorage.setItem('admin', JSON.stringify(res.admin));
      })
    );
  }

  logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('admin');
  }

  isLoggedIn(): boolean {
    return !!localStorage.getItem('token');
  }

  getAdmin() {
    const a = localStorage.getItem('admin');
    return a ? JSON.parse(a) : null;
  }
}
