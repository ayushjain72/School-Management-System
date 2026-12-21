import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api';

const TODAY = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

@Component({
  selector: 'app-notices',
  imports: [FormsModule],
  templateUrl: './notices.html',
  styleUrl: '../students/students.css',
})
export class Notices implements OnInit {
  notices: any[] = [];
  search = '';
  categoryFilter = '';
  audienceFilter = '';

  showForm = false;
  editId: number | null = null;
  form: any = this.emptyForm();
  errors: any = {};
  error = '';

  constructor(private api: ApiService, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    this.load();
  }

  emptyForm() {
    return {
      title: '',
      category: 'General',
      audience: 'All',
      priority: 'Normal',
      publish_date: TODAY,
      expiry_date: '',
      description: '',
    };
  }

  load() {
    const qs = `category=${encodeURIComponent(this.categoryFilter)}&audience=${encodeURIComponent(this.audienceFilter)}&search=${encodeURIComponent(this.search.trim())}`;
    this.api.get<any[]>(`/notices?${qs}`).subscribe((d) => {
      this.notices = d;
      this.cdr.markForCheck();
    });
  }

  openAdd() {
    this.editId = null;
    this.form = this.emptyForm();
    this.errors = {};
    this.error = '';
    this.showForm = true;
  }

  openEdit(n: any) {
    this.editId = n.id;
    this.form = { ...this.emptyForm(), ...n };
    this.errors = {};
    this.error = '';
    this.showForm = true;
  }

  validate(): boolean {
    const e: any = {};
    if (!String(this.form.title ?? '').trim()) e.title = 'शीर्षक ज़रूरी है';
    if (!String(this.form.description ?? '').trim()) e.description = 'विवरण ज़रूरी है';
    this.errors = e;
    return Object.keys(e).length === 0;
  }

  save() {
    this.error = '';
    if (!this.validate()) return;
    const req = this.editId
      ? this.api.put(`/notices/${this.editId}`, this.form)
      : this.api.post('/notices', this.form);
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

  remove(n: any) {
    if (confirm(`"${n.title}" को हटाना है?`)) {
      this.api.delete(`/notices/${n.id}`).subscribe(() => this.load());
    }
  }
}
