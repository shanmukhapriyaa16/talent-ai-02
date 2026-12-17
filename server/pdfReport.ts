import PDFDocument from 'pdfkit';

export interface ExecutiveReportData {
  generatedAt: string;
  totalCandidates: number;
  totalResumes: number;
  averageTalentScore: number;
  averageDimensions: {
    impact: number;
    brevity: number;
    style: number;
    softSkills: number;
  };
  statusCounts: Record<string, number>;
  topSkills: { skill: string; count: number }[];
  leaderboard: {
    rank: number;
    candidateName: string;
    email: string;
    score: number;
    matchedRole: string;
    skillsCount: number;
    status: string;
  }[];
  resumes: {
    id: number;
    extractedName: string;
    accountEmail: string;
    fileName: string;
    overallScore: number;
    impactScore: number;
    brevityScore: number;
    styleScore: number;
    softSkillsScore: number;
    candidateStatus: string;
    technicalSkills: string[];
  }[];
}

export function buildExecutiveReportPdf(data: ExecutiveReportData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 48, size: 'A4' });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header Banner
    doc.rect(0, 0, doc.page.width, 96).fill('#0F172A');
    doc
      .fillColor('#FFFFFF')
      .fontSize(22)
      .font('Helvetica-Bold')
      .text('TalentAI Executive Recruitment Report', 48, 28);
    doc
      .fillColor('#C4B5FD')
      .fontSize(10)
      .font('Helvetica')
      .text(`Generated ${new Date(data.generatedAt).toLocaleString()} · Live SQLite Analytics`, 48, 60);

    doc.moveDown(3);
    doc.fillColor('#0F172A');

    // KPI Summary
    doc.fontSize(14).font('Helvetica-Bold').text('1. Pipeline Overview', 48, 120);
    doc.moveDown(0.5);
    doc.fontSize(10).font('Helvetica');
    doc.text(`Total Registered Candidates: ${data.totalCandidates}`, 48);
    doc.text(`Total Analyzed Resumes: ${data.totalResumes}`, 48);
    doc.text(`Average Talent Score: ${data.averageTalentScore} / 100`, 48);
    doc.text(
      `Dimension Means — Impact: ${data.averageDimensions.impact} | Brevity: ${data.averageDimensions.brevity} | Style: ${data.averageDimensions.style} | Soft Skills: ${data.averageDimensions.softSkills}`,
      48
    );

    const stagesSummary = Object.entries(data.statusCounts)
      .map(([k, v]) => `${k}: ${v}`)
      .join('   ·   ');
    doc.moveDown(0.4);
    doc.text(`Pipeline Stages — ${stagesSummary}`, 48);

    // Top 5 Leaderboard
    doc.moveDown(1.2);
    doc.fontSize(14).font('Helvetica-Bold').text('2. Top 5 Candidate Leaderboard');
    doc.moveDown(0.5);
    doc.fontSize(10).font('Helvetica');

    if (data.leaderboard.length === 0) {
      doc.text('No candidate records currently available.');
    } else {
      for (const entry of data.leaderboard) {
        doc.font('Helvetica-Bold').text(
          `#${entry.rank}  ${entry.candidateName} (${entry.email}) — Score: ${entry.score}/100`,
          { continued: false }
        );
        doc
          .font('Helvetica')
          .fillColor('#475569')
          .text(
            `     Role/Source: ${entry.matchedRole} · Skills: ${entry.skillsCount}/24 · Status: ${entry.status}`
          )
          .fillColor('#0F172A');
        doc.moveDown(0.3);
      }
    }

    // Top Skills Frequency
    doc.moveDown(1);
    doc.fontSize(14).font('Helvetica-Bold').text('3. Most Prevalent Technical Skills');
    doc.moveDown(0.5);
    doc.fontSize(10).font('Helvetica');
    const activeSkills = data.topSkills.filter((s) => s.count > 0);
    if (activeSkills.length === 0) {
      doc.text('No technical skill matches recorded yet.');
    } else {
      doc.text(activeSkills.map((s) => `${s.skill} (${s.count})`).join('   ·   '));
    }

    // Candidate Directory Table Summary
    doc.moveDown(1.2);
    doc.fontSize(14).font('Helvetica-Bold').text('4. Analyzed Resumes Directory');
    doc.moveDown(0.5);
    doc.fontSize(9.5).font('Helvetica');

    if (data.resumes.length === 0) {
      doc.text('No resumes uploaded yet.');
    } else {
      for (const r of data.resumes) {
        if (doc.y > 740) doc.addPage();
        doc
          .font('Helvetica-Bold')
          .text(
            `${r.extractedName} | Score: ${r.overallScore}/100 | Status: ${r.candidateStatus} | File: ${r.fileName}`
          );
        doc
          .font('Helvetica')
          .fillColor('#475569')
          .text(
            `Email: ${r.accountEmail} · Impact: ${r.impactScore}, Brevity: ${r.brevityScore}, Style: ${r.styleScore}, Soft: ${r.softSkillsScore}`
          );
        doc.text(
          `Skills (${r.technicalSkills.length}/24): ${
            r.technicalSkills.length > 0 ? r.technicalSkills.join(', ') : 'None matched'
          }`
        );
        doc.fillColor('#0F172A').moveDown(0.5);
      }
    }

    doc.end();
  });
}

export interface CandidateScorecardPdfInput {
  extractedName: string;
  extractedEmail: string;
  extractedPhone: string;
  fileName: string;
  fileType: string;
  wordCount: number;
  overallScore: number;
  impactScore: number;
  brevityScore: number;
  styleScore: number;
  softSkillsScore: number;
  candidateStatus: string;
  technicalSkills: string[];
  missingSkills: string[];
  suggestions: string[];
  createdAt: string;
}

export function buildCandidateScorecardPdf(resume: CandidateScorecardPdfInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 48, size: 'A4' });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.rect(0, 0, doc.page.width, 96).fill('#1E1B4B');
    doc
      .fillColor('#FFFFFF')
      .fontSize(20)
      .font('Helvetica-Bold')
      .text(`TalentAI Resume Scorecard — ${resume.extractedName}`, 48, 28);
    doc
      .fillColor('#DDD6FE')
      .fontSize(10)
      .font('Helvetica')
      .text(
        `File: ${resume.fileName} (${resume.fileType.toUpperCase()}) · Overall Score: ${resume.overallScore}/100 · Status: ${resume.candidateStatus}`,
        48,
        58
      );

    doc.fillColor('#0F172A');
    doc.fontSize(13).font('Helvetica-Bold').text('Candidate Contact & File Details', 48, 120);
    doc.moveDown(0.4);
    doc.fontSize(10).font('Helvetica');
    doc.text(`Name: ${resume.extractedName}`);
    doc.text(`Email: ${resume.extractedEmail}`);
    doc.text(`Phone: ${resume.extractedPhone}`);
    doc.text(`Word Count: ${resume.wordCount} words`);
    doc.text(`Analyzed On: ${resume.createdAt}`);

    doc.moveDown(1);
    doc.fontSize(13).font('Helvetica-Bold').text('AI Score Breakdown');
    doc.moveDown(0.4);
    doc.fontSize(10).font('Helvetica');
    doc.text(`Overall Talent Score: ${resume.overallScore} / 100`);
    doc.text(`Impact & Outcomes: ${resume.impactScore} / 100`);
    doc.text(`Brevity & Density: ${resume.brevityScore} / 100`);
    doc.text(`Structure & Style: ${resume.styleScore} / 100`);
    doc.text(`Soft Skills & Leadership: ${resume.softSkillsScore} / 100`);

    doc.moveDown(1);
    doc
      .fontSize(13)
      .font('Helvetica-Bold')
      .text(`Technical Skills Detected (${resume.technicalSkills.length} of 24)`);
    doc.moveDown(0.4);
    doc.fontSize(10).font('Helvetica');
    doc.text(
      resume.technicalSkills.length > 0
        ? resume.technicalSkills.join(' · ')
        : 'No benchmark technical skills detected.'
    );

    doc.moveDown(0.8);
    doc.fontSize(11).font('Helvetica-Bold').text('Remaining Benchmark Skills');
    doc.moveDown(0.3);
    doc.fontSize(9.5).font('Helvetica').fillColor('#475569');
    doc.text(resume.missingSkills.join(' · '));
    doc.fillColor('#0F172A');

    doc.moveDown(1);
    doc.fontSize(13).font('Helvetica-Bold').text('Improvement Suggestions');
    doc.moveDown(0.4);
    doc.fontSize(10).font('Helvetica');
    resume.suggestions.forEach((s, i) => {
      doc.text(`${i + 1}. ${s}`);
      doc.moveDown(0.3);
    });

    doc.end();
  });
}
