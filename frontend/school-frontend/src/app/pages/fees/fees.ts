import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api';

@Component({
  selector: 'app-fees',
  imports: [FormsModule],
  templateUrl: './fees.html',
  styleUrls: ['../students/students.css', './fees.css'],
})
export class Fees implements OnInit {
  rows: any[] = [];
  students: any[] = [];
  status = '';
  search = '';
  modal: '' | 'add' | 'pay' | 'receipt' = '';
  form: any = {};
  current: any = null;
  error = '';

  constructor(private api: ApiService, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    this.load();
  }

  money(n: any) {
    return '₹' + Number(n || 0).toLocaleString('en-IN');
  }
  balance(r: any) {
    return Number(r.amount) - Number(r.paid_amount);
  }
  receiptNo(id: number) {
    return 'RCPT-' + String(id).padStart(5, '0');
  }

  load() {
    this.api.get<any[]>(`/fees?status=${this.status}&search=${encodeURIComponent(this.search)}`).subscribe((d) => {
      this.rows = d;
      this.cdr.markForCheck();
    });
  }

  close() {
    this.modal = '';
    this.error = '';
  }

  openAdd() {
    this.api.get<any[]>('/students').subscribe((s) => {
      this.students = s;
      this.form = { student_id: s[0]?.id ?? '', title: '', amount: '', due_date: '' };
      this.error = s.length ? '' : 'पहले कोई student जोड़ें';
      this.modal = 'add';
      this.cdr.markForCheck();
    });
  }

  saveAdd() {
    this.api.post('/fees', this.form).subscribe({
      next: () => {
        this.close();
        this.load();
        this.cdr.markForCheck();
      },
      error: (e) => {
        this.error = e.error?.message || 'कुछ गड़बड़ हुई';
        this.cdr.markForCheck();
      },
    });
  }

  openPay(r: any) {
    this.current = r;
    this.form = { amount: this.balance(r) };
    this.error = '';
    this.modal = 'pay';
  }

  savePay() {
    this.api.post(`/fees/${this.current.id}/pay`, this.form).subscribe({
      next: () => {
        this.close();
        this.load();
        this.cdr.markForCheck();
      },
      error: (e) => {
        this.error = e.error?.message || 'कुछ गड़बड़ हुई';
        this.cdr.markForCheck();
      },
    });
  }

  openReceipt(r: any) {
    this.api.get(`/fees/${r.id}`).subscribe((d) => {
      this.current = d;
      this.modal = 'receipt';
      this.cdr.markForCheck();
    });
  }

  remove(r: any) {
    if (confirm('यह fee record हटाना है?')) {
      this.api.delete(`/fees/${r.id}`).subscribe(() => this.load());
    }
  }

  print() {
    window.print();
  }
}
