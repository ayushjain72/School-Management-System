const express = require('express');
const db = require('../db');
const { wrap } = require('../utils/helpers');

const router = express.Router();

router.get('/', wrap(async (req, res) => {
  const sid = req.schoolId;

  const [[stu]] = await db.query("SELECT COUNT(*) AS n FROM students WHERE school_id = ? AND status = 'Active'", [sid]);
  const [[tch]] = await db.query("SELECT COUNT(*) AS n FROM teachers WHERE school_id = ? AND COALESCE(category, 'Teacher') = 'Teacher' AND status = 'Active'", [sid]);
  const [[emp]] = await db.query("SELECT COUNT(*) AS n FROM teachers WHERE school_id = ? AND status = 'Active'", [sid]);
  const [[cls]] = await db.query('SELECT COUNT(DISTINCT class_name) AS n, COUNT(*) AS sections FROM classes WHERE school_id = ?', [sid]);
  const [[secTable]] = await db.query('SELECT COUNT(*) AS n FROM sections WHERE school_id = ?', [sid]);

  const [[attToday]] = await db.query(
    `SELECT
       COALESCE(SUM(status IN ('Present', 'Late', 'Half Day')), 0) AS present,
       COALESCE(SUM(status = 'Absent'), 0) AS absent
     FROM attendance WHERE school_id = ? AND date = CURDATE()`,
    [sid]
  );
  const [[staffToday]] = await db.query(
    "SELECT COALESCE(SUM(status IN ('Present', 'Late', 'Half Day')), 0) AS present FROM staff_attendance WHERE school_id = ? AND date = CURDATE()",
    [sid]
  );

  const [[feeTotals]] = await db.query(
    `SELECT
       COALESCE(SUM(paid_amount), 0) AS collected,
       COALESCE(SUM(GREATEST(0, amount - COALESCE(discount, 0) + COALESCE(late_fine, 0) - paid_amount)), 0) AS pending
     FROM fees WHERE school_id = ?`,
    [sid]
  );

  const [[monthRev]] = await db.query(
    `SELECT COALESCE(SUM(paid_amount), 0) AS total
     FROM fees WHERE school_id = ? AND DATE_FORMAT(paid_date, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m')`,
    [sid]
  );
  const [[monthPayRev]] = await db.query(
    `SELECT COALESCE(SUM(amount), 0) AS total
     FROM fee_payments WHERE school_id = ? AND DATE_FORMAT(paid_date, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m')`,
    [sid]
  );
  const [[monthExp]] = await db.query(
    `SELECT COALESCE(SUM(amount), 0) AS total
     FROM expenses WHERE school_id = ? AND DATE_FORMAT(expense_date, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m')`,
    [sid]
  );

  const [[exCnt]] = await db.query('SELECT COUNT(*) AS n FROM exams WHERE school_id = ?', [sid]);
  const [[ntCnt]] = await db.query('SELECT COUNT(*) AS n FROM notices WHERE school_id = ?', [sid]);

  const [recentAdmissions] = await db.query(
    'SELECT id, admission_no, roll_no, name, `class`, section, admission_date, admission_status FROM students WHERE school_id = ? ORDER BY id DESC LIMIT 5',
    [sid]
  );
  const [recentPayments] = await db.query(
    `SELECT f.id, f.title, f.paid_amount, f.paid_date, f.payment_mode, f.receipt_no, s.name AS student_name, s.\`class\`
     FROM fees f JOIN students s ON s.id = f.student_id
     WHERE f.school_id = ? AND f.paid_amount > 0
     ORDER BY COALESCE(f.paid_date, DATE(s.created_at)) DESC, f.id DESC LIMIT 5`,
    [sid]
  );
  const [upcomingExams] = await db.query(
    "SELECT id, name, class, subject, exam_date, max_marks FROM exams WHERE school_id = ? ORDER BY COALESCE(exam_date, '9999-12-31') ASC, id DESC LIMIT 5",
    [sid]
  );
  const [upcomingEvents] = await db.query(
    "SELECT id, title, category, audience, priority, publish_date FROM notices WHERE school_id = ? AND category IN ('Event','Holiday','Exam') ORDER BY id DESC LIMIT 5",
    [sid]
  );
  const [recentNotices] = await db.query(
    "SELECT id, title, category, audience, priority, publish_date FROM notices WHERE school_id = ? ORDER BY FIELD(priority, 'Urgent','Important','Normal'), id DESC LIMIT 5",
    [sid]
  );

  // Charts from real DB
  const [monthlyAdmissions] = await db.query(
    `SELECT DATE_FORMAT(COALESCE(admission_date, DATE(created_at)), '%Y-%m') AS month, COUNT(*) AS count
     FROM students WHERE school_id = ?
     GROUP BY month ORDER BY month DESC LIMIT 6`,
    [sid]
  );
  const [classDistribution] = await db.query(
    `SELECT \`class\` AS label, COUNT(*) AS count
     FROM students WHERE school_id = ? AND status = 'Active'
     GROUP BY \`class\` ORDER BY \`class\``,
    [sid]
  );
  const [attendanceTrend] = await db.query(
    `SELECT DATE_FORMAT(date, '%m-%d') AS label,
            ROUND(100 * SUM(status IN ('Present','Late','Half Day')) / COUNT(*)) AS pct
     FROM attendance WHERE school_id = ?
     GROUP BY date ORDER BY date DESC LIMIT 7`,
    [sid]
  );
  const [feeByCategory] = await db.query(
    `SELECT COALESCE(category, 'Tuition Fee') AS label, COALESCE(SUM(paid_amount), 0) AS collected,
            COALESCE(SUM(GREATEST(0, amount - COALESCE(discount,0) + COALESCE(late_fine,0) - paid_amount)), 0) AS pending
     FROM fees WHERE school_id = ?
     GROUP BY COALESCE(category, 'Tuition Fee')`,
    [sid]
  );
  const [monthlyRevRows] = await db.query(
    `SELECT DATE_FORMAT(paid_date, '%Y-%m') AS month, COALESCE(SUM(paid_amount), 0) AS revenue
     FROM fees WHERE school_id = ? AND paid_date IS NOT NULL
     GROUP BY month ORDER BY month DESC LIMIT 6`,
    [sid]
  );
  const [monthlyExpRows] = await db.query(
    `SELECT DATE_FORMAT(expense_date, '%Y-%m') AS month, COALESCE(SUM(amount), 0) AS expenses
     FROM expenses WHERE school_id = ?
     GROUP BY month ORDER BY month DESC LIMIT 6`,
    [sid]
  );

  const financeMap = new Map();
  for (const r of monthlyRevRows) financeMap.set(r.month, { month: r.month, revenue: Number(r.revenue), expenses: 0 });
  for (const e of monthlyExpRows) {
    const cur = financeMap.get(e.month) || { month: e.month, revenue: 0, expenses: 0 };
    cur.expenses = Number(e.expenses);
    financeMap.set(e.month, cur);
  }
  const monthlyFinance = Array.from(financeMap.values()).sort((a, b) => a.month.localeCompare(b.month));

  const monthlyRevenue = Math.max(Number(monthRev.total), Number(monthPayRev.total));

  res.json({
    students: stu.n,
    teachers: tch.n,
    totalEmployees: emp.n,
    classesCount: cls.n,
    sectionsCount: Math.max(cls.sections, secTable.n),
    feesCollected: Number(feeTotals.collected),
    feesPending: Number(feeTotals.pending),
    presentToday: Number(attToday.present),
    absentToday: Number(attToday.absent),
    teachersPresentToday: Number(staffToday.present),
    monthlyRevenue,
    monthlyExpenses: Number(monthExp.total),
    examsCount: exCnt.n,
    noticesCount: ntCnt.n,
    recentAdmissions,
    recentPayments,
    upcomingExams,
    upcomingEvents,
    recentNotices,
    charts: {
      monthlyAdmissions: monthlyAdmissions.reverse(),
      classDistribution,
      attendanceTrend: attendanceTrend.reverse(),
      feeByCategory,
      monthlyFinance,
    },
  });
}));

module.exports = router;
