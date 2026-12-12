import { useState } from 'react';
import { ExternalLink, FileText, Plus } from 'lucide-react';
import { useGet, useAct } from '@/lib/hooks';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/auth/auth';
import { uploadFile } from '@/lib/upload';
import { useToast } from '@/components/toast';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/field';
import { EmptyState } from '@/components/ui/empty-state';
import { FormModal, PageHeader, Select } from '@/components/ui/kit';

interface K { id: string; title: string; description: string | null; kind: 'FILE' | 'LINK'; url: string | null; fileName: string | null; adminOnly: boolean; category?: { name: string } | null; uploadedBy: { name: string } }
export default function Knowledge() {
  const { user } = useAuth(); const toast = useToast(); const [q, setQ] = useState(''); const [cat, setCat] = useState(''); const [m, setM] = useState(false); const [file, setFile] = useState<File | null>(null); const [busy, setBusy] = useState(false);
  const list = useGet<K[]>(`/knowledge?q=${encodeURIComponent(q)}${cat ? `&categoryId=${cat}` : ''}`); const cats = useGet<{ id: string; name: string }[]>('/knowledge/categories');
  const inv = ['/knowledge']; const remove = useAct((id: string) => api(`/knowledge/${id}`, { method: 'DELETE' }), inv, 'Removed');
  const submit = async (v: Record<string, string>) => {
    setBusy(true);
    try { const body: any = { title: v.title, description: v.description || undefined, categoryId: v.categoryId || undefined, adminOnly: v.adminOnly === 'yes' };
      if (file) { body.fileKey = await uploadFile('knowledge', file); body.fileName = file.name; body.fileMime = file.type; body.fileSize = file.size; } else body.url = v.url;
      await api('/knowledge', { method: 'POST', body }); toast('Added to the library'); setM(false); setFile(null); void list.refetch(); }
    catch (e) { toast(e instanceof ApiError ? e.message : 'Upload failed', 'error'); } finally { setBusy(false); }
  };
  const download = async (id: string) => { try { const r = await api<{ url: string }>(`/knowledge/${id}/download`); window.open(r.url, '_blank', 'noopener'); } catch (e) { toast(e instanceof ApiError ? e.message : 'Failed', 'error'); } };
  return (
    <div>
      <PageHeader title="Knowledge repository" sub="Research, guidelines and handy links." action={<Button onClick={() => setM(true)}><Plus size={16} />Add resource</Button>} />
      <div className="mb-4 flex flex-wrap gap-2"><Input aria-label="Search resources" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" /><Select aria-label="Category" className="w-48" value={cat} onChange={(e) => setCat(e.target.value)}><option value="">All categories</option>{cats.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></div>
      <Card>{!list.data?.length ? <EmptyState title="Nothing here yet" body="Add a link or upload a document to start the library." /> : <ul className="divide-y divide-line">{list.data.map((r) => (
        <li key={r.id} className="flex flex-wrap items-center gap-3 p-4"><div className="min-w-0 flex-1"><div className="font-semibold">{r.title}{r.adminOnly && <span className="ml-2 text-xs text-muted">(admin only)</span>}</div><div className="text-sm text-muted">{r.category?.name} · {r.uploadedBy.name}{r.description ? ` · ${r.description}` : ''}</div></div>
          {r.kind === 'LINK' ? <a className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 underline" href={r.url!} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} />Open link</a> : <Button size="sm" variant="secondary" onClick={() => void download(r.id)}><FileText size={14} />{r.fileName ?? 'Download'}</Button>}
          {user!.role === 'ADMIN' && <Button size="sm" variant="ghost" onClick={() => remove.mutate(r.id)}>Remove</Button>}</li>))}</ul>}</Card>
      <FormModal open={m} onClose={() => { setM(false); setFile(null); }} title="Add resource" description="Paste a link, or choose a file below." busy={busy} onSubmit={submit}
        fields={[{ name: 'title', label: 'Title', required: true }, { name: 'url', label: 'Link (leave empty when uploading a file)', type: 'url' }, { name: 'categoryId', label: 'Category', type: 'select', options: cats.data?.map((c) => ({ value: c.id, label: c.name })) }, { name: 'description', label: 'Description', type: 'textarea' }, ...(user!.role === 'ADMIN' ? [{ name: 'adminOnly', label: 'Access', type: 'select' as const, options: [{ value: 'yes', label: 'Administrators only' }] }] : [])]} />
      {m && <div className="fixed bottom-4 left-1/2 z-[70] -translate-x-1/2 rounded-[12px] border border-line bg-surface p-3 shadow-soft"><label className="text-sm font-semibold">File (optional, ≤25 MB) <input aria-label="Resource file" type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="mt-1 block text-sm" /></label></div>}
    </div>
  );
}
