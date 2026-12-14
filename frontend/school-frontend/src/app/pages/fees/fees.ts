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
  errors: any = {};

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
    this.errors = {};
  }

  openAdd() {
    this.api.get<any[]>('/students').subscribe((s) => {
      this.students = s;
      this.form = { student_id: s[0]?.id ?? '', title: '', amount: '', due_date: '' };
      this.error = s.length ? '' : 'पहले कोई student जोड़ें';
      this.errors = {};
      this.modal = 'add';
      this.cdr.markForCheck();
    });
  }

  validateAdd(): boolean {
    const f = this.form;
    const e: any = {};
    if (!f.student_id) e.student_id = 'Student चुनें';
    const title = String(f.title ?? '').trim();
    if (!title) e.title = 'Fee का नाम ज़रूरी है';
    else if (title.length > 100) e.title = '100 अक्षर से छोटा रखें';
    const amt = Number(f.amount);
    if (f.amount === '' || f.amount === null || isNaN(amt) || amt <= 0) e.amount = 'सही रकम लिखें (0 से ज़्यादा)';
    else if (amt > 10000000) e.amount = 'रकम बहुत बड़ी है';
    this.errors = e;
    return Object.keys(e).length === 0;
  }

  validatePay(): boolean {
    const e: any = {};
    const amt = Number(this.form.amount);
    if (this.form.amount === '' || this.form.amount === null || isNaN(amt) || amt <= 0) e.amount = 'सही रकम लिखें (0 से ज़्यादा)';
    else if (amt > this.balance(this.current)) e.amount = `रकम बाकी राशि (${this.money(this.balance(this.current))}) से ज़्यादा नहीं हो सकती`;
    this.errors = e;
    return Object.keys(e).length === 0;
  }

  saveAdd() {
    if (!this.validateAdd()) return;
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
    this.errors = {};
    this.modal = 'pay';
  }

  savePay() {
    if (!this.validatePay()) return;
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
