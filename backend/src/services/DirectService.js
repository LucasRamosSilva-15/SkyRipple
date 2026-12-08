const { validateAttachment, toAttachmentView } = require('../utils/attachments');
const { normalizePublicKey } = require('../utils/e2ee');
const UserRepository = require('../repositories/UserRepository');
const DirectRepository = require('../repositories/DirectRepository');
const { parseHistoryParams, parseSinceDate } = require('../utils/pagination');

function formatConversationListTime(rawDate) {
  if (!rawDate) return 'Agora';
  try {
    const date = new Date(rawDate);
    if (Number.isNaN(date.getTime())) return 'Agora';
    const tz = 'America/Sao_Paulo';
    const dayFmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
    const now = new Date();
    const yesterday = new Date(now.getTime() - 86400000);
    const targetKey = dayFmt.format(date);
    const todayKey = dayFmt.format(now);
    const yesterdayKey = dayFmt.format(yesterday);
    if (targetKey === todayKey) {
      return date.toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: tz
      });
    }
    if (targetKey === yesterdayKey) {
      return 'Ontem';
    }
    const targetYear = targetKey.slice(0, 4);
    const todayYear = todayKey.slice(0, 4);
    if (targetYear === todayYear) {
      return date.toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        timeZone: tz
      });
    }
    return date.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      timeZone: tz
    });
  } catch {
    return 'Agora';
  }
}

class DirectService {
  async listConversations(userId) {
    if (!userId) {
      throw new Error('Usuário não autenticado.');
    }

    const convs = await DirectRepository.findConversationsForUser(userId);

    return convs.map(conv => {
      const partner = conv.user1_id === userId ? conv.user2 : conv.user1;
      const partnerName = partner?.displayName || (partner?.email ? partner.email.split('@')[0] : 'Usuário');
      const refDate = conv.last_message_at || conv.created_at || conv.createdAt || null;
      const timeFormatted = formatConversationListTime(refDate);

      return {
        id: conv.id,
        partnerId: partner?.id || null,
        name: partnerName,
        username: partnerName.toLowerCase().replace(/\s+/g, '_'),
        avatar: partner?.profilePhoto || null,
        hasE2ee: Boolean(partner?.public_key),
        lastMessage: conv.last_message || 'Conversa iniciada',
        time: timeFormatted,
        lastMessageAt: refDate,
        createdAt: conv.created_at || conv.createdAt || null,
        online: Boolean(partner?.id && global.globalOnlineUsers && global.globalOnlineUsers.has(String(partner.id))),
        unread: 0
      };
    });
  }

  async getOrCreateConversation(userId, targetUserId) {
    if (!userId) {
      throw new Error('Usuário não autenticado.');
    }
    if (!targetUserId) {
      throw new Error('ID do destinatário é obrigatório.');
    }
    if (userId === targetUserId) {
      throw new Error('Não é possível iniciar conversa consigo mesmo.');
    }

    const targetUser = await UserRepository.findById(targetUserId);
    if (!targetUser) {
      throw new Error('Destinatário não encontrado.');
    }

    let conv = await DirectRepository.findConversationBetween(userId, targetUserId);
    if (!conv) {
      conv = await DirectRepository.createConversation(userId, targetUserId);
    }

    const partner = conv.user1_id === userId ? conv.user2 : conv.user1;
    const partnerName = partner?.displayName || (partner?.email ? partner.email.split('@')[0] : 'Usuário');

    return {
      id: conv.id,
      partnerId: partner?.id || targetUserId,
      name: partnerName,
      username: partnerName.toLowerCase().replace(/\s+/g, '_'),
      avatar: partner?.profilePhoto || null,
      hasE2ee: Boolean(partner?.public_key),
      lastMessage: conv.last_message || 'Conversa iniciada',
      time: 'Agora',
      lastMessageAt: conv.last_message_at || null,
      online: Boolean(partner?.id && global.globalOnlineUsers && global.globalOnlineUsers.has(String(partner.id))),
      unread: 0
    };
  }

  async getConversationMessages(conversationId, userId, { limit, before, since } = {}) {
    if (!userId) {
      throw new Error('Usuário não autenticado.');
    }
    if (!conversationId) {
      throw new Error('ID da conversa é obrigatório.');
    }
    if (since !== undefined && since !== null && String(since).trim() !== '' && !parseSinceDate(since)) {
      throw new Error('Parâmetro "since" inválido. Informe uma data ISO 8601 ou timestamp em milissegundos.');
    }

    const conv = await DirectRepository.findConversationById(conversationId);
    if (!conv) {
      throw new Error('Conversa não encontrada.');
    }

    if (conv.user1_id !== userId && conv.user2_id !== userId) {
      throw new Error('Sem permissão para acessar esta conversa.');
    }

    const { messages: rawMessages, hasMore, nextCursor, nextSince } = await DirectRepository.findMessagesByConversation(
      conversationId,
      parseHistoryParams({ limit, before, since })
    );

    const messages = rawMessages.map(msg => {
      let timeFormatted = '';
      if (msg.created_at) {
        try {
          timeFormatted = new Date(msg.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Sao_Paulo' });
        } catch {
          timeFormatted = '';
        }
      }

      const senderDisplayName = msg.sender?.displayName || msg.sender?.name || (msg.sender?.email ? msg.sender.email.split('@')[0] : 'Usuário');
      return {
        messageId: msg.id,
        sender: senderDisplayName,
        sender_name: senderDisplayName,
        author: senderDisplayName,
        user: msg.sender,
        avatar: msg.sender?.profilePhoto || null,
        user_id: msg.sender_id,
        userId: msg.sender_id,
        text: msg.content || '',
        time: timeFormatted,
        created_at: msg.created_at,
        isMe: msg.sender_id === userId,
        image: msg.image_url || null,
        attachment: toAttachmentView(msg),
        likes: []
      };
    });

    return { messages, hasMore, nextCursor, nextSince: nextSince || null };
  }

  async sendMessage(conversationId, senderId, content, imageUrl, attachment = null, { tempId } = {}) {
    const validAttachment = validateAttachment(attachment);
    if (!senderId) {
      throw new Error('Usuário não autenticado.');
    }
    if (!conversationId) {
      throw new Error('ID da conversa é obrigatório.');
    }
    if (!content && !imageUrl && !validAttachment) {
      throw new Error('Mensagem ou imagem é obrigatória.');
    }

    const conv = await DirectRepository.findConversationById(conversationId);
    if (!conv) {
      throw new Error('Conversa não encontrada.');
    }

    if (conv.user1_id !== senderId && conv.user2_id !== senderId) {
      throw new Error('Sem permissão para enviar mensagem nesta conversa.');
    }

    const newMsg = await DirectRepository.createMessage({
      conversation_id: conversationId,
      sender_id: senderId,
      content: content || '',
      image_url: imageUrl || null,
      ...(validAttachment || {})
    });

    let timeFormatted = 'Agora';
    if (newMsg.created_at) {
      try {
        timeFormatted = new Date(newMsg.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Sao_Paulo' });
      } catch {
        timeFormatted = 'Agora';
      }
    }

    const senderDisplayName = newMsg.sender?.displayName || newMsg.sender?.name || (newMsg.sender?.email ? newMsg.sender.email.split('@')[0] : 'Usuário');

    try {
      const recipientId = conv.user1_id === senderId ? conv.user2_id : conv.user1_id;
      if (recipientId) {
        const NotificationService = require('./NotificationService');
        await NotificationService.addNotification(recipientId, {
          type: 'message',
          title: `Nova mensagem de ${senderDisplayName}`,
          content: content && !String(content).startsWith('e2ee:') ? (content.length > 60 ? content.substring(0, 60) + '...' : content) : (validAttachment ? 'Enviou um anexo' : (content ? 'Nova mensagem' : 'Enviou uma foto')),
          link: `/directs?conv=${conversationId}`
        });
      }
    } catch (e) {
      console.error('Falha ao gerar notificação de mensagem direta:', e);
    }
    const responsePayload = {
      id: newMsg.id,
      messageId: newMsg.id,
      tempId,
      conversationId,
      room: String(conversationId),
      sender: senderDisplayName,
      sender_name: senderDisplayName,
      author: senderDisplayName,
      user: newMsg.sender,
      avatar: newMsg.sender?.profilePhoto || null,
      user_id: newMsg.sender_id,
      userId: newMsg.sender_id,
      sender_id: newMsg.sender_id,
      content: newMsg.content || '',
      text: newMsg.content || '',
      time: timeFormatted,
      created_at: newMsg.created_at,
      isMe: true,
      image: newMsg.image_url || null,
      image_url: newMsg.image_url || null,
      attachment: toAttachmentView(newMsg)
    };

    if (global.io) {
      global.io.to(String(conversationId)).emit('receive_message', responsePayload);
    }

    return responsePayload;
  }

  async setPublicKey(userId, publicKey) {
    if (!userId) throw new Error('Usuário não autenticado.');
    const normalized = normalizePublicKey(publicKey);
    const user = await UserRepository.update(userId, { public_key: normalized });
    if (!user) throw new Error('Usuário não encontrado.');
    return { userId, publicKey: JSON.parse(normalized) };
  }

  async getPublicKey(requesterId, targetUserId) {
    if (!requesterId) throw new Error('Usuário não autenticado.');
    const user = await UserRepository.findById(targetUserId);
    if (!user) throw new Error('Usuário não encontrado.');
    return { userId: user.id, publicKey: user.public_key ? JSON.parse(user.public_key) : null };
  }

  async deleteConversation(conversationId, userId) {
    if (!userId) {
      throw new Error('Usuário não autenticado.');
    }

    const conv = await DirectRepository.findConversationById(conversationId);
    if (!conv) {
      throw new Error('Conversa não encontrada.');
    }

    if (conv.user1_id !== userId && conv.user2_id !== userId) {
      throw new Error('Sem permissão para excluir esta conversa.');
    }

    await DirectRepository.deleteConversation(conversationId);
    return { success: true };
  }

  async searchAvailableUsers(currentUserId, query = '') {
    const allUsers = await UserRepository.findAll();
    const cleanQuery = query.toLowerCase().trim();

    return allUsers
      .filter(u => u.id !== currentUserId)
      .filter(u => {
        if (!cleanQuery) return true;
        const name = (u.displayName || '').toLowerCase();
        const email = (u.email || '').toLowerCase();
        return name.includes(cleanQuery) || email.includes(cleanQuery);
      })
      .map(u => ({
        id: u.id,
        name: u.displayName || u.email.split('@')[0],
        email: u.email,
        avatar: u.profilePhoto || null,
        hasE2ee: Boolean(u.public_key),
        status: u.status || 'active',
        isOnline: Boolean(global.globalOnlineUsers && global.globalOnlineUsers.has(String(u.id)))
      }));
  }
}

module.exports = new DirectService();
