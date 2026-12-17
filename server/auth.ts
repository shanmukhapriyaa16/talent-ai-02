import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { NextFunction, Request, Response } from 'express';
import { db, type DbUserSession } from './db.ts';

function resolveSessionSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }
  const dataDir = path.resolve(process.cwd(), 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  const secretPath = path.join(dataDir, '.session_secret');
  try {
    if (fs.existsSync(secretPath)) {
      const existing = fs.readFileSync(secretPath, 'utf8').trim();
      if (existing.length >= 32) return existing;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretPath, generated, { mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const SESSION_SECRET = resolveSessionSecret();

const TOKEN_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

export interface AuthUser {
  id: number;
  email: string;
  fullName: string;
  role: 'candidate' | 'hr_admin';
  jti?: string;
}

interface TokenPayload {
  id: number;
  email: string;
  fullName: string;
  role: 'candidate' | 'hr_admin';
  jti: string;
  exp: number;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  try {
    const parts = storedHash.split(':');
    if (parts.length !== 2) return false;
    const [salt, keyHex] = parts;
    if (!salt || !keyHex) return false;
    const derived = crypto.scryptSync(password, salt, 64);
    const storedBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(derived, storedBuf);
  } catch {
    return false;
  }
}

export function hashTokenCode(code: string): string {
  return crypto.createHash('sha256').update(code).digest('hex');
}

export function signAuthToken(
  user: Omit<AuthUser, 'jti'>,
  meta?: { userAgent?: string; ipAddress?: string }
): string {
  const jti = crypto.randomUUID();
  const exp = Date.now() + TOKEN_TTL_MS;

  db.prepare(
    `INSERT INTO user_sessions (jti, user_id, role, user_agent, ip_address, expires_at, revoked)
     VALUES (?, ?, ?, ?, ?, ?, 0)`
  ).run(
    jti,
    user.id,
    user.role,
    (meta?.userAgent || '').slice(0, 180),
    (meta?.ipAddress || '').slice(0, 64),
    exp
  );

  const payload: TokenPayload = {
    ...user,
    jti,
    exp,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

export function verifyAuthToken(token: string): AuthUser | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  if (!encoded || !signature) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    if (parsed.role !== 'candidate' && parsed.role !== 'hr_admin') return null;
    if (!parsed.jti) return null;

    const sessionRow = db
      .prepare(`SELECT revoked, expires_at FROM user_sessions WHERE jti = ?`)
      .get(parsed.jti) as { revoked: number; expires_at: number } | undefined;

    if (!sessionRow || sessionRow.revoked !== 0 || Date.now() > sessionRow.expires_at) {
      return null;
    }

    return {
      id: parsed.id,
      email: parsed.email,
      fullName: parsed.fullName,
      role: parsed.role,
      jti: parsed.jti,
    };
  } catch {
    return null;
  }
}

export function revokeSessionByJti(jti: string): void {
  db.prepare(`UPDATE user_sessions SET revoked = 1 WHERE jti = ?`).run(jti);
}

export function revokeOtherSessionsForUser(userId: number, currentJti: string): number {
  const result = db
    .prepare(`UPDATE user_sessions SET revoked = 1 WHERE user_id = ? AND jti != ? AND revoked = 0`)
    .run(userId, currentJti);
  return result.changes;
}

export function listActiveSessionsForUser(userId: number): DbUserSession[] {
  const now = Date.now();
  return db
    .prepare(
      `SELECT * FROM user_sessions
       WHERE user_id = ? AND revoked = 0 AND expires_at > ?
       ORDER BY datetime(created_at) DESC`
    )
    .all(userId, now) as DbUserSession[];
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const user = verifyAuthToken(token);
  if (!user) {
    res.status(401).json({ error: 'Session expired or revoked. Please sign in again.' });
    return;
  }
  req.user = user;
  next();
}

export function requireRole(role: 'candidate' | 'hr_admin') {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    requireAuth(req, res, () => {
      if (!req.user || req.user.role !== role) {
        res.status(403).json({ error: 'Access denied for this portal role.' });
        return;
      }
      next();
    });
  };
}
