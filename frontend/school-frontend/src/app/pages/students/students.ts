import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api';

const TODAY = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

@Component({
  selector: 'app-students',
  imports: [FormsModule],
  templateUrl: './students.html',
  styleUrl: './students.css',
})
export class Students implements OnInit {
  students: any[] = [];
  search = '';
  classFilter = '';
  statusFilter = '';
  admissionFilter = '';
  showForm = false;
  formMode: 'short' | 'broad' = 'short';

  viewStudent: any = null;
  profileTab: 'details' | 'docs' | 'history' = 'details';
  printModal: '' | 'idcard' | 'admission' = '';
  withdrawModal = false;
  withdrawForm: any = { admission_status: 'Transferred', withdrawal_date: TODAY, withdrawal_reason: '' };

  docType = 'Birth Certificate';
  docNotes = '';
  selectedDocFile: File | null = null;

  editId: number | null = null;
  error = '';
  msg = '';
  form: any = this.emptyForm();
  errors: any = {};
  today = TODAY;

  docTypes = [
    'Birth Certificate',
    'Transfer Certificate',
    'Previous Marksheet',
    'Photo',
    'Address Proof',
    'Other',
  ];

  constructor(public api: ApiService, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    this.load();
  }

  emptyForm() {
    return {
      roll_no: '',
      name: '',
      class: '',
      section: 'A',
      gender: 'Male',
      dob: '',
      phone: '',
      guardian_name: '',
      address: '',
      permanent_address: '',
      admission_no: '',
      registration_no: '',
      admission_date: TODAY,
      academic_year: '2026-27',
      status: 'Active',
      admission_status: 'Enrolled',
      doc_status: 'Pending',
      blood_group: '',
      category: '',
      religion: '',
      nationality: 'Indian',
      aadhaar_no: '',
      father_name: '',
      mother_name: '',
      guardian_relation: 'Father',
      email: '',
      alt_phone: '',
      city: '',
      state: '',
      pincode: '',
      previous_school: '',
      previous_class: '',
      tc_number: '',
      transport_mode: 'None',
      bus_route: '',
      medical_notes: '',
      emergency_contact_name: '',
      emergency_contact_phone: '',
    };
  }

  load() {
    const params = new URLSearchParams();
    if (this.search.trim()) params.set('search', this.search.trim());
    if (this.classFilter.trim()) params.set('class', this.classFilter.trim());
    if (this.statusFilter) params.set('status', this.statusFilter);
    if (this.admissionFilter) params.set('admission_status', this.admissionFilter);
    const qs = params.toString();
    this.api.get<any[]>('/students' + (qs ? '?' + qs : '')).subscribe((data) => {
      this.students = data;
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
    this.api.get<any>('/students/next-numbers').subscribe((codes) => {
      if (!this.editId) {
        this.form.admission_no = codes.admission_no;
        this.form.registration_no = codes.registration_no;
        this.cdr.markForCheck();
      }
    });
  }

  openEdit(s: any) {
    this.editId = s.id;
    this.form = { ...this.emptyForm(), ...s };
    const hasExtended = Boolean(
      s.admission_no || s.father_name || s.mother_name || s.blood_group || s.email || s.previous_school || s.bus_route
    );
    this.formMode = hasExtended ? 'broad' : 'short';
    this.error = '';
    this.errors = {};
    this.showForm = true;
  }

  openView(s: any) {
    this.profileTab = 'details';
    this.msg = '';
    this.api.get<any>(`/students/${s.id}`).subscribe((full) => {
      this.viewStudent = full;
      this.cdr.markForCheck();
    });
  }

  validate(): boolean {
    const f = this.form;
    const e: any = {};
    if (!String(f.roll_no ?? '').trim()) e.roll_no = 'Roll no ज़रूरी है';
    else if (String(f.roll_no).trim().length > 20) e.roll_no = '20 अक्षर से छोटा रखें';
    const name = String(f.name ?? '').trim();
    if (!name) e.name = 'नाम ज़रूरी है';
    else if (name.length < 2) e.name = 'नाम कम से कम 2 अक्षर का हो';
    if (!String(f.class ?? '').trim()) e.class = 'Class ज़रूरी है';
    if (f.phone && !/^\d{10}$/.test(String(f.phone).trim())) e.phone = 'Phone 10 अंकों का होना चाहिए';
    if (f.alt_phone && !/^\d{10}$/.test(String(f.alt_phone).trim())) e.alt_phone = '10 अंकों का होना चाहिए';
    if (f.emergency_contact_phone && !/^\d{10}$/.test(String(f.emergency_contact_phone).trim())) {
      e.emergency_contact_phone = '10 अंकों का होना चाहिए';
    }
    if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(f.email).trim())) e.email = 'Email सही नहीं है';
    if (f.pincode && !/^\d{4,10}$/.test(String(f.pincode).trim())) e.pincode = 'Pincode सही नहीं है';
    if (f.dob && f.dob > TODAY) e.dob = 'जन्म तिथि भविष्य की नहीं हो सकती';
    this.errors = e;
    return Object.keys(e).length === 0;
  }

  save() {
    this.error = '';
    if (!this.validate()) return;
    const req = this.editId
      ? this.api.put(`/students/${this.editId}`, this.form)
      : this.api.post('/students', this.form);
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
    if (!file || !this.viewStudent) return;
    const fd = new FormData();
    fd.append('photo', file);
    this.api.post(`/students/${this.viewStudent.id}/photo`, fd).subscribe({
      next: (res) => {
        this.viewStudent.photo_url = res.photo_url;
        this.msg = 'Photo अपलोड हो गई';
        this.load();
        this.cdr.markForCheck();
      },
      error: (err) => alert(err.error?.message || 'Photo upload failed'),
    });
  }

  onDocSelect(event: any) {
    this.selectedDocFile = event.target?.files?.[0] || null;
  }

  uploadDoc() {
    if (!this.selectedDocFile || !this.viewStudent) return;
    const fd = new FormData();
    fd.append('doc_type', this.docType);
    fd.append('notes', this.docNotes);
    fd.append('file', this.selectedDocFile);
    this.api.post(`/students/${this.viewStudent.id}/documents`, fd).subscribe({
      next: () => {
        this.selectedDocFile = null;
        this.docNotes = '';
        this.openView(this.viewStudent);
        this.load();
      },
      error: (err) => alert(err.error?.message || 'Document upload failed'),
    });
  }

  verifyDoc(docId: number, status: 'Verified' | 'Rejected') {
    this.api.patch(`/students/${this.viewStudent.id}/documents/${docId}`, { status }).subscribe(() => {
      this.openView(this.viewStudent);
      this.load();
    });
  }

  deleteDoc(docId: number) {
    this.api.delete(`/students/${this.viewStudent.id}/documents/${docId}`).subscribe(() => {
      this.openView(this.viewStudent);
    });
  }

  setAdmissionStatus(admission_status: string) {
    this.api.post(`/students/${this.viewStudent.id}/status`, { admission_status }).subscribe((res) => {
      this.msg = res.message;
      this.openView(this.viewStudent);
      this.load();
    });
  }

  submitWithdraw() {
    this.api.post(`/students/${this.viewStudent.id}/status`, this.withdrawForm).subscribe((res) => {
      this.withdrawModal = false;
      this.msg = res.message;
      this.openView(this.viewStudent);
      this.load();
    });
  }

  openPrint(type: 'idcard' | 'admission', s: any) {
    this.api.get<any>(`/students/${s.id}`).subscribe((full) => {
      this.viewStudent = full;
      this.printModal = type;
      this.cdr.markForCheck();
    });
  }

  print() {
    window.print();
  }

  remove(s: any) {
    if (confirm(`${s.name} को हटाना है? उसकी attendance, exam marks और fee का record भी हट जाएगा।`)) {
      this.api.delete(`/students/${s.id}`).subscribe(() => this.load());
    }
  }
}
