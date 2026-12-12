import type { NccMatch } from './nccReferences';
export type PublisherCheck = { checkedAt: string; source: string; status: 'checked' | 'unavailable'; notices: string[]; pageSha256?: string };
export async function checkStandardsPublisher(): Promise<PublisherCheck> {
  const response = await fetch('/api/standards-library?publisher-check=1');
  if (!response.ok) throw Error('Publisher check unavailable on this host.');
  return response.json();
}
export type StandardsDocument = { id:string; title:string; filename:string; category:string; edition:string|null; kind:string };
export const standardsOriginalUrl = (id:string,page=1) => `/api/standards-library?document=${encodeURIComponent(id)}#page=${page}`;
export async function listStandardsLibrary(): Promise<StandardsDocument[]> {
  const response = await fetch('/api/standards-library');
  if (!response.ok) return [];
  return (await response.json()).documents;
}
export async function searchStandardsLibrary(topic:string,edition?:string,signal?:AbortSignal):Promise<NccMatch[]> {
  const params = new URLSearchParams({q:topic}); if(edition)params.set('edition',edition);
  const response=await fetch(`/api/standards-library?${params}`,{signal});
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    const reason = body && typeof body === 'object' && 'error' in body ? body.error : null;
    if (reason === 'This computer’s standards library is not connected on this host.')
      throw Error('Standards search requires a local development host with the indexed library connected. No standards were checked.');
    if (reason === 'The local reference library could not be read. Original files are preserved.')
      throw Error('The local standards index could not be read. Check the index and search service before retrying. No standards were checked.');
    throw Error('The indexed standards library is unavailable on this host. No standards were checked.');
  }
  const rows=await response.json() as Array<{document:{id:string;filename:string;edition:string|null;sha256:string};pdf_page:number;excerpt:string}>;
  return rows.map(row=>({id:`library:${row.document.id}:${row.pdf_page}`,documentId:row.document.id,
    documentName:row.document.filename,edition:row.document.edition||'Edition not established',sha256:row.document.sha256,
    page:row.pdf_page,text:row.excerpt,section:null,score:1}));
}
