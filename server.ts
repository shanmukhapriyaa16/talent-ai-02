import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import crypto from 'crypto';
import { createServer as createViteServer } from 'vite';
import {
  db,
  type DbActivityLog,
  type DbApplication,
  type DbCandidateProfile,
  type DbInterview,
  type DbJobRole,
  type DbNotification,
  type DbResume,
  type DbUser,
} from './server/db.ts';
import {
  hashPassword,
  hashTokenCode,
  listActiveSessionsForUser,
  requireAuth,
  requireRole,
  revokeOtherSessionsForUser,
  revokeSessionByJti,
  signAuthToken,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth.ts';
import {
  analyzeResumeText,
  computeJobMatchScore,
  computeSkillGapAnalysis,
  extractProfileInsights,
  extractResumeText,
  TECHNICAL_SKILLS_24,
} from './server/nlp.ts';
import { isEmailConfigured, sendCandidateStatusEmail } from './server/mailer.ts';
import { buildCandidateScorecardPdf, buildExecutiveReportPdf } from './server/pdfReport.ts';

const PORT = 3000;
const app = express();

app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
});

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function serializeResume(row: DbResume & { account_email?: string; account_name?: string }) {
  const technicalSkills = JSON.parse(row.technical_skills) as string[];
  return {
    id: row.id,
    userId: row.user_id,
    accountName: row.account_name ?? row.extracted_name,
    accountEmail: row.account_email ?? row.extracted_email,
    fileName: row.file_name,
    fileType: row.file_type,
    fileSize: row.file_size,
    extractedName: row.extracted_name,
    extractedEmail: row.extracted_email,
    extractedPhone: row.extracted_phone,
    technicalSkills,
    missingSkills: JSON.parse(row.missing_skills) as string[],
    skillGap: computeSkillGapAnalysis(technicalSkills),
    overallScore: row.overall_score,
    impactScore: row.impact_score,
    brevityScore: row.brevity_score,
    styleScore: row.style_score,
    softSkillsScore: row.soft_skills_score,
    wordCount: row.word_count,
    suggestions: JSON.parse(row.suggestions) as string[],
    candidateStatus: row.candidate_status,
    createdAt: row.created_at,
  };
}

function sessionMeta(req: Request) {
  return {
    userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '',
    ipAddress: req.ip || '',
  };
}

function isHrEnvConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length >= 1);
}

function hasHrAccountInDb(): boolean {
  const row = db.prepare(`SELECT id FROM users WHERE role = 'hr_admin' LIMIT 1`).get() as
    | { id: number }
    | undefined;
  return Boolean(row);
}

function escapeCsvCell(value: string | number): string {
  const raw = String(value ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

// ---------- Public Platform Overview Stats ----------
app.get('/api/platform-stats', (_req: Request, res: Response) => {
  const counts = db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM users WHERE role = 'candidate') AS totalCandidates,
        (SELECT COUNT(*) FROM resumes) AS totalResumes,
        (SELECT COALESCE(ROUND(AVG(overall_score), 1), 0) FROM resumes) AS avgScore`
    )
    .get() as { totalCandidates: number; totalResumes: number; avgScore: number };

  res.json({
    totalCandidates: counts.totalCandidates,
    totalResumes: counts.totalResumes,
    avgScore: counts.avgScore,
    skillsTracked: TECHNICAL_SKILLS_24.length,
    dimensionsTracked: 4,
  });
});

// ---------- Candidate Authentication ----------
app.post('/api/auth/candidate/register', (req: Request, res: Response) => {
  const fullName = String(req.body?.fullName ?? '').trim();
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');

  if (fullName.length < 2 || fullName.length > 80) {
    res.status(400).json({ error: 'Please enter your full name (2–80 characters).' });
    return;
  }
  if (!EMAIL_REGEX.test(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    return;
  }

  const existing = db
    .prepare(`SELECT id, role FROM users WHERE LOWER(TRIM(email)) = ?`)
    .get(email) as { id: number; role: string } | undefined;
  if (existing) {
    res.status(409).json({
      error:
        existing.role === 'hr_admin'
          ? 'This email belongs to an HR Admin account. Please sign in through the HR Admin Portal.'
          : 'An account with this email already exists. Please sign in instead.',
    });
    return;
  }

  const passwordHash = hashPassword(password);
  const registerTx = db.transaction(() => {
    const info = db
      .prepare(`INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, 'candidate')`)
      .run(fullName, email, passwordHash);
    const newUserId = Number(info.lastInsertRowid);
    db.prepare(`INSERT OR IGNORE INTO candidate_profiles (user_id) VALUES (?)`).run(newUserId);
    db.prepare(
      `INSERT INTO activity_logs (user_id, actor_role, event_type, title, description)
       VALUES (?, 'candidate', 'account_created', 'Account Created', 'Registered Candidate Portal account on TalentAI.')`
    ).run(newUserId);
    return newUserId;
  });

  const user = {
    id: registerTx(),
    email,
    fullName,
    role: 'candidate' as const,
  };
  const token = signAuthToken(user, sessionMeta(req));
  res.status(201).json({ token, user });
});

app.post('/api/auth/candidate/login', (req: Request, res: Response) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');

  if (!EMAIL_REGEX.test(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (!password) {
    res.status(400).json({ error: 'Please enter your password.' });
    return;
  }

  const row = db
    .prepare(`SELECT * FROM users WHERE LOWER(TRIM(email)) = ?`)
    .get(email) as DbUser | undefined;

  if (!row) {
    res.status(404).json({
      error: 'No Candidate account found for this email. Please click Sign Up to register first.',
    });
    return;
  }

  if (row.role !== 'candidate') {
    res.status(403).json({
      error: 'This email belongs to an HR Admin account. Please sign in through the HR Admin Portal.',
    });
    return;
  }

  if (!verifyPassword(password, row.password_hash)) {
    res.status(401).json({
      error: 'Incorrect password. Please double-check your password or use Forgot Password.',
    });
    return;
  }

  const user = {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role: 'candidate' as const,
  };
  const token = signAuthToken(user, sessionMeta(req));
  res.json({ token, user });
});

app.post('/api/auth/candidate/forgot-password', (req: Request, res: Response) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  if (!EMAIL_REGEX.test(email)) {
    res.status(400).json({ error: 'Please enter a valid account email.' });
    return;
  }

  const row = db
    .prepare(`SELECT id, role FROM users WHERE LOWER(TRIM(email)) = ? AND role = 'candidate'`)
    .get(email) as { id: number; role: string } | undefined;

  if (!row) {
    res.status(404).json({ error: 'No candidate account found for that email address.' });
    return;
  }

  const code = String(crypto.randomInt(100000, 999999));
  const codeHash = hashTokenCode(code);
  const expiresAt = Date.now() + 15 * 60 * 1000;

  db.prepare(`UPDATE users SET reset_code_hash = ?, reset_expires_at = ? WHERE id = ?`).run(
    codeHash,
    expiresAt,
    row.id
  );

  res.json({
    message: '6-digit verification code generated (valid for 15 minutes).',
    verificationCode: code,
  });
});

app.post('/api/auth/candidate/reset-password', (req: Request, res: Response) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const code = String(req.body?.code ?? '').trim();
  const newPassword = String(req.body?.newPassword ?? '');

  if (!EMAIL_REGEX.test(email) || !code || newPassword.length < 8) {
    res.status(400).json({
      error: 'Valid email, 6-digit verification code, and new password (8+ chars) are required.',
    });
    return;
  }

  const row = db
    .prepare(`SELECT * FROM users WHERE LOWER(TRIM(email)) = ? AND role = 'candidate'`)
    .get(email) as DbUser | undefined;

  if (!row || !row.reset_code_hash || !row.reset_expires_at) {
    res.status(400).json({ error: 'No active password reset request for this email.' });
    return;
  }
  if (Date.now() > row.reset_expires_at) {
    res.status(400).json({ error: 'Verification code has expired. Please request a new one.' });
    return;
  }
  if (hashTokenCode(code) !== row.reset_code_hash) {
    res.status(400).json({ error: 'Invalid verification code.' });
    return;
  }

  const newHash = hashPassword(newPassword);
  db.prepare(
    `UPDATE users SET password_hash = ?, reset_code_hash = NULL, reset_expires_at = NULL WHERE id = ?`
  ).run(newHash, row.id);

  res.json({ message: 'Password updated successfully. You may now sign in.' });
});

// ---------- HR Admin Authentication ----------
app.get('/api/auth/hr/status', (_req: Request, res: Response) => {
  res.json({
    configured: isHrEnvConfigured() || hasHrAccountInDb(),
  });
});

app.post('/api/auth/hr/setup', (req: Request, res: Response) => {
  if (isHrEnvConfigured() || hasHrAccountInDb()) {
    res.status(409).json({
      error: 'HR Admin credentials have already been configured. Please sign in normally.',
    });
    return;
  }

  const fullName = String(req.body?.fullName ?? '').trim();
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');

  if (fullName.length < 2 || fullName.length > 80) {
    res.status(400).json({ error: 'Please enter the HR Admin full name (2–80 characters).' });
    return;
  }
  if (!EMAIL_REGEX.test(email)) {
    res.status(400).json({ error: 'Please enter a valid corporate HR email address.' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Admin password must be at least 8 characters long.' });
    return;
  }

  const existing = db
    .prepare(`SELECT id FROM users WHERE LOWER(TRIM(email)) = ?`)
    .get(email);
  if (existing) {
    res.status(409).json({ error: 'This email is already registered as a candidate account.' });
    return;
  }

  const passwordHash = hashPassword(password);
  const setupTx = db.transaction(() => {
    if (hasHrAccountInDb()) {
      return null;
    }
    const info = db
      .prepare(`INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, 'hr_admin')`)
      .run(fullName, email, passwordHash);
    return Number(info.lastInsertRowid);
  });

  const adminId = setupTx();
  if (!adminId) {
    res.status(409).json({ error: 'HR Admin account was already claimed.' });
    return;
  }

  const user = {
    id: adminId,
    email,
    fullName,
    role: 'hr_admin' as const,
  };
  const token = signAuthToken(user, sessionMeta(req));
  res.status(201).json({ token, user });
});

app.post('/api/auth/hr/login', (req: Request, res: Response) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');

  if (!EMAIL_REGEX.test(email)) {
    res.status(400).json({ error: 'Please enter a valid HR email address.' });
    return;
  }
  if (!password) {
    res.status(400).json({ error: 'Please enter the HR Admin password.' });
    return;
  }

  const row = db
    .prepare(`SELECT * FROM users WHERE LOWER(TRIM(email)) = ?`)
    .get(email) as DbUser | undefined;

  // Check optional environment-configured HR admin passcode override
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  const envEmail = (process.env.ADMIN_EMAIL?.trim() || 'hr@gmail.com').toLowerCase();
  if (envPass && email === envEmail) {
    const passBuf = Buffer.from(password);
    const envBuf = Buffer.from(envPass);
    if (passBuf.length === envBuf.length && crypto.timingSafeEqual(passBuf, envBuf)) {
      const user = {
        id: row?.role === 'hr_admin' ? row.id : 0,
        email: row?.role === 'hr_admin' ? row.email : envEmail,
        fullName: row?.role === 'hr_admin' ? row.full_name : 'HR Administrator',
        role: 'hr_admin' as const,
      };
      const token = signAuthToken(user, sessionMeta(req));
      res.json({ token, user });
      return;
    }
  }

  if (!row) {
    res.status(404).json({
      error: 'No HR Administrator account found for this email.',
    });
    return;
  }

  if (row.role !== 'hr_admin') {
    res.status(403).json({
      error: 'This email belongs to a Candidate account. Please use the Candidate Portal instead.',
    });
    return;
  }

  if (!verifyPassword(password, row.password_hash)) {
    res.status(401).json({
      error: 'Incorrect HR Admin password. Please verify and try again.',
    });
    return;
  }

  const user = {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role: 'hr_admin' as const,
  };
  const token = signAuthToken(user, sessionMeta(req));
  res.json({ token, user });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  res.json({ user: req.user });
});

app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  if (req.user?.jti) {
    revokeSessionByJti(req.user.jti);
  }
  res.json({ loggedOut: true });
});

app.get('/api/auth/sessions', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const rows = listActiveSessionsForUser(req.user!.id);
  res.json({
    sessions: rows.map((s) => ({
      jti: s.jti,
      userAgent: s.user_agent || 'Web Browser Session',
      ipAddress: s.ip_address || 'Unknown IP',
      createdAt: s.created_at,
      expiresAt: s.expires_at,
      isCurrent: s.jti === req.user!.jti,
    })),
    emailConfigured: req.user!.role === 'hr_admin' ? isEmailConfigured() : undefined,
  });
});

app.post('/api/auth/sessions/revoke-others', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user?.jti) {
    res.status(400).json({ error: 'Active session identifier unavailable.' });
    return;
  }
  const revokedCount = revokeOtherSessionsForUser(req.user.id, req.user.jti);
  res.json({ revokedCount });
});

app.delete('/api/auth/sessions/:jti', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const jti = String(req.params.jti ?? '').trim();
  if (!jti) {
    res.status(400).json({ error: 'Session ID required.' });
    return;
  }
  const row = db
    .prepare(`SELECT jti FROM user_sessions WHERE jti = ? AND user_id = ?`)
    .get(jti, req.user!.id) as { jti: string } | undefined;

  if (!row) {
    res.status(404).json({ error: 'Session not found.' });
    return;
  }
  revokeSessionByJti(jti);
  res.json({ revoked: true, selfRevoked: jti === req.user!.jti });
});

// ---------- Candidate Resume Upload & Analysis ----------
app.post(
  '/api/resumes/upload',
  requireRole('candidate'),
  upload.single('resume'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Please select a PDF, DOCX, or TXT resume file.' });
        return;
      }

      const ext = path.extname(file.originalname).toLowerCase().replace('.', '');
      if (ext !== 'pdf' && ext !== 'docx' && ext !== 'txt') {
        res.status(400).json({ error: 'Unsupported format. Please upload a PDF, DOCX, or TXT file.' });
        return;
      }

      const rawText = await extractResumeText(file.buffer, ext);
      if (!rawText || rawText.trim().length < 30) {
        res.status(400).json({
          error:
            'Could not extract readable text from this file. Ensure the PDF/DOCX contains selectable text (not a scanned image).',
        });
        return;
      }

      const analysis = analyzeResumeText(rawText, req.user!.fullName);
      const info = db
        .prepare(
          `INSERT INTO resumes (
            user_id, file_name, file_type, file_size, raw_text,
            extracted_name, extracted_email, extracted_phone,
            technical_skills, missing_skills,
            overall_score, impact_score, brevity_score, style_score, soft_skills_score,
            word_count, suggestions, candidate_status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'New')`
        )
        .run(
          req.user!.id,
          file.originalname.slice(0, 160),
          ext,
          file.size,
          analysis.rawText,
          analysis.extractedName,
          analysis.extractedEmail,
          analysis.extractedPhone,
          JSON.stringify(analysis.technicalSkills),
          JSON.stringify(analysis.missingSkills),
          analysis.overallScore,
          analysis.impactScore,
          analysis.brevityScore,
          analysis.styleScore,
          analysis.softSkillsScore,
          analysis.wordCount,
          JSON.stringify(analysis.suggestions)
        );

      const inserted = db
        .prepare(`SELECT * FROM resumes WHERE id = ?`)
        .get(Number(info.lastInsertRowid)) as DbResume;

      // Auto-populate candidate profile insights if profile is empty or missing
      const insights = extractProfileInsights(analysis.rawText);
      const existingProfile = db
        .prepare(`SELECT * FROM candidate_profiles WHERE user_id = ?`)
        .get(req.user!.id) as DbCandidateProfile | undefined;

      if (!existingProfile) {
        db.prepare(
          `INSERT INTO candidate_profiles (
            user_id, headline, phone, summary, education_json, experience_json, linkedin_url, github_url
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          req.user!.id,
          insights.experience[0]?.role || 'Software Professional',
          analysis.extractedPhone !== 'Not detected' ? analysis.extractedPhone : '',
          `Analyzed ${analysis.wordCount}-word resume matching ${analysis.technicalSkills.length} of 24 core technical skills.`,
          JSON.stringify(insights.education),
          JSON.stringify(insights.experience),
          insights.linkedinUrl,
          insights.githubUrl
        );
      } else {
        const nextPhone =
          existingProfile.phone ||
          (analysis.extractedPhone !== 'Not detected' ? analysis.extractedPhone : '');
        const existingEdu = JSON.parse(existingProfile.education_json) as unknown[];
        const existingExp = JSON.parse(existingProfile.experience_json) as unknown[];
        db.prepare(
          `UPDATE candidate_profiles
           SET phone = ?,
               education_json = ?,
               experience_json = ?,
               linkedin_url = COALESCE(NULLIF(linkedin_url, ''), ?),
               github_url = COALESCE(NULLIF(github_url, ''), ?),
               updated_at = datetime('now')
           WHERE user_id = ?`
        ).run(
          nextPhone,
          JSON.stringify(existingEdu.length > 0 ? existingEdu : insights.education),
          JSON.stringify(existingExp.length > 0 ? existingExp : insights.experience),
          insights.linkedinUrl,
          insights.githubUrl,
          req.user!.id
        );
      }

      // Log activity timeline & send notifications to Candidate + HR Admin
      db.prepare(
        `INSERT INTO activity_logs (user_id, actor_role, event_type, title, description)
         VALUES (?, 'candidate', 'resume_uploaded', ?, ?)`
      ).run(
        req.user!.id,
        'Resume Uploaded & Analyzed',
        `Uploaded ${file.originalname.slice(0, 160)} — Talent Score ${analysis.overallScore}/100 (${analysis.technicalSkills.length}/24 skills).`
      );

      db.prepare(
        `INSERT INTO notifications (recipient_user_id, recipient_role, title, message, category)
         VALUES (?, 'candidate', ?, ?, 'upload')`
      ).run(
        req.user!.id,
        'Resume Analysis Complete',
        `${file.originalname.slice(0, 120)} scored ${analysis.overallScore}/100 with ${analysis.technicalSkills.length} matched technical skills.`
      );

      db.prepare(
        `INSERT INTO notifications (recipient_user_id, recipient_role, title, message, category)
         VALUES (NULL, 'hr_admin', ?, ?, 'upload')`
      ).run(
        'New Candidate Resume Submitted',
        `${analysis.extractedName} uploaded ${file.originalname.slice(0, 120)} (Score: ${analysis.overallScore}/100).`
      );

      res.status(201).json({ resume: serializeResume(inserted) });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to parse resume file.';
      res.status(500).json({ error: `Resume analysis error: ${message}` });
    }
  }
);

app.get('/api/resumes/my', requireRole('candidate'), (req: AuthenticatedRequest, res: Response) => {
  const rows = db
    .prepare(`SELECT * FROM resumes WHERE user_id = ? ORDER BY datetime(created_at) DESC, id DESC`)
    .all(req.user!.id) as DbResume[];

  res.json({ resumes: rows.map((row) => serializeResume(row)) });
});

app.get('/api/resumes/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid resume identifier.' });
    return;
  }

  const row = db
    .prepare(
      `SELECT r.*, u.email AS account_email, u.full_name AS account_name
       FROM resumes r
       JOIN users u ON u.id = r.user_id
       WHERE r.id = ?`
    )
    .get(id) as (DbResume & { account_email: string; account_name: string }) | undefined;

  if (!row) {
    res.status(404).json({ error: 'Resume record not found.' });
    return;
  }

  if (req.user!.role !== 'hr_admin' && row.user_id !== req.user!.id) {
    res.status(403).json({ error: 'You do not have permission to view this resume.' });
    return;
  }

  res.json({ resume: serializeResume(row) });
});

app.delete('/api/resumes/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid resume identifier.' });
    return;
  }

  const row = db.prepare(`SELECT id, user_id, file_name FROM resumes WHERE id = ?`).get(id) as
    | { id: number; user_id: number; file_name: string }
    | undefined;

  if (!row) {
    res.status(404).json({ error: 'Resume record not found.' });
    return;
  }

  if (req.user!.role !== 'hr_admin' && row.user_id !== req.user!.id) {
    res.status(403).json({ error: 'You do not have permission to delete this resume.' });
    return;
  }

  db.prepare(`DELETE FROM resumes WHERE id = ?`).run(id);
  db.prepare(
    `INSERT INTO activity_logs (user_id, actor_role, event_type, title, description)
     VALUES (?, ?, 'resume_deleted', 'Resume Removed', ?)`
  ).run(row.user_id, req.user!.role, `Removed resume ${row.file_name} from workspace history.`);

  res.json({ deleted: true });
});

// ---------- HR Admin Analytics & Candidate Management ----------
function computeHrLeaderboard() {
  const candidates = db
    .prepare(
      `SELECT u.id AS user_id, u.full_name, u.email,
              r.id AS resume_id, r.extracted_name, r.file_name, r.overall_score,
              r.impact_score, r.brevity_score, r.style_score, r.soft_skills_score,
              r.technical_skills, r.candidate_status, r.created_at
       FROM users u
       JOIN resumes r ON r.id = (
         SELECT r2.id FROM resumes r2
         WHERE r2.user_id = u.id
         ORDER BY r2.overall_score DESC, datetime(r2.created_at) DESC
         LIMIT 1
       )
       WHERE u.role = 'candidate'`
    )
    .all() as {
    user_id: number;
    full_name: string;
    email: string;
    resume_id: number;
    extracted_name: string;
    file_name: string;
    overall_score: number;
    impact_score: number;
    brevity_score: number;
    style_score: number;
    soft_skills_score: number;
    technical_skills: string;
    candidate_status: string;
    created_at: string;
  }[];

  const ranked = candidates.map((c) => {
    const bestApp = db
      .prepare(
        `SELECT a.match_score, a.status, j.title AS job_title
         FROM applications a
         JOIN job_roles j ON j.id = a.job_role_id
         WHERE a.user_id = ?
         ORDER BY a.match_score DESC, datetime(a.updated_at) DESC
         LIMIT 1`
      )
      .get(c.user_id) as { match_score: number; status: string; job_title: string } | undefined;

    const skills = JSON.parse(c.technical_skills) as string[];
    const score = bestApp ? bestApp.match_score : c.overall_score;
    return {
      userId: c.user_id,
      resumeId: c.resume_id,
      candidateName: c.extracted_name || c.full_name,
      email: c.email,
      score,
      resumeScore: c.overall_score,
      scoreBasis: bestApp ? 'Job Match Score' : 'AI Resume Score',
      matchedRole: bestApp ? bestApp.job_title : c.file_name,
      skillsCount: skills.length,
      technicalSkills: skills,
      status: bestApp ? bestApp.status : c.candidate_status,
      impactScore: c.impact_score,
      brevityScore: c.brevity_score,
      styleScore: c.style_score,
      softSkillsScore: c.soft_skills_score,
    };
  });

  return ranked
    .sort((a, b) => b.score - a.score || b.skillsCount - a.skillsCount)
    .slice(0, 5)
    .map((item, idx) => ({ ...item, rank: idx + 1 }));
}

app.get('/api/hr/analytics', requireRole('hr_admin'), (_req: AuthenticatedRequest, res: Response) => {
  const summary = db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM users WHERE role = 'candidate') AS totalCandidates,
        (SELECT COUNT(*) FROM resumes) AS totalResumes,
        (SELECT COALESCE(ROUND(AVG(overall_score), 1), 0) FROM resumes) AS averageTalentScore,
        (SELECT COALESCE(ROUND(AVG(impact_score), 1), 0) FROM resumes) AS avgImpact,
        (SELECT COALESCE(ROUND(AVG(brevity_score), 1), 0) FROM resumes) AS avgBrevity,
        (SELECT COALESCE(ROUND(AVG(style_score), 1), 0) FROM resumes) AS avgStyle,
        (SELECT COALESCE(ROUND(AVG(soft_skills_score), 1), 0) FROM resumes) AS avgSoftSkills`
    )
    .get() as {
    totalCandidates: number;
    totalResumes: number;
    averageTalentScore: number;
    avgImpact: number;
    avgBrevity: number;
    avgStyle: number;
    avgSoftSkills: number;
  };

  const allResumes = db
    .prepare(`SELECT overall_score, technical_skills, candidate_status FROM resumes`)
    .all() as { overall_score: number; technical_skills: string; candidate_status: string }[];

  const buckets = [
    { label: '0–39', min: 0, max: 39, count: 0 },
    { label: '40–59', min: 40, max: 59, count: 0 },
    { label: '60–79', min: 60, max: 79, count: 0 },
    { label: '80–100', min: 80, max: 100, count: 0 },
  ];

  const skillCounts = new Map<string, number>();
  for (const s of TECHNICAL_SKILLS_24) {
    skillCounts.set(s.name, 0);
  }

  const statusCounts: Record<string, number> = {
    New: 0,
    Reviewed: 0,
    Shortlisted: 0,
    Interview: 0,
    Hired: 0,
  };

  for (const r of allResumes) {
    for (const b of buckets) {
      if (r.overall_score >= b.min && r.overall_score <= b.max) {
        b.count += 1;
        break;
      }
    }
    const parsedSkills = JSON.parse(r.technical_skills) as string[];
    for (const skill of parsedSkills) {
      skillCounts.set(skill, (skillCounts.get(skill) ?? 0) + 1);
    }
    statusCounts[r.candidate_status] = (statusCounts[r.candidate_status] ?? 0) + 1;
  }

  const topSkills = Array.from(skillCounts.entries())
    .map(([skill, count]) => ({ skill, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  const leaderboard = computeHrLeaderboard();
  const scheduledInterviewsCount = (
    db
      .prepare(`SELECT COUNT(*) AS cnt FROM interviews WHERE status IN ('Scheduled', 'Rescheduled')`)
      .get() as { cnt: number }
  ).cnt;

  res.json({
    totalCandidates: summary.totalCandidates,
    totalResumes: summary.totalResumes,
    averageTalentScore: summary.averageTalentScore,
    averageDimensions: {
      impact: summary.avgImpact,
      brevity: summary.avgBrevity,
      style: summary.avgStyle,
      softSkills: summary.avgSoftSkills,
    },
    scoreDistribution: buckets.map(({ label, count }) => ({ label, count })),
    topSkills,
    statusCounts,
    leaderboard,
    scheduledInterviewsCount,
    emailIntegrationConfigured: isEmailConfigured(),
  });
});

app.get('/api/hr/resumes', requireRole('hr_admin'), (req: AuthenticatedRequest, res: Response) => {
  const search = String(req.query.search ?? '').trim().toLowerCase();
  const skillFilter = String(req.query.skill ?? '').trim();
  const statusFilter = String(req.query.status ?? '').trim();
  const fileTypeFilter = String(req.query.fileType ?? '').trim().toLowerCase();
  const minScore = Number(req.query.minScore ?? 0);
  const sortBy = String(req.query.sortBy ?? 'newest').trim();

  const rows = db
    .prepare(
      `SELECT r.*, u.email AS account_email, u.full_name AS account_name
       FROM resumes r
       JOIN users u ON u.id = r.user_id
       ORDER BY datetime(r.created_at) DESC, r.id DESC`
    )
    .all() as (DbResume & { account_email: string; account_name: string })[];

  const filtered = rows
    .map((row) => serializeResume(row))
    .filter((item) => {
      if (minScore > 0 && item.overallScore < minScore) return false;
      if (statusFilter && statusFilter !== 'All' && item.candidateStatus !== statusFilter) return false;
      if (fileTypeFilter && fileTypeFilter !== 'all' && item.fileType.toLowerCase() !== fileTypeFilter) {
        return false;
      }
      if (skillFilter && skillFilter !== 'All' && !item.technicalSkills.includes(skillFilter)) {
        return false;
      }
      if (search) {
        const haystack = [
          item.extractedName,
          item.accountName,
          item.extractedEmail,
          item.accountEmail,
          item.fileName,
          ...item.technicalSkills,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(search)) return false;
      }
      return true;
    });

  filtered.sort((a, b) => {
    switch (sortBy) {
      case 'score_desc':
        return b.overallScore - a.overallScore;
      case 'score_asc':
        return a.overallScore - b.overallScore;
      case 'skills_desc':
        return b.technicalSkills.length - a.technicalSkills.length;
      case 'name_asc':
        return a.extractedName.localeCompare(b.extractedName);
      case 'oldest':
        return a.createdAt.localeCompare(b.createdAt);
      case 'newest':
      default:
        return b.createdAt.localeCompare(a.createdAt) || b.id - a.id;
    }
  });

  res.json({ resumes: filtered });
});

app.patch(
  '/api/hr/resumes/:id/status',
  requireRole('hr_admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    const id = Number(req.params.id);
    const status = String(req.body?.status ?? '').trim();
    const allowed = ['New', 'Reviewed', 'Shortlisted', 'Interview', 'Hired'];

    if (!Number.isInteger(id) || id <= 0 || !allowed.includes(status)) {
      res.status(400).json({ error: 'Valid resume ID and status are required.' });
      return;
    }

    const row = db
      .prepare(
        `SELECT r.id, r.user_id, r.file_name, r.candidate_status, r.extracted_name, u.email AS account_email, u.full_name AS account_name
         FROM resumes r
         JOIN users u ON u.id = r.user_id
         WHERE r.id = ?`
      )
      .get(id) as
      | {
          id: number;
          user_id: number;
          file_name: string;
          candidate_status: string;
          extracted_name: string;
          account_email: string;
          account_name: string;
        }
      | undefined;

    if (!row) {
      res.status(404).json({ error: 'Resume not found.' });
      return;
    }

    db.prepare(`UPDATE resumes SET candidate_status = ? WHERE id = ?`).run(status, id);

    db.prepare(
      `INSERT INTO activity_logs (user_id, actor_role, event_type, title, description)
       VALUES (?, 'hr_admin', 'status_changed', ?, ?)`
    ).run(
      row.user_id,
      `Pipeline Status: ${status}`,
      `HR updated ${row.file_name} from ${row.candidate_status} to ${status}.`
    );

    db.prepare(
      `INSERT INTO notifications (recipient_user_id, recipient_role, title, message, category)
       VALUES (?, 'candidate', ?, ?, 'status')`
    ).run(
      row.user_id,
      'Application Pipeline Updated',
      `Your resume (${row.file_name}) moved to stage: ${status}.`
    );

    const emailResult = await sendCandidateStatusEmail({
      to: row.account_email,
      candidateName: row.extracted_name || row.account_name,
      subject: `TalentAI Application Update: Moved to ${status}`,
      headline: `Your recruitment pipeline status is now: ${status}`,
      bodyText: `HR Administration updated your resume (${row.file_name}) from ${row.candidate_status} to ${status}. Sign in to your TalentAI Candidate Dashboard to review details.`,
    });

    res.json({ updated: true, status, emailSent: emailResult.sent });
  }
);

app.get('/api/hr/export.csv', requireRole('hr_admin'), (_req: AuthenticatedRequest, res: Response) => {
  const rows = db
    .prepare(
      `SELECT r.*, u.email AS account_email, u.full_name AS account_name
       FROM resumes r
       JOIN users u ON u.id = r.user_id
       ORDER BY r.overall_score DESC, datetime(r.created_at) DESC`
    )
    .all() as (DbResume & { account_email: string; account_name: string })[];

  const headers = [
    'Resume ID',
    'Candidate Name',
    'Account Name',
    'Extracted Email',
    'Account Email',
    'Phone',
    'File Name',
    'Format',
    'Status',
    'Overall Score',
    'Impact Score',
    'Brevity Score',
    'Style Score',
    'Soft Skills Score',
    'Word Count',
    'Technical Skills Count',
    'Technical Skills',
    'Uploaded At',
  ];

  const lines = [headers.map((h) => escapeCsvCell(h)).join(',')];
  for (const r of rows) {
    const skills = JSON.parse(r.technical_skills) as string[];
    lines.push(
      [
        r.id,
        r.extracted_name,
        r.account_name,
        r.extracted_email,
        r.account_email,
        r.extracted_phone,
        r.file_name,
        r.file_type.toUpperCase(),
        r.candidate_status,
        r.overall_score,
        r.impact_score,
        r.brevity_score,
        r.style_score,
        r.soft_skills_score,
        r.word_count,
        skills.length,
        skills.join('; '),
        r.created_at,
      ]
        .map((val) => escapeCsvCell(val))
        .join(',')
    );
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="talentai-candidates-export.csv"');
  res.send(lines.join('\n'));
});

// ---------- Downloadable PDF Reports ----------
app.get('/api/hr/report.pdf', requireRole('hr_admin'), async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const summary = db
      .prepare(
        `SELECT
          (SELECT COUNT(*) FROM users WHERE role = 'candidate') AS totalCandidates,
          (SELECT COUNT(*) FROM resumes) AS totalResumes,
          (SELECT COALESCE(ROUND(AVG(overall_score), 1), 0) FROM resumes) AS averageTalentScore,
          (SELECT COALESCE(ROUND(AVG(impact_score), 1), 0) FROM resumes) AS avgImpact,
          (SELECT COALESCE(ROUND(AVG(brevity_score), 1), 0) FROM resumes) AS avgBrevity,
          (SELECT COALESCE(ROUND(AVG(style_score), 1), 0) FROM resumes) AS avgStyle,
          (SELECT COALESCE(ROUND(AVG(soft_skills_score), 1), 0) FROM resumes) AS avgSoftSkills`
      )
      .get() as {
      totalCandidates: number;
      totalResumes: number;
      averageTalentScore: number;
      avgImpact: number;
      avgBrevity: number;
      avgStyle: number;
      avgSoftSkills: number;
    };

    const rows = db
      .prepare(
        `SELECT r.*, u.email AS account_email, u.full_name AS account_name
         FROM resumes r
         JOIN users u ON u.id = r.user_id
         ORDER BY r.overall_score DESC, datetime(r.created_at) DESC`
      )
      .all() as (DbResume & { account_email: string; account_name: string })[];

    const skillCounts = new Map<string, number>();
    const statusCounts: Record<string, number> = {
      New: 0,
      Reviewed: 0,
      Shortlisted: 0,
      Interview: 0,
      Hired: 0,
    };

    const parsedResumes = rows.map((r) => {
      const skills = JSON.parse(r.technical_skills) as string[];
      for (const s of skills) {
        skillCounts.set(s, (skillCounts.get(s) ?? 0) + 1);
      }
      statusCounts[r.candidate_status] = (statusCounts[r.candidate_status] ?? 0) + 1;
      return {
        id: r.id,
        extractedName: r.extracted_name,
        accountEmail: r.account_email,
        fileName: r.file_name,
        overallScore: r.overall_score,
        impactScore: r.impact_score,
        brevityScore: r.brevity_score,
        styleScore: r.style_score,
        softSkillsScore: r.soft_skills_score,
        candidateStatus: r.candidate_status,
        technicalSkills: skills,
      };
    });

    const topSkills = Array.from(skillCounts.entries())
      .map(([skill, count]) => ({ skill, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    const pdfBuffer = await buildExecutiveReportPdf({
      generatedAt: new Date().toISOString(),
      totalCandidates: summary.totalCandidates,
      totalResumes: summary.totalResumes,
      averageTalentScore: summary.averageTalentScore,
      averageDimensions: {
        impact: summary.avgImpact,
        brevity: summary.avgBrevity,
        style: summary.avgStyle,
        softSkills: summary.avgSoftSkills,
      },
      statusCounts,
      topSkills,
      leaderboard: computeHrLeaderboard(),
      resumes: parsedResumes,
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="talentai-recruitment-report.pdf"');
    res.send(pdfBuffer);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'PDF generation failed.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/resumes/:id/report.pdf', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid resume identifier.' });
      return;
    }

    const row = db.prepare(`SELECT * FROM resumes WHERE id = ?`).get(id) as DbResume | undefined;
    if (!row) {
      res.status(404).json({ error: 'Resume record not found.' });
      return;
    }
    if (req.user!.role !== 'hr_admin' && row.user_id !== req.user!.id) {
      res.status(403).json({ error: 'You do not have permission to download this report.' });
      return;
    }

    const pdfBuffer = await buildCandidateScorecardPdf({
      extractedName: row.extracted_name,
      extractedEmail: row.extracted_email,
      extractedPhone: row.extracted_phone,
      fileName: row.file_name,
      fileType: row.file_type,
      wordCount: row.word_count,
      overallScore: row.overall_score,
      impactScore: row.impact_score,
      brevityScore: row.brevity_score,
      styleScore: row.style_score,
      softSkillsScore: row.soft_skills_score,
      candidateStatus: row.candidate_status,
      technicalSkills: JSON.parse(row.technical_skills) as string[],
      missingSkills: JSON.parse(row.missing_skills) as string[],
      suggestions: JSON.parse(row.suggestions) as string[],
      createdAt: row.created_at,
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="talentai-scorecard-${row.id}.pdf"`
    );
    res.send(pdfBuffer);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'PDF generation failed.';
    res.status(500).json({ error: message });
  }
});

// ---------- Candidate Profile & Activity Timeline ----------
function getCandidateProfilePayload(userId: number) {
  const userRow = db
    .prepare(`SELECT id, full_name, email, created_at FROM users WHERE id = ? AND role = 'candidate'`)
    .get(userId) as { id: number; full_name: string; email: string; created_at: string } | undefined;

  if (!userRow) return null;

  const profileRow = db
    .prepare(`SELECT * FROM candidate_profiles WHERE user_id = ?`)
    .get(userId) as DbCandidateProfile | undefined;

  const latestResume = db
    .prepare(`SELECT * FROM resumes WHERE user_id = ? ORDER BY datetime(created_at) DESC, id DESC LIMIT 1`)
    .get(userId) as DbResume | undefined;

  return {
    userId: userRow.id,
    fullName: userRow.full_name,
    email: userRow.email,
    joinedAt: userRow.created_at,
    headline: profileRow?.headline ?? '',
    location: profileRow?.location ?? '',
    phone:
      profileRow?.phone ||
      (latestResume && latestResume.extracted_phone !== 'Not detected'
        ? latestResume.extracted_phone
        : ''),
    summary: profileRow?.summary ?? '',
    education: profileRow ? (JSON.parse(profileRow.education_json) as unknown[]) : [],
    experience: profileRow ? (JSON.parse(profileRow.experience_json) as unknown[]) : [],
    linkedinUrl: profileRow?.linkedin_url ?? '',
    githubUrl: profileRow?.github_url ?? '',
    updatedAt: profileRow?.updated_at ?? userRow.created_at,
    latestResume: latestResume ? serializeResume(latestResume) : null,
  };
}

app.get('/api/candidate/profile', requireRole('candidate'), (req: AuthenticatedRequest, res: Response) => {
  const payload = getCandidateProfilePayload(req.user!.id);
  if (!payload) {
    res.status(404).json({ error: 'Candidate profile not found.' });
    return;
  }
  res.json({ profile: payload });
});

app.put('/api/candidate/profile', requireRole('candidate'), (req: AuthenticatedRequest, res: Response) => {
  const headline = String(req.body?.headline ?? '').trim().slice(0, 140);
  const location = String(req.body?.location ?? '').trim().slice(0, 100);
  const phone = String(req.body?.phone ?? '').trim().slice(0, 40);
  const summary = String(req.body?.summary ?? '').trim().slice(0, 1200);
  const linkedinUrl = String(req.body?.linkedinUrl ?? '').trim().slice(0, 200);
  const githubUrl = String(req.body?.githubUrl ?? '').trim().slice(0, 200);
  const education = Array.isArray(req.body?.education) ? req.body.education.slice(0, 10) : [];
  const experience = Array.isArray(req.body?.experience) ? req.body.experience.slice(0, 10) : [];

  for (const url of [linkedinUrl, githubUrl]) {
    if (url && !/^https?:\/\//i.test(url)) {
      res.status(400).json({ error: 'Profile URLs must start with http:// or https://.' });
      return;
    }
  }

  db.prepare(
    `INSERT INTO candidate_profiles (
      user_id, headline, location, phone, summary, education_json, experience_json, linkedin_url, github_url, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(user_id) DO UPDATE SET
      headline = excluded.headline,
      location = excluded.location,
      phone = excluded.phone,
      summary = excluded.summary,
      education_json = excluded.education_json,
      experience_json = excluded.experience_json,
      linkedin_url = excluded.linkedin_url,
      github_url = excluded.github_url,
      updated_at = datetime('now')`
  ).run(
    req.user!.id,
    headline,
    location,
    phone,
    summary,
    JSON.stringify(education),
    JSON.stringify(experience),
    linkedinUrl,
    githubUrl
  );

  db.prepare(
    `INSERT INTO activity_logs (user_id, actor_role, event_type, title, description)
     VALUES (?, 'candidate', 'profile_updated', 'Profile Updated', ?)`
  ).run(req.user!.id, `Updated candidate profile${headline ? ` (${headline})` : ''}.`);

  res.json({ profile: getCandidateProfilePayload(req.user!.id) });
});

app.get(
  '/api/hr/candidates/:userId/profile',
  requireRole('hr_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    const userId = Number(req.params.userId);
    if (!Number.isInteger(userId) || userId <= 0) {
      res.status(400).json({ error: 'Invalid candidate identifier.' });
      return;
    }
    const profile = getCandidateProfilePayload(userId);
    if (!profile) {
      res.status(404).json({ error: 'Candidate not found.' });
      return;
    }
    const timeline = db
      .prepare(`SELECT * FROM activity_logs WHERE user_id = ? ORDER BY datetime(created_at) DESC, id DESC LIMIT 30`)
      .all(userId) as DbActivityLog[];
    const applications = db
      .prepare(
        `SELECT a.*, j.title AS job_title, j.department, j.location
         FROM applications a
         JOIN job_roles j ON j.id = a.job_role_id
         WHERE a.user_id = ?
         ORDER BY datetime(a.updated_at) DESC`
      )
      .all(userId);

    res.json({ profile, timeline, applications });
  }
);

app.get('/api/candidate/timeline', requireRole('candidate'), (req: AuthenticatedRequest, res: Response) => {
  const logs = db
    .prepare(
      `SELECT id, user_id, actor_role, event_type, title, description, created_at
       FROM activity_logs
       WHERE user_id = ?
       ORDER BY datetime(created_at) DESC, id DESC
       LIMIT 50`
    )
    .all(req.user!.id) as DbActivityLog[];

  res.json({ timeline: logs });
});

// ---------- Job Roles & Applications Pipeline ----------
app.get('/api/jobs', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const roles = db
    .prepare(`SELECT * FROM job_roles WHERE is_active = 1 ORDER BY datetime(created_at) DESC, id ASC`)
    .all() as DbJobRole[];

  let latestResume: DbResume | undefined;
  const appByJob = new Map<number, { id: number; status: string; matchScore: number; updatedAt: string }>();

  if (req.user!.role === 'candidate') {
    latestResume = db
      .prepare(`SELECT * FROM resumes WHERE user_id = ? ORDER BY datetime(created_at) DESC, id DESC LIMIT 1`)
      .get(req.user!.id) as DbResume | undefined;

    const myApps = db
      .prepare(`SELECT id, job_role_id, status, match_score, updated_at FROM applications WHERE user_id = ?`)
      .all(req.user!.id) as {
      id: number;
      job_role_id: number;
      status: string;
      match_score: number;
      updated_at: string;
    }[];
    for (const a of myApps) {
      appByJob.set(a.job_role_id, {
        id: a.id,
        status: a.status,
        matchScore: a.match_score,
        updatedAt: a.updated_at,
      });
    }
  }

  const candidateSkills = latestResume ? (JSON.parse(latestResume.technical_skills) as string[]) : [];

  const enriched = roles.map((r) => {
    const requiredSkills = JSON.parse(r.required_skills) as string[];
    const match = latestResume
      ? computeJobMatchScore(candidateSkills, latestResume.overall_score, requiredSkills)
      : null;
    const applicationCount = (
      db.prepare(`SELECT COUNT(*) AS cnt FROM applications WHERE job_role_id = ?`).get(r.id) as {
        cnt: number;
      }
    ).cnt;

    return {
      id: r.id,
      title: r.title,
      department: r.department,
      location: r.location,
      employmentType: r.employment_type,
      description: r.description,
      requiredSkills,
      applicationCount,
      matchScore: match ? match.matchScore : null,
      matchedSkills: match ? match.matchedSkills : [],
      missingRequiredSkills: match ? match.missingRequiredSkills : [],
      application: appByJob.get(r.id) ?? null,
      createdAt: r.created_at,
    };
  });

  res.json({ jobs: enriched });
});

app.get(
  '/api/hr/jobs/:jobId/candidates',
  requireRole('hr_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    const jobId = Number(req.params.jobId);
    if (!Number.isInteger(jobId) || jobId <= 0) {
      res.status(400).json({ error: 'Invalid job role ID.' });
      return;
    }

    const job = db
      .prepare(`SELECT * FROM job_roles WHERE id = ? AND is_active = 1`)
      .get(jobId) as DbJobRole | undefined;
    if (!job) {
      res.status(404).json({ error: 'Job role not found.' });
      return;
    }

    const requiredSkills = JSON.parse(job.required_skills) as string[];
    const rows = db
      .prepare(
        `SELECT u.id AS user_id, u.full_name, u.email,
                r.id AS resume_id, r.extracted_name, r.file_name, r.overall_score,
                r.impact_score, r.brevity_score, r.style_score, r.soft_skills_score,
                r.technical_skills, r.candidate_status, r.created_at
         FROM users u
         JOIN resumes r ON r.id = (
           SELECT r2.id FROM resumes r2
           WHERE r2.user_id = u.id
           ORDER BY r2.overall_score DESC, datetime(r2.created_at) DESC
           LIMIT 1
         )
         WHERE u.role = 'candidate'`
      )
      .all() as {
      user_id: number;
      full_name: string;
      email: string;
      resume_id: number;
      extracted_name: string;
      file_name: string;
      overall_score: number;
      impact_score: number;
      brevity_score: number;
      style_score: number;
      soft_skills_score: number;
      technical_skills: string;
      candidate_status: string;
      created_at: string;
    }[];

    const appRows = db
      .prepare(`SELECT id, user_id, status FROM applications WHERE job_role_id = ?`)
      .all(jobId) as { id: number; user_id: number; status: string }[];
    const appByUser = new Map(appRows.map((a) => [a.user_id, a]));

    const candidates = rows
      .map((c) => {
        const candidateSkills = JSON.parse(c.technical_skills) as string[];
        const { matchScore, matchedSkills, missingRequiredSkills } = computeJobMatchScore(
          candidateSkills,
          c.overall_score,
          requiredSkills
        );
        const app = appByUser.get(c.user_id);
        return {
          userId: c.user_id,
          resumeId: c.resume_id,
          candidateName: c.extracted_name || c.full_name,
          email: c.email,
          fileName: c.file_name,
          resumeScore: c.overall_score,
          matchScore,
          matchedSkills,
          missingRequiredSkills,
          skillsCount: candidateSkills.length,
          technicalSkills: candidateSkills,
          candidateStatus: c.candidate_status,
          applicationId: app ? app.id : null,
          applicationStatus: app ? app.status : null,
        };
      })
      .sort((a, b) => b.matchScore - a.matchScore || b.resumeScore - a.resumeScore);

    res.json({
      job: {
        id: job.id,
        title: job.title,
        department: job.department,
        location: job.location,
        employmentType: job.employment_type,
        requiredSkills,
      },
      candidates,
    });
  }
);

app.get('/api/hr/resumes/compare', requireRole('hr_admin'), (req: AuthenticatedRequest, res: Response) => {
  const rawIds = String(req.query.ids ?? '')
    .split(',')
    .map((v) => Number(v.trim()))
    .filter((n) => Number.isInteger(n) && n > 0);

  const uniqueIds = Array.from(new Set(rawIds)).slice(0, 3);
  if (uniqueIds.length < 2) {
    res.status(400).json({ error: 'Select 2 or 3 candidate resumes to compare side by side.' });
    return;
  }

  const placeholders = uniqueIds.map(() => '?').join(',');
  const rows = db
    .prepare(
      `SELECT r.*, u.email AS account_email, u.full_name AS account_name,
              cp.headline, cp.location, cp.education_json, cp.experience_json
       FROM resumes r
       JOIN users u ON u.id = r.user_id
       LEFT JOIN candidate_profiles cp ON cp.user_id = r.user_id
       WHERE r.id IN (${placeholders})`
    )
    .all(...uniqueIds) as (DbResume & {
    account_email: string;
    account_name: string;
    headline: string | null;
    location: string | null;
    education_json: string | null;
    experience_json: string | null;
  })[];

  const byId = new Map(rows.map((r) => [r.id, r]));
  const ordered = uniqueIds
    .map((id) => byId.get(id))
    .filter((r): r is NonNullable<typeof r> => Boolean(r))
    .map((r) => ({
      ...serializeResume(r),
      headline: r.headline ?? '',
      location: r.location ?? '',
      education: r.education_json ? (JSON.parse(r.education_json) as unknown[]) : [],
      experience: r.experience_json ? (JSON.parse(r.experience_json) as unknown[]) : [],
    }));

  res.json({ items: ordered });
});

app.post('/api/jobs', requireRole('hr_admin'), (req: AuthenticatedRequest, res: Response) => {
  const title = String(req.body?.title ?? '').trim();
  const department = String(req.body?.department ?? '').trim();
  const location = String(req.body?.location ?? '').trim();
  const employmentType = String(req.body?.employmentType ?? 'Full-time').trim();
  const description = String(req.body?.description ?? '').trim();
  const requiredSkills = Array.isArray(req.body?.requiredSkills)
    ? req.body.requiredSkills.map((s: unknown) => String(s).trim()).filter(Boolean)
    : [];

  if (title.length < 3 || department.length < 2 || location.length < 2 || requiredSkills.length === 0) {
    res.status(400).json({
      error: 'Title, department, location, and at least 1 required technical skill are required.',
    });
    return;
  }

  const info = db
    .prepare(
      `INSERT INTO job_roles (title, department, location, employment_type, description, required_skills)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(title, department, location, employmentType, description, JSON.stringify(requiredSkills));

  res.status(201).json({
    job: {
      id: Number(info.lastInsertRowid),
      title,
      department,
      location,
      employmentType,
      description,
      requiredSkills,
    },
  });
});

app.post(
  '/api/candidate/applications',
  requireRole('candidate'),
  (req: AuthenticatedRequest, res: Response) => {
    const jobRoleId = Number(req.body?.jobRoleId);
    const requestedResumeId = req.body?.resumeId ? Number(req.body.resumeId) : null;

    if (!Number.isInteger(jobRoleId) || jobRoleId <= 0) {
      res.status(400).json({ error: 'Valid job role ID is required.' });
      return;
    }

    const job = db
      .prepare(`SELECT * FROM job_roles WHERE id = ? AND is_active = 1`)
      .get(jobRoleId) as DbJobRole | undefined;
    if (!job) {
      res.status(404).json({ error: 'Job role not found.' });
      return;
    }

    const resume = requestedResumeId
      ? (db
          .prepare(`SELECT * FROM resumes WHERE id = ? AND user_id = ?`)
          .get(requestedResumeId, req.user!.id) as DbResume | undefined)
      : (db
          .prepare(`SELECT * FROM resumes WHERE user_id = ? ORDER BY datetime(created_at) DESC, id DESC LIMIT 1`)
          .get(req.user!.id) as DbResume | undefined);

    if (!resume) {
      res.status(400).json({
        error: 'Please upload at least one resume before applying to open roles.',
      });
      return;
    }

    const existing = db
      .prepare(`SELECT id FROM applications WHERE user_id = ? AND job_role_id = ?`)
      .get(req.user!.id, jobRoleId);
    if (existing) {
      res.status(409).json({ error: 'You have already applied to this role.' });
      return;
    }

    const requiredSkills = JSON.parse(job.required_skills) as string[];
    const candidateSkills = JSON.parse(resume.technical_skills) as string[];
    const { matchScore, matchedSkills } = computeJobMatchScore(
      candidateSkills,
      resume.overall_score,
      requiredSkills
    );

    const info = db
      .prepare(
        `INSERT INTO applications (user_id, resume_id, job_role_id, match_score, matched_skills, status)
         VALUES (?, ?, ?, ?, ?, 'New')`
      )
      .run(req.user!.id, resume.id, jobRoleId, matchScore, JSON.stringify(matchedSkills));

    db.prepare(
      `INSERT INTO activity_logs (user_id, actor_role, event_type, title, description)
       VALUES (?, 'candidate', 'job_applied', ?, ?)`
    ).run(
      req.user!.id,
      `Applied to ${job.title}`,
      `Submitted ${resume.file_name} with a ${matchScore}% job match score (${matchedSkills.length}/${requiredSkills.length} required skills).`
    );

    db.prepare(
      `INSERT INTO notifications (recipient_user_id, recipient_role, title, message, category)
       VALUES (?, 'candidate', ?, ?, 'application')`
    ).run(
      req.user!.id,
      'Application Submitted',
      `Applied for ${job.title} (${matchScore}% role match).`
    );

    db.prepare(
      `INSERT INTO notifications (recipient_user_id, recipient_role, title, message, category)
       VALUES (NULL, 'hr_admin', ?, ?, 'application')`
    ).run(
      'New Job Application',
      `${resume.extracted_name} applied to ${job.title} (${matchScore}% match score).`
    );

    res.status(201).json({
      application: {
        id: Number(info.lastInsertRowid),
        jobRoleId,
        jobTitle: job.title,
        matchScore,
        matchedSkills,
        status: 'New',
      },
    });
  }
);

app.get(
  '/api/candidate/applications',
  requireRole('candidate'),
  (req: AuthenticatedRequest, res: Response) => {
    const rows = db
      .prepare(
        `SELECT a.*, j.title AS job_title, j.department, j.location, r.file_name
         FROM applications a
         JOIN job_roles j ON j.id = a.job_role_id
         JOIN resumes r ON r.id = a.resume_id
         WHERE a.user_id = ?
         ORDER BY datetime(a.updated_at) DESC, a.id DESC`
      )
      .all(req.user!.id) as {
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
      job_title: string;
      department: string;
      location: string;
      file_name: string;
    }[];

    res.json({
      applications: rows.map((r) => ({
        id: r.id,
        jobRoleId: r.job_role_id,
        jobTitle: r.job_title,
        department: r.department,
        location: r.location,
        resumeId: r.resume_id,
        fileName: r.file_name,
        matchScore: r.match_score,
        matchedSkills: JSON.parse(r.matched_skills) as string[],
        status: r.status,
        hrNotes: r.hr_notes,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
    });
  }
);

app.get('/api/hr/applications', requireRole('hr_admin'), (_req: AuthenticatedRequest, res: Response) => {
  const rows = db
    .prepare(
      `SELECT a.*, j.title AS job_title, j.department,
              u.full_name AS candidate_name, u.email AS candidate_email,
              r.extracted_name, r.file_name, r.overall_score
       FROM applications a
       JOIN job_roles j ON j.id = a.job_role_id
       JOIN users u ON u.id = a.user_id
       JOIN resumes r ON r.id = a.resume_id
       ORDER BY a.match_score DESC, datetime(a.updated_at) DESC`
    )
    .all() as {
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
    job_title: string;
    department: string;
    candidate_name: string;
    candidate_email: string;
    extracted_name: string;
    file_name: string;
    overall_score: number;
  }[];

  res.json({
    applications: rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      resumeId: r.resume_id,
      jobRoleId: r.job_role_id,
      jobTitle: r.job_title,
      department: r.department,
      candidateName: r.extracted_name || r.candidate_name,
      candidateEmail: r.candidate_email,
      fileName: r.file_name,
      resumeScore: r.overall_score,
      matchScore: r.match_score,
      matchedSkills: JSON.parse(r.matched_skills) as string[],
      status: r.status,
      hrNotes: r.hr_notes,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    })),
  });
});

app.patch(
  '/api/hr/applications/:id/status',
  requireRole('hr_admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    const id = Number(req.params.id);
    const status = String(req.body?.status ?? '').trim();
    const hrNotes = req.body?.hrNotes !== undefined ? String(req.body.hrNotes).trim().slice(0, 500) : undefined;
    const allowed = ['New', 'Reviewed', 'Shortlisted', 'Interview', 'Hired'];

    if (!Number.isInteger(id) || id <= 0 || !allowed.includes(status)) {
      res.status(400).json({ error: 'Valid application ID and status are required.' });
      return;
    }

    const row = db
      .prepare(
        `SELECT a.*, j.title AS job_title, u.email AS candidate_email, u.full_name AS candidate_name
         FROM applications a
         JOIN job_roles j ON j.id = a.job_role_id
         JOIN users u ON u.id = a.user_id
         WHERE a.id = ?`
      )
      .get(id) as
      | (DbApplication & { job_title: string; candidate_email: string; candidate_name: string })
      | undefined;

    if (!row) {
      res.status(404).json({ error: 'Application not found.' });
      return;
    }

    db.prepare(
      `UPDATE applications
       SET status = ?, hr_notes = COALESCE(?, hr_notes), updated_at = datetime('now')
       WHERE id = ?`
    ).run(status, hrNotes ?? null, id);

    // Sync resume pipeline status as well
    db.prepare(`UPDATE resumes SET candidate_status = ? WHERE id = ?`).run(status, row.resume_id);

    db.prepare(
      `INSERT INTO activity_logs (user_id, actor_role, event_type, title, description)
       VALUES (?, 'hr_admin', 'status_changed', ?, ?)`
    ).run(
      row.user_id,
      `Application Moved to ${status}`,
      `Application for ${row.job_title} updated from ${row.status} to ${status}.`
    );

    db.prepare(
      `INSERT INTO notifications (recipient_user_id, recipient_role, title, message, category)
       VALUES (?, 'candidate', ?, ?, 'status')`
    ).run(
      row.user_id,
      'Job Application Status Updated',
      `Your application for ${row.job_title} is now in stage: ${status}.`
    );

    const emailResult = await sendCandidateStatusEmail({
      to: row.candidate_email,
      candidateName: row.candidate_name,
      subject: `TalentAI Update: ${row.job_title} Application (${status})`,
      headline: `Your application for ${row.job_title} moved to ${status}`,
      bodyText: `Our recruitment team updated your application for ${row.job_title} from ${row.status} to ${status}. Sign in to your TalentAI portal for next steps.`,
    });

    res.json({ updated: true, status, emailSent: emailResult.sent });
  }
);

// ---------- Interview Scheduling & Calendar ----------
function serializeInterviewRow(
  row: DbInterview & {
    candidate_name: string;
    candidate_email: string;
    file_name: string;
    overall_score: number;
    job_title: string | null;
    department: string | null;
  }
) {
  return {
    id: row.id,
    userId: row.user_id,
    resumeId: row.resume_id,
    jobRoleId: row.job_role_id,
    candidateName: row.candidate_name,
    candidateEmail: row.candidate_email,
    fileName: row.file_name,
    resumeScore: row.overall_score,
    jobTitle: row.job_title ?? 'General Engineering Assessment',
    department: row.department ?? 'Talent Pool',
    scheduledDate: row.scheduled_date,
    scheduledTime: row.scheduled_time,
    durationMinutes: row.duration_minutes,
    interviewType: row.interview_type,
    meetingLink: row.meeting_link,
    interviewerName: row.interviewer_name,
    status: row.status,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

app.get('/api/hr/interviews', requireRole('hr_admin'), (_req: AuthenticatedRequest, res: Response) => {
  const rows = db
    .prepare(
      `SELECT i.*, u.full_name AS candidate_name, u.email AS candidate_email,
              r.file_name, r.overall_score,
              j.title AS job_title, j.department
       FROM interviews i
       JOIN users u ON u.id = i.user_id
       JOIN resumes r ON r.id = i.resume_id
       LEFT JOIN job_roles j ON j.id = i.job_role_id
       ORDER BY i.scheduled_date ASC, i.scheduled_time ASC, i.id DESC`
    )
    .all() as (DbInterview & {
    candidate_name: string;
    candidate_email: string;
    file_name: string;
    overall_score: number;
    job_title: string | null;
    department: string | null;
  })[];

  res.json({
    interviews: rows.map(serializeInterviewRow),
    emailConfigured: isEmailConfigured(),
  });
});

app.post(
  '/api/hr/interviews',
  requireRole('hr_admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = Number(req.body?.userId);
    const requestedResumeId = req.body?.resumeId ? Number(req.body.resumeId) : null;
    const jobRoleId = req.body?.jobRoleId ? Number(req.body.jobRoleId) : null;
    const scheduledDate = String(req.body?.scheduledDate ?? '').trim();
    const scheduledTime = String(req.body?.scheduledTime ?? '').trim();
    const durationMinutes = Number(req.body?.durationMinutes ?? 45);
    const interviewType = String(req.body?.interviewType ?? 'Video').trim();
    const meetingLink = String(req.body?.meetingLink ?? '').trim().slice(0, 240);
    const interviewerName = String(req.body?.interviewerName ?? 'HR Panel').trim().slice(0, 100);
    const notes = String(req.body?.notes ?? '').trim().slice(0, 600);

    if (!Number.isInteger(userId) || userId <= 0) {
      res.status(400).json({ error: 'Valid candidate account is required.' });
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(scheduledDate) || !/^\d{2}:\d{2}$/.test(scheduledTime)) {
      res.status(400).json({ error: 'Valid interview date (YYYY-MM-DD) and time (HH:MM) are required.' });
      return;
    }
    if (!['Video', 'Phone', 'Onsite'].includes(interviewType)) {
      res.status(400).json({ error: 'Interview type must be Video, Phone, or Onsite.' });
      return;
    }
    if (!Number.isInteger(durationMinutes) || durationMinutes < 15 || durationMinutes > 240) {
      res.status(400).json({ error: 'Duration must be between 15 and 240 minutes.' });
      return;
    }
    if (meetingLink && !/^https?:\/\//i.test(meetingLink)) {
      res.status(400).json({ error: 'Meeting link must begin with http:// or https://.' });
      return;
    }

    const candidate = db
      .prepare(`SELECT id, full_name, email FROM users WHERE id = ? AND role = 'candidate'`)
      .get(userId) as { id: number; full_name: string; email: string } | undefined;
    if (!candidate) {
      res.status(404).json({ error: 'Candidate not found.' });
      return;
    }

    const resume = requestedResumeId
      ? (db
          .prepare(`SELECT * FROM resumes WHERE id = ? AND user_id = ?`)
          .get(requestedResumeId, userId) as DbResume | undefined)
      : (db
          .prepare(`SELECT * FROM resumes WHERE user_id = ? ORDER BY datetime(created_at) DESC, id DESC LIMIT 1`)
          .get(userId) as DbResume | undefined);

    if (!resume) {
      res.status(400).json({ error: 'Candidate has no uploaded resume on record.' });
      return;
    }

    let jobTitle = 'General Engineering Assessment';
    if (jobRoleId) {
      const job = db.prepare(`SELECT id, title FROM job_roles WHERE id = ?`).get(jobRoleId) as
        | { id: number; title: string }
        | undefined;
      if (!job) {
        res.status(404).json({ error: 'Selected job role not found.' });
        return;
      }
      jobTitle = job.title;
    }

    const info = db
      .prepare(
        `INSERT INTO interviews (
          user_id, resume_id, job_role_id, scheduled_date, scheduled_time,
          duration_minutes, interview_type, meeting_link, interviewer_name, status, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Scheduled', ?)`
      )
      .run(
        userId,
        resume.id,
        jobRoleId,
        scheduledDate,
        scheduledTime,
        durationMinutes,
        interviewType,
        meetingLink,
        interviewerName || 'HR Panel',
        notes
      );

    // Move pipeline stage to Interview if not already Hired
    if (resume.candidate_status !== 'Hired') {
      db.prepare(`UPDATE resumes SET candidate_status = 'Interview' WHERE id = ?`).run(resume.id);
    }
    if (jobRoleId) {
      db.prepare(
        `UPDATE applications
         SET status = CASE WHEN status = 'Hired' THEN 'Hired' ELSE 'Interview' END,
             updated_at = datetime('now')
         WHERE user_id = ? AND job_role_id = ?`
      ).run(userId, jobRoleId);
    }

    db.prepare(
      `INSERT INTO activity_logs (user_id, actor_role, event_type, title, description)
       VALUES (?, 'hr_admin', 'interview_scheduled', ?, ?)`
    ).run(
      userId,
      `Interview Scheduled (${interviewType})`,
      `${jobTitle} scheduled for ${scheduledDate} at ${scheduledTime} (${durationMinutes} min) with ${interviewerName || 'HR Panel'}.`
    );

    db.prepare(
      `INSERT INTO notifications (recipient_user_id, recipient_role, title, message, category)
       VALUES (?, 'candidate', ?, ?, 'interview')`
    ).run(
      userId,
      'Interview Scheduled',
      `${interviewType} interview for ${jobTitle} on ${scheduledDate} at ${scheduledTime}.`
    );

    const emailResult = await sendCandidateStatusEmail({
      to: candidate.email,
      candidateName: candidate.full_name,
      subject: `TalentAI Interview Invitation: ${jobTitle}`,
      headline: `Your ${interviewType} interview is scheduled for ${scheduledDate} at ${scheduledTime}`,
      bodyText: `Role: ${jobTitle}\nInterviewer: ${interviewerName || 'HR Panel'}\nDuration: ${durationMinutes} minutes${meetingLink ? `\nMeeting Link: ${meetingLink}` : ''}${notes ? `\nNotes: ${notes}` : ''}`,
    });

    const createdRow = db
      .prepare(
        `SELECT i.*, u.full_name AS candidate_name, u.email AS candidate_email,
                r.file_name, r.overall_score,
                j.title AS job_title, j.department
         FROM interviews i
         JOIN users u ON u.id = i.user_id
         JOIN resumes r ON r.id = i.resume_id
         LEFT JOIN job_roles j ON j.id = i.job_role_id
         WHERE i.id = ?`
      )
      .get(Number(info.lastInsertRowid)) as DbInterview & {
      candidate_name: string;
      candidate_email: string;
      file_name: string;
      overall_score: number;
      job_title: string | null;
      department: string | null;
    };

    res.status(201).json({
      interview: serializeInterviewRow(createdRow),
      emailSent: emailResult.sent,
    });
  }
);

app.patch(
  '/api/hr/interviews/:id',
  requireRole('hr_admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid interview ID.' });
      return;
    }

    const existing = db
      .prepare(
        `SELECT i.*, u.full_name AS candidate_name, u.email AS candidate_email,
                j.title AS job_title
         FROM interviews i
         JOIN users u ON u.id = i.user_id
         LEFT JOIN job_roles j ON j.id = i.job_role_id
         WHERE i.id = ?`
      )
      .get(id) as
      | (DbInterview & { candidate_name: string; candidate_email: string; job_title: string | null })
      | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Interview record not found.' });
      return;
    }

    const nextStatus = req.body?.status ? String(req.body.status).trim() : existing.status;
    const allowedStatuses = ['Scheduled', 'Completed', 'Rescheduled', 'Cancelled'];
    if (!allowedStatuses.includes(nextStatus)) {
      res.status(400).json({ error: 'Invalid interview status.' });
      return;
    }

    const nextDate = req.body?.scheduledDate
      ? String(req.body.scheduledDate).trim()
      : existing.scheduled_date;
    const nextTime = req.body?.scheduledTime
      ? String(req.body.scheduledTime).trim()
      : existing.scheduled_time;
    const nextLink =
      req.body?.meetingLink !== undefined
        ? String(req.body.meetingLink).trim().slice(0, 240)
        : existing.meeting_link;
    const nextNotes =
      req.body?.notes !== undefined ? String(req.body.notes).trim().slice(0, 600) : existing.notes;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(nextDate) || !/^\d{2}:\d{2}$/.test(nextTime)) {
      res.status(400).json({ error: 'Valid date and time are required.' });
      return;
    }
    if (nextLink && !/^https?:\/\//i.test(nextLink)) {
      res.status(400).json({ error: 'Meeting link must begin with http:// or https://.' });
      return;
    }

    db.prepare(
      `UPDATE interviews
       SET status = ?, scheduled_date = ?, scheduled_time = ?, meeting_link = ?, notes = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(nextStatus, nextDate, nextTime, nextLink, nextNotes, id);

    const roleLabel = existing.job_title ?? 'General Engineering Assessment';
    db.prepare(
      `INSERT INTO activity_logs (user_id, actor_role, event_type, title, description)
       VALUES (?, 'hr_admin', 'interview_updated', ?, ?)`
    ).run(
      existing.user_id,
      `Interview ${nextStatus}`,
      `${roleLabel} interview (${nextDate} at ${nextTime}) marked as ${nextStatus}.`
    );

    db.prepare(
      `INSERT INTO notifications (recipient_user_id, recipient_role, title, message, category)
       VALUES (?, 'candidate', ?, ?, 'interview')`
    ).run(
      existing.user_id,
      `Interview ${nextStatus}`,
      `Your interview for ${roleLabel} (${nextDate} at ${nextTime}) is now ${nextStatus}.`
    );

    const emailResult = await sendCandidateStatusEmail({
      to: existing.candidate_email,
      candidateName: existing.candidate_name,
      subject: `TalentAI Interview Update: ${roleLabel} (${nextStatus})`,
      headline: `Your interview status is now: ${nextStatus}`,
      bodyText: `Role: ${roleLabel}\nDate & Time: ${nextDate} at ${nextTime}${nextLink ? `\nMeeting Link: ${nextLink}` : ''}`,
    });

    const updatedRow = db
      .prepare(
        `SELECT i.*, u.full_name AS candidate_name, u.email AS candidate_email,
                r.file_name, r.overall_score,
                j.title AS job_title, j.department
         FROM interviews i
         JOIN users u ON u.id = i.user_id
         JOIN resumes r ON r.id = i.resume_id
         LEFT JOIN job_roles j ON j.id = i.job_role_id
         WHERE i.id = ?`
      )
      .get(id) as DbInterview & {
      candidate_name: string;
      candidate_email: string;
      file_name: string;
      overall_score: number;
      job_title: string | null;
      department: string | null;
    };

    res.json({ interview: serializeInterviewRow(updatedRow), emailSent: emailResult.sent });
  }
);

app.get(
  '/api/candidate/interviews',
  requireRole('candidate'),
  (req: AuthenticatedRequest, res: Response) => {
    const rows = db
      .prepare(
        `SELECT i.*, u.full_name AS candidate_name, u.email AS candidate_email,
                r.file_name, r.overall_score,
                j.title AS job_title, j.department
         FROM interviews i
         JOIN users u ON u.id = i.user_id
         JOIN resumes r ON r.id = i.resume_id
         LEFT JOIN job_roles j ON j.id = i.job_role_id
         WHERE i.user_id = ?
         ORDER BY i.scheduled_date ASC, i.scheduled_time ASC`
      )
      .all(req.user!.id) as (DbInterview & {
      candidate_name: string;
      candidate_email: string;
      file_name: string;
      overall_score: number;
      job_title: string | null;
      department: string | null;
    })[];

    res.json({ interviews: rows.map(serializeInterviewRow) });
  }
);

// ---------- Notifications Center ----------
app.get('/api/notifications', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const rows =
    req.user!.role === 'hr_admin'
      ? (db
          .prepare(
            `SELECT * FROM notifications
             WHERE recipient_role = 'hr_admin'
             ORDER BY datetime(created_at) DESC, id DESC
             LIMIT 30`
          )
          .all() as DbNotification[])
      : (db
          .prepare(
            `SELECT * FROM notifications
             WHERE recipient_role = 'candidate' AND recipient_user_id = ?
             ORDER BY datetime(created_at) DESC, id DESC
             LIMIT 30`
          )
          .all(req.user!.id) as DbNotification[]);

  const unreadCount = rows.filter((n) => n.is_read === 0).length;
  res.json({
    notifications: rows.map((n) => ({
      id: n.id,
      title: n.title,
      message: n.message,
      category: n.category,
      isRead: n.is_read === 1,
      createdAt: n.created_at,
    })),
    unreadCount,
  });
});

app.patch('/api/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  if (req.user!.role === 'hr_admin') {
    db.prepare(`UPDATE notifications SET is_read = 1 WHERE recipient_role = 'hr_admin'`).run();
  } else {
    db.prepare(
      `UPDATE notifications SET is_read = 1 WHERE recipient_role = 'candidate' AND recipient_user_id = ?`
    ).run(req.user!.id);
  }
  res.json({ updated: true });
});

app.patch('/api/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid notification ID.' });
    return;
  }

  const row = db.prepare(`SELECT * FROM notifications WHERE id = ?`).get(id) as
    | DbNotification
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Notification not found.' });
    return;
  }

  const allowed =
    (req.user!.role === 'hr_admin' && row.recipient_role === 'hr_admin') ||
    (req.user!.role === 'candidate' &&
      row.recipient_role === 'candidate' &&
      row.recipient_user_id === req.user!.id);

  if (!allowed) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }

  db.prepare(`UPDATE notifications SET is_read = 1 WHERE id = ?`).run(id);
  res.json({ updated: true });
});

app.use('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'Requested API endpoint does not exist.' });
});

app.use((err: Error & { status?: number; type?: string }, _req: Request, res: Response, _next: express.NextFunction) => {
  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Invalid request payload format.' });
    return;
  }
  const status = err?.status && err.status >= 400 && err.status < 600 ? err.status : 500;
  res.status(status).json({ error: err?.message || 'Internal server error.' });
});

// ---------- Frontend Serving (Vite Dev Middleware or Built Static Dist) ----------
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TalentAI server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start TalentAI server:', err);
  process.exit(1);
});
