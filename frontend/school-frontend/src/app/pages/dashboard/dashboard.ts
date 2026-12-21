import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../services/api';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class Dashboard implements OnInit {
  data: any = null;
  cards: { title: string; value: string | number; sub?: string; color: string }[] = [];
  hoveredTip = '';

  constructor(private api: ApiService, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    this.api.get<any>('/dashboard').subscribe((d) => {
      this.data = d;
      this.cards = [
        { title: 'Total Students', value: d.students ?? 0, color: '#4f46e5' },
        { title: 'Total Teachers', value: d.teachers ?? 0, color: '#059669' },
        { title: 'Total Employees', value: d.totalEmployees ?? 0, color: '#0d9488' },
        { title: 'Classes / Sections', value: `${d.classesCount ?? 0} / ${d.sectionsCount ?? 0}`, color: '#0284c7' },
        { title: 'Present / Absent Today', value: `${d.presentToday ?? 0} / ${d.absentToday ?? 0}`, color: '#d97706' },
        { title: 'Teachers Present Today', value: d.teachersPresentToday ?? 0, color: '#65a30d' },
        { title: 'Total Fees Collected', value: this.money(d.feesCollected), color: '#16a34a' },
        { title: 'Pending Fees', value: this.money(d.feesPending), color: '#dc2626' },
        { title: 'Monthly Revenue', value: this.money(d.monthlyRevenue), color: '#0ea5e9' },
        { title: 'Monthly Expenses', value: this.money(d.monthlyExpenses), color: '#e11d48' },
        { title: 'Upcoming Exams', value: d.examsCount ?? 0, color: '#7c3aed' },
        { title: 'Notices & Events', value: d.noticesCount ?? 0, color: '#db2777' },
      ];
      this.cdr.markForCheck();
    });
  }

  money(n: any) {
    return '₹' + Number(n || 0).toLocaleString('en-IN');
  }

  maxVal(arr: any[], keys: string[]): number {
    let m = 1;
    for (const item of arr || []) {
      for (const k of keys) {
        if (Number(item[k] || 0) > m) m = Number(item[k]);
      }
    }
    return m;
  }

  barPct(val: any, max: number): number {
    return max ? Math.max(4, Math.round((Number(val || 0) / max) * 100)) : 0;
  }

  attendancePoints(): string {
    const arr = this.data?.charts?.attendanceTrend || [];
    if (!arr.length) return '';
    if (arr.length === 1) return `150,${90 - (Number(arr[0].pct || 0) * 0.8)}`;
    return arr
      .map((p: any, i: number) => {
        const x = 20 + (i * 260) / (arr.length - 1);
        const y = 95 - Number(p.pct || 0) * 0.8;
        return `${x},${y}`;
      })
      .join(' ');
  }
}
