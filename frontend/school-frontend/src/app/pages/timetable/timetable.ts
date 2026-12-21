import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api';

@Component({
  selector: 'app-timetable',
  imports: [FormsModule],
  templateUrl: './timetable.html',
  styleUrl: '../students/students.css',
})
export class Timetable implements OnInit {
  days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  slots: any[] = [];
  teachers: any[] = [];
  classFilter = '';
  sectionFilter = '';
  teacherFilter = '';

  showForm = false;
  editId: number | null = null;
  form: any = this.emptyForm();
  errors: any = {};
  error = '';

  constructor(private api: ApiService, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    this.load();
    this.api.get<any[]>('/teachers').subscribe((t) => {
      this.teachers = t;
      this.cdr.markForCheck();
    });
  }

  emptyForm() {
    return {
      class: this.classFilter || '',
      section: this.sectionFilter || 'A',
      day_of_week: 'Monday',
      period_no: 1,
      start_time: '09:00',
      end_time: '09:45',
      subject: '',
      teacher_id: '',
      room_no: '',
    };
  }

  load() {
    const qs = `class=${encodeURIComponent(this.classFilter.trim())}&section=${encodeURIComponent(this.sectionFilter.trim())}&teacher_id=${encodeURIComponent(this.teacherFilter)}`;
    this.api.get<any[]>(`/timetable?${qs}`).subscribe((d) => {
      this.slots = d;
      this.cdr.markForCheck();
    });
  }

  slotsForDay(day: string) {
    return this.slots.filter((s) => s.day_of_week === day);
  }

  openAdd() {
    this.editId = null;
    this.form = this.emptyForm();
    this.errors = {};
    this.error = '';
    this.showForm = true;
  }

  openEdit(s: any) {
    this.editId = s.id;
    this.form = { ...this.emptyForm(), ...s, teacher_id: s.teacher_id ?? '' };
    this.errors = {};
    this.error = '';
    this.showForm = true;
  }

  validate(): boolean {
    const e: any = {};
    if (!String(this.form.class ?? '').trim()) e.class = 'Class ज़रूरी है';
    if (!String(this.form.subject ?? '').trim()) e.subject = 'Subject ज़रूरी है';
    if (!(Number(this.form.period_no) >= 1 && Number(this.form.period_no) <= 12)) {
      e.period_no = 'Period 1 से 12 के बीच हो';
    }
    this.errors = e;
    return Object.keys(e).length === 0;
  }

  save() {
    this.error = '';
    if (!this.validate()) return;
    const req = this.editId
      ? this.api.put(`/timetable/${this.editId}`, this.form)
      : this.api.post('/timetable', this.form);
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
    if (confirm(`${s.day_of_week} Period ${s.period_no} (${s.subject}) हटाना है?`)) {
      this.api.delete(`/timetable/${s.id}`).subscribe(() => this.load());
    }
  }
}
