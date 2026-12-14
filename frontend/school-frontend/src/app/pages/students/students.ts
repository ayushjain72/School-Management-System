import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api';

@Component({
  selector: 'app-students',
  imports: [FormsModule],
  templateUrl: './students.html',
  styleUrl: './students.css',
})
export class Students implements OnInit {
  students: any[] = [];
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
    return { roll_no: '', name: '', class: '', section: '', gender: 'Male', dob: '', phone: '', guardian_name: '', address: '' };
  }

  load() {
    this.api.get<any[]>('/students?search=' + encodeURIComponent(this.search)).subscribe((data) => {
      this.students = data;
      this.cdr.markForCheck();
    });
  }

  openAdd() {
    this.editId = null;
    this.form = this.emptyForm();
    this.error = '';
    this.showForm = true;
  }

  openEdit(s: any) {
    this.editId = s.id;
    this.form = { ...s };
    this.error = '';
    this.showForm = true;
  }

  save() {
    this.error = '';
    const req = this.editId
      ? this.api.put(`/students/${this.editId}`, this.form)
      : this.api.post('/students', this.form);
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

  remove(s: any) {
    if (confirm(`${s.name} को हटाना है? उसकी attendance और fee का record भी हट जाएगा।`)) {
      this.api.delete(`/students/${s.id}`).subscribe(() => this.load());
    }
  }
}
