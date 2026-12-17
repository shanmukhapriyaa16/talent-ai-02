import mammoth from 'mammoth';
import { extractText } from 'unpdf';

export interface SkillRule {
  name: string;
  category: 'Languages' | 'Frontend' | 'Backend' | 'Cloud & DevOps' | 'AI & Data';
  pattern: RegExp;
}

// Exact 24 technical skills benchmark
export const TECHNICAL_SKILLS_24: SkillRule[] = [
  { name: 'Python', category: 'Languages', pattern: /\bpython\b/i },
  { name: 'Java', category: 'Languages', pattern: /\bjava\b(?!\s*script)/i },
  { name: 'JavaScript', category: 'Languages', pattern: /\b(javascript|ecmascript|es6)\b/i },
  { name: 'TypeScript', category: 'Languages', pattern: /\btypescript\b/i },
  { name: 'C++', category: 'Languages', pattern: /(?:^|[\s,;/|(])c\+\+(?:$|[\s,;/|).])/i },
  { name: 'SQL', category: 'Languages', pattern: /\b(sql|postgresql|mysql|sqlite|mssql|pl\/sql)\b/i },
  { name: 'React', category: 'Frontend', pattern: /\b(react|reactjs|react\.js|next\.js)\b/i },
  { name: 'Node.js', category: 'Backend', pattern: /\b(node\.?js|express\.?js|express)\b/i },
  { name: 'Angular', category: 'Frontend', pattern: /\b(angular|angularjs)\b/i },
  { name: 'HTML/CSS', category: 'Frontend', pattern: /\b(html5?|css3?|tailwind\s*css|scss|sass)\b/i },
  { name: 'Flask', category: 'Backend', pattern: /\bflask\b/i },
  { name: 'Django', category: 'Backend', pattern: /\bdjango\b/i },
  { name: 'Spring Boot', category: 'Backend', pattern: /\bspring\s*boot\b/i },
  { name: 'AWS', category: 'Cloud & DevOps', pattern: /\b(aws|amazon web services|ec2|s3|lambda)\b/i },
  { name: 'Docker', category: 'Cloud & DevOps', pattern: /\b(docker|dockerfile|containerization)\b/i },
  { name: 'Kubernetes', category: 'Cloud & DevOps', pattern: /\b(kubernetes|k8s|helm)\b/i },
  { name: 'Git', category: 'Cloud & DevOps', pattern: /\b(git|github|gitlab|bitbucket)\b/i },
  { name: 'Linux', category: 'Cloud & DevOps', pattern: /\b(linux|ubuntu|bash|shell scripting)\b/i },
  { name: 'Machine Learning', category: 'AI & Data', pattern: /\b(machine learning|scikit-learn|xgboost|random forest)\b/i },
  { name: 'Deep Learning', category: 'AI & Data', pattern: /\b(deep learning|neural networks?|cnn|rnn|transformers)\b/i },
  { name: 'NLP', category: 'AI & Data', pattern: /\b(nlp|natural language processing|spacy|nltk|llm)\b/i },
  { name: 'TensorFlow', category: 'AI & Data', pattern: /\b(tensorflow|keras)\b/i },
  { name: 'PyTorch', category: 'AI & Data', pattern: /\bpytorch\b/i },
  { name: 'REST APIs', category: 'Backend', pattern: /\b(rest\s*api|restful|graphql|microservices)\b/i },
];

const SOFT_SKILL_PATTERNS: { label: string; pattern: RegExp }[] = [
  { label: 'Leadership', pattern: /\b(leadership|led|mentored|supervised|managed team|team lead)\b/i },
  { label: 'Communication', pattern: /\b(communication|presented|stakeholder|documentation|collaborated)\b/i },
  { label: 'Problem Solving', pattern: /\b(problem[- ]solving|troubleshooting|root cause|analytical|debugged)\b/i },
  { label: 'Agile & Teamwork', pattern: /\b(agile|scrum|cross[- ]functional|teamwork|sprint|pair programming)\b/i },
  { label: 'Ownership & Delivery', pattern: /\b(ownership|end[- ]to[- ]end|self[- ]starter|accountable|initiative)\b/i },
  { label: 'Adaptability', pattern: /\b(adaptable|fast[- ]paced|versatile|continuous learning)\b/i },
];

const ACTION_VERBS_REGEX =
  /\b(architected|spearheaded|engineered|accelerated|optimized|delivered|launched|automated|scaled|reduced|increased|built|designed|implemented|developed|migrated|streamlined|improved|resolved|created|led|mentored)\b/gi;

const QUANTIFIED_METRICS_REGEX =
  /(\b\d+(?:\.\d+)?%|\$\d[\d,.]*[kmb]?|\b\d+[xX]\b|\b\d{1,3}(?:,\d{3})+\+?|\b\d+\+\s*(?:users|clients|engineers|microservices|endpoints|projects|hours|days))/gi;

export interface ResumeAnalysisResult {
  rawText: string;
  extractedName: string;
  extractedEmail: string;
  extractedPhone: string;
  technicalSkills: string[];
  missingSkills: string[];
  overallScore: number;
  impactScore: number;
  brevityScore: number;
  styleScore: number;
  softSkillsScore: number;
  wordCount: number;
  suggestions: string[];
}

export async function extractResumeText(
  buffer: Buffer,
  extension: 'pdf' | 'docx' | 'txt'
): Promise<string> {
  if (extension === 'txt') {
    return buffer.toString('utf8').replace(/\r\n/g, '\n').trim();
  }
  if (extension === 'docx') {
    const result = await mammoth.extractRawText({ buffer });
    return (result.value || '').replace(/\r\n/g, '\n').trim();
  }
  // PDF extraction using unpdf
  const pdfData = await extractText(new Uint8Array(buffer), { mergePages: true });
  const text = Array.isArray(pdfData.text) ? pdfData.text.join('\n') : String(pdfData.text || '');
  return text.replace(/\r\n/g, '\n').trim();
}

function extractCandidateName(text: string, fallbackName: string): string {
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 1 && line.length <= 60);

  const ignoredHeaderWords =
    /^(resume|curriculum vitae|cv|profile|summary|contact|email|phone|address|objective|experience|education|skills|projects)$/i;

  for (const line of lines.slice(0, 8)) {
    if (ignoredHeaderWords.test(line)) continue;
    if (/@|http|www\.|\d{4,}|\+?\d[\d\s()-]{6,}/i.test(line)) continue;
    // Strip trailing role suffixes separated by | or -
    const cleaned = line.split(/[|•–—]/)[0].trim();
    const words = cleaned.split(/\s+/).filter(Boolean);
    if (words.length >= 2 && words.length <= 4) {
      const looksLikeName = words.every((w) => /^[A-Za-z][A-Za-z'.-]{0,20}$/.test(w));
      if (looksLikeName) {
        return words
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(' ');
      }
    }
  }
  return fallbackName;
}

export function analyzeResumeText(rawText: string, fallbackName: string): ResumeAnalysisResult {
  const normalized = rawText.replace(/\u0000/g, '').trim();
  const words = normalized.split(/\s+/).filter(Boolean);
  const wordCount = words.length;

  // 1. Regex Entity Extraction
  const emailMatch = normalized.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/);
  const extractedEmail = emailMatch ? emailMatch[0] : 'Not detected';

  const phoneMatch = normalized.match(
    /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\d{2,4})[\s.-]?\d{3,4}[\s.-]?\d{3,4}\b/
  );
  const extractedPhone = phoneMatch ? phoneMatch[0].trim() : 'Not detected';
  const extractedName = extractCandidateName(normalized, fallbackName);

  // 2. 24 Technical Skills Extraction
  const technicalSkills: string[] = [];
  const missingSkills: string[] = [];
  for (const rule of TECHNICAL_SKILLS_24) {
    if (rule.pattern.test(normalized)) {
      technicalSkills.push(rule.name);
    } else {
      missingSkills.push(rule.name);
    }
  }

  // 3. Impact Score (quantified outcomes + strong action verbs)
  const metricMatches = normalized.match(QUANTIFIED_METRICS_REGEX) || [];
  const actionVerbMatches = normalized.match(ACTION_VERBS_REGEX) || [];
  const uniqueActionVerbs = new Set(actionVerbMatches.map((v) => v.toLowerCase()));

  const metricsPoints = Math.min(55, metricMatches.length * 11);
  const verbsPoints = Math.min(45, uniqueActionVerbs.size * 6);
  const impactScore = Math.max(15, Math.min(100, Math.round(metricsPoints + verbsPoints)));

  // 4. Brevity Score (optimal resume density: 300-750 words, concise lines)
  let brevityScore = 50;
  if (wordCount === 0) {
    brevityScore = 0;
  } else if (wordCount < 120) {
    brevityScore = Math.max(20, Math.round((wordCount / 120) * 50));
  } else if (wordCount < 300) {
    brevityScore = Math.round(55 + ((wordCount - 120) / 180) * 35);
  } else if (wordCount <= 750) {
    brevityScore = 96;
  } else if (wordCount <= 1050) {
    brevityScore = Math.round(96 - ((wordCount - 750) / 300) * 20);
  } else {
    brevityScore = Math.max(40, Math.round(76 - ((wordCount - 1050) / 500) * 30));
  }

  const longLines = normalized
    .split('\n')
    .filter((l) => l.trim().split(/\s+/).length > 45).length;
  brevityScore = Math.max(20, Math.min(100, brevityScore - Math.min(15, longLines * 3)));

  // 5. Style Score (sections, contact completeness, links, low first-person pronoun clutter)
  let styleScore = 25;
  const hasExperience = /\b(experience|employment|work history|career)\b/i.test(normalized);
  const hasEducation = /\b(education|university|bachelor|master|b\.?tech|b\.?s\.?|m\.?s\.?|degree)\b/i.test(
    normalized
  );
  const hasSkillsSection = /\b(skills|technologies|technical stack|competencies)\b/i.test(normalized);
  const hasProjects = /\b(projects|portfolio|publications)\b/i.test(normalized);
  const hasPortfolioLink = /\b(github\.com|linkedin\.com|gitlab\.com|portfolio)\b/i.test(normalized);
  const firstPersonCount = (normalized.match(/\b(I|me|my|myself)\b/g) || []).length;

  if (hasExperience) styleScore += 18;
  if (hasEducation) styleScore += 15;
  if (hasSkillsSection) styleScore += 15;
  if (hasProjects) styleScore += 10;
  if (extractedEmail !== 'Not detected') styleScore += 7;
  if (extractedPhone !== 'Not detected') styleScore += 5;
  if (hasPortfolioLink) styleScore += 5;
  if (firstPersonCount > 3) {
    styleScore -= Math.min(15, (firstPersonCount - 3) * 3);
  }
  styleScore = Math.max(20, Math.min(100, styleScore));

  // 6. Soft Skills Score
  const matchedSoftSkills = SOFT_SKILL_PATTERNS.filter((s) => s.pattern.test(normalized));
  const softSkillsScore = Math.max(
    25,
    Math.min(100, Math.round(25 + matchedSoftSkills.length * 12.5))
  );

  // 7. Technical Skill Coverage & Overall Weighted Score
  const techCoverageScore = Math.min(100, Math.round((technicalSkills.length / 12) * 100));
  const overallScore = Math.max(
    10,
    Math.min(
      100,
      Math.round(
        impactScore * 0.3 +
          techCoverageScore * 0.25 +
          styleScore * 0.2 +
          brevityScore * 0.15 +
          softSkillsScore * 0.1
      )
    )
  );

  // 8. Dynamic Improvement Suggestions based strictly on parsed text
  const suggestions: string[] = [];
  if (metricMatches.length < 3) {
    suggestions.push(
      `Add more quantified achievements (percentages, dollar impact, or latency/scale numbers). Only ${metricMatches.length} measurable metric${metricMatches.length === 1 ? '' : 's'} detected.`
    );
  }
  if (uniqueActionVerbs.size < 5) {
    suggestions.push(
      'Strengthen bullet openings with high-ownership action verbs such as "Architected", "Engineered", "Automated", or "Reduced".'
    );
  }
  if (wordCount < 250) {
    suggestions.push(
      `Your resume is concise at ${wordCount} words. Expand project outcomes and technical depth toward the 350–650 word benchmark.`
    );
  } else if (wordCount > 850) {
    suggestions.push(
      `Your resume has ${wordCount} words. Trim older or repetitive bullet points to stay under 750 words for stronger executive readability.`
    );
  }
  if (extractedEmail === 'Not detected' || extractedPhone === 'Not detected') {
    suggestions.push(
      'Include both a clear email address and formatted phone number in the top header so ATS parsers extract contact details reliably.'
    );
  }
  if (!hasPortfolioLink) {
    suggestions.push(
      'Add direct GitHub or LinkedIn profile links to substantiate code quality and engineering background.'
    );
  }
  if (!hasProjects) {
    suggestions.push(
      'Add a dedicated Projects section detailing architecture choices, stack, and measurable user or performance results.'
    );
  }
  if (firstPersonCount > 3) {
    suggestions.push(
      `Remove first-person pronouns ("I", "my") found ${firstPersonCount} times; use crisp implied-subject bullet phrasing.`
    );
  }
  if (matchedSoftSkills.length < 3) {
    suggestions.push(
      'Demonstrate cross-functional collaboration, mentorship, or agile delivery explicitly alongside your technical responsibilities.'
    );
  }
  if (technicalSkills.length < 6) {
    suggestions.push(
      `Only ${technicalSkills.length} of 24 benchmark technical skills were matched. Surface relevant stack keywords like ${missingSkills.slice(0, 4).join(', ')} where applicable.`
    );
  }
  if (suggestions.length === 0) {
    suggestions.push(
      'Strong overall alignment across impact metrics, formatting structure, and technical breadth. Tailor top summary bullets to each target role.'
    );
  }

  return {
    rawText: normalized,
    extractedName,
    extractedEmail,
    extractedPhone,
    technicalSkills,
    missingSkills,
    overallScore,
    impactScore,
    brevityScore,
    styleScore,
    softSkillsScore,
    wordCount,
    suggestions,
  };
}

export interface ProfileInsights {
  education: { degree: string; institution: string; year: string }[];
  experience: { role: string; organization: string; duration: string }[];
  linkedinUrl: string;
  githubUrl: string;
}

export function extractProfileInsights(rawText: string): ProfileInsights {
  const lines = rawText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const linkedinMatch = rawText.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[A-Za-z0-9_-]+/i);
  const githubMatch = rawText.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/[A-Za-z0-9_-]+/i);

  const education: { degree: string; institution: string; year: string }[] = [];
  const eduRegex = /\b(bachelor|master|ph\.?d|b\.?tech|m\.?tech|b\.?e\.?|b\.?s\.?|m\.?s\.?|b\.?sc|m\.?sc|mba|diploma|university|college|institute)\b/i;

  for (const line of lines) {
    if (eduRegex.test(line) && line.length <= 140 && education.length < 3) {
      const yearMatch = line.match(/\b(19|20)\d{2}(?:\s*[-–]\s*(?:(19|20)\d{2}|present|expected))?\b/i);
      const parts = line.split(/[|,–—-]/).map((p) => p.trim()).filter(Boolean);
      education.push({
        degree: parts[0] || line,
        institution: parts[1] || 'Detected in Resume',
        year: yearMatch ? yearMatch[0] : '',
      });
    }
  }

  const experience: { role: string; organization: string; duration: string }[] = [];
  const roleRegex = /\b(engineer|developer|intern|analyst|scientist|architect|manager|consultant|lead|specialist)\b/i;
  for (const line of lines) {
    if (roleRegex.test(line) && line.length <= 130 && !eduRegex.test(line) && experience.length < 4) {
      const dateMatch = line.match(
        /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)?\.?\s*(?:19|20)\d{2}\s*[-–to]+\s*(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)?\.?\s*(?:19|20)\d{2}|present|current)\b/i
      );
      const cleaned = dateMatch ? line.replace(dateMatch[0], '').trim() : line;
      const parts = cleaned.split(/[|,@–—-]/).map((p) => p.trim()).filter(Boolean);
      if (parts[0] && parts[0].length <= 80) {
        experience.push({
          role: parts[0],
          organization: parts[1] || 'Experience Entry',
          duration: dateMatch ? dateMatch[0] : '',
        });
      }
    }
  }

  return {
    education,
    experience,
    linkedinUrl: linkedinMatch
      ? linkedinMatch[0].startsWith('http')
        ? linkedinMatch[0]
        : `https://${linkedinMatch[0]}`
      : '',
    githubUrl: githubMatch
      ? githubMatch[0].startsWith('http')
        ? githubMatch[0]
        : `https://${githubMatch[0]}`
      : '',
  };
}

export function computeJobMatchScore(
  candidateSkills: string[],
  resumeOverallScore: number,
  requiredSkills: string[]
): { matchScore: number; matchedSkills: string[]; missingRequiredSkills: string[] } {
  const lowerCandidate = new Set(candidateSkills.map((s) => s.toLowerCase()));
  const matchedSkills = requiredSkills.filter((req) => lowerCandidate.has(req.toLowerCase()));
  const missingRequiredSkills = requiredSkills.filter((req) => !lowerCandidate.has(req.toLowerCase()));
  const skillCoverage =
    requiredSkills.length > 0 ? (matchedSkills.length / requiredSkills.length) * 100 : 0;

  // Weighted: 70% direct required-skill match + 30% overall resume quality score
  const matchScore = Math.max(
    5,
    Math.min(100, Math.round(skillCoverage * 0.7 + resumeOverallScore * 0.3))
  );
  return { matchScore, matchedSkills, missingRequiredSkills };
}

export interface CategorySkillGap {
  category: SkillRule['category'];
  totalCount: number;
  matchedCount: number;
  coveragePct: number;
  matchedSkills: string[];
  missingSkills: string[];
}

export function computeSkillGapAnalysis(candidateSkills: string[]): CategorySkillGap[] {
  const matchedSet = new Set(candidateSkills.map((s) => s.toLowerCase()));
  const categories: SkillRule['category'][] = [
    'Languages',
    'Frontend',
    'Backend',
    'Cloud & DevOps',
    'AI & Data',
  ];

  return categories.map((category) => {
    const rules = TECHNICAL_SKILLS_24.filter((r) => r.category === category);
    const matched = rules.filter((r) => matchedSet.has(r.name.toLowerCase())).map((r) => r.name);
    const missing = rules.filter((r) => !matchedSet.has(r.name.toLowerCase())).map((r) => r.name);
    const coveragePct = rules.length > 0 ? Math.round((matched.length / rules.length) * 100) : 0;
    return {
      category,
      totalCount: rules.length,
      matchedCount: matched.length,
      coveragePct,
      matchedSkills: matched,
      missingSkills: missing,
    };
  });
}


