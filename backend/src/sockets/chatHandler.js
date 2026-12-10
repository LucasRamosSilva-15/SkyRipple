const { createClient } = require('@supabase/supabase-js');
const { Message } = require('../models');
const { validateAttachment } = require('../utils/attachments');
const { verifySocketRoomAccess } = require('./presence');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

console.log('[SERVER] SUPABASE_URL carregada:', !!supabaseUrl);
console.log('[SERVER] SUPABASE_KEY carregada:', !!supabaseKey);

const supabase = createClient(
  supabaseUrl || 'http://placeholder',
  supabaseKey || 'placeholder'
);

const messageRateLimits = new Map();

const registerChatHandlers = (io, socket) => {
  socket.on('send_message', async (data) => {
    console.log('[DEBUG] Recebido send_message:', data);
    const { room, userName, sender_name, content, imageUrl, attachment } = data || {};
    const userId = socket.user?.id ? String(socket.user.id) : null;
    if (!userId) {
      socket.emit('message_error', { error: 'Usuário não autenticado.' });
      return;
    }
    const authorName = socket.user?.displayName || userName || sender_name || data?.author || data?.user?.displayName || data?.user?.name;
    let validAttachment = null;
    try {
      validAttachment = validateAttachment(attachment);
    } catch (attErr) {
      socket.emit('message_error', { error: attErr.message });
      return;
    }

    if (!room || (!content && !imageUrl && !validAttachment)) {
      console.log('[DEBUG] send_message ignorado por falta de dados (room, content ou imageUrl)');
      return;
    }

    try {
      const access = await verifySocketRoomAccess(room, userId);
      if (!access.allowed) {
        socket.emit('message_error', { error: access.reason });
        return;
      }
    } catch {
      socket.emit('message_error', { error: 'Não foi possível validar acesso à sala.' });
      return;
    }

    const isE2EE = typeof content === 'string' && content.startsWith('e2ee:v1:');
    if (isE2EE && content.length > 9 * 1024 * 1024) {
      socket.emit('message_error', { error: 'A mensagem criptografada excede o tamanho máximo.' });
      return;
    }
    if (!isE2EE && content && typeof content === 'string' && content.length > 1000) {
      socket.emit('message_error', { error: 'A mensagem excede o limite máximo de 1.000 caracteres.' });
      return;
    }

    const now = Date.now();
    const lastMessageTime = messageRateLimits.get(userId) || 0;
    if (now - lastMessageTime < 500) {
      socket.emit('rate_limit_error', { error: 'Você está enviando mensagens muito rápido. Aguarde um momento.' });
      return;
    }
    messageRateLimits.set(userId, now);

    try {
      const { data: savedMessage, error } = await supabase
        .from('messages')
        .insert([{
          room_id: room,
          user_id: userId,
          user_name: authorName,
          content,
          image_url: imageUrl,
          ...(validAttachment || {})
        }])
        .select()
        .single();

      if (error) {
        console.error('Erro do Supabase ao salvar mensagem:', error);
        socket.emit('message_error', { error: `Erro ao salvar no banco de dados: ${error.message}` });
        return;
      }

      try {
        if (Message && Message.create) {
          await Message.create({
            id: savedMessage?.id,
            room_id: room,
            user_id: userId,
            content,
            image_url: imageUrl,
            ...(validAttachment || {})
          });
        }
      } catch (seqError) {}

      if (savedMessage) {
        const resolvedName = savedMessage.user_name || savedMessage.userName || authorName || 'Usuário';
        const payload = {
          ...savedMessage,
          messageId: data.messageId || savedMessage.id,
          user_name: resolvedName,
          userName: resolvedName,
          sender_name: resolvedName,
          sender: resolvedName
        };
        io.to(room).emit('receive_message', payload);
      }
    } catch (err) {
      console.error('Falha ao processar mensagem via WebSocket:', err);
      socket.emit('message_error', { error: `Falha interna no servidor: ${err.message || 'Erro inesperado'}` });
    }
  });

  socket.on('delete_message', async ({ room, messageId }) => {
    if (!room || !messageId) return;
    const actorId = socket.user?.id ? String(socket.user.id) : null;
    const isAdmin = socket.user?.role === 'admin';
    if (!actorId && !isAdmin) {
      socket.emit('message_error', { error: 'Usuário não autenticado.' });
      return;
    }

    try {
      let existingOwnerId = null;
      let found = false;

      if (Message && Message.findByPk) {
        const seqMsg = await Message.findByPk(messageId);
        if (seqMsg) {
          found = true;
          existingOwnerId = seqMsg.user_id != null ? String(seqMsg.user_id) : null;
        }
      }

      if (!found) {
        try {
          const { DirectMessage } = require('../models');
          if (DirectMessage && DirectMessage.findByPk) {
            const dmMsg = await DirectMessage.findByPk(messageId);
            if (dmMsg) {
              found = true;
              existingOwnerId = dmMsg.sender_id != null ? String(dmMsg.sender_id) : null;
            }
          }
        } catch {}
      }

      if (!found) {
        try {
          const { data: sbMsg } = await supabase
            .from('messages')
            .select('id, user_id')
            .eq('id', messageId)
            .single();
          if (sbMsg) {
            found = true;
            existingOwnerId = sbMsg.user_id != null ? String(sbMsg.user_id) : null;
          }
        } catch {}
      }

      if (!found) {
        socket.emit('message_error', { error: 'Mensagem não encontrada.' });
        return;
      }

      if (!isAdmin && (!existingOwnerId || existingOwnerId !== actorId)) {
        socket.emit('message_error', { error: 'Sem permissão para excluir esta mensagem.' });
        return;
      }

      try {
        await supabase
          .from('messages')
          .delete()
          .eq('id', messageId);
      } catch (sbErr) {}

      try {
        if (Message && Message.destroy) {
          await Message.destroy({ where: { id: messageId } });
        }
      } catch (seqError) {}

      try {
        const { DirectMessage } = require('../models');
        if (DirectMessage && DirectMessage.destroy) {
          await DirectMessage.destroy({ where: { id: messageId } });
        }
      } catch (directErr) {}

      io.to(room).emit('message_deleted', { messageId });
    } catch (err) {
      console.error('Falha ao apagar mensagem via WebSocket:', err);
      socket.emit('message_error', { error: 'Falha ao excluir mensagem.' });
    }
  });

  socket.on('edit_message', async ({ room, messageId, message }) => {
    if (!room || !messageId) return;
    const actorId = socket.user?.id ? String(socket.user.id) : null;
    const isAdmin = socket.user?.role === 'admin';
    if (!actorId && !isAdmin) {
      socket.emit('message_error', { error: 'Usuário não autenticado.' });
      return;
    }

    try {
      let existingOwnerId = null;
      let found = false;

      if (Message && Message.findByPk) {
        const seqMsg = await Message.findByPk(messageId);
        if (seqMsg) {
          found = true;
          existingOwnerId = seqMsg.user_id != null ? String(seqMsg.user_id) : null;
        }
      }

      if (!found) {
        try {
          const { data: sbMsg } = await supabase
            .from('messages')
            .select('id, user_id')
            .eq('id', messageId)
            .single();
          if (sbMsg) {
            found = true;
            existingOwnerId = sbMsg.user_id != null ? String(sbMsg.user_id) : null;
          }
        } catch {}
      }

      if (!found) {
        socket.emit('message_error', { error: 'Mensagem não encontrada.' });
        return;
      }

      if (!isAdmin && (!existingOwnerId || existingOwnerId !== actorId)) {
        socket.emit('message_error', { error: 'Sem permissão para editar esta mensagem.' });
        return;
      }

      const { error } = await supabase
        .from('messages')
        .update({ content: message })
        .eq('id', messageId);

      if (error && !Message) {
        console.error('Erro ao editar mensagem:', error);
        return;
      }

      try {
        if (Message && Message.update) {
          await Message.update({ content: message }, { where: { id: messageId } });
        }
      } catch (seqError) {}

      io.to(room).emit('message_edited', { messageId, message });
    } catch (err) {
      console.error('Falha ao editar mensagem via WebSocket:', err);
      socket.emit('message_error', { error: 'Falha ao editar mensagem.' });
    }
  });

  socket.on('toggle_like', ({ room, messageId, userId }) => {
    if (!room || !messageId || !userId) return;
    socket.to(room).emit('like_toggled', { messageId, userId });
  });
};

module.exports = {
  supabase,
  messageRateLimits,
  registerChatHandlers
};
