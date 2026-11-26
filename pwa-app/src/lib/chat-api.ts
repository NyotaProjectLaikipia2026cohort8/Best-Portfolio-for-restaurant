export const API_URL = 'https://script.google.com/macros/s/AKfycbxHx8NMpCt4SnWDPwUGqagq5PnIOBE_GNW-0IGQy7f0tnfaQgnN2vHhpU7PmifecvRd/exec';
export const TURNSTILE_SITE_KEY = '0x4AAAAAAGUHLzhNbd7WYWWG';
const ROOM_ID = 'general';

export interface ChatSession { customerId: string; name: string; sessionToken: string }
export interface ChatMessage {
  id: string; timestamp: string; customerId: string; name: string;
  message: string; roomId: string; messageType: string; mediaId: string; fileName: string;
}
type ApiResult<T> = T & { success: boolean; message?: string };

const SESSION_KEY = 'le-rustique-chat-session-v1';

export function readSession(): ChatSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as ChatSession;
    return value.customerId && value.sessionToken && value.name ? value : null;
  } catch { return null; }
}
export function saveSession(session: ChatSession) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}
export function clearSession() { localStorage.removeItem(SESSION_KEY); }

async function post<T>(payload: Record<string, unknown>): Promise<ApiResult<T>> {
  let response: Response;
  try {
    // text/plain keeps this a CORS-simple request; Apps Script parses the JSON body.
    response = await fetch(API_URL, {
      method: 'POST', mode: 'cors', redirect: 'follow', cache: 'no-store',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error('Could not reach the guest chat service. Check the Web App deployment and browser connection.');
  }
  if (!response.ok) throw new Error(`Guest chat service returned HTTP ${response.status}.`);
  const raw = await response.text();
  let data: ApiResult<T>;
  try { data = JSON.parse(raw) as ApiResult<T>; }
  catch { throw new Error('The Apps Script endpoint did not return readable JSON. Check its Web App deployment and browser CORS behaviour.'); }
  if (!data.success) throw new Error(data.message || 'The request was not accepted.');
  return data;
}

function auth(session: ChatSession) {
  return { customerId: session.customerId, sessionToken: session.sessionToken, roomId: ROOM_ID };
}

export async function registerCustomer(input: {
  name: string; email: string; consent: boolean; turnstileToken: string;
}): Promise<ChatSession> {
  const result = await post<{ customer: { id: string; name: string }; sessionToken: string }>({
    action: 'registerCustomer', ...input,
  });
  const session = { customerId: result.customer.id, name: result.customer.name, sessionToken: result.sessionToken };
  saveSession(session);
  return session;
}
export async function fetchMessages(session: ChatSession) {
  const result = await post<{ messages: ChatMessage[] }>({ action: 'getMessages', ...auth(session) });
  return result.messages || [];
}
export async function sendText(session: ChatSession, message: string, turnstileToken: string) {
  return post({ action: 'sendMessage', ...auth(session), message, turnstileToken });
}
export async function uploadImage(session: ChatSession, file: File, turnstileToken: string) {
  const prepared = await prepareImage(file);
  const base64 = await blobToBase64(prepared);
  const result = await post<{ mediaId: string; fileName: string }>({
    action: 'uploadMedia', ...auth(session), turnstileToken,
    fileName: file.name, mimeType: prepared.type || 'image/jpeg', data: base64,
  });
  return result;
}
export async function sendImageMessage(session: ChatSession, mediaId: string, turnstileToken: string) {
  return post({ action: 'sendMessage', ...auth(session), mediaId, message: '', turnstileToken });
}
export async function fetchPrivateImage(session: ChatSession, mediaId: string): Promise<string> {
  const result = await post<{ data: string; mimeType: string }>({
    action: 'getMedia', ...auth(session), mediaId,
  });
  return `data:${result.mimeType};base64,${result.data}`;
}
export async function askGuestAI(session: ChatSession, question: string, context: string, turnstileToken: string) {
  return post<{ answer: string }>({
    action: 'askAI', ...auth(session), question, context, turnstileToken,
  });
}
function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const value = String(reader.result || '');
      const comma = value.indexOf(',');
      if (comma < 0) reject(new Error('Could not prepare the selected image.'));
      else resolve(value.slice(comma + 1));
    };
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(blob);
  });
}
async function prepareImage(file: File): Promise<Blob> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Please choose a JPG, PNG or WebP image.');
  }
  if (file.size > 12 * 1024 * 1024) throw new Error('Please choose an image smaller than 12 MB.');
  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('The selected image could not be opened.'));
    });
    const scale = Math.min(1, 1400 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image processing is not available in this browser.');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const output = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Image compression failed.')), 'image/jpeg', 0.78);
    });
    if (output.size > 1_500_000) throw new Error('This image is still too large after compression. Please choose a smaller image.');
    return output;
  } finally { URL.revokeObjectURL(source); }
}
