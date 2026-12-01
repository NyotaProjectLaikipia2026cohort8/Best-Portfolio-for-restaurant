import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Bot, ImagePlus, LoaderCircle, LogOut, MessageCircle, Send, ShieldCheck, UserRound, X } from 'lucide-react';
import {
  TURNSTILE_SITE_KEY, askGuestAI, clearSession, fetchMessages,
  fetchPrivateImage, readSession, registerCustomer, sendImageMessage, sendText,
  uploadImage, type ChatMessage, type ChatSession,
} from '../lib/chat-api';

declare global {
  interface Window {
    turnstile?: {
      render: (container: HTMLElement, options: Record<string, unknown>) => string;
      execute: (widgetId: string, options?: { action?: string }) => void;
      getResponse: (widgetId: string) => string;
      reset: (widgetId: string) => void;
      remove: (widgetId: string) => void;
    };
  }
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
  const [captchaReady, setCaptchaReady] = useState(false);
  const captchaRef = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const tokenResolver = useRef<((token: string) => void) | null>(null);
  const captchaInFlight = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (document.querySelector('script[data-turnstile]')) {
      if (window.turnstile) setCaptchaReady(true);
      else document.querySelector('script[data-turnstile]')?.addEventListener('load', () => setCaptchaReady(true), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true; script.defer = true; script.dataset.turnstile = 'true';
    script.onload = () => setCaptchaReady(true);
    script.onerror = () => setError('Could not load anti-spam verification. Please check your connection.');
    document.head.appendChild(script);
  }, []);

  useEffect(() => {
    if (!captchaReady || !captchaRef.current || !window.turnstile || widgetId.current) return;
    widgetId.current = window.turnstile.render(captchaRef.current, {
      sitekey: TURNSTILE_SITE_KEY,
      size: 'normal',
      appearance: 'execute',
      execution: 'execute',
      callback: (token: string) => { tokenResolver.current?.(token); tokenResolver.current = null; },
      'error-callback': () => { tokenResolver.current?.(''); tokenResolver.current = null; setError('Anti-spam verification failed. Please try again.'); },
      'expired-callback': () => { tokenResolver.current?.(''); tokenResolver.current = null; },
    });
    return () => {
      if (widgetId.current && window.turnstile) window.turnstile.remove(widgetId.current);
      widgetId.current = null;
    };
  }, [captchaReady]);

  const getCaptchaToken = useCallback(async (): Promise<string> => {
    if (!widgetId.current || !window.turnstile) {
      throw new Error('Anti-spam verification is still loading. Please try again.');
    }
    if (captchaInFlight.current) {
      throw new Error('Please wait for the current anti-spam check to finish.');
    }

    const id = widgetId.current;
    captchaInFlight.current = true;
    try {
      return await new Promise<string>((resolve, reject) => {
        const timeout = window.setTimeout(() => {
          tokenResolver.current = null;
          reject(new Error('Anti-spam verification timed out. Please try again.'));
        }, 45000);

        tokenResolver.current = token => {
          window.clearTimeout(timeout);
          if (!token) reject(new Error('Anti-spam verification failed. Please try again.'));
          else resolve(token);
        };

        try {
          window.turnstile!.reset(id);
          window.turnstile!.execute(id, { action: 'guest_chat' });
        } catch (error) {
          window.clearTimeout(timeout);
          tokenResolver.current = null;
          reject(error instanceof Error ? error : new Error('Anti-spam verification could not start.'));
        }
      });
    } finally {
      tokenResolver.current = null;
      captchaInFlight.current = false;
    }
  }, []);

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
      const token = await getCaptchaToken();
      const next = await registerCustomer({ name, email, consent, turnstileToken: token });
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
      const token = await getCaptchaToken();
      await sendText(session, text, token);
      setDraft('');
      await refresh();
      const lower = text.toLowerCase();
      const question = lower.startsWith('@ai') ? text.slice(3).trim()
        : lower.startsWith('ai,') ? text.slice(3).trim()
        : lower.startsWith('le rustique assistant') ? text.replace(/^le rustique assistant/i, '').trim() : '';
      if (question) {
        const aiToken = await getCaptchaToken();
        await askGuestAI(session, question, context, aiToken);
        await refresh();
      }
    } catch (e) { setError(e instanceof Error ? e.message : 'Message could not be sent.'); }
    finally { setBusy(false); }
  }

  async function handleImage(file?: File) {
    if (!session || !file || busy) return;
    setBusy(true); setError('');
    try {
      const uploadToken = await getCaptchaToken();
      const media = await uploadImage(session, file, uploadToken);
      const sendToken = await getCaptchaToken();
      await sendImageMessage(session, media.mediaId, sendToken);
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
          <div ref={captchaRef} className="turnstile-mount" />
          <div className="captcha-status">{captchaReady ? 'Complete the anti-spam check if prompted, then register' : 'Loading anti-spam protection…'}</div>
          <button className="chat-submit" disabled={busy || !consent || !captchaReady}>{busy ? <LoaderCircle className="spin" size={17} /> : <ShieldCheck size={17} />} Register securely</button>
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