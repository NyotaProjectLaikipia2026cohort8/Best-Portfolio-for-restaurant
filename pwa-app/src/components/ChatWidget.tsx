import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Bot, ImagePlus, LoaderCircle, LogOut, MessageCircle, Send, UserRound, X } from 'lucide-react';
import {
  askGuestAI, clearSession, fetchMessages,
  fetchPrivateImage, readSession, registerCustomer, sendImageMessage, sendText,
  uploadImage, type ChatMessage, type ChatSession,
} from '../lib/chat-api';

declare global {
  interface Window {}
}

export default function ChatWidget() {
  const [session, setSession] = useState<ChatSession | null>(() => readSession());
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('Connecting');
  const [error, setError] = useState('');
  const [images, setImages] = useState<Record<string, string>>({});
  const fileRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    if (!session) return;
    try {
      const next = await fetchMessages(session);
      setMessages(next);
      setStatus('Connected');
      setError('');
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Unable to load messages.';
      setStatus('Connection issue');
      setError(message);
      if (/session is not valid/i.test(message)) {
        clearSession(); setSession(null);
      }
    }
  }, [session]);

  useEffect(() => {
    if (!session) return;
    void refresh();
    const timer = window.setInterval(() => { void refresh(); }, 7000);
    return () => window.clearInterval(timer);
  }, [session, refresh]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    if (!session) return;
    const missing = messages.filter(m => m.messageType === 'image' && m.mediaId && !images[m.mediaId]);
    missing.forEach(message => {
      fetchPrivateImage(session, message.mediaId)
        .then(src => setImages(prev => ({ ...prev, [message.mediaId]: src })))
        .catch(() => setImages(prev => ({ ...prev, [message.mediaId]: 'unavailable' })));
    });
  }, [messages, session, images]);

  const context = useMemo(() => messages.slice(-12).map(m => `${m.name}: ${m.message || (m.messageType === 'image' ? '[shared an image]' : '')}`).join('\n').slice(-5000), [messages]);

  async function handleRegister(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const next = await registerCustomer({ name, email, consent });
      setSession(next); setStatus('Connected');
    } catch (e) { setError(e instanceof Error ? e.message : 'Registration failed.'); }
    finally { setBusy(false); }
  }

  async function handleSend(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!session || !text || busy) return;
    setBusy(true); setError('');
    try {
      await sendText(session, text);
      setDraft('');
      await refresh();
      const lower = text.toLowerCase();
      const question = lower.startsWith('@ai') ? text.slice(3).trim()
        : lower.startsWith('ai,') ? text.slice(3).trim()
        : lower.startsWith('le rustique assistant') ? text.replace(/^le rustique assistant/i, '').trim() : '';
      if (question) {
        await askGuestAI(session, question, context);
        await refresh();
      }
    } catch (e) { setError(e instanceof Error ? e.message : 'Message could not be sent.'); }
    finally { setBusy(false); }
  }

  async function handleImage(file?: File) {
    if (!session || !file || busy) return;
    setBusy(true); setError('');
    try {
      const media = await uploadImage(session, file);
      await sendImageMessage(session, media.mediaId);
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : 'Image upload failed.'); }
    finally { setBusy(false); if (fileRef.current) fileRef.current.value = ''; }
  }

  function signOut() {
    clearSession(); setSession(null); setMessages([]); setImages({}); setStatus('Not connected');
  }

  return (
    <section className="chat-card" aria-label="Le Rustique guest chat">
      <div className="chat-heading">
        <div className="assistant-avatar"><Bot size={21} /></div>
        <div><strong>Le Rustique Guest Assistant</strong><small><span className={status === 'Connected' ? 'online-dot' : 'offline-dot'} />{status}</small></div>
        {session && <button className="icon-button signout" onClick={signOut} title="End this chat session" aria-label="End chat session"><LogOut size={17} /></button>}
      </div>
      {!session ? (
        <form className="register-form" onSubmit={handleRegister}>
          <div className="register-intro"><MessageCircle size={22} /><strong>Welcome to Le Rustique</strong><p>Register to start a private guest chat with our team and assistant.</p></div>
          <label>Your name<input required minLength={2} maxLength={80} value={name} onChange={e => setName(e.target.value)} autoComplete="name" /></label>
          <label>Email address<input required type="email" maxLength={160} value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" /></label>
          <label className="consent-row"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} required /><span>I agree to the use of my details to provide this guest chat service. I understand that email ownership is not verified in this initial release.</span></label>
          <button className="chat-submit" disabled={busy || !consent}>{busy ? <LoaderCircle className="spin" size={17} /> : <MessageCircle size={17} />} Register</button>
          <p className="privacy-note">Your session is protected by a server-issued token. Please do not share sensitive payment details in chat.</p>
        </form>
      ) : (
        <>
          <div className="chat-toolbar"><span>Chatting as <b>{session.name}</b></span><button onClick={() => void refresh()}>Refresh</button></div>
          <div className="message-list" ref={scrollRef} aria-live="polite">
            {messages.length === 0 && <div className="empty-chat"><Bot size={26} /><p>Welcome, {session.name}. Ask about dining, accommodation or planning your visit.</p></div>}
            {messages.map(message => {
              const own = message.customerId === session.customerId;
              const assistant = /assistant/i.test(message.customerId) || /guest assistant/i.test(message.name);
              return <article className={`message-row ${own ? 'mine' : ''}`} key={message.id}>
                <div className="message-avatar">{assistant ? <Bot size={15} /> : <UserRound size={15} />}</div>
                <div className="message-bubble"><div className="message-meta">{assistant ? 'Le Rustique Assistant' : own ? 'You' : message.name}<time>{message.timestamp ? new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}</time></div>
                  {message.message && <p>{message.message}</p>}
                  {message.messageType === 'image' && message.mediaId && (
                    images[message.mediaId] === 'unavailable' ? <small>Image unavailable in this session.</small>
                      : images[message.mediaId] ? <img className="chat-image" src={images[message.mediaId]} alt={message.fileName || 'Guest shared image'} />
                        : <span className="image-loading"><LoaderCircle className="spin" size={15} /> Loading private image…</span>
                  )}
                </div>
              </article>;
            })}
          </div>
          {error && <div className="chat-error" role="alert">{error}</div>}
          <form className="composer" onSubmit={handleSend}>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => void handleImage(e.target.files?.[0])} />
            <button type="button" className="icon-button" title="Attach image" aria-label="Attach image" disabled={busy} onClick={() => fileRef.current?.click()}><ImagePlus size={19} /></button>
            <input value={draft} onChange={e => setDraft(e.target.value)} placeholder="Write a message… Use @ai to ask the assistant" maxLength={2000} aria-label="Message" />
            <button className="send-button" disabled={busy || !draft.trim()} aria-label="Send message">{busy ? <LoaderCircle className="spin" size={18} /> : <Send size={18} />}</button>
          </form>
          <div className="chat-footnote"><span>Images are stored privately.</span><span>AI replies may need team confirmation.</span></div>
        </>
      )}
      {error && !session && <div className="chat-error" role="alert">{error}</div>}
      <button className="close-error" onClick={() => setError('')} aria-label="Dismiss error"><X size={13} /></button>
    </section>
  );
}