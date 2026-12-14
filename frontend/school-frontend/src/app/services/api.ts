import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private base = 'https://school-management-backend-e59g.onrender.com/api';

  constructor(private http: HttpClient) {}

  private opts() {
    return {
      headers: new HttpHeaders({ Authorization: `Bearer ${localStorage.getItem('token')}` }),
    };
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
  delete<T = any>(path: string) {
    return this.http.delete<T>(this.base + path, this.opts());
  }
}
