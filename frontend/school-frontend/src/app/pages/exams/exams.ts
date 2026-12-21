import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api';

@Component({
  selector: 'app-exams',
  imports: [FormsModule],
  templateUrl: './exams.html',
  styleUrl: '../students/students.css',
})
export class Exams implements OnInit {
  tab: 'exams' | 'report' = 'exams';
  exams: any[] = [];
  students: any[] = [];
  search = '';
  classFilter = '';

  showForm = false;
  editId: number | null = null;
  form: any = this.emptyForm();
  errors: any = {};
  error = '';

  marksExam: any = null;
  marksRows: any[] = [];
  marksMsg = '';
  marksErr = '';

  selectedStudentId = '';
  reportData: { student: any; results: any[] } | null = null;

  constructor(private api: ApiService, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    this.loadExams();
    this.api.get<any[]>('/students').subscribe((s) => {
      this.students = s;
      if (s.length && !this.selectedStudentId) {
        this.selectedStudentId = String(s[0].id);
      }
      this.cdr.markForCheck();
    });
  }

  emptyForm() {
    return {
      name: '',
      exam_type: 'Term Exam',
      class: '',
      subject: '',
      exam_date: '',
      max_marks: 100,
      passing_marks: 33,
      academic_year: '2026-27',
      remarks: '',
    };
  }

  loadExams() {
    const qs = `class=${encodeURIComponent(this.classFilter.trim())}&search=${encodeURIComponent(this.search.trim())}`;
    this.api.get<any[]>(`/exams?${qs}`).subscribe((d) => {
      this.exams = d;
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

  openEdit(ex: any) {
    this.editId = ex.id;
    this.form = { ...this.emptyForm(), ...ex };
    this.errors = {};
    this.error = '';
    this.showForm = true;
  }

  validate(): boolean {
    const f = this.form;
    const e: any = {};
    if (!String(f.name ?? '').trim()) e.name = 'Exam नाम ज़रूरी है';
    if (!String(f.class ?? '').trim()) e.class = 'Class ज़रूरी है';
    if (!String(f.subject ?? '').trim()) e.subject = 'Subject ज़रूरी है';
    if (!(Number(f.max_marks) > 0)) e.max_marks = 'Max marks 0 से ज़्यादा हों';
    if (Number(f.passing_marks) < 0 || Number(f.passing_marks) > Number(f.max_marks)) {
      e.passing_marks = 'Passing marks सही नहीं हैं';
    }
    this.errors = e;
    return Object.keys(e).length === 0;
  }

  saveExam() {
    this.error = '';
    if (!this.validate()) return;
    const req = this.editId
      ? this.api.put(`/exams/${this.editId}`, this.form)
      : this.api.post('/exams', this.form);
    req.subscribe({
      next: () => {
        this.showForm = false;
        this.loadExams();
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.error = err.error?.message || 'कुछ गड़बड़ हुई';
        this.cdr.markForCheck();
      },
    });
  }

  removeExam(ex: any) {
    if (confirm(`${ex.name} (${ex.subject}) को हटाना है?`)) {
      this.api.delete(`/exams/${ex.id}`).subscribe(() => this.loadExams());
    }
  }

  openMarks(ex: any) {
    this.marksMsg = '';
    this.marksErr = '';
    this.api.get<{ exam: any; students: any[] }>(`/exams/${ex.id}/marks`).subscribe((res) => {
      this.marksExam = res.exam;
      this.marksRows = res.students.map((s) => ({ ...s, is_absent: Boolean(s.is_absent) }));
      this.cdr.markForCheck();
    });
  }

  saveMarks() {
    this.marksMsg = '';
    this.marksErr = '';
    if (!this.marksRows.length) return;
    const records = this.marksRows.map((r) => ({
      student_id: r.student_id,
      marks_obtained: r.is_absent ? null : r.marks_obtained,
      is_absent: r.is_absent,
      remarks: r.remarks,
    }));
    this.api.post(`/exams/${this.marksExam.id}/marks`, { records }).subscribe({
      next: () => {
        this.marksMsg = 'Marks सेव हो गए';
        this.loadExams();
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.marksErr = err.error?.message || 'कुछ गड़बड़ हुई';
        this.cdr.markForCheck();
      },
    });
  }

  grade(obtained: any, max: any, absent: any, passing: any): string {
    if (absent) return 'AB';
    if (obtained === null || obtained === '' || obtained === undefined) return '—';
    const pct = (Number(obtained) / Number(max || 100)) * 100;
    if (Number(obtained) < Number(passing || 33)) return 'F';
    if (pct >= 90) return 'A+';
    if (pct >= 80) return 'A';
    if (pct >= 70) return 'B+';
    if (pct >= 60) return 'B';
    if (pct >= 50) return 'C';
    return 'D';
  }

  loadReportCard() {
    if (!this.selectedStudentId) return;
    this.api.get<{ student: any; results: any[] }>(`/exams/report-card/${this.selectedStudentId}`).subscribe((d) => {
      this.reportData = d;
      this.cdr.markForCheck();
    });
  }

  reportSummary() {
    if (!this.reportData || !this.reportData.results.length) {
      return { totalObtained: 0, totalMax: 0, percent: '0%', status: '—' };
    }
    let totalObtained = 0;
    let totalMax = 0;
    let failed = false;
    for (const r of this.reportData.results) {
      totalMax += Number(r.max_marks || 0);
      if (r.is_absent || r.marks_obtained === null || Number(r.marks_obtained) < Number(r.passing_marks)) {
        failed = true;
      }
      if (!r.is_absent && r.marks_obtained !== null) {
        totalObtained += Number(r.marks_obtained);
      }
    }
    const pct = totalMax ? ((totalObtained / totalMax) * 100).toFixed(1) + '%' : '0%';
    return { totalObtained, totalMax, percent: pct, status: failed ? 'Fail' : 'Pass' };
  }

  print() {
    window.print();
  }
}
