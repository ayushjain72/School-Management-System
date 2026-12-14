import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api';

const TODAY = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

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
  errors: any = {};
  today = TODAY;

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
    this.errors = {};
    this.showForm = true;
  }

  openEdit(s: any) {
    this.editId = s.id;
    this.form = { ...s };
    this.error = '';
    this.errors = {};
    this.showForm = true;
  }

  validate(): boolean {
    const f = this.form;
    const e: any = {};
    if (!String(f.roll_no ?? '').trim()) e.roll_no = 'Roll no ज़रूरी है';
    else if (String(f.roll_no).trim().length > 20) e.roll_no = '20 अक्षर से छोटा रखें';
    const name = String(f.name ?? '').trim();
    if (!name) e.name = 'नाम ज़रूरी है';
    else if (name.length < 2) e.name = 'नाम कम से कम 2 अक्षर का हो';
    if (!String(f.class ?? '').trim()) e.class = 'Class ज़रूरी है';
    if (f.phone && !/^\d{10}$/.test(String(f.phone).trim())) e.phone = 'Phone 10 अंकों का होना चाहिए';
    if (f.dob && f.dob > TODAY) e.dob = 'जन्म तिथि भविष्य की नहीं हो सकती';
    this.errors = e;
    return Object.keys(e).length === 0;
  }

  save() {
    this.error = '';
    if (!this.validate()) return;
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
