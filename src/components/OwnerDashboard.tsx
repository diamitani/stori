/** Business numbers for the owner. The server only answers addresses in ADMIN_EMAILS. */
import React, { useEffect, useState } from 'react';
import { platformApi, type AdminOverview } from '../lib/api';

export function OwnerDashboard({ authToken }: { authToken: string }) {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    platformApi.admin(authToken).then(setData).catch((e) => setError(e.message));
  }, [authToken]);

  if (error) return <p role="alert" className="text-sm text-[#9E2A2B]">{error}</p>;
  if (!data) return <p className="text-sm text-[#5C5852]">Loading your numbers...</p>;

  const stats = [
    ['Estimated monthly revenue', `$${data.estimatedMrr}`, 'From plan counts. Stripe is the source of truth.'],
    ['Accounts', String(data.users.total), `${data.users.byPlan.free} free · ${data.users.byPlan.pro} Pro · ${data.users.byPlan.studio} Studio`],
    ['AI actions today', String(data.ai.today.actions), `${data.ai.last30Days.actions} in 30 days`],
    ['AI tokens, 30 days', data.ai.last30Days.tokens.toLocaleString(), 'Compare cost in Vercel AI Gateway'],
  ];
  const card = 'rounded-xl border border-[#E5E0D5] bg-white p-5';

  return (
    <div className="space-y-6">
      <h1 className="font-editorial text-3xl font-semibold tracking-tight">Owner dashboard</h1>
      {data.truncated && <p className="text-xs text-[#9E2A2B]">Showing the newest 1,000 rows only, so totals are low.</p>}
      {data.alerts.length > 0 && (
        <div role="alert" className="rounded-lg border border-[#9E2A2B]/30 bg-[#9E2A2B]/5 p-4 text-xs text-[#9E2A2B]">
          {data.alerts.length} refund, dispute or fraud notice(s). Check Stripe. Latest: {data.alerts[0].action}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map(([label, value, note]) => (
          <div key={label} className={card}>
            <p className="text-xs text-[#5C5852]">{label}</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">{value}</p>
            <p className="mt-1 text-[11px] text-[#5C5852]">{note}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className={card}>
          <h2 className="text-sm font-semibold">Newest accounts</h2>
          <ul className="mt-3 space-y-2 text-xs">
            {data.users.recent.length === 0 && <li className="text-[#5C5852]">None yet.</li>}
            {data.users.recent.map((u) => (
              <li key={u.email} className="flex justify-between gap-3">
                <span className="truncate">{u.name} · {u.email}</span>
                <span className="shrink-0 text-[#5C5852]">{u.plan} · {u.createdAt.slice(0, 10)}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className={card}>
          <h2 className="text-sm font-semibold">Inquiries ({data.subscribers} newsletter subscribers)</h2>
          <ul className="mt-3 space-y-3 text-xs">
            {data.inquiries.length === 0 && <li className="text-[#5C5852]">None yet.</li>}
            {data.inquiries.map((q) => (
              <li key={q.email + q.createdAt}>
                <p className="font-medium">{q.name} · {q.email} · {q.projectType}</p>
                <p className="text-[#5C5852]">{q.message}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
