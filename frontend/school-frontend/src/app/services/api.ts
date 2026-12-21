import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';

@Injectable({ providedIn: 'root' })
export class ApiService {
  readonly origin =
    typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname)
      ? 'http://localhost:5000'
      : 'https://school-management-backend-e59g.onrender.com';

  readonly base = `${this.origin}/api`;

  constructor(private http: HttpClient) {}

  private opts() {
    return {
      headers: new HttpHeaders({ Authorization: `Bearer ${localStorage.getItem('token')}` }),
    };
  }

  fileUrl(path: string | null | undefined): string {
    if (!path) return '';
    return path.startsWith('http') ? path : `${this.origin}${path}`;
  }

  get<T = any>(path: string) {
    return this.http.get<T>(this.base + path, this.opts());
  }
  post<T = any>(path: string, body: any) {
    return this.http.post<T>(this.base + path, body, this.opts());
  }
  put<T = any>(path: string, body: any) {
    return this.http.put<T>(this.base + path, body, this.opts());
  }
  patch<T = any>(path: string, body: any) {
    return this.http.patch<T>(this.base + path, body, this.opts());
  }
  delete<T = any>(path: string) {
    return this.http.delete<T>(this.base + path, this.opts());
  }
}
