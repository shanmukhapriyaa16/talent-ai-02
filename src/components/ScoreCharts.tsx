import React, { useEffect, useState } from 'react';

interface CircularRingProps {
  score: number;
  size?: number;
  strokeWidth?: number;
  strokeColor?: string;
  trackColor?: string;
  label?: string;
  sublabel?: string;
}

export const AnimatedCircularRing: React.FC<CircularRingProps> = ({
  score,
  size = 84,
  strokeWidth = 8,
  strokeColor = '#6D28D9',
  trackColor = '#EDE9FE',
  label,
  sublabel,
}) => {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const [animatedScore, setAnimatedScore] = useState(0);

  useEffect(() => {
    const timer = requestAnimationFrame(() => setAnimatedScore(clamped));
    return () => cancelAnimationFrame(timer);
  }, [clamped]);

  const center = size / 2;
  const radius = center - strokeWidth;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (animatedScore / 100) * circumference;

  return (
    <div className="flex flex-col items-center text-center">
      <div className="relative" style={{ width: size, height: size }}>
        <svg viewBox={`0 0 ${size} ${size}`} className="h-full w-full -rotate-90">
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke={trackColor}
            strokeWidth={strokeWidth}
          />
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-all duration-700 ease-out"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span
            className={`font-mono font-bold text-slate-900 tabular-nums ${
              size >= 120 ? 'text-3xl' : 'text-lg'
            }`}
          >
            {animatedScore}
          </span>
          {size >= 120 && <span className="text-[11px] font-medium text-slate-500">/ 100</span>}
        </div>
      </div>
      {label && <p className="mt-2 text-xs font-semibold text-slate-800">{label}</p>}
      {sublabel && <p className="text-[11px] text-slate-500">{sublabel}</p>}
    </div>
  );
};

interface OverallScoreGaugeProps {
  score: number;
  label?: string;
}

export const OverallScoreGauge: React.FC<OverallScoreGaugeProps> = ({
  score,
  label = 'Talent Score',
}) => {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const tier =
    clamped >= 80
      ? { text: 'Strong Match', color: 'text-emerald-700', stroke: '#6D28D9' }
      : clamped >= 60
      ? { text: 'Competitive', color: 'text-violet-700', stroke: '#7C3AED' }
      : { text: 'Needs Refinement', color: 'text-amber-700', stroke: '#D97706' };

  return (
    <div className="flex flex-col items-center justify-center">
      <AnimatedCircularRing
        score={clamped}
        size={140}
        strokeWidth={12}
        strokeColor={tier.stroke}
      />
      <p className="mt-2 text-xs font-medium text-slate-500">{label}</p>
      <p className={`text-sm font-semibold ${tier.color}`}>{tier.text}</p>
    </div>
  );
};

interface DimensionRadarChartProps {
  impact: number;
  brevity: number;
  style: number;
  softSkills: number;
}

export const DimensionRadarChart: React.FC<DimensionRadarChartProps> = ({
  impact,
  brevity,
  style,
  softSkills,
}) => {
  const cx = 130;
  const cy = 120;
  const maxR = 78;

  const axes = [
    { label: 'Impact', value: impact, angle: -Math.PI / 2 },
    { label: 'Brevity', value: brevity, angle: 0 },
    { label: 'Style', value: style, angle: Math.PI / 2 },
    { label: 'Soft Skills', value: softSkills, angle: Math.PI },
  ];

  const getPoint = (value: number, angle: number) => {
    const r = (Math.max(0, Math.min(100, value)) / 100) * maxR;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const polygonPoints = axes
    .map((a) => {
      const pt = getPoint(a.value, a.angle);
      return `${pt.x},${pt.y}`;
    })
    .join(' ');

  return (
    <svg viewBox="0 0 260 245" className="w-full max-w-[270px] mx-auto">
      {[25, 50, 75, 100].map((ring) => {
        const pts = axes
          .map((a) => {
            const p = getPoint(ring, a.angle);
            return `${p.x},${p.y}`;
          })
          .join(' ');
        return <polygon key={ring} points={pts} fill="none" stroke="#E2E8F0" strokeWidth="1" />;
      })}
      {axes.map((a) => {
        const end = getPoint(100, a.angle);
        return (
          <line
            key={a.label}
            x1={cx}
            y1={cy}
            x2={end.x}
            y2={end.y}
            stroke="#CBD5E1"
            strokeWidth="1"
          />
        );
      })}
      <polygon
        points={polygonPoints}
        fill="rgba(109, 40, 217, 0.18)"
        stroke="#6D28D9"
        strokeWidth="2.5"
        strokeLinejoin="round"
        className="transition-all duration-500"
      />
      {axes.map((a) => {
        const pt = getPoint(a.value, a.angle);
        return (
          <circle
            key={`dot-${a.label}`}
            cx={pt.x}
            cy={pt.y}
            r="4.5"
            fill="#4C1D95"
            stroke="#FFFFFF"
            strokeWidth="1.5"
          />
        );
      })}

      <text x={cx} y={20} textAnchor="middle" className="fill-slate-700 text-[11px] font-semibold">
        Impact ({impact})
      </text>
      <text x={224} y={cy + 4} textAnchor="start" className="fill-slate-700 text-[11px] font-semibold">
        Brevity
      </text>
      <text
        x={224}
        y={cy + 18}
        textAnchor="start"
        className="fill-violet-700 text-[11px] font-mono font-semibold"
      >
        ({brevity})
      </text>
      <text x={cx} y={224} textAnchor="middle" className="fill-slate-700 text-[11px] font-semibold">
        Style ({style})
      </text>
      <text x={36} y={cy + 4} textAnchor="end" className="fill-slate-700 text-[11px] font-semibold">
        Soft
      </text>
      <text
        x={36}
        y={cy + 18}
        textAnchor="end"
        className="fill-violet-700 text-[11px] font-mono font-semibold"
      >
        ({softSkills})
      </text>
    </svg>
  );
};

interface DimensionBarsProps {
  impact: number;
  brevity: number;
  style: number;
  softSkills: number;
}

export const DimensionBarList: React.FC<DimensionBarsProps> = ({
  impact,
  brevity,
  style,
  softSkills,
}) => {
  const items = [
    {
      name: 'Impact & Outcomes',
      score: impact,
      note: 'Quantified metrics & action verbs',
      color: 'bg-violet-700',
    },
    {
      name: 'Brevity & Density',
      score: brevity,
      note: 'Concise bullet phrasing & length',
      color: 'bg-indigo-700',
    },
    {
      name: 'Structure & Style',
      score: style,
      note: 'Section clarity & ATS formatting',
      color: 'bg-purple-600',
    },
    {
      name: 'Soft Skills & Leadership',
      score: softSkills,
      note: 'Ownership, agile & communication',
      color: 'bg-slate-800',
    },
  ];

  return (
    <div className="space-y-4">
      {items.map((item) => (
        <div key={item.name}>
          <div className="flex items-baseline justify-between text-sm">
            <div>
              <span className="font-semibold text-slate-900">{item.name}</span>
              <span className="ml-2 text-xs text-slate-500 hidden sm:inline">{item.note}</span>
            </div>
            <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
              {item.score}/100
            </span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full ${item.color} transition-all duration-500`}
              style={{ width: `${Math.max(4, Math.min(100, item.score))}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
};

interface AiResumeScoreCardProps {
  overallScore: number;
  impactScore: number;
  brevityScore: number;
  styleScore: number;
  softSkillsScore: number;
  skillsMatchedCount: number;
  wordCount: number;
}

export const AiResumeScoreCard: React.FC<AiResumeScoreCardProps> = ({
  overallScore,
  impactScore,
  brevityScore,
  styleScore,
  softSkillsScore,
  skillsMatchedCount,
  wordCount,
}) => {
  return (
    <div className="rounded-2xl border border-violet-200/80 bg-gradient-to-br from-white via-violet-50/35 to-indigo-50/40 p-6">
      <div className="flex flex-col justify-between gap-2 border-b border-violet-100 pb-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold text-violet-700">AI Resume Score Card</p>
          <h3 className="font-display text-lg font-bold text-slate-950">
            Multi-Dimension Competency Breakdown
          </h3>
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-600 font-mono tabular-nums">
          <span>{skillsMatchedCount}/24 Skills</span>
          <span aria-hidden="true">·</span>
          <span>{wordCount} Words</span>
        </div>
      </div>

      {/* Top Row: Overall Gauge + 4 Animated Circular Dimension Rings */}
      <div className="mt-6 grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
        <div className="lg:col-span-4 flex justify-center border-slate-100 lg:border-r lg:pr-4">
          <OverallScoreGauge score={overallScore} label="Overall AI Score" />
        </div>

        <div className="lg:col-span-8 grid grid-cols-2 gap-5 sm:grid-cols-4">
          <AnimatedCircularRing
            score={impactScore}
            size={90}
            strokeWidth={8}
            strokeColor="#6D28D9"
            trackColor="#EDE9FE"
            label="Impact"
            sublabel="Metrics & Verbs"
          />
          <AnimatedCircularRing
            score={brevityScore}
            size={90}
            strokeWidth={8}
            strokeColor="#1D4ED8"
            trackColor="#DBEAFE"
            label="Brevity"
            sublabel="Concise Density"
          />
          <AnimatedCircularRing
            score={styleScore}
            size={90}
            strokeWidth={8}
            strokeColor="#7E22CE"
            trackColor="#F3E8FF"
            label="Style"
            sublabel="ATS Structure"
          />
          <AnimatedCircularRing
            score={softSkillsScore}
            size={90}
            strokeWidth={8}
            strokeColor="#0F172A"
            trackColor="#E2E8F0"
            label="Soft Skills"
            sublabel="Leadership"
          />
        </div>
      </div>

      {/* Detailed Radar + Bars */}
      <div className="mt-7 grid grid-cols-1 items-center gap-6 border-t border-violet-100 pt-6 md:grid-cols-12">
        <div className="md:col-span-5">
          <DimensionRadarChart
            impact={impactScore}
            brevity={brevityScore}
            style={styleScore}
            softSkills={softSkillsScore}
          />
        </div>
        <div className="md:col-span-7">
          <DimensionBarList
            impact={impactScore}
            brevity={brevityScore}
            style={styleScore}
            softSkills={softSkillsScore}
          />
        </div>
      </div>
    </div>
  );
};
