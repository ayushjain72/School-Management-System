import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api';

const TODAY = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

@Component({
  selector: 'app-fees',
  imports: [FormsModule],
  templateUrl: './fees.html',
  styleUrls: ['../students/students.css', './fees.css'],
})
export class Fees implements OnInit {
  tab: 'collection' | 'structures' | 'expenses' = 'collection';
  rows: any[] = [];
  students: any[] = [];
  structures: any[] = [];
  expenses: any[] = [];

  status = '';
  categoryFilter = '';
  search = '';
  expCatFilter = '';
  expMonthFilter = '';

  modal: '' | 'add' | 'pay' | 'receipt' = '';
  formMode: 'short' | 'broad' = 'short';
  form: any = {};
  current: any = null;
  error = '';
  msg = '';
  errors: any = {};

  feeHeads = [
    'Admission Fee',
    'Tuition Fee',
    'Annual Charges',
    'Examination Fee',
    'Transport Fee',
    'Computer Fee',
    'Library Fee',
    'Sports Fee',
    'Other Charges',
  ];

  structForm: any = { class_name: '', fee_head: 'Tuition Fee', title: '', frequency: 'Monthly', amount: '', due_day: 10, is_optional: false };
  genForm: any = { class_name: '', structure_id: '', term: '', academic_year: '2026-27', due_date: TODAY };
  expForm: any = { category: 'Salary & Staff', title: '', amount: '', expense_date: TODAY, payment_mode: 'Bank Transfer', vendor: '', voucher_no: '', remarks: '' };

  constructor(private api: ApiService, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    this.load();
  }

  setTab(t: 'collection' | 'structures' | 'expenses') {
    this.tab = t;
    this.error = '';
    this.msg = '';
    if (t === 'collection') this.load();
    else if (t === 'structures') this.loadStructures();
    else this.loadExpenses();
  }

  money(n: any) {
    return '₹' + Number(n || 0).toLocaleString('en-IN');
  }
  netTotal(r: any) {
    return Number(r.amount || 0) - Number(r.discount || 0) + Number(r.late_fine || 0);
  }
  balance(r: any) {
    return this.netTotal(r) - Number(r.paid_amount || 0);
  }
  receiptNo(r: any) {
    return r.receipt_no || 'RCPT-' + String(r.id).padStart(5, '0');
  }

  load() {
    const qs = `status=${encodeURIComponent(this.status)}&category=${encodeURIComponent(this.categoryFilter)}&search=${encodeURIComponent(this.search)}`;
    this.api.get<any[]>(`/fees?${qs}`).subscribe((d) => {
      this.rows = d;
      this.cdr.markForCheck();
    });
  }

  loadStructures() {
    this.api.get<any[]>('/fee-structures').subscribe((d) => {
      this.structures = d;
      if (d.length && !this.genForm.structure_id) this.genForm.structure_id = d[0].id;
      this.cdr.markForCheck();
    });
  }

  loadExpenses() {
    const qs = `category=${encodeURIComponent(this.expCatFilter)}&month=${encodeURIComponent(this.expMonthFilter)}`;
    this.api.get<any[]>(`/expenses?${qs}`).subscribe((d) => {
      this.expenses = d;
      this.cdr.markForCheck();
    });
  }

  totalExpenses() {
    return this.expenses.reduce((acc, e) => acc + Number(e.amount || 0), 0);
  }

  close() {
    this.modal = '';
    this.error = '';
    this.errors = {};
  }

  openAdd(mode: 'short' | 'broad' = 'short') {
    this.api.get<any[]>('/students').subscribe((s) => {
      this.students = s;
      this.formMode = mode;
      this.form = {
        student_id: s[0]?.id ?? '',
        category: 'Tuition Fee',
        title: '',
        academic_year: '2026-27',
        term: '',
        amount: '',
        discount: 0,
        late_fine: 0,
        due_date: '',
        remarks: '',
      };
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
    const amt = Number(f.amount);
    if (f.amount === '' || f.amount === null || isNaN(amt) || amt <= 0) e.amount = 'सही रकम लिखें (0 से ज़्यादा)';
    const disc = Number(f.discount || 0);
    const fine = Number(f.late_fine || 0);
    if (disc < 0) e.discount = 'Discount 0 से कम नहीं हो सकता';
    if (fine < 0) e.late_fine = 'Fine 0 से कम नहीं हो सकता';
    if (amt - disc + fine <= 0) e.discount = 'Discount कुल रकम से ज़्यादा नहीं हो सकता';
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
    this.form = { amount: this.balance(r), payment_mode: 'Cash', transaction_ref: '', remarks: '' };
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

  addStructure() {
    this.error = '';
    this.api.post('/fee-structures', this.structForm).subscribe({
      next: () => {
        this.msg = 'Fee structure जुड़ गई';
        this.structForm = { class_name: '', fee_head: 'Tuition Fee', title: '', frequency: 'Monthly', amount: '', due_day: 10, is_optional: false };
        this.loadStructures();
      },
      error: (e) => (this.error = e.error?.message || 'त्रुटि'),
    });
  }

  deleteStructure(id: number) {
    this.api.delete(`/fee-structures/${id}`).subscribe(() => this.loadStructures());
  }

  generateClassFees() {
    this.error = '';
    this.msg = '';
    this.api.post('/fees/generate', this.genForm).subscribe({
      next: (res) => {
        this.msg = res.message;
        this.cdr.markForCheck();
      },
      error: (e) => (this.error = e.error?.message || 'Fee generate नहीं हुई'),
    });
  }

  addExpense() {
    this.error = '';
    this.api.post('/expenses', this.expForm).subscribe({
      next: () => {
        this.msg = 'Expense दर्ज हो गया';
        this.expForm = { category: 'Salary & Staff', title: '', amount: '', expense_date: TODAY, payment_mode: 'Bank Transfer', vendor: '', voucher_no: '', remarks: '' };
        this.loadExpenses();
      },
      error: (e) => (this.error = e.error?.message || 'Expense दर्ज नहीं हुआ'),
    });
  }

  deleteExpense(id: number) {
    if (confirm('यह expense हटाना है?')) {
      this.api.delete(`/expenses/${id}`).subscribe(() => this.loadExpenses());
    }
  }

  print() {
    window.print();
  }
}
