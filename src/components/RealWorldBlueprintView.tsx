import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

export const RealWorldBlueprintView: React.FC = () => {
  const [showTechDetails, setShowTechDetails] = useState(false);

  return (
    <div className="space-y-6">
      {/* Simple 4-Step Explanation */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            How This Works in Everyday Life
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Your Python script has been turned into a complete daily support helper. Here is how you use it step by step:
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 pt-1">
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-1.5">
            <div className="text-xs font-semibold text-blue-600">Step 1</div>
            <div className="text-sm font-semibold text-slate-900">Bring In Messages</div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Type a single customer message, upload a file, or click Check My Emails to pull messages straight from Gmail.
            </p>
          </div>

          <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-1.5">
            <div className="text-xs font-semibold text-blue-600">Step 2</div>
            <div className="text-sm font-semibold text-slate-900">Automatic Sorting</div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Every message is labeled by topic (Billing, Bug, Account, Shipping, etc.) and marked Urgent or Normal automatically.
            </p>
          </div>

          <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-1.5">
            <div className="text-xs font-semibold text-blue-600">Step 3</div>
            <div className="text-sm font-semibold text-slate-900">Reply in Seconds</div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Click any row in Inbox &amp; Tickets, edit the suggested reply if needed, click Copy Reply, and mark it Done.
            </p>
          </div>

          <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-1.5">
            <div className="text-xs font-semibold text-blue-600">Step 4</div>
            <div className="text-sm font-semibold text-slate-900">Download Reports</div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Open Daily Reports at the end of the day to download your urgent list, daily summary, or Excel spreadsheet.
            </p>
          </div>
        </div>
      </section>

      {/* How to Explain for Internships */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            How to Explain This Project in an Internship Interview
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            Three simple points you can share with recruiters or hiring managers:
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="space-y-1">
            <div className="text-sm font-semibold text-slate-900">The Problem It Solves</div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Support teams waste hours reading hundreds of emails to find urgent issues like double charges or app crashes.
            </p>
          </div>
          <div className="space-y-1">
            <div className="text-sm font-semibold text-slate-900">How It Works Safely</div>
            <p className="text-xs text-slate-600 leading-relaxed">
              AI sorts every ticket into strict categories with a keyword backup if the AI is busy, and a human always reviews the reply before sending.
            </p>
          </div>
          <div className="space-y-1">
            <div className="text-sm font-semibold text-slate-900">Real-World Connections</div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Connects to real Gmail inboxes in read-only mode, parses email files, and exports clean reports for team managers.
            </p>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={() => setShowTechDetails((v) => !v)}
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
          >
            {showTechDetails ? (
              <>
                <ChevronUp className="w-4 h-4" />
                <span>Hide Technical Details</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-4 h-4" />
                <span>Show Technical Details (For Your Resume)</span>
              </>
            )}
          </button>

          {showTechDetails && (
            <div className="mt-4 overflow-x-auto border border-slate-200 rounded-md">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                    <th className="py-2.5 pl-4 pr-3 font-medium">Part</th>
                    <th className="py-2.5 px-3 font-medium">Your Original Python Script</th>
                    <th className="py-2.5 pl-3 pr-4 font-medium">This Web App</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-slate-700">
                  <tr>
                    <td className="py-2.5 pl-4 pr-3 font-medium text-slate-900">Reading Mails</td>
                    <td className="py-2.5 px-3 font-mono">incoming_tickets.txt &amp; input()</td>
                    <td className="py-2.5 pl-3 pr-4">Gmail read-only sync, .eml/.csv upload, and quick form</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pl-4 pr-3 font-medium text-slate-900">AI + Backup</td>
                    <td className="py-2.5 px-3 font-mono">analyze_ticket() + analyze_by_keywords()</td>
                    <td className="py-2.5 pl-3 pr-4">Server API using Gemini structured JSON + automatic keyword backup</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pl-4 pr-3 font-medium text-slate-900">Daily Output</td>
                    <td className="py-2.5 px-3 font-mono">urgent_alerts.txt &amp; daily_summary.txt</td>
                    <td className="py-2.5 pl-3 pr-4">Live dashboard + downloadable .txt and .csv reports</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
