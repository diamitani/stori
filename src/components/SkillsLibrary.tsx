/** Ready-made playbooks. "Run" hands the request to the Showrunner. */
import React, { useEffect, useState } from 'react';
import { platformApi, type SkillSummary } from '../lib/api';

export function SkillsLibrary({ onRun }: { onRun: (prompt: string) => void }) {
  const [skills, setSkills] = useState<SkillSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    platformApi.skills().then((r) => setSkills(r.skills)).catch((e) => setError(e.message));
  }, []);

  return (
    <div className="space-y-6">
      <div className="border-b border-[#E5E0D5] pb-5">
        <h1 className="font-editorial text-3xl font-semibold tracking-tight">Skills</h1>
        <p className="mt-1 text-sm text-[#5C5852]">One-click playbooks the Showrunner follows on your current story. Each run uses AI actions.</p>
      </div>
      {error && <p role="alert" className="text-sm text-[#9E2A2B]">{error}</p>}
      {!skills && !error && <p className="text-sm text-[#5C5852]">Loading skills...</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        {skills?.map((s) => (
          <article key={s.id} className="flex flex-col justify-between rounded-xl border border-[#E5E0D5] bg-white p-5">
            <div>
              <p className="text-[11px] text-[#5C5852]">{s.category}</p>
              <h2 className="mt-1 font-editorial text-lg font-semibold">{s.name}</h2>
              <p className="mt-1.5 text-sm text-[#5C5852]">{s.description}</p>
            </div>
            <button type="button" onClick={() => onRun(s.starter)} className="mt-4 self-start rounded-lg bg-[#1E3A5F] px-4 py-2 text-xs font-medium text-white hover:bg-[#162C49]">
              Run skill
            </button>
          </article>
        ))}
      </div>
    </div>
  );
}
