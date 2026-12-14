import React from 'react';
import { ArrowRight, Upload } from 'lucide-react';
import { BrandLogoBar, FIXED_LOGO } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface WelcomeLandingProps {
  onEnterWorkspace: (section?: 'queue' | 'batch') => void;
}

const CONCEPT_PILLARS = [
  {
    number: '01',
    title: 'Spot Urgent Issues First',
    description:
      'Separates double charges, account lockouts, and outages from routine questions the moment messages arrive.',
  },
  {
    number: '02',
    title: 'Human-Reviewed Replies',
    description:
      'Drafts clear, polite responses for every ticket automatically—while keeping a real person in charge before anything is sent.',
  },
  {
    number: '03',
    title: 'Ready for Any Inbox',
    description:
      'Sort single messages or batches of up to 300 customer emails from CSV files, email exports, or Gmail.',
  },
];

export const WelcomeLanding: React.FC<WelcomeLandingProps> = ({
  onEnterWorkspace,
}) => {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Minimal Top Bar */}
      <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-6 shrink-0">
        <BrandLogoBar />

        <div className="flex items-center gap-2.5 shrink-0">
          <PWAInstallButton />
          <button
            type="button"
            onClick={() => onEnterWorkspace('queue')}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Open App
          </button>
        </div>
      </header>

      {/* Main Opening Showcase */}
      <main className="flex-1 flex flex-col justify-center px-4 sm:px-8 py-12 sm:py-16">
        <div className="max-w-4xl w-full mx-auto">
          <div className="max-w-2xl">
            {/* Fixed Brand Emblem */}
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-sm mb-7">
              <img
                src={FIXED_LOGO.src}
                alt={FIXED_LOGO.alt}
                referrerPolicy="no-referrer"
                className={`w-full h-full object-cover ${FIXED_LOGO.cropClass}`}
              />
            </div>

            {/* App Name & Concept Quote */}
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.1]">
              DeskTriage
            </h1>

            <blockquote className="mt-5 text-xl sm:text-2xl font-display font-medium text-slate-800 leading-snug tracking-tight">
              &ldquo;Support teams shouldn&apos;t lose hours digging through a crowded inbox just to find who needs help right now.&rdquo;
            </blockquote>

            <p className="mt-4 text-base text-slate-600 leading-relaxed max-w-xl">
              DeskTriage brings clarity to busy customer support desks—organizing incoming emails by topic and urgency, drafting thoughtful replies in seconds, and keeping humans in final control.
            </p>

            {/* Primary Entry Actions */}
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onEnterWorkspace('queue')}
                className="inline-flex items-center gap-2.5 px-6 py-3 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Open Inbox &amp; Triage</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => onEnterWorkspace('batch')}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-4 h-4 text-slate-500 shrink-0" />
                <span>Upload Emails or CSV</span>
              </button>
            </div>
          </div>

          {/* Core Concept Pillars */}
          <div className="mt-14 pt-8 border-t border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-8">
            {CONCEPT_PILLARS.map((pillar) => (
              <div key={pillar.number} className="space-y-2">
                <div className="font-mono text-xs font-semibold text-blue-600 tabular-nums">
                  {pillar.number}
                </div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  {pillar.title}
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {pillar.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
};
