import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api';

@Component({
  selector: 'app-sessions',
  imports: [FormsModule],
  templateUrl: './sessions.html',
  styleUrl: '../students/students.css',
})
export class Sessions implements OnInit {
  tab: 'list' | 'promote' = 'list';
  sessions: any[] = [];
  enrollments: any[] = [];

  showForm = false;
  editId: number | null = null;
  form: any = this.emptyForm();
  errors: any = {};
  error = '';
  msg = '';

  fromSessionId = '';
  classFilter = '';
  selectedIds = new Set<number>();
  promoteForm: any = {
    to_session_id: '',
    to_class: '',
    to_section: 'A',
    action: 'Promoted',
    remarks: '',
  };

  constructor(private api: ApiService, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    this.loadSessions();
  }

  emptyForm() {
    return {
      name: '',
      start_date: '2026-04-01',
      end_date: '2027-03-31',
      is_current: false,
      status: 'Active',
    };
  }

  loadSessions() {
    this.api.get<any[]>('/sessions').subscribe((d) => {
      this.sessions = d;
      if (d.length && !this.fromSessionId) {
        const cur = d.find((s) => s.is_current) || d[0];
        this.fromSessionId = String(cur.id);
        this.promoteForm.to_session_id = String(d[0].id);
        this.loadEnrollments();
      }
      this.cdr.markForCheck();
    });
  }

  loadEnrollments() {
    if (!this.fromSessionId) return;
    this.selectedIds.clear();
    this.api
      .get<any[]>(`/sessions/${this.fromSessionId}/enrollments?class=${encodeURIComponent(this.classFilter.trim())}`)
      .subscribe((d) => {
        this.enrollments = d;
        this.cdr.markForCheck();
      });
  }

  syncStudents() {
    if (!this.fromSessionId) return;
    this.msg = '';
    this.api.post(`/sessions/${this.fromSessionId}/sync-students`, {}).subscribe((res) => {
      this.msg = res.message;
      this.loadEnrollments();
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

  openEdit(s: any) {
    this.editId = s.id;
    this.form = { ...this.emptyForm(), ...s, is_current: Boolean(s.is_current) };
    this.errors = {};
    this.error = '';
    this.showForm = true;
  }

  save() {
    this.error = '';
    const e: any = {};
    if (!String(this.form.name ?? '').trim()) e.name = 'Session नाम ज़रूरी है';
    if (!this.form.start_date) e.start_date = 'Start date ज़रूरी है';
    if (!this.form.end_date) e.end_date = 'End date ज़रूरी है';
    this.errors = e;
    if (Object.keys(e).length) return;

    const req = this.editId
      ? this.api.put(`/sessions/${this.editId}`, this.form)
      : this.api.post('/sessions', this.form);
    req.subscribe({
      next: () => {
        this.showForm = false;
        this.loadSessions();
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.error = err.error?.message || 'कुछ गड़बड़ हुई';
        this.cdr.markForCheck();
      },
    });
  }

  setCurrent(s: any) {
    this.api.post(`/sessions/${s.id}/set-current`, {}).subscribe(() => this.loadSessions());
  }

  remove(s: any) {
    if (confirm(`Session ${s.name} को हटाना है?`)) {
      this.api.delete(`/sessions/${s.id}`).subscribe({
        next: () => this.loadSessions(),
        error: (err) => alert(err.error?.message || 'हटाया नहीं जा सका'),
      });
    }
  }

  toggleSelect(studentId: number) {
    if (this.selectedIds.has(studentId)) this.selectedIds.delete(studentId);
    else this.selectedIds.add(studentId);
  }

  toggleAll(checked: boolean) {
    this.selectedIds.clear();
    if (checked) {
      this.enrollments.forEach((e) => this.selectedIds.add(e.student_id));
    }
  }

  runPromotion() {
    this.error = '';
    this.msg = '';
    if (!this.selectedIds.size || !this.promoteForm.to_session_id || !String(this.promoteForm.to_class).trim()) {
      this.error = 'कम से कम एक student, target session और target class चुनें';
      return;
    }
    this.api
      .post('/sessions/promote', {
        student_ids: Array.from(this.selectedIds),
        from_session_id: Number(this.fromSessionId),
        to_session_id: Number(this.promoteForm.to_session_id),
        to_class: this.promoteForm.to_class,
        to_section: this.promoteForm.to_section,
        action: this.promoteForm.action,
        remarks: this.promoteForm.remarks,
      })
      .subscribe({
        next: (res) => {
          this.msg = res.message;
          this.loadEnrollments();
          this.cdr.markForCheck();
        },
        error: (err) => {
          this.error = err.error?.message || 'Promotion में त्रुटि';
          this.cdr.markForCheck();
        },
      });
  }
}
