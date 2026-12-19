import { requireAdmin } from '@/lib/admin-auth';
import { pbList } from '@/lib/pb-server';

export const dynamic = 'force-dynamic';

// SEO-Wächter (19.12.2026): Tageswerte aus /root/bin/seo-watch.py (Mainserver, täglich 07:20) in pb-tracking
// `mkt_seo_watch`; Themen + Suchmuster in `mkt_seo_topics`. Woche bis vor 3 Tagen gegen den Schnitt der 4 Wochen davor.

const STATUS: Record<string, { label: string; cls: string; rank: number }> = {
  alarm: { label: 'Alarm', cls: 'bg-red-100 text-red-700', rank: 4 },
  warn: { label: 'Warnung', cls: 'bg-amber-100 text-amber-800', rank: 3 },
  steigt: { label: 'Im Plus', cls: 'bg-sky-100 text-sky-700', rank: 1 },
  ok: { label: 'Stabil', cls: 'bg-emerald-100 text-emerald-700', rank: 2 },
  zu_wenig: { label: 'Wenig Daten', cls: 'bg-slate-100 text-slate-500', rank: 0 },
};

function delta(now: number, base: number) {
  if (!base) return '';
  const d = (now / base - 1) * 100;
  return `${d >= 0 ? '+' : ''}${d.toFixed(0)} %`;
}

export default async function SeoWaechterPage() {
  await requireAdmin();
  const latest = await pbList('mkt_seo_watch', { sort: '-datum', perPage: 1, fields: 'datum' });
  const datum = latest.items[0]?.datum as string | undefined;
  const [{ items: rows }, { items: hist }, { items: topics }] = await Promise.all([
    datum ? pbList('mkt_seo_watch', { filter: `datum="${datum}"`, perPage: 200 }) : Promise.resolve({ items: [] as any[] }),
    pbList('mkt_seo_watch', { sort: '-datum', perPage: 500, fields: 'datum,gruppe,klicks,impr' }),
    pbList('mkt_seo_topics', { sort: 'reihenfolge', perPage: 200 }),
  ]);
  rows.sort((a: any, b: any) => (STATUS[b.status]?.rank ?? 0) - (STATUS[a.status]?.rank ?? 0) || b.impr_basis - a.impr_basis);
  const verlauf = (g: string) => hist.filter((h: any) => h.gruppe === g).slice(0, 30).reverse();
  const sumK = rows.reduce((a: number, r: any) => a + (r.klicks || 0), 0);
  const sumKb = rows.reduce((a: number, r: any) => a + (r.klicks_basis || 0), 0);
  const schlecht = rows.filter((r: any) => r.status === 'alarm' || r.status === 'warn');
  const ref = Object.fromEntries(topics.map((t: any) => [t.gruppe, t]));
  const refK = topics.reduce((a: number, t: any) => a + (t.ref_klicks || 0), 0);

  return (
    <div className="max-w-7xl">
      <h1 className="text-3xl font-extrabold mb-2">🚨 SEO-Wächter</h1>
      <p className="text-slate-600 mb-6 max-w-3xl">
        Täglich aus der Google Search Console (kuiper-safety.de und Rest von brandschutzdozenten.de), je Thema.
        Verglichen wird die Woche bis vor 3 Tagen mit dem Schnitt der 4 Wochen davor. Verschlechtert sich ein Thema,
        kommt eine Meldung in den Kuiper-Chat-Kanal <b>seo</b>; die SEO-Session schlägt Maßnahmen zur Freigabe vor.
        {datum ? <> Stand: <b>{new Date(datum).toLocaleDateString('de-DE')}</b>.</> : ' Noch kein Lauf.'}
      </p>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
        <div className="rounded-xl bg-white border p-4"><div className="text-xs text-slate-500">Klicks diese Woche</div><div className="text-2xl font-extrabold">{sumK}</div><div className="text-xs text-slate-500">Ø {sumKb.toFixed(0)} · {delta(sumK, sumKb)}</div></div>
        <div className="rounded-xl bg-white border p-4"><div className="text-xs text-slate-500">Themen mit Verlust</div><div className={`text-2xl font-extrabold ${schlecht.length ? 'text-red-600' : 'text-emerald-600'}`}>{schlecht.length}</div><div className="text-xs text-slate-500">von {rows.length}</div></div>
        <div className="rounded-xl bg-white border p-4"><div className="text-xs text-slate-500">Themen im Plus</div><div className="text-2xl font-extrabold text-sky-600">{rows.filter((r: any) => r.status === 'steigt').length}</div></div>
        <div className="rounded-xl bg-white border p-4"><div className="text-xs text-slate-500">Klicks/Woche vor dem Umzug</div><div className="text-2xl font-extrabold">{refK.toFixed(0)}</div><div className="text-xs text-red-600 font-semibold">jetzt {delta(sumK, refK)} (Juni/Juli 2026, brandschutzdozenten.de)</div></div>
        <div className="rounded-xl bg-white border p-4 hidden"><div className="text-xs text-slate-500">Beobachtete Themen</div><div className="text-2xl font-extrabold">{topics.filter((t: any) => t.aktiv).length}</div><div className="text-xs text-slate-500">Muster in mkt_seo_topics</div></div>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
            <tr><th className="text-left p-3">Thema</th><th className="p-3">Status</th><th className="text-right p-3">Klicks</th><th className="text-right p-3">Einblendungen</th><th className="text-right p-3">Position</th><th className="text-right p-3">Vor Umzug<br/><span className="normal-case font-normal">Klicks/Woche</span></th><th className="text-left p-3">Verlauf (Klicks)</th><th className="text-left p-3">Hinweis · Top-Suchen · Top-Seiten</th></tr>
          </thead>
          <tbody>
            {rows.map((r: any) => {
              const v = verlauf(r.gruppe);
              const max = Math.max(1, ...v.map((x: any) => x.klicks || 0));
              const st = STATUS[r.status] || STATUS.ok;
              return (
                <tr key={r.id} className="border-t align-top">
                  <td className="p-3 font-semibold">{r.label}</td>
                  <td className="p-3 text-center"><span className={`inline-block rounded-full px-2 py-0.5 text-xs font-bold ${st.cls}`}>{st.label}</span></td>
                  <td className="p-3 text-right tabular-nums">{r.klicks}<div className="text-xs text-slate-400">Ø {Number(r.klicks_basis).toFixed(1)} · {delta(r.klicks, r.klicks_basis)}</div></td>
                  <td className="p-3 text-right tabular-nums">{r.impr.toLocaleString('de-DE')}<div className="text-xs text-slate-400">Ø {Math.round(r.impr_basis).toLocaleString('de-DE')} · {delta(r.impr, r.impr_basis)}</div></td>
                  <td className="p-3 text-right tabular-nums">{Number(r.pos).toFixed(1)}<div className="text-xs text-slate-400">Ø {Number(r.pos_basis).toFixed(1)}</div></td>
                  <td className="p-3 text-right tabular-nums">{ref[r.gruppe]?.ref_klicks ?? '–'}<div className={`text-xs ${r.klicks < (ref[r.gruppe]?.ref_klicks || 0) * 0.7 ? 'text-red-600 font-semibold' : 'text-slate-400'}`}>{ref[r.gruppe]?.ref_klicks ? delta(r.klicks, ref[r.gruppe].ref_klicks) : ''} · Pos {ref[r.gruppe]?.ref_pos ?? '–'}</div></td>
                  <td className="p-3"><div className="flex items-end gap-0.5 h-8">{v.map((x: any, i: number) => <span key={i} title={`${x.datum}: ${x.klicks} Klicks`} className="w-1.5 rounded-sm bg-sky-400" style={{ height: `${Math.max(6, ((x.klicks || 0) / max) * 100)}%` }} />)}</div></td>
                  <td className="p-3 text-xs text-slate-600 max-w-md">
                    {r.hinweis && <div className="font-semibold text-slate-800 mb-1">{r.hinweis}</div>}
                    <div>{(r.top_anfragen || []).slice(0, 3).join(' · ')}</div>
                    <div className="text-slate-400 truncate">{(r.top_seiten || []).slice(0, 2).join(' · ')}</div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-400 mt-4">Regeln: Alarm bei Einblendungen unter 60 % oder Klicks unter 50 % des Schnitts oder Position 3 Plätze schlechter (nur wenn Ø-Position ≤ 20). Warnung bei 80 % / 70 % / 2 Plätzen. Themen unter 100 Einblendungen pro Woche: „Wenig Daten“.</p>
    </div>
  );
}
