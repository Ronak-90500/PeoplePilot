import { useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { AlertTriangle, CheckCircle2, Eye, FileText, Layers, Loader2, RefreshCw, Search, Trash2, UploadCloud } from 'lucide-react';
import { policyApi } from '../api/services';
import { errorMessage } from '../api/client';
import { useAsync } from '../hooks/useAsync';
import { useAuth } from '../context/AuthContext';
import { Card, PageHeader } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Modal, { ConfirmDialog } from '../components/ui/Modal';
import { Field, Input, Textarea } from '../components/ui/Field';
import { EmptyState, ErrorState, PageLoader, Spinner } from '../components/ui/States';
import { fmtBytes, fmtDate } from '../utils/format';

const MAX_MB = 10;

function UploadModal({ open, onClose, onUploaded }) {
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [progress, setProgress] = useState(null);
  const [drag, setDrag] = useState(false);
  const inputRef = useRef(null);

  const reset = () => { setFile(null); setTitle(''); setDescription(''); setError(''); setProgress(null); };
  const close = () => { if (progress === null) { reset(); onClose(); } };

  const pick = (f) => {
    setError('');
    if (!f) return;
    if (f.type !== 'application/pdf' && !f.name.toLowerCase().endsWith('.pdf')) return setError('Only PDF files are supported');
    if (f.size > MAX_MB * 1024 * 1024) return setError(`File is too large (max ${MAX_MB} MB)`);
    setFile(f);
    if (!title) setTitle(f.name.replace(/\.pdf$/i, '').replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()));
  };

  const submit = async () => {
    if (!file) return setError('Choose a PDF file');
    if (title.trim().length < 3) return setError('Title must be at least 3 characters');
    const form = new FormData();
    form.append('file', file);
    form.append('title', title.trim());
    form.append('description', description.trim());
    setProgress(0);
    try {
      const { policy } = await policyApi.upload(form, (e) => setProgress(e.total ? Math.round((e.loaded / e.total) * 100) : 0));
      if (policy.status === 'ready') toast.success(`“${policy.title}” processed into ${policy.chunkCount} searchable chunks`);
      else toast.error(`Uploaded, but processing failed: ${policy.error}`);
      onUploaded();
      reset();
      onClose();
    } catch (err) {
      setError(errorMessage(err, 'Upload failed'));
      setProgress(null);
    }
  };

  return (
    <Modal open={open} onClose={close} title="Upload policy document" description="PDFs are parsed, split into chunks and indexed for the AI assistant."
      footer={<><Button variant="secondary" onClick={close} disabled={progress !== null}>Cancel</Button><Button icon={UploadCloud} onClick={submit} loading={progress !== null}>{progress === null ? 'Upload & process' : progress < 100 ? `Uploading ${progress}%` : 'Processing…'}</Button></>}>
      <div className="space-y-4">
        {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</div>}
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files[0]); }}
          onClick={() => inputRef.current?.click()}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition ${drag ? 'border-brand-500 bg-brand-50' : 'border-slate-300 hover:border-brand-400 hover:bg-slate-50'}`}>
          <input ref={inputRef} type="file" accept="application/pdf,.pdf" className="hidden" onChange={(e) => pick(e.target.files[0])} />
          {file ? (
            <><FileText className="h-8 w-8 text-brand-600" /><p className="mt-2 text-sm font-medium text-slate-900">{file.name}</p><p className="text-xs text-slate-500">{fmtBytes(file.size)} · click to change</p></>
          ) : (
            <><UploadCloud className="h-8 w-8 text-slate-400" /><p className="mt-2 text-sm font-medium text-slate-700">Drop a PDF here or click to browse</p><p className="text-xs text-slate-500">PDF only, up to {MAX_MB} MB. Text-based PDFs (not scans).</p></>
          )}
        </div>
        <Field label="Title"><Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="e.g. Leave Policy 2026" /></Field>
        <Field label="Description (optional)"><Textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} placeholder="What does this policy cover?" /></Field>
      </div>
    </Modal>
  );
}

function ChunksModal({ policy, onClose }) {
  const { data, loading, error } = useAsync(() => (policy ? policyApi.chunks(policy._id) : Promise.resolve(null)), [policy?._id]);
  return (
    <Modal open={!!policy} onClose={onClose} size="lg" title={policy?.title} description="Extracted text chunks used for AI retrieval">
      {loading ? <PageLoader /> : error ? <ErrorState message={error} /> : (
        <ol className="space-y-3">
          {data?.chunks.map((c) => (
            <li key={c.index} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Chunk {c.index + 1}</p>
              <p className="whitespace-pre-wrap text-sm text-slate-700">{c.text}</p>
            </li>
          ))}
        </ol>
      )}
    </Modal>
  );
}

const STATUS = {
  ready: <Badge tone="green" icon={CheckCircle2}>Indexed</Badge>,
  processing: <Badge tone="blue" icon={Loader2}>Processing</Badge>,
  failed: <Badge tone="red" icon={AlertTriangle}>Failed</Badge>,
};

export default function Policies() {
  const { isHR } = useAuth();
  const { data, loading, error, reload } = useAsync(() => policyApi.list(), []);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [del, setDel] = useState(null);
  const [chunksOf, setChunksOf] = useState(null);
  const [busy, setBusy] = useState(null);
  const [q, setQ] = useState('');

  const open = async (p) => {
    setBusy(`open-${p._id}`);
    // Open the tab synchronously so pop-up blockers allow it, then point it at the PDF.
    const win = window.open('', '_blank');
    try {
      const blob = await policyApi.file(p._id);
      const url = URL.createObjectURL(blob);
      if (win) win.location.href = url; else window.location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      win?.close();
      toast.error(errorMessage(err, 'Could not open file'));
    } finally { setBusy(null); }
  };

  const reprocess = async (p) => {
    setBusy(`re-${p._id}`);
    try {
      const { policy } = await policyApi.reprocess(p._id);
      policy.status === 'ready' ? toast.success('Document re-processed') : toast.error(policy.error || 'Processing failed');
      reload({ silent: true });
    } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(null); }
  };

  const remove = async () => {
    setBusy('delete');
    try {
      await policyApi.remove(del._id);
      toast.success('Policy deleted');
      reload({ silent: true });
    } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(null); setDel(null); }
  };

  const items = (data?.items || []).filter((p) => !q || `${p.title} ${p.description} ${p.fileName}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <>
      <PageHeader title="Company Policies" description={isHR ? 'Upload policy PDFs to power the AI HR assistant.' : 'Browse the official company policy documents.'}
        actions={isHR && <Button icon={UploadCloud} onClick={() => setUploadOpen(true)}>Upload policy</Button>} />
      {error ? <Card><ErrorState message={error} onRetry={reload} /></Card> : loading ? <PageLoader /> : data.items.length === 0 ? (
        <Card><EmptyState icon={FileText} title="No policies uploaded yet" description={isHR ? 'Upload your first policy PDF. The AI assistant will use it to answer employee questions.' : 'HR hasn’t published any policy documents yet.'}
          action={isHR && <Button icon={UploadCloud} onClick={() => setUploadOpen(true)}>Upload policy</Button>} /></Card>
      ) : (
        <>
          <div className="relative mb-4 max-w-sm"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input className="input pl-9" placeholder="Search policies" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          {items.length === 0 ? <Card><EmptyState icon={Search} title="No matching policies" /></Card> : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {items.map((p) => (
                <div key={p._id} className="card flex flex-col p-5">
                  <div className="flex items-start justify-between gap-3">
                    <span className="rounded-lg bg-red-50 p-2.5 text-red-600"><FileText className="h-5 w-5" /></span>
                    {isHR ? STATUS[p.status] : null}
                  </div>
                  <h3 className="mt-3 font-semibold text-slate-900">{p.title}</h3>
                  <p className="mt-1 line-clamp-2 flex-1 text-sm text-slate-500">{p.description || p.fileName}</p>
                  {p.status === 'failed' && isHR && <p className="mt-2 rounded-md bg-red-50 px-2 py-1 text-xs text-red-700">{p.error}</p>}
                  <div className="mt-4 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-400">
                    <span>{fmtDate(p.createdAt)}</span><span>{fmtBytes(p.fileSize)}</span>{p.pageCount > 0 && <span>{p.pageCount} page{p.pageCount > 1 ? 's' : ''}</span>}
                    {isHR && <span className="inline-flex items-center gap-1"><Layers className="h-3 w-3" />{p.chunkCount} chunks</span>}
                    {p.uploadedBy && <span>by {p.uploadedBy.name}</span>}
                  </div>
                  <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3">
                    <Button size="sm" variant="secondary" icon={Eye} loading={busy === `open-${p._id}`} onClick={() => open(p)}>View PDF</Button>
                    {isHR && (
                      <>
                        {p.status === 'ready' && <Button size="sm" variant="ghost" icon={Layers} onClick={() => setChunksOf(p)}>Chunks</Button>}
                        <button title="Re-process document" aria-label="Re-process document" onClick={() => reprocess(p)} className="ml-auto rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600">{busy === `re-${p._id}` ? <Spinner className="h-4 w-4" /> : <RefreshCw className="h-4 w-4" />}</button>
                        <button title="Delete" aria-label="Delete policy" onClick={() => setDel(p)} className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
      <UploadModal open={uploadOpen} onClose={() => setUploadOpen(false)} onUploaded={() => reload({ silent: true })} />
      <ChunksModal policy={chunksOf} onClose={() => setChunksOf(null)} />
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} onConfirm={remove} loading={busy === 'delete'} title="Delete policy?"
        message={`“${del?.title}” will be removed and the AI assistant will no longer use it to answer questions.`} confirmLabel="Delete policy" />
    </>
  );
}
