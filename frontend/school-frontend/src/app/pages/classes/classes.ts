import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api';

@Component({
  selector: 'app-classes',
  imports: [FormsModule],
  templateUrl: './classes.html',
  styleUrl: '../students/students.css',
})
export class Classes implements OnInit {
  tab: 'classes' | 'sections' | 'subjects' = 'classes';
  rows: any[] = [];
  sections: any[] = [];
  subjects: any[] = [];
  classSubjects: any[] = [];
  teachers: any[] = [];
  search = '';

  showForm = false;
  editId: number | null = null;
  form: any = this.emptyForm();
  errors: any = {};
  error = '';

  secForm: any = { class_name: '', name: 'A', class_teacher_id: '', room_no: '', capacity: 40 };
  subjForm: any = { name: '', code: '', subject_type: 'Core', description: '' };
  mapForm: any = { class_name: '', section: 'A', subject_id: '', teacher_id: '', is_optional: false };

  classStudents: any[] | null = null;
  viewingClassLabel = '';

  constructor(private api: ApiService, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    this.load();
    this.loadSections();
    this.loadSubjects();
    this.loadMappings();
    this.api.get<any[]>('/teachers').subscribe((t) => {
      this.teachers = t;
      this.cdr.markForCheck();
    });
  }

  emptyForm() {
    return {
      class_name: '',
      section: 'A',
      class_teacher_id: '',
      room_no: '',
      capacity: 40,
      subjects: '',
      tuition_fee: '',
      academic_year: '2026-27',
      display_order: 0,
      academic_level: 'Primary',
    };
  }

  load() {
    this.api.get<any[]>('/classes?search=' + encodeURIComponent(this.search)).subscribe((d) => {
      this.rows = d;
      this.cdr.markForCheck();
    });
  }

  loadSections() {
    this.api.get<any[]>('/sections').subscribe((d) => {
      this.sections = d;
      this.cdr.markForCheck();
    });
  }

  loadSubjects() {
    this.api.get<any[]>('/subjects').subscribe((d) => {
      this.subjects = d;
      this.cdr.markForCheck();
    });
  }

  loadMappings() {
    this.api.get<any[]>('/class-subjects').subscribe((d) => {
      this.classSubjects = d;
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

  openEdit(c: any) {
    this.editId = c.id;
    this.form = { ...this.emptyForm(), ...c, class_teacher_id: c.class_teacher_id ?? '' };
    this.errors = {};
    this.error = '';
    this.showForm = true;
  }

  validate(): boolean {
    const e: any = {};
    if (!String(this.form.class_name ?? '').trim()) e.class_name = 'Class नाम ज़रूरी है';
    if (this.form.capacity !== '' && Number(this.form.capacity) <= 0) e.capacity = 'Capacity 0 से ज़्यादा हो';
    if (this.form.tuition_fee !== '' && this.form.tuition_fee !== null && Number(this.form.tuition_fee) < 0) {
      e.tuition_fee = 'Fee सही लिखें';
    }
    this.errors = e;
    return Object.keys(e).length === 0;
  }

  save() {
    this.error = '';
    if (!this.validate()) return;
    const req = this.editId
      ? this.api.put(`/classes/${this.editId}`, this.form)
      : this.api.post('/classes', this.form);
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

  remove(c: any) {
    if (confirm(`Class ${c.class_name} ${c.section} को हटाना है?`)) {
      this.api.delete(`/classes/${c.id}`).subscribe(() => this.load());
    }
  }

  viewStudents(c: any) {
    this.viewingClassLabel = `${c.class_name} ${c.section || ''}`.trim();
    this.api
      .get<any[]>(`/classes/${encodeURIComponent(c.class_name)}/students?section=${encodeURIComponent(c.section || '')}`)
      .subscribe((d) => {
        this.classStudents = d;
        this.cdr.markForCheck();
      });
  }

  addSection() {
    this.error = '';
    this.api.post('/sections', this.secForm).subscribe({
      next: () => {
        this.secForm = { class_name: '', name: 'A', class_teacher_id: '', room_no: '', capacity: 40 };
        this.loadSections();
      },
      error: (err) => (this.error = err.error?.message || 'Section नहीं जुड़ पाया'),
    });
  }

  removeSection(id: number) {
    this.api.delete(`/sections/${id}`).subscribe(() => this.loadSections());
  }

  addSubject() {
    this.error = '';
    this.api.post('/subjects', this.subjForm).subscribe({
      next: () => {
        this.subjForm = { name: '', code: '', subject_type: 'Core', description: '' };
        this.loadSubjects();
      },
      error: (err) => (this.error = err.error?.message || 'Subject नहीं जुड़ पाया'),
    });
  }

  removeSubject(id: number) {
    this.api.delete(`/subjects/${id}`).subscribe(() => this.loadSubjects());
  }

  assignSubject() {
    this.error = '';
    this.api.post('/class-subjects', this.mapForm).subscribe({
      next: () => {
        this.mapForm = { class_name: '', section: 'A', subject_id: '', teacher_id: '', is_optional: false };
        this.loadMappings();
      },
      error: (err) => (this.error = err.error?.message || 'Assignment नहीं हो पाया'),
    });
  }

  removeMapping(id: number) {
    this.api.delete(`/class-subjects/${id}`).subscribe(() => this.loadMappings());
  }
}
