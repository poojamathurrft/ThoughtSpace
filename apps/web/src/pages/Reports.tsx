import { useState } from 'react';
import { Download } from 'lucide-react';
import { useGet } from '@/lib/hooks';
import { useToast } from '@/components/toast';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/field';
import { PageHeader, Select } from '@/components/ui/kit';
import { api } from '@/lib/api';
import { useAct } from '@/lib/hooks';
import { Textarea } from '@/components/ui/kit';

const base = (import.meta.env.VITE_API_URL ?? '') + '/api';
interface Doc { doc: { title: string; subtitle?: string; sections: { heading: string; columns: string[]; rows: (string | number)[][] }[]; text?: { heading: string; body: string }[] } }

async function download(path: string, ext: string) {
  const res = await fetch(`${base}${path}${path.includes('?') ? '&' : '?'}format=${ext}`, { credentials: 'include' });
  if (!res.ok) throw new Error('Export failed');
  const a = document.createElement('a'); a.href = URL.createObjectURL(await res.blob()); a.download = `report.${ext}`; a.click(); URL.revokeObjectURL(a.href);
}

export default function Reports() {
  const toast = useToast(); const now = new Date(); const [month, setMonth] = useState(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`); const [intern, setIntern] = useState(''); const [kind, setKind] = useState<'monthly' | 'intern' | 'internship'>('monthly'); const [final, setFinal] = useState('');
  const people = useGet<{ id: string; name: string; role: { key: string } }[]>('/users?includeInactive=true');
  const path = kind === 'monthly' ? `/reports/monthly?month=${month}` : intern ? (kind === 'intern' ? `/reports/intern/${intern}?month=${month}` : `/reports/internship/${intern}`) : null;
  const q = useGet<Doc>(path, ['report', path]);
  const saveFinal = useAct(() => api(`/reports/internship/${intern}/final-assessment`, { method: 'PUT', body: { text: final } }), ['report'], 'Final assessment saved');
  const exp = (ext: string) => path && download(path.replace(/&?format=\w+/, ''), ext).catch(() => toast('Export failed', 'error'));
  return (
    <div>
      <PageHeader title="Reports" sub="Descriptive summaries for review and export — no rankings." />
      <Card className="mb-5 flex flex-wrap items-end gap-3 p-4">
        <div><label htmlFor="k" className="block text-sm font-semibold">Report</label><Select id="k" value={kind} onChange={(e) => setKind(e.target.value as any)} className="w-56"><option value="monthly">Monthly (whole team)</option><option value="intern">Individual intern</option><option value="internship">Internship completion</option></Select></div>
        {kind !== 'internship' && <div><label htmlFor="m" className="block text-sm font-semibold">Month</label><Input id="m" type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="w-44" /></div>}
        {kind !== 'monthly' && <div><label htmlFor="i" className="block text-sm font-semibold">Intern</label><Select id="i" value={intern} onChange={(e) => setIntern(e.target.value)} className="w-56"><option value="">Choose…</option>{people.data?.filter((p) => p.role.key === 'INTERN').map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></div>}
        <Button variant="secondary" disabled={!path} onClick={() => void exp('xlsx')}><Download size={14} />Excel</Button><Button variant="secondary" disabled={!path} onClick={() => void exp('pdf')}><Download size={14} />PDF</Button>
      </Card>
      {kind === 'internship' && intern && <Card className="mb-5 p-4"><h2 className="font-display text-lg font-semibold">Final assessment (review before exporting)</h2><Textarea aria-label="Final assessment" rows={4} value={final} onChange={(e) => setFinal(e.target.value)} className="mt-2" /><Button className="mt-2" size="sm" onClick={() => saveFinal.mutate()}>Save assessment</Button></Card>}
      {q.data && <Card className="p-5"><h2 className="font-display text-2xl font-semibold">{q.data.doc.title}</h2><p className="text-sm text-muted">{q.data.doc.subtitle}</p>
        {q.data.doc.text?.map((t) => <div key={t.heading} className="mt-3"><h3 className="font-semibold">{t.heading}</h3><p className="whitespace-pre-wrap text-sm">{t.body || '—'}</p></div>)}
        {q.data.doc.sections.map((s) => <div key={s.heading} className="mt-5 overflow-x-auto"><h3 className="font-display text-lg font-semibold">{s.heading}</h3>{!s.rows.length ? <p className="text-sm text-muted">No data for this period.</p> : <table className="mt-1 w-full text-sm"><thead><tr className="border-b border-line text-left text-muted">{s.columns.map((c) => <th key={c} className="py-1 pr-3">{c}</th>)}</tr></thead><tbody>{s.rows.map((r, i) => <tr key={i} className="border-b border-line/60">{r.map((c, j) => <td key={j} className="py-1 pr-3">{c}</td>)}</tr>)}</tbody></table>}</div>)}</Card>}
    </div>
  );
}
