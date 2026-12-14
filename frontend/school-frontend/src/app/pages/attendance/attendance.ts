import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api';

@Component({
  selector: 'app-attendance',
  imports: [FormsModule],
  templateUrl: './attendance.html',
  styleUrls: ['../students/students.css', './attendance.css'],
})
export class Attendance implements OnInit {
  tab: 'mark' | 'report' = 'mark';
  date = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  month = this.date.slice(0, 7);
  cls = '';
  rows: any[] = [];
  report: any[] = [];
  message = '';

  constructor(private api: ApiService, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    this.load();
  }

  setTab(t: 'mark' | 'report') {
    this.tab = t;
    this.message = '';
    this.load();
  }

  load() {
    if (this.tab === 'mark') {
      this.api.get<any[]>(`/attendance?date=${this.date}&class=${encodeURIComponent(this.cls.trim())}`).subscribe((d) => {
        this.rows = d.map((r) => ({ ...r, status: r.status || 'Present' }));
        this.cdr.markForCheck();
      });
    } else {
      this.api.get<any[]>(`/attendance/report?month=${this.month}&class=${encodeURIComponent(this.cls.trim())}`).subscribe((d) => {
        this.report = d;
        this.cdr.markForCheck();
      });
    }
  }

  allPresent() {
    this.rows.forEach((r) => (r.status = 'Present'));
  }

  save() {
    const records = this.rows.map((r) => ({ student_id: r.id, status: r.status }));
    this.api.post('/attendance', { date: this.date, records }).subscribe({
      next: () => {
        this.message = 'Attendance सेव हो गई ✅';
        this.cdr.markForCheck();
      },
      error: (e) => {
        this.message = e.error?.message || 'कुछ गड़बड़ हुई';
        this.cdr.markForCheck();
      },
    });
  }

  percent(r: any) {
    return Number(r.total) ? Math.round((Number(r.present) / Number(r.total)) * 100) + '%' : '—';
  }
}
