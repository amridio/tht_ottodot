import { getPool } from "@/lib/db";

export async function resetDb() {
  await getPool().query(
    "TRUNCATE payment_attempts, bookings, trial_classes, students, parents RESTART IDENTITY CASCADE",
  );
}

export async function seedParentStudentClass(capacity = 4) {
  const pool = getPool();
  const parent = await pool.query(
    `INSERT INTO parents (name, email) VALUES ('Test Parent', 'test-' || floor(random()*1e9) || '@example.com') RETURNING id`,
  );
  const student = await pool.query(
    `INSERT INTO students (parent_id, name) VALUES ($1, 'Test Child') RETURNING id`,
    [parent.rows[0].id],
  );
  const trialClass = await pool.query(
    `INSERT INTO trial_classes (subject, starts_at, capacity)
     VALUES ('Test Subject', now() + interval '1 day', $1) RETURNING id`,
    [capacity],
  );
  return {
    parentId: parent.rows[0].id as number,
    studentId: student.rows[0].id as number,
    classId: trialClass.rows[0].id as number,
  };
}

export async function addStudent(parentId: number) {
  const pool = getPool();
  const student = await pool.query(
    `INSERT INTO students (parent_id, name) VALUES ($1, 'Sibling') RETURNING id`,
    [parentId],
  );
  return student.rows[0].id as number;
}
