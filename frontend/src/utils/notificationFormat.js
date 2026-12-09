export const ENCRYPTED_PREVIEW = '🔒 Nova mensagem criptografada';

export function formatNotificationPreview(content) {
    if (typeof content !== 'string') return '';
    const trimmed = content.trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('e2ee:v1:') || trimmed.startsWith('e2ee:')) {
        return ENCRYPTED_PREVIEW;
    }
    if (trimmed.includes('e2ee:v1:')) {
        return trimmed.replace(/e2ee:v1:\S+/g, ENCRYPTED_PREVIEW);
    }
    return trimmed;
}

export function isRoomOrDirectActive({ roomId = null, conversationId = null, senderId = null } = {}) {
    if (typeof window === 'undefined') return false;
    if (typeof document !== 'undefined' && document.hidden) return false;

    const pathname = window.location?.pathname || '';
    const searchParams = new URLSearchParams(window.location?.search || '');

    if (conversationId) {
        if (!pathname.startsWith('/directs')) return false;
        const urlConv = searchParams.get('conv');
        if (urlConv && String(urlConv) === String(conversationId)) return true;
        try {
            const activeConv = sessionStorage.getItem('skyripple_active_direct_conv');
            if (activeConv && String(activeConv) === String(conversationId)) return true;
            const activePartner = sessionStorage.getItem('skyripple_active_direct_partner');
            if (senderId && activePartner && String(activePartner) === String(senderId)) return true;
        } catch {
        }
        return false;
    }

    if (roomId) {
        if (!pathname.startsWith('/chat')) return false;
        const activeRoom = searchParams.get('room');
        return Boolean(activeRoom && String(activeRoom) === String(roomId));
    }

    return false;
}
