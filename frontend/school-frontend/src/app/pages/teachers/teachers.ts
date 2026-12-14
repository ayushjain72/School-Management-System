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
    this.showForm = true;
  }

  openEdit(t: any) {
    this.editId = t.id;
    this.form = { ...t };
    this.error = '';
    this.showForm = true;
  }

  save() {
    this.error = '';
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
