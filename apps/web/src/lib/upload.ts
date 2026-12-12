import { api } from './api';
/** Direct-to-R2 upload via a short-lived signed URL minted by the API. */
export async function uploadFile(purpose: 'receipt' | 'knowledge' | 'avatar', file: File) {
  const { key, url, headers } = await api<{ key: string; url: string; headers: Record<string, string> }>('/files/upload-url', { method: 'POST', body: { purpose, filename: file.name, mime: file.type, size: file.size } });
  const res = await fetch(url, { method: 'PUT', headers, body: file });
  if (!res.ok) throw new Error('Upload failed');
  return key;
}
