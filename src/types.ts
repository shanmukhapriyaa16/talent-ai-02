export type UserRole = 'candidate' | 'hr_admin';

export interface AuthUser {
  id: number;
  email: string;
  fullName: string;
  role: UserRole;
}

export interface CategorySkillGap {
  category: 'Languages' | 'Frontend' | 'Backend' | 'Cloud & DevOps' | 'AI & Data';
  totalCount: number;
  matchedCount: number;
  coveragePct: number;
  matchedSkills: string[];
  missingSkills: string[];
}

export interface ResumeAnalysis {
  id: number;
  userId: number;
  accountName: string;
  accountEmail: string;
  fileName: string;
  fileType: 'pdf' | 'docx' | 'txt' | string;
  fileSize: number;
  extractedName: string;
  extractedEmail: string;
  extractedPhone: string;
  technicalSkills: string[];
  missingSkills: string[];
  skillGap?: CategorySkillGap[];
  overallScore: number;
  impactScore: number;
  brevityScore: number;
  styleScore: number;
  softSkillsScore: number;
  wordCount: number;
  suggestions: string[];
  candidateStatus: 'New' | 'Reviewed' | 'Shortlisted' | 'Interview' | 'Hired' | string;
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  userId: number;
  resumeId: number;
  candidateName: string;
  email: string;
  score: number;
  resumeScore: number;
  scoreBasis: 'Job Match Score' | 'AI Resume Score' | string;
  matchedRole: string;
  skillsCount: number;
  technicalSkills: string[];
  status: string;
  impactScore: number;
  brevityScore: number;
  styleScore: number;
  softSkillsScore: number;
}

export interface HrAnalytics {
  totalCandidates: number;
  totalResumes: number;
  averageTalentScore: number;
  averageDimensions: {
    impact: number;
    brevity: number;
    style: number;
    softSkills: number;
  };
  scoreDistribution: { label: string; count: number }[];
  topSkills: { skill: string; count: number }[];
  statusCounts: Record<string, number>;
  leaderboard: LeaderboardEntry[];
  scheduledInterviewsCount?: number;
  emailIntegrationConfigured?: boolean;
}

export interface PlatformStats {
  totalCandidates: number;
  totalResumes: number;
  avgScore: number;
  skillsTracked: number;
  dimensionsTracked: number;
}

export interface EducationItem {
  degree: string;
  institution: string;
  year: string;
}

export interface ExperienceItem {
  role: string;
  organization: string;
  duration: string;
}

export interface CandidateProfile {
  userId: number;
  fullName: string;
  email: string;
  joinedAt: string;
  headline: string;
  location: string;
  phone: string;
  summary: string;
  education: EducationItem[];
  experience: ExperienceItem[];
  linkedinUrl: string;
  githubUrl: string;
  updatedAt: string;
  latestResume: ResumeAnalysis | null;
}

export interface JobRole {
  id: number;
  title: string;
  department: string;
  location: string;
  employmentType: string;
  description: string;
  requiredSkills: string[];
  applicationCount: number;
  matchScore: number | null;
  matchedSkills: string[];
  missingRequiredSkills: string[];
  application: {
    id: number;
    status: string;
    matchScore: number;
    updatedAt: string;
  } | null;
  createdAt: string;
}

export interface CandidateApplication {
  id: number;
  jobRoleId: number;
  jobTitle: string;
  department: string;
  location: string;
  resumeId: number;
  fileName: string;
  matchScore: number;
  matchedSkills: string[];
  status: string;
  hrNotes: string;
  createdAt: string;
  updatedAt: string;
}

export interface HrApplication {
  id: number;
  userId: number;
  resumeId: number;
  jobRoleId: number;
  jobTitle: string;
  department: string;
  candidateName: string;
  candidateEmail: string;
  fileName: string;
  resumeScore: number;
  matchScore: number;
  matchedSkills: string[];
  status: string;
  hrNotes: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppNotification {
  id: number;
  title: string;
  message: string;
  category: string;
  isRead: boolean;
  createdAt: string;
}

export interface ActivityLogItem {
  id: number;
  user_id: number;
  actor_role: string;
  event_type: string;
  title: string;
  description: string;
  created_at: string;
}

export interface JobMatchCandidate {
  userId: number;
  resumeId: number;
  candidateName: string;
  email: string;
  fileName: string;
  resumeScore: number;
  matchScore: number;
  matchedSkills: string[];
  missingRequiredSkills: string[];
  skillsCount: number;
  technicalSkills: string[];
  candidateStatus: string;
  applicationId: number | null;
  applicationStatus: string | null;
}

export interface InterviewItem {
  id: number;
  userId: number;
  resumeId: number;
  jobRoleId: number | null;
  candidateName: string;
  candidateEmail: string;
  fileName: string;
  resumeScore: number;
  jobTitle: string;
  department: string;
  scheduledDate: string;
  scheduledTime: string;
  durationMinutes: number;
  interviewType: 'Video' | 'Phone' | 'Onsite' | string;
  meetingLink: string;
  interviewerName: string;
  status: 'Scheduled' | 'Completed' | 'Rescheduled' | 'Cancelled' | string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserSessionItem {
  jti: string;
  userAgent: string;
  ipAddress: string;
  createdAt: string;
  expiresAt: number;
  isCurrent: boolean;
}

export interface ResumeComparisonItem extends ResumeAnalysis {
  headline: string;
  location: string;
  education: EducationItem[];
  experience: ExperienceItem[];
}

export const ALL_24_TECHNICAL_SKILLS: string[] = [
  'Python',
  'Java',
  'JavaScript',
  'TypeScript',
  'C++',
  'SQL',
  'React',
  'Node.js',
  'Angular',
  'HTML/CSS',
  'Flask',
  'Django',
  'Spring Boot',
  'AWS',
  'Docker',
  'Kubernetes',
  'Git',
  'Linux',
  'Machine Learning',
  'Deep Learning',
  'NLP',
  'TensorFlow',
  'PyTorch',
  'REST APIs',
];

export const PIPELINE_STAGES = ['New', 'Reviewed', 'Shortlisted', 'Interview', 'Hired'] as const;

export type AppRoute =
  | 'home'
  | 'candidate-login'
  | 'hr-login'
  | 'candidate-dashboard'
  | 'hr-dashboard';
