const db = require('./db');

const EXTRA_COLUMNS = {
  students: [
    ['school_id', 'INT NOT NULL DEFAULT 1'],
    ['admission_no', 'VARCHAR(30) DEFAULT NULL'],
    ['registration_no', 'VARCHAR(30) DEFAULT NULL'],
    ['admission_date', 'DATE DEFAULT NULL'],
    ['academic_year', 'VARCHAR(20) DEFAULT NULL'],
    ['status', "ENUM('Active','Inactive','Transferred','Graduated') DEFAULT 'Active'"],
    ['admission_status', "ENUM('Pending','Approved','Rejected','Enrolled','Transferred','Withdrawn') DEFAULT 'Enrolled'"],
    ['doc_status', "ENUM('Pending','Partial','Verified') DEFAULT 'Pending'"],
    ['photo_url', 'VARCHAR(255) DEFAULT NULL'],
    ['blood_group', 'VARCHAR(10) DEFAULT NULL'],
    ['category', 'VARCHAR(30) DEFAULT NULL'],
    ['religion', 'VARCHAR(40) DEFAULT NULL'],
    ['nationality', "VARCHAR(40) DEFAULT 'Indian'"],
    ['aadhaar_no', 'VARCHAR(20) DEFAULT NULL'],
    ['father_name', 'VARCHAR(100) DEFAULT NULL'],
    ['mother_name', 'VARCHAR(100) DEFAULT NULL'],
    ['guardian_relation', 'VARCHAR(40) DEFAULT NULL'],
    ['email', 'VARCHAR(100) DEFAULT NULL'],
    ['alt_phone', 'VARCHAR(15) DEFAULT NULL'],
    ['permanent_address', 'TEXT'],
    ['city', 'VARCHAR(60) DEFAULT NULL'],
    ['state', 'VARCHAR(60) DEFAULT NULL'],
    ['pincode', 'VARCHAR(10) DEFAULT NULL'],
    ['previous_school', 'VARCHAR(150) DEFAULT NULL'],
    ['previous_class', 'VARCHAR(30) DEFAULT NULL'],
    ['tc_number', 'VARCHAR(50) DEFAULT NULL'],
    ['transport_mode', "VARCHAR(30) DEFAULT 'None'"],
    ['bus_route', 'VARCHAR(100) DEFAULT NULL'],
    ['medical_notes', 'TEXT'],
    ['emergency_contact_name', 'VARCHAR(100) DEFAULT NULL'],
    ['emergency_contact_phone', 'VARCHAR(15) DEFAULT NULL'],
    ['withdrawal_date', 'DATE DEFAULT NULL'],
    ['withdrawal_reason', 'TEXT'],
    ['approved_by', 'VARCHAR(100) DEFAULT NULL'],
    ['approved_at', 'DATETIME DEFAULT NULL'],
  ],
  teachers: [
    ['school_id', 'INT NOT NULL DEFAULT 1'],
    ['employee_id', 'VARCHAR(30) DEFAULT NULL'],
    ['category', "VARCHAR(40) DEFAULT 'Teacher'"],
    ['gender', "ENUM('Male','Female','Other') DEFAULT NULL"],
    ['dob', 'DATE DEFAULT NULL'],
    ['department', 'VARCHAR(80) DEFAULT NULL'],
    ['designation', 'VARCHAR(80) DEFAULT NULL'],
    ['specialization', 'VARCHAR(120) DEFAULT NULL'],
    ['class_teacher_of', 'VARCHAR(30) DEFAULT NULL'],
    ['assigned_classes', 'VARCHAR(255) DEFAULT NULL'],
    ['assigned_subjects', 'VARCHAR(255) DEFAULT NULL'],
    ['experience_years', 'DECIMAL(4,1) DEFAULT NULL'],
    ['salary', 'DECIMAL(10,2) DEFAULT NULL'],
    ['employment_type', "ENUM('Permanent','Contract','Part-Time') DEFAULT 'Permanent'"],
    ['status', "ENUM('Active','On Leave','Resigned','Terminated') DEFAULT 'Active'"],
    ['photo_url', 'VARCHAR(255) DEFAULT NULL'],
    ['alt_phone', 'VARCHAR(15) DEFAULT NULL'],
    ['emergency_contact', 'VARCHAR(100) DEFAULT NULL'],
    ['address', 'TEXT'],
    ['city', 'VARCHAR(60) DEFAULT NULL'],
    ['pincode', 'VARCHAR(10) DEFAULT NULL'],
    ['bank_name', 'VARCHAR(100) DEFAULT NULL'],
    ['account_no', 'VARCHAR(40) DEFAULT NULL'],
    ['ifsc_code', 'VARCHAR(20) DEFAULT NULL'],
    ['pan_no', 'VARCHAR(20) DEFAULT NULL'],
    ['resignation_date', 'DATE DEFAULT NULL'],
    ['termination_reason', 'TEXT'],
  ],
  attendance: [
    ['school_id', 'INT NOT NULL DEFAULT 1'],
    ['session_id', 'INT DEFAULT NULL'],
    ['section', 'VARCHAR(10) DEFAULT NULL'],
    ['remarks', 'VARCHAR(255) DEFAULT NULL'],
    ['source', "VARCHAR(30) DEFAULT 'Manual'"],
    ['updated_by', 'VARCHAR(100) DEFAULT NULL'],
  ],
  fees: [
    ['school_id', 'INT NOT NULL DEFAULT 1'],
    ['session_id', 'INT DEFAULT NULL'],
    ['category', "VARCHAR(40) DEFAULT 'Tuition Fee'"],
    ['academic_year', 'VARCHAR(20) DEFAULT NULL'],
    ['term', 'VARCHAR(40) DEFAULT NULL'],
    ['discount', 'DECIMAL(10,2) DEFAULT 0.00'],
    ['late_fine', 'DECIMAL(10,2) DEFAULT 0.00'],
    ['payment_mode', 'VARCHAR(30) DEFAULT NULL'],
    ['transaction_ref', 'VARCHAR(80) DEFAULT NULL'],
    ['receipt_no', 'VARCHAR(40) DEFAULT NULL'],
    ['remarks', 'TEXT'],
  ],
};

const NEW_TABLES = [
  `CREATE TABLE IF NOT EXISTS schools (
    id INT NOT NULL AUTO_INCREMENT,
    name VARCHAR(150) NOT NULL DEFAULT 'Green Valley Public School',
    code VARCHAR(30) DEFAULT 'SCH-001',
    address TEXT,
    phone VARCHAR(20) DEFAULT NULL,
    email VARCHAR(100) DEFAULT NULL,
    principal_name VARCHAR(100) DEFAULT NULL,
    logo_url VARCHAR(255) DEFAULT NULL,
    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,

  `CREATE TABLE IF NOT EXISTS users (
    id INT NOT NULL AUTO_INCREMENT,
    school_id INT NOT NULL DEFAULT 1,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(100) NOT NULL,
    password VARCHAR(255) NOT NULL,
    role ENUM('admin','principal','teacher','accountant','staff','student','parent') NOT NULL DEFAULT 'admin',
    linked_entity_id INT DEFAULT NULL,
    status ENUM('Active','Inactive') DEFAULT 'Active',
    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uniq_user_email (email)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,

  `CREATE TABLE IF NOT EXISTS academic_sessions (
    id INT NOT NULL AUTO_INCREMENT,
    school_id INT NOT NULL DEFAULT 1,
    name VARCHAR(30) NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    is_current TINYINT(1) DEFAULT 0,
    status ENUM('Upcoming','Active','Closed') DEFAULT 'Active',
    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uniq_school_session (school_id, name)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,

  `CREATE TABLE IF NOT EXISTS classes (
    id INT NOT NULL AUTO_INCREMENT,
    school_id INT NOT NULL DEFAULT 1,
    class_name VARCHAR(20) NOT NULL,
    section VARCHAR(10) DEFAULT 'A',
    class_teacher_id INT DEFAULT NULL,
    room_no VARCHAR(20) DEFAULT NULL,
    capacity INT DEFAULT 40,
    subjects TEXT,
    tuition_fee DECIMAL(10,2) DEFAULT NULL,
    academic_year VARCHAR(20) DEFAULT NULL,
    display_order INT DEFAULT 0,
    academic_level VARCHAR(40) DEFAULT NULL,
    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uniq_class_sec (class_name, section)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,

  `CREATE TABLE IF NOT EXISTS sections (
    id INT NOT NULL AUTO_INCREMENT,
    school_id INT NOT NULL DEFAULT 1,
    class_name VARCHAR(20) NOT NULL,
    name VARCHAR(10) NOT NULL,
    class_teacher_id INT DEFAULT NULL,
    room_no VARCHAR(20) DEFAULT NULL,
    capacity INT DEFAULT 40,
    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uniq_sec_class (school_id, class_name, name)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,

  `CREATE TABLE IF NOT EXISTS subjects (
    id INT NOT NULL AUTO_INCREMENT,
    school_id INT NOT NULL DEFAULT 1,
    name VARCHAR(80) NOT NULL,
    code VARCHAR(20) DEFAULT NULL,
    subject_type ENUM('Core','Optional','Practical') DEFAULT 'Core',
    description VARCHAR(255) DEFAULT NULL,
    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uniq_subj_name (school_id, name)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,

  `CREATE TABLE IF NOT EXISTS class_subjects (
    id INT NOT NULL AUTO_INCREMENT,
    school_id INT NOT NULL DEFAULT 1,
    session_id INT DEFAULT NULL,
    class_name VARCHAR(20) NOT NULL,
    section VARCHAR(10) DEFAULT NULL,
    subject_id INT NOT NULL,
    teacher_id INT DEFAULT NULL,
    is_optional TINYINT(1) DEFAULT 0,
    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uniq_cs (school_id, class_name, section, subject_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,

  `CREATE TABLE IF NOT EXISTS student_documents (
    id INT NOT NULL AUTO_INCREMENT,
    school_id INT NOT NULL DEFAULT 1,
    student_id INT NOT NULL,
    doc_type VARCHAR(60) NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    file_path VARCHAR(255) NOT NULL,
    mime_type VARCHAR(100) DEFAULT NULL,
    status ENUM('Pending','Verified','Rejected') DEFAULT 'Pending',
    notes VARCHAR(255) DEFAULT NULL,
    uploaded_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_doc_student (student_id),
    CONSTRAINT fk_sdoc_student FOREIGN KEY (student_id) REFERENCES students (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,

  `CREATE TABLE IF NOT EXISTS student_enrollments (
    id INT NOT NULL AUTO_INCREMENT,
    school_id INT NOT NULL DEFAULT 1,
    student_id INT NOT NULL,
    session_id INT NOT NULL,
    class_name VARCHAR(20) NOT NULL,
    section VARCHAR(10) DEFAULT 'A',
    roll_no VARCHAR(20) DEFAULT NULL,
    status ENUM('Enrolled','Promoted','Detained','Transferred','Withdrawn') DEFAULT 'Enrolled',
    promoted_from_id INT DEFAULT NULL,
    remarks VARCHAR(255) DEFAULT NULL,
    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uniq_stud_sess (student_id, session_id),
    CONSTRAINT fk_enr_student FOREIGN KEY (student_id) REFERENCES students (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,

  `CREATE TABLE IF NOT EXISTS student_history (
    id INT NOT NULL AUTO_INCREMENT,
    school_id INT NOT NULL DEFAULT 1,
    student_id INT NOT NULL,
    session_id INT DEFAULT NULL,
    action_type VARCHAR(40) NOT NULL,
    from_class VARCHAR(30) DEFAULT NULL,
    to_class VARCHAR(30) DEFAULT NULL,
    details TEXT,
    action_date DATE DEFAULT NULL,
    performed_by VARCHAR(100) DEFAULT NULL,
    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_hist_student (student_id),
    CONSTRAINT fk_hist_student FOREIGN KEY (student_id) REFERENCES students (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,

  `CREATE TABLE IF NOT EXISTS staff_documents (
    id INT NOT NULL AUTO_INCREMENT,
    school_id INT NOT NULL DEFAULT 1,
    teacher_id INT NOT NULL,
    doc_type VARCHAR(60) NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    file_path VARCHAR(255) NOT NULL,
    mime_type VARCHAR(100) DEFAULT NULL,
    uploaded_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_sdoc_teacher (teacher_id),
    CONSTRAINT fk_tdoc_teacher FOREIGN KEY (teacher_id) REFERENCES teachers (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,

  `CREATE TABLE IF NOT EXISTS staff_attendance (
    id INT NOT NULL AUTO_INCREMENT,
    school_id INT NOT NULL DEFAULT 1,
    teacher_id INT NOT NULL,
    date DATE NOT NULL,
    status ENUM('Present','Absent','Late','Half Day','Leave') NOT NULL,
    check_in VARCHAR(10) DEFAULT NULL,
    check_out VARCHAR(10) DEFAULT NULL,
    late_minutes INT DEFAULT 0,
    early_leave_minutes INT DEFAULT 0,
    source VARCHAR(30) DEFAULT 'Manual',
    device_id VARCHAR(60) DEFAULT NULL,
    remarks VARCHAR(255) DEFAULT NULL,
    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uniq_staff_date (teacher_id, date),
    CONSTRAINT fk_satt_teacher FOREIGN KEY (teacher_id) REFERENCES teachers (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,

  `CREATE TABLE IF NOT EXISTS leave_requests (
    id INT NOT NULL AUTO_INCREMENT,
    school_id INT NOT NULL DEFAULT 1,
    person_type ENUM('Student','Staff') NOT NULL,
    person_id INT NOT NULL,
    from_date DATE NOT NULL,
    to_date DATE NOT NULL,
    reason TEXT NOT NULL,
    status ENUM('Pending','Approved','Rejected') DEFAULT 'Pending',
    approved_by VARCHAR(100) DEFAULT NULL,
    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,

  `CREATE TABLE IF NOT EXISTS fee_structures (
    id INT NOT NULL AUTO_INCREMENT,
    school_id INT NOT NULL DEFAULT 1,
    session_id INT DEFAULT NULL,
    class_name VARCHAR(20) NOT NULL,
    fee_head VARCHAR(50) NOT NULL,
    title VARCHAR(100) NOT NULL,
    frequency ENUM('One-Time','Monthly','Quarterly','Half-Yearly','Annual') DEFAULT 'Monthly',
    amount DECIMAL(10,2) NOT NULL,
    due_day INT DEFAULT 10,
    is_optional TINYINT(1) DEFAULT 0,
    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,

  `CREATE TABLE IF NOT EXISTS fee_payments (
    id INT NOT NULL AUTO_INCREMENT,
    school_id INT NOT NULL DEFAULT 1,
    fee_id INT NOT NULL,
    student_id INT NOT NULL,
    receipt_no VARCHAR(40) NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    payment_mode VARCHAR(30) DEFAULT 'Cash',
    transaction_ref VARCHAR(80) DEFAULT NULL,
    paid_date DATE NOT NULL,
    collected_by VARCHAR(100) DEFAULT NULL,
    remarks VARCHAR(255) DEFAULT NULL,
    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_fp_fee (fee_id),
    CONSTRAINT fk_fp_fee FOREIGN KEY (fee_id) REFERENCES fees (id) ON DELETE CASCADE,
    CONSTRAINT fk_fp_student FOREIGN KEY (student_id) REFERENCES students (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,

  `CREATE TABLE IF NOT EXISTS expenses (
    id INT NOT NULL AUTO_INCREMENT,
    school_id INT NOT NULL DEFAULT 1,
    session_id INT DEFAULT NULL,
    category VARCHAR(60) NOT NULL,
    title VARCHAR(150) NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    expense_date DATE NOT NULL,
    payment_mode VARCHAR(30) DEFAULT 'Cash',
    vendor VARCHAR(100) DEFAULT NULL,
    voucher_no VARCHAR(40) DEFAULT NULL,
    remarks TEXT,
    created_by VARCHAR(100) DEFAULT NULL,
    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,

  `CREATE TABLE IF NOT EXISTS exams (
    id INT NOT NULL AUTO_INCREMENT,
    school_id INT NOT NULL DEFAULT 1,
    name VARCHAR(100) NOT NULL,
    exam_type VARCHAR(40) DEFAULT 'Term Exam',
    class VARCHAR(20) NOT NULL,
    subject VARCHAR(80) NOT NULL,
    exam_date DATE DEFAULT NULL,
    max_marks DECIMAL(6,2) NOT NULL DEFAULT 100.00,
    passing_marks DECIMAL(6,2) NOT NULL DEFAULT 33.00,
    academic_year VARCHAR(20) DEFAULT NULL,
    remarks TEXT,
    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,

  `CREATE TABLE IF NOT EXISTS exam_marks (
    id INT NOT NULL AUTO_INCREMENT,
    exam_id INT NOT NULL,
    student_id INT NOT NULL,
    marks_obtained DECIMAL(6,2) DEFAULT NULL,
    is_absent TINYINT(1) DEFAULT 0,
    remarks VARCHAR(255) DEFAULT NULL,
    updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uniq_exam_student (exam_id, student_id),
    CONSTRAINT fk_marks_exam FOREIGN KEY (exam_id) REFERENCES exams (id) ON DELETE CASCADE,
    CONSTRAINT fk_marks_student FOREIGN KEY (student_id) REFERENCES students (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,

  `CREATE TABLE IF NOT EXISTS timetable (
    id INT NOT NULL AUTO_INCREMENT,
    school_id INT NOT NULL DEFAULT 1,
    class VARCHAR(20) NOT NULL,
    section VARCHAR(10) DEFAULT 'A',
    day_of_week ENUM('Monday','Tuesday','Wednesday','Thursday','Friday','Saturday') NOT NULL,
    period_no INT NOT NULL,
    start_time VARCHAR(10) DEFAULT NULL,
    end_time VARCHAR(10) DEFAULT NULL,
    subject VARCHAR(80) NOT NULL,
    teacher_id INT DEFAULT NULL,
    room_no VARCHAR(20) DEFAULT NULL,
    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uniq_slot (class, section, day_of_week, period_no)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,

  `CREATE TABLE IF NOT EXISTS notices (
    id INT NOT NULL AUTO_INCREMENT,
    school_id INT NOT NULL DEFAULT 1,
    title VARCHAR(150) NOT NULL,
    category ENUM('General','Exam','Holiday','Fee','Event','Urgent') DEFAULT 'General',
    audience ENUM('All','Students','Teachers','Parents') DEFAULT 'All',
    priority ENUM('Normal','Important','Urgent') DEFAULT 'Normal',
    publish_date DATE DEFAULT NULL,
    expiry_date DATE DEFAULT NULL,
    description TEXT NOT NULL,
    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,
];

let migrated = false;
let migratingPromise = null;

async function ensureSchema() {
  if (migrated) return;
  if (migratingPromise) return migratingPromise;

  migratingPromise = (async () => {
    for (const ddl of NEW_TABLES) {
      await db.query(ddl);
    }

    for (const [table, columns] of Object.entries(EXTRA_COLUMNS)) {
      const [existing] = await db.query(
        `SELECT COLUMN_NAME, COLUMN_TYPE FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
        [table]
      );
      const have = new Map(existing.map((r) => [r.COLUMN_NAME, r.COLUMN_TYPE]));
      for (const [col, def] of columns) {
        if (!have.has(col)) {
          await db.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${col}\` ${def}`);
        }
      }

      if (table === 'classes' && !have.has('school_id')) {
        await db.query('ALTER TABLE `classes` ADD COLUMN `school_id` INT NOT NULL DEFAULT 1');
      }
      if (table === 'attendance' && have.get('status') && !have.get('status').includes('Half Day')) {
        await db.query(
          "ALTER TABLE `attendance` MODIFY COLUMN `status` ENUM('Present','Absent','Late','Half Day','Leave') NOT NULL"
        );
      }
      if (table === 'teachers' && have.get('status') && !have.get('status').includes('Terminated')) {
        await db.query(
          "ALTER TABLE `teachers` MODIFY COLUMN `status` ENUM('Active','On Leave','Resigned','Terminated') DEFAULT 'Active'"
        );
      }
    }

    // Check classes extra columns cleanly
    const [clsCols] = await db.query(
      "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'classes'"
    );
    const clsHave = new Set(clsCols.map((c) => c.COLUMN_NAME));
    for (const [col, def] of [
      ['school_id', 'INT NOT NULL DEFAULT 1'],
      ['display_order', 'INT DEFAULT 0'],
      ['academic_level', 'VARCHAR(40) DEFAULT NULL'],
    ]) {
      if (!clsHave.has(col)) {
        await db.query(`ALTER TABLE \`classes\` ADD COLUMN \`${col}\` ${def}`);
      }
    }

    // Seed default school, current session, and sync admins -> users
    const [[sc]] = await db.query('SELECT COUNT(*) AS n FROM schools');
    if (sc.n === 0) {
      await db.query(
        "INSERT INTO schools (id, name, code, principal_name) VALUES (1, 'Green Valley Public School', 'SCH-001', 'Admin')"
      );
    }

    const [[sess]] = await db.query('SELECT COUNT(*) AS n FROM academic_sessions');
    if (sess.n === 0) {
      await db.query(
        "INSERT INTO academic_sessions (school_id, name, start_date, end_date, is_current, status) VALUES (1, '2026-27', '2026-04-01', '2027-03-31', 1, 'Active')"
      );
    }

    await db.query(
      "INSERT IGNORE INTO users (school_id, name, email, password, role) SELECT 1, name, email, password, 'admin' FROM admins"
    );

    migrated = true;
  })();

  try {
    await migratingPromise;
  } finally {
    migratingPromise = null;
  }
}

if (require.main === module) {
  ensureSchema()
    .then(() => {
      console.log('ERP schema migration completed.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}

module.exports = { ensureSchema };
