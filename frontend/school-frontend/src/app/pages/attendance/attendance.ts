import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api';

const TODAY = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

@Component({
  selector: 'app-attendance',
  imports: [FormsModule],
  templateUrl: './attendance.html',
  styleUrls: ['../students/students.css', './attendance.css'],
})
export class Attendance implements OnInit {
  tab: 'mark' | 'report' | 'staff' | 'staffReport' | 'leaves' = 'mark';
  date = TODAY;
  month = TODAY.slice(0, 7);
  cls = '';
  sec = '';
  staffCat = '';

  rows: any[] = [];
  report: any[] = [];
  staffRows: any[] = [];
  staffReport: any[] = [];
  leaves: any[] = [];
  studentsList: any[] = [];
  teachersList: any[] = [];

  leaveForm: any = { person_type: 'Student', person_id: '', from_date: TODAY, to_date: TODAY, reason: '' };
  message = '';
  error = '';
  statuses = ['Present', 'Absent', 'Late', 'Half Day', 'Leave'];

  constructor(private api: ApiService, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    this.load();
  }

  setTab(t: 'mark' | 'report' | 'staff' | 'staffReport' | 'leaves') {
    this.tab = t;
    this.message = '';
    this.error = '';
    this.load();
  }

  load() {
    this.message = '';
    this.error = '';
    if (this.tab === 'mark') {
      this.api
        .get<any[]>(`/attendance?date=${this.date}&class=${encodeURIComponent(this.cls.trim())}&section=${encodeURIComponent(this.sec.trim())}`)
        .subscribe((d) => {
          this.rows = d.map((r) => ({ ...r, status: r.status || 'Present' }));
          this.cdr.markForCheck();
        });
    } else if (this.tab === 'report') {
      this.api
        .get<any[]>(`/attendance/report?month=${this.month}&class=${encodeURIComponent(this.cls.trim())}&section=${encodeURIComponent(this.sec.trim())}`)
        .subscribe((d) => {
          this.report = d;
          this.cdr.markForCheck();
        });
    } else if (this.tab === 'staff') {
      this.api
        .get<any[]>(`/attendance/staff?date=${this.date}&category=${encodeURIComponent(this.staffCat)}`)
        .subscribe((d) => {
          this.staffRows = d.map((r) => ({
            ...r,
            status: r.status || 'Present',
            check_in: r.check_in || '08:30',
            check_out: r.check_out || '14:30',
            late_minutes: r.late_minutes || 0,
            early_leave_minutes: r.early_leave_minutes || 0,
          }));
          this.cdr.markForCheck();
        });
    } else if (this.tab === 'staffReport') {
      this.api.get<any[]>(`/attendance/staff/report?month=${this.month}`).subscribe((d) => {
        this.staffReport = d;
        this.cdr.markForCheck();
      });
    } else if (this.tab === 'leaves') {
      this.api.get<any[]>('/attendance/leaves').subscribe((d) => {
        this.leaves = d;
        this.cdr.markForCheck();
      });
      if (!this.studentsList.length) {
        this.api.get<any[]>('/students').subscribe((s) => {
          this.studentsList = s;
          if (!this.leaveForm.person_id && s.length) this.leaveForm.person_id = s[0].id;
          this.cdr.markForCheck();
        });
      }
      if (!this.teachersList.length) {
        this.api.get<any[]>('/teachers').subscribe((t) => {
          this.teachersList = t;
          this.cdr.markForCheck();
        });
      }
    }
  }

  allPresent() {
    this.rows.forEach((r) => (r.status = 'Present'));
  }

  allStaffPresent() {
    this.staffRows.forEach((r) => (r.status = 'Present'));
  }

  save() {
    this.error = '';
    const records = this.rows.map((r) => ({ student_id: r.id, status: r.status, remarks: r.remarks }));
    this.api.post('/attendance', { date: this.date, records }).subscribe({
      next: () => {
        this.message = 'Student Attendance सेव हो गई';
        this.cdr.markForCheck();
      },
      error: (e) => {
        this.error = e.error?.message || 'कुछ गड़बड़ हुई';
        this.cdr.markForCheck();
      },
    });
  }

  saveStaff() {
    this.error = '';
    const records = this.staffRows.map((r) => ({
      teacher_id: r.id,
      status: r.status,
      check_in: r.check_in,
      check_out: r.check_out,
      late_minutes: r.late_minutes,
      early_leave_minutes: r.early_leave_minutes,
      remarks: r.remarks,
    }));
    this.api.post('/attendance/staff', { date: this.date, records }).subscribe({
      next: () => {
        this.message = 'Staff Attendance सेव हो गई';
        this.cdr.markForCheck();
      },
      error: (e) => {
        this.error = e.error?.message || 'कुछ गड़बड़ हुई';
        this.cdr.markForCheck();
      },
    });
  }

  submitLeave() {
    this.error = '';
    this.api.post('/attendance/leaves', this.leaveForm).subscribe({
      next: () => {
        this.message = 'Leave request दर्ज हो गई';
        this.leaveForm.reason = '';
        this.load();
      },
      error: (e) => (this.error = e.error?.message || 'Leave दर्ज नहीं हुई'),
    });
  }

  updateLeave(id: number, status: 'Approved' | 'Rejected') {
    this.api.patch(`/attendance/leaves/${id}`, { status }).subscribe(() => this.load());
  }

  exportCsv(type: 'student' | 'staff') {
    const data = type === 'student' ? this.report : this.staffReport;
    if (!data.length) return;
    const headers =
      type === 'student'
        ? ['Roll No', 'Name', 'Class', 'Section', 'Present', 'Absent', 'Late', 'Half Day', 'Leave', 'Total', 'Percentage']
        : ['Emp ID', 'Name', 'Category', 'Department', 'Present', 'Absent', 'Late', 'Half Day', 'Leave', 'Late Mins', 'Total'];
    const lines = [headers.join(',')];
    for (const r of data) {
      const row =
        type === 'student'
          ? [r.roll_no, `"${r.name}"`, r.class, r.section || '', r.present, r.absent, r.late, r.half_day, r.on_leave, r.total, (r.percentage ?? 0) + '%']
          : [r.employee_id || '', `"${r.name}"`, r.category || '', r.department || '', r.present, r.absent, r.late, r.half_day, r.on_leave, r.total_late_minutes, r.total];
      lines.push(row.join(','));
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${type}-attendance-${this.month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
}
