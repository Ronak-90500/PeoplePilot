import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { AlertCircle, Bot, FileText, FlaskConical, Info, SendHorizontal, Sparkles, Trash2 } from 'lucide-react';
import { chatApi } from '../api/services';
import { errorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Avatar } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/Modal';
import { ErrorState, Spinner } from '../components/ui/States';
import RichText from '../components/RichText';
import { fmtDateTime } from '../utils/format';

const SUGGESTIONS = ['How many leaves can I take?', 'What is the maternity leave policy?', 'What is the work-from-home policy?', 'How do I apply for sick leave?'];

function Typing() {
  return (
    <div className="flex items-center gap-1 py-1" aria-label="Assistant is typing">
      {[0, 1, 2].map((i) => <span key={i} className="typing-dot h-2 w-2 rounded-full bg-slate-400" style={{ animationDelay: `${i * 0.15}s` }} />)}
    </div>
  );
}

function AssistantBubble({ msg }) {
  return (
    <div className="flex gap-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-violet-500 text-white"><Bot className="h-4 w-4" /></span>
      <div className="min-w-0 max-w-[85%]">
        <div className={`rounded-2xl rounded-tl-sm border px-4 py-3 text-slate-700 shadow-sm ${msg.error ? 'border-red-200 bg-red-50' : msg.answered === false ? 'border-amber-200 bg-amber-50/60' : 'border-slate-200 bg-white'}`}>
          {msg.pending ? <Typing /> : msg.error ? (
            <p className="flex items-start gap-2 text-sm text-red-700"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{msg.error}</p>
          ) : <RichText text={msg.answer} />}
        </div>
        {!msg.pending && !msg.error && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 px-1 text-[11px] text-slate-400">
            {msg.sources?.length > 0 && [...new Map(msg.sources.map((s) => [s.title, s])).values()].map((s) => (
              <span key={s.title} className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-slate-600"><FileText className="h-3 w-3" />{s.title}</span>
            ))}
            {msg.mode === 'demo' && <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-1.5 py-0.5 text-amber-800"><FlaskConical className="h-3 w-3" />Demo mode</span>}
            {msg.createdAt && <span>{fmtDateTime(msg.createdAt)}</span>}
          </div>
        )}
      </div>
    </div>
  );
}

export default function Chat() {
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [params, setParams] = useSearchParams();
  const endRef = useRef(null);
  const inputRef = useRef(null);
  const autoAsked = useRef(false);

  const load = useCallback(async () => {
    setLoading(true); setLoadError('');
    try {
      const [h, s] = await Promise.all([chatApi.history(), chatApi.status()]);
      setMessages(h.items);
      setStatus(s);
    } catch (err) {
      setLoadError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  const send = useCallback(async (text) => {
    const question = text.trim();
    if (!question || sending) return;
    if (question.length > 2000) return toast.error('Question is too long (max 2000 characters)');
    const tempId = `tmp-${Date.now()}`;
    setMessages((m) => [...m, { _id: tempId, question, pending: true }]);
    setInput('');
    setSending(true);
    try {
      const { message } = await chatApi.ask(question);
      setMessages((m) => m.map((x) => (x._id === tempId ? message : x)));
    } catch (err) {
      setMessages((m) => m.map((x) => (x._id === tempId ? { ...x, pending: false, error: errorMessage(err, 'The assistant could not answer right now. Please try again.') } : x)));
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  }, [sending]);

  // Support deep links like /chat?q=How+many+leaves... from the dashboard.
  useEffect(() => {
    const q = params.get('q');
    if (!loading && !loadError && q && !autoAsked.current) {
      autoAsked.current = true;
      setParams({}, { replace: true });
      send(q);
    }
  }, [loading, loadError, params, setParams, send]);

  const clear = async () => {
    try {
      await chatApi.clear();
      setMessages([]);
      toast.success('Conversation cleared');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setConfirmClear(false);
    }
  };

  const onKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input); }
  };

  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col lg:h-screen">
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-600"><Sparkles className="h-5 w-5" /></span>
          <div>
            <h1 className="text-sm font-semibold text-slate-900">AI HR Assistant</h1>
            <p className="text-xs text-slate-500">Answers are based only on your company’s uploaded policies</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {messages.length > 0 && <button onClick={() => setConfirmClear(true)} className="rounded-md p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600" title="Clear conversation" aria-label="Clear conversation"><Trash2 className="h-4 w-4" /></button>}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto bg-slate-50">
        <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6">
          {loading ? <div className="flex justify-center py-20"><Spinner className="h-7 w-7" /></div>
            : loadError ? <ErrorState message={loadError} onRetry={load} />
            : (
              <>
                {user.role === 'hr' && status?.mode === 'demo' && (
                  <div className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
                    <Info className="mt-0.5 h-4 w-4 shrink-0" />
                    <p><strong>Demo mode:</strong> the server has no Gemini API key, so the assistant quotes the most relevant sentences from your policy documents instead of writing an AI answer. Add <code className="rounded bg-amber-100 px-1">GEMINI_API_KEY</code> to <code className="rounded bg-amber-100 px-1">backend/.env</code> for full AI responses.</p>
                  </div>
                )}
                {status && status.indexedChunks === 0 && (
                  <div className="flex gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-600"><Info className="mt-0.5 h-4 w-4 shrink-0" />No policy documents have been processed yet. {user.role === 'hr' ? 'Upload PDFs on the Company Policies page.' : 'Ask HR to upload the policy documents.'}</div>
                )}
                {messages.length === 0 ? (
                  <div className="py-10 text-center">
                    <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-violet-500 text-white shadow-lg shadow-brand-200"><Bot className="h-7 w-7" /></span>
                    <h2 className="mt-4 text-lg font-semibold text-slate-900">How can I help, {user.name.split(' ')[0]}?</h2>
                    <p className="mt-1 text-sm text-slate-500">Ask about leave, benefits, remote work or any company policy.</p>
                    <div className="mx-auto mt-6 grid max-w-xl gap-2 sm:grid-cols-2">
                      {SUGGESTIONS.map((s) => (
                        <button key={s} onClick={() => send(s)} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-left text-sm text-slate-700 shadow-sm transition hover:border-brand-300 hover:bg-brand-50">{s}</button>
                      ))}
                    </div>
                  </div>
                ) : messages.map((m) => (
                  <div key={m._id} className="space-y-4">
                    <div className="flex justify-end gap-3">
                      <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-brand-600 px-4 py-2.5 text-sm text-white shadow-sm whitespace-pre-wrap">{m.question}</div>
                      <Avatar name={user.name} size="sm" />
                    </div>
                    <AssistantBubble msg={m} />
                  </div>
                ))}
                <div ref={endRef} />
              </>
            )}
        </div>
      </div>

      <div className="border-t border-slate-200 bg-white px-4 py-3 sm:px-6">
        <form className="mx-auto flex max-w-3xl items-end gap-2" onSubmit={(e) => { e.preventDefault(); send(input); }}>
          <textarea ref={inputRef} rows={1} value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={onKeyDown} disabled={loading || !!loadError}
            placeholder="Ask a question about company policies…" maxLength={2000}
            className="input max-h-40 min-h-[44px] flex-1 resize-none py-2.5" aria-label="Your question" />
          <button type="submit" disabled={!input.trim() || sending} className="flex h-[44px] w-[44px] items-center justify-center rounded-lg bg-brand-600 text-white shadow-sm hover:bg-brand-700 disabled:opacity-50" aria-label="Send">
            {sending ? <Spinner className="h-4 w-4 text-white" /> : <SendHorizontal className="h-4 w-4" />}
          </button>
        </form>
        <p className="mx-auto mt-1.5 max-w-3xl text-[11px] text-slate-400">The assistant only uses uploaded policy documents. For anything it can’t find, contact HR. Press Enter to send, Shift+Enter for a new line.</p>
      </div>

      <ConfirmDialog open={confirmClear} onClose={() => setConfirmClear(false)} onConfirm={clear} title="Clear conversation?" message="This permanently deletes your chat history with the assistant." confirmLabel="Clear history" />
    </div>
  );
}
