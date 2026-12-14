import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api';

@Component({
  selector: 'app-teachers',
  imports: [FormsModule],
  templateUrl: './teachers.html',
  styleUrl: '../students/students.css',
})
export class Teachers implements OnInit {
  teachers: any[] = [];
  search = '';
  showForm = false;
  editId: number | null = null;
  error = '';
  form: any = this.emptyForm();
  errors: any = {};

  constructor(private api: ApiService, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    this.load();
  }

  emptyForm() {
    return { name: '', subject: '', email: '', phone: '', qualification: '', joining_date: '' };
  }

  load() {
    this.api.get<any[]>('/teachers?search=' + encodeURIComponent(this.search)).subscribe((data) => {
      this.teachers = data;
      this.cdr.markForCheck();
    });
  }

  openAdd() {
    this.editId = null;
    this.form = this.emptyForm();
    this.error = '';
    this.errors = {};
    this.showForm = true;
  }

  openEdit(t: any) {
    this.editId = t.id;
    this.form = { ...t };
    this.error = '';
    this.errors = {};
    this.showForm = true;
  }

  validate(): boolean {
    const f = this.form;
    const e: any = {};
    const name = String(f.name ?? '').trim();
    if (!name) e.name = 'नाम ज़रूरी है';
    else if (name.length < 2) e.name = 'नाम कम से कम 2 अक्षर का हो';
    if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(f.email).trim())) e.email = 'Email सही नहीं है';
    if (f.phone && !/^\d{10}$/.test(String(f.phone).trim())) e.phone = 'Phone 10 अंकों का होना चाहिए';
    this.errors = e;
    return Object.keys(e).length === 0;
  }

  save() {
    this.error = '';
    if (!this.validate()) return;
    const req = this.editId
      ? this.api.put(`/teachers/${this.editId}`, this.form)
      : this.api.post('/teachers', this.form);
    req.subscribe({
      next: () => {
        this.showForm = false;
        this.load();
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.error = err.error?.message || 'कुछ गड़बड़ हुई';
        this.cdr.markForCheck();
      },
    });
  }

  remove(t: any) {
    if (confirm(`${t.name} को हटाना है?`)) {
      this.api.delete(`/teachers/${t.id}`).subscribe(() => this.load());
    }
  }
}
