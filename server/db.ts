import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

const dataDir = path.resolve(process.cwd(), 'data');
fs.mkdirSync(dataDir, { recursive: true });

const dbPath = path.join(dataDir, 'talentai.db');
export const db = new Database(dbPath);

try {
  db.pragma('wal_checkpoint(TRUNCATE)');
} catch {
  // Ignore if journal is not currently in WAL mode
}
db.pragma('journal_mode = DELETE');
db.pragma('busy_timeout = 5000');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('candidate', 'hr_admin')),
    reset_code_hash TEXT,
    reset_expires_at INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS resumes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    file_name TEXT NOT NULL,
    file_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    raw_text TEXT NOT NULL,
    extracted_name TEXT NOT NULL,
    extracted_email TEXT NOT NULL,
    extracted_phone TEXT NOT NULL,
    technical_skills TEXT NOT NULL,
    missing_skills TEXT NOT NULL,
    overall_score INTEGER NOT NULL,
    impact_score INTEGER NOT NULL,
    brevity_score INTEGER NOT NULL,
    style_score INTEGER NOT NULL,
    soft_skills_score INTEGER NOT NULL,
    word_count INTEGER NOT NULL,
    suggestions TEXT NOT NULL,
    candidate_status TEXT NOT NULL DEFAULT 'New',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS candidate_profiles (
    user_id INTEGER PRIMARY KEY,
    headline TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    summary TEXT NOT NULL DEFAULT '',
    education_json TEXT NOT NULL DEFAULT '[]',
    experience_json TEXT NOT NULL DEFAULT '[]',
    linkedin_url TEXT NOT NULL DEFAULT '',
    github_url TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS job_roles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    department TEXT NOT NULL,
    location TEXT NOT NULL,
    employment_type TEXT NOT NULL DEFAULT 'Full-time',
    description TEXT NOT NULL,
    required_skills TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS applications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    resume_id INTEGER NOT NULL,
    job_role_id INTEGER NOT NULL,
    match_score INTEGER NOT NULL,
    matched_skills TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'New',
    hr_notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(user_id, job_role_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (resume_id) REFERENCES resumes(id) ON DELETE CASCADE,
    FOREIGN KEY (job_role_id) REFERENCES job_roles(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    recipient_user_id INTEGER,
    recipient_role TEXT NOT NULL CHECK(recipient_role IN ('candidate', 'hr_admin')),
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'info',
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (recipient_user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS activity_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    actor_role TEXT NOT NULL,
    event_type TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS interviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    resume_id INTEGER NOT NULL,
    job_role_id INTEGER,
    scheduled_date TEXT NOT NULL,
    scheduled_time TEXT NOT NULL,
    duration_minutes INTEGER NOT NULL DEFAULT 45,
    interview_type TEXT NOT NULL DEFAULT 'Video',
    meeting_link TEXT NOT NULL DEFAULT '',
    interviewer_name TEXT NOT NULL DEFAULT 'HR Panel',
    status TEXT NOT NULL DEFAULT 'Scheduled' CHECK(status IN ('Scheduled', 'Completed', 'Rescheduled', 'Cancelled')),
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (resume_id) REFERENCES resumes(id) ON DELETE CASCADE,
    FOREIGN KEY (job_role_id) REFERENCES job_roles(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS user_sessions (
    jti TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('candidate', 'hr_admin')),
    user_agent TEXT NOT NULL DEFAULT '',
    ip_address TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    expires_at INTEGER NOT NULL,
    revoked INTEGER NOT NULL DEFAULT 0
  );

  CREATE INDEX IF NOT EXISTS idx_resumes_user_id ON resumes(user_id);
  CREATE INDEX IF NOT EXISTS idx_resumes_score ON resumes(overall_score);
  CREATE INDEX IF NOT EXISTS idx_applications_user_id ON applications(user_id);
  CREATE INDEX IF NOT EXISTS idx_applications_job_id ON applications(job_role_id);
  CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON notifications(recipient_role, recipient_user_id, is_read);
  CREATE INDEX IF NOT EXISTS idx_activity_user_id ON activity_logs(user_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_interviews_user_date ON interviews(user_id, scheduled_date);
  CREATE INDEX IF NOT EXISTS idx_sessions_user ON user_sessions(user_id, revoked);
`);

// Seed open job requisitions (positions only—never fake candidates or fake scores)
const roleCountRow = db.prepare(`SELECT COUNT(*) AS cnt FROM job_roles`).get() as { cnt: number };
if (roleCountRow.cnt === 0) {
  const insertRole = db.prepare(
    `INSERT INTO job_roles (title, department, location, employment_type, description, required_skills)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  const initialRoles = [
    {
      title: 'Full Stack Software Engineer',
      department: 'Product Engineering',
      location: 'Remote / Hybrid',
      employment_type: 'Full-time',
      description:
        'Build responsive web interfaces and scalable API services powering enterprise workflows.',
      required_skills: ['TypeScript', 'React', 'Node.js', 'SQL', 'HTML/CSS', 'REST APIs', 'Git'],
    },
    {
      title: 'AI & NLP Platform Engineer',
      department: 'Applied AI',
      location: 'San Francisco / Remote',
      employment_type: 'Full-time',
      description:
        'Design and optimize text extraction, entity recognition, and machine learning scoring pipelines.',
      required_skills: [
        'Python',
        'NLP',
        'Machine Learning',
        'Deep Learning',
        'PyTorch',
        'TensorFlow',
        'Flask',
      ],
    },
    {
      title: 'Backend Cloud Systems Engineer',
      department: 'Infrastructure',
      location: 'New York / Hybrid',
      employment_type: 'Full-time',
      description:
        'Architect reliable microservices, container orchestration, and automated deployment pipelines.',
      required_skills: ['Python', 'Java', 'Docker', 'Kubernetes', 'AWS', 'Linux', 'SQL', 'REST APIs'],
    },
    {
      title: 'Enterprise Java & Spring Developer',
      department: 'Core Services',
      location: 'Austin / Hybrid',
      employment_type: 'Full-time',
      description:
        'Develop high-throughput backend APIs and data persistence services for enterprise clients.',
      required_skills: ['Java', 'Spring Boot', 'SQL', 'REST APIs', 'Docker', 'Git'],
    },
  ];

  const tx = db.transaction(() => {
    for (const r of initialRoles) {
      insertRole.run(
        r.title,
        r.department,
        r.location,
        r.employment_type,
        r.description,
        JSON.stringify(r.required_skills)
      );
    }
  });
  tx();
}

// Backfill activity_logs for any existing real resumes created before timeline tracking existed
const existingResumesWithoutLog = db
  .prepare(
    `SELECT r.id, r.user_id, r.file_name, r.overall_score, r.created_at
     FROM resumes r
     WHERE NOT EXISTS (
       SELECT 1 FROM activity_logs a
       WHERE a.user_id = r.user_id AND a.event_type = 'resume_uploaded' AND a.description LIKE '%' || r.file_name || '%'
     )`
  )
  .all() as { id: number; user_id: number; file_name: string; overall_score: number; created_at: string }[];

if (existingResumesWithoutLog.length > 0) {
  const insertActivity = db.prepare(
    `INSERT INTO activity_logs (user_id, actor_role, event_type, title, description, created_at)
     VALUES (?, 'candidate', 'resume_uploaded', ?, ?, ?)`
  );
  const backfillTx = db.transaction(() => {
    for (const r of existingResumesWithoutLog) {
      insertActivity.run(
        r.user_id,
        'Resume Analyzed',
        `Uploaded ${r.file_name} — scored ${r.overall_score}/100 across 4 NLP dimensions.`,
        r.created_at
      );
    }
  });
  backfillTx();
}

try {
  db.prepare(
    `UPDATE users SET email = LOWER(TRIM(email)) WHERE email != LOWER(TRIM(email))`
  ).run();
} catch {
  // Ignore if normalizing would collide with a pre-existing normalized duplicate
}

db.prepare(
  `INSERT OR IGNORE INTO candidate_profiles (user_id)
   SELECT id FROM users WHERE role = 'candidate'`
).run();

export interface DbUser {
  id: number;
  full_name: string;
  email: string;
  password_hash: string;
  role: 'candidate' | 'hr_admin';
  reset_code_hash: string | null;
  reset_expires_at: number | null;
  created_at: string;
}

export interface DbResume {
  id: number;
  user_id: number;
  file_name: string;
  file_type: string;
  file_size: number;
  raw_text: string;
  extracted_name: string;
  extracted_email: string;
  extracted_phone: string;
  technical_skills: string;
  missing_skills: string;
  overall_score: number;
  impact_score: number;
  brevity_score: number;
  style_score: number;
  soft_skills_score: number;
  word_count: number;
  suggestions: string;
  candidate_status: string;
  created_at: string;
}

export interface DbCandidateProfile {
  user_id: number;
  headline: string;
  location: string;
  phone: string;
  summary: string;
  education_json: string;
  experience_json: string;
  linkedin_url: string;
  github_url: string;
  updated_at: string;
}

export interface DbJobRole {
  id: number;
  title: string;
  department: string;
  location: string;
  employment_type: string;
  description: string;
  required_skills: string;
  is_active: number;
  created_at: string;
}

export interface DbApplication {
  id: number;
  user_id: number;
  resume_id: number;
  job_role_id: number;
  match_score: number;
  matched_skills: string;
  status: string;
  hr_notes: string;
  created_at: string;
  updated_at: string;
}

export interface DbNotification {
  id: number;
  recipient_user_id: number | null;
  recipient_role: 'candidate' | 'hr_admin';
  title: string;
  message: string;
  category: string;
  is_read: number;
  created_at: string;
}

export interface DbActivityLog {
  id: number;
  user_id: number;
  actor_role: string;
  event_type: string;
  title: string;
  description: string;
  created_at: string;
}

export interface DbInterview {
  id: number;
  user_id: number;
  resume_id: number;
  job_role_id: number | null;
  scheduled_date: string;
  scheduled_time: string;
  duration_minutes: number;
  interview_type: string;
  meeting_link: string;
  interviewer_name: string;
  status: 'Scheduled' | 'Completed' | 'Rescheduled' | 'Cancelled';
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface DbUserSession {
  jti: string;
  user_id: number;
  role: 'candidate' | 'hr_admin';
  user_agent: string;
  ip_address: string;
  created_at: string;
  expires_at: number;
  revoked: number;
}

