import { apiRequest } from './api';
import {
  ensureIdentity,
  deriveConversationKey,
  safetyNumber,
  encryptPayload,
  decryptPayload,
  isE2EESupported,
  isEncryptedContent
} from '../utils/e2ee';

export const fetchUserPublicKey = async (userId) => {
  if (!userId) return null;
  try {
    const res = await apiRequest(`/directs/keys/${userId}`);
    return res?.publicKey ? res : null;
  } catch (err) {
    const status = err?.status || err?.response?.status;
    const msg = String(err?.message || '').toLowerCase();
    const is404 = status === 404 || msg.includes('404') || msg.includes('não encontrad') || msg.includes('not found');
    if (is404) {
      return null;
    }
    console.warn('[E2EE] Chave indisponível para o utilizador:', userId);
    return null;
  }
};

const api = {
  getPublicKey: (userId) => fetchUserPublicKey(userId),
  putPublicKey: async (publicKey) => {
    return await apiRequest('/directs/keys', { method: 'PUT', body: JSON.stringify({ publicKey }) });
  }
};

const identityPromises = new Map();
const conversationCache = new Map();
const missingPeerUntil = new Map();
const MISSING_TTL_MS = 15000;

export const clearCryptoCache = () => {
  identityPromises.clear();
  conversationCache.clear();
  missingPeerUntil.clear();
};

const getIdentity = (userId) => {
  if (!identityPromises.has(userId)) {
    identityPromises.set(userId, ensureIdentity(userId, api).then((id) => {
      if (!id) identityPromises.delete(userId);
      return id;
    }).catch(() => {
      identityPromises.delete(userId);
      return null;
    }));
  }
  return identityPromises.get(userId);
};

export const initIdentity = (userId) => {
  if (!userId || String(userId).startsWith('user_') || !localStorage.getItem('chat_token')) return Promise.resolve(null);
  return getIdentity(userId)
    .then((id) => {
      if (id?.rotated && typeof window !== 'undefined') {
        try {
          sessionStorage.setItem('skyripple_e2ee_rotated', '1');
        } catch {}
        window.dispatchEvent(new CustomEvent('e2eeIdentityRotated', { detail: { userId } }));
      }
      return id;
    })
    .catch(() => null);
};

export async function getConversationCrypto(userId, peerId, { refresh = false } = {}) {
  if (!isE2EESupported() || !userId || !peerId) return null;
  const cacheKey = `${userId}:${peerId}`;
  if (!refresh && conversationCache.has(cacheKey)) return conversationCache.get(cacheKey);
  if (!refresh && (missingPeerUntil.get(peerId) || 0) > Date.now()) return null;

  try {
    const identity = await getIdentity(userId);
    if (!identity) return null;
    const peer = await api.getPublicKey(peerId);
    if (!peer?.publicKey) {
      missingPeerUntil.set(peerId, Date.now() + MISSING_TTL_MS);
      conversationCache.delete(cacheKey);
      return null;
    }
    const key = await deriveConversationKey(identity.privateKey, peer.publicKey);
    const entry = { key, safety: await safetyNumber(identity.publicJwk, peer.publicKey) };
    conversationCache.set(cacheKey, entry);
    return entry;
  } catch {
    return null;
  }
}

export const encryptMessage = (entry, conversationId, { text, image, attachment }) => {
  if (!entry?.key) return text || '';
  return encryptPayload(entry.key, conversationId, { t: text || '', i: image || null, a: attachment || null });
};

export const DECRYPT_FAILED_TEXT = '🔒 Mensagem criptografada — não foi possível abrir neste dispositivo.';

export async function decryptIncoming(msg, userId, peerId, conversationId) {
  const envelope = [msg.content, msg.text, msg.message].find(isEncryptedContent);
  if (!envelope) return msg;

  for (const refresh of [false, true]) {
    const entry = await getConversationCrypto(userId, peerId, { refresh });
    if (!entry) break;
    try {
      const p = await decryptPayload(entry.key, conversationId, envelope);
      return { ...msg, content: p.t, text: p.t, message: p.t, image: p.i || null, attachment: p.a || null, image_url: null, encrypted: true };
    } catch { }
  }
  return { ...msg, content: DECRYPT_FAILED_TEXT, text: DECRYPT_FAILED_TEXT, message: DECRYPT_FAILED_TEXT, image: null, attachment: null, encrypted: true, decryptFailed: true };
}
