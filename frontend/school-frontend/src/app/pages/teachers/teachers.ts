import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api';
import { AuthService } from '../../services/auth';

const TODAY = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

@Component({
  selector: 'app-teachers',
  imports: [FormsModule],
  templateUrl: './teachers.html',
  styleUrl: '../students/students.css',
})
export class Teachers implements OnInit {
  teachers: any[] = [];
  search = '';
  statusFilter = '';
  categoryFilter = '';
  showForm = false;
  formMode: 'short' | 'broad' = 'short';

  viewTeacher: any = null;
  profileTab: 'details' | 'docs' = 'details';
  resignModal = false;
  resignForm: any = { status: 'Resigned', resignation_date: TODAY, termination_reason: '' };
  docType = 'Qualification Certificate';
  selectedDocFile: File | null = null;

  editId: number | null = null;
  error = '';
  msg = '';
  form: any = this.emptyForm();
  errors: any = {};
  today = TODAY;
  canViewBank = true;

  categories = [
    'Teacher',
    'Principal',
    'Vice Principal',
    'Accountant',
    'Receptionist',
    'Librarian',
    'Transport Staff',
    'Security Staff',
    'Administrative Staff',
    'Support Staff',
  ];

  constructor(public api: ApiService, private auth: AuthService, private cdr: ChangeDetectorRef) {
    const role = this.auth.getAdmin()?.role || 'admin';
    this.canViewBank = ['admin', 'principal', 'accountant'].includes(role);
  }

  ngOnInit() {
    this.load();
  }

  emptyForm() {
    return {
      name: '',
      subject: '',
      email: '',
      phone: '',
      qualification: '',
      joining_date: TODAY,
      employee_id: '',
      category: 'Teacher',
      gender: 'Male',
      dob: '',
      department: '',
      designation: '',
      specialization: '',
      class_teacher_of: '',
      assigned_classes: '',
      assigned_subjects: '',
      experience_years: '',
      salary: '',
      employment_type: 'Permanent',
      status: 'Active',
      alt_phone: '',
      emergency_contact: '',
      address: '',
      city: '',
      pincode: '',
      bank_name: '',
      account_no: '',
      ifsc_code: '',
      pan_no: '',
    };
  }

  load() {
    const params = new URLSearchParams();
    if (this.search.trim()) params.set('search', this.search.trim());
    if (this.statusFilter) params.set('status', this.statusFilter);
    if (this.categoryFilter) params.set('category', this.categoryFilter);
    const qs = params.toString();
    this.api.get<any[]>('/teachers' + (qs ? '?' + qs : '')).subscribe((data) => {
      this.teachers = data;
      this.cdr.markForCheck();
    });
  }

  openAdd(mode: 'short' | 'broad' = 'short') {
    this.editId = null;
    this.formMode = mode;
    this.form = this.emptyForm();
    this.error = '';
    this.errors = {};
    this.showForm = true;
    this.api.get<any>('/teachers/next-id').subscribe((d) => {
      if (!this.editId) {
        this.form.employee_id = d.employee_id;
        this.cdr.markForCheck();
      }
    });
  }

  openEdit(t: any) {
    this.editId = t.id;
    this.form = { ...this.emptyForm(), ...t };
    const hasExtended = Boolean(
      t.employee_id || t.department || t.designation || t.salary || t.address || t.class_teacher_of || t.bank_name
    );
    this.formMode = hasExtended ? 'broad' : 'short';
    this.error = '';
    this.errors = {};
    this.showForm = true;
  }

  openView(t: any) {
    this.profileTab = 'details';
    this.msg = '';
    this.api.get<any>(`/teachers/${t.id}`).subscribe((full) => {
      this.viewTeacher = full;
      this.cdr.markForCheck();
    });
  }

  validate(): boolean {
    const f = this.form;
    const e: any = {};
    const name = String(f.name ?? '').trim();
    if (!name) e.name = 'नाम ज़रूरी है';
    else if (name.length < 2) e.name = 'नाम कम से कम 2 अक्षर का हो';
    if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(f.email).trim())) e.email = 'Email सही नहीं है';
    if (f.phone && !/^\d{10}$/.test(String(f.phone).trim())) e.phone = 'Phone 10 अंकों का होना चाहिए';
    if (f.alt_phone && !/^\d{10}$/.test(String(f.alt_phone).trim())) e.alt_phone = '10 अंकों का होना चाहिए';
    if (f.dob && f.dob > TODAY) e.dob = 'जन्म तिथि भविष्य की नहीं हो सकती';
    if (f.pincode && !/^\d{4,10}$/.test(String(f.pincode).trim())) e.pincode = 'Pincode सही नहीं है';
    if (f.salary !== '' && f.salary !== null && f.salary !== undefined && Number(f.salary) < 0) {
      e.salary = 'Salary सही लिखें';
    }
    this.errors = e;
    return Object.keys(e).length === 0;
  }

  save() {
    this.error = '';
    if (!this.validate()) return;
    const req = this.editId
      ? this.api.put(`/teachers/${this.editId}`, this.form)
      : this.api.post('/teachers', this.form);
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

  uploadPhoto(event: any) {
    const file = event.target?.files?.[0];
    if (!file || !this.viewTeacher) return;
    const fd = new FormData();
    fd.append('photo', file);
    this.api.post(`/teachers/${this.viewTeacher.id}/photo`, fd).subscribe({
      next: (res) => {
        this.viewTeacher.photo_url = res.photo_url;
        this.msg = 'Photo अपलोड हो गई';
        this.load();
        this.cdr.markForCheck();
      },
      error: (err) => alert(err.error?.message || 'Upload failed'),
    });
  }

  onDocSelect(event: any) {
    this.selectedDocFile = event.target?.files?.[0] || null;
  }

  uploadDoc() {
    if (!this.selectedDocFile || !this.viewTeacher) return;
    const fd = new FormData();
    fd.append('doc_type', this.docType);
    fd.append('file', this.selectedDocFile);
    this.api.post(`/teachers/${this.viewTeacher.id}/documents`, fd).subscribe({
      next: () => {
        this.selectedDocFile = null;
        this.openView(this.viewTeacher);
      },
      error: (err) => alert(err.error?.message || 'Upload failed'),
    });
  }

  deleteDoc(docId: number) {
    this.api.delete(`/teachers/${this.viewTeacher.id}/documents/${docId}`).subscribe(() => {
      this.openView(this.viewTeacher);
    });
  }

  submitResign() {
    this.api.post(`/teachers/${this.viewTeacher.id}/resign`, this.resignForm).subscribe((res) => {
      this.resignModal = false;
      this.msg = res.message;
      this.openView(this.viewTeacher);
      this.load();
    });
  }

  remove(t: any) {
    if (confirm(`${t.name} को हटाना है?`)) {
      this.api.delete(`/teachers/${t.id}`).subscribe(() => this.load());
    }
  }
}
