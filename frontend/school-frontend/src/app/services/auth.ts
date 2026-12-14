import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { tap } from 'rxjs/operators';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private api = 'http://localhost:5000/api/auth';

  constructor(private http: HttpClient) {}

  login(email: string, password: string) {
    return this.http.post<any>(`${this.api}/login`, { email, password }).pipe(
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