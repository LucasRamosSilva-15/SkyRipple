import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Send,
  Image,
  ArrowLeft,
  Users,
  CheckCheck,
  Reply,
  X,
  Pin,
  Pencil,
  AlertTriangle,
  Plus,
  Video,
  FileText,
  Clock,
  RotateCcw,
  Mic
} from 'lucide-react';
import { useNavigate, useSearchParams, useParams, useLocation } from 'react-router-dom';
import { socket } from '../services/socket';
import { apiRequest } from '../services/api';
import { useKeyboard } from '../hooks/useKeyboard';
import { useHaptics } from '../hooks/useHaptics';
import { useAudioRecorder } from '../hooks/useAudioRecorder';
import {
  DOCUMENT_ACCEPT,
  documentFileToAttachment,
  formatDuration
} from '../utils/attachments';
import RoomMembersSheet from '../components/mobile/RoomMembersSheet';
import MessageActionsSheet from '../components/mobile/MessageActionsSheet';
import UserProfileSheet from '../components/mobile/UserProfileSheet';
import MobileSheet from '../components/mobile/MobileSheet';
import {
  getMessageDateKey,
  formatMessageDateDivider,
  formatMessageTime,
  formatTimeInTz,
  formatFullDateTime,
  isDifferentCalendarDay
} from '../utils/dateUtils';

export default function MobileChat() {
  const navigate = useNavigate();
  const { triggerImpact } = useHaptics();
  const { roomId } = useParams();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const roomState = location.state?.room;

  const currentRoomId = roomId || searchParams.get('roomId') || searchParams.get('room');
  const roomTitle = roomState?.name || searchParams.get('name') || (currentRoomId ? `${currentRoomId}` : 'Geral');
  const currentUser = (() => {
    try {
      const stored = localStorage.getItem('user');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  })();
  const user = currentUser;

  const currentUserId = String(
    user?.id ||
    user?.userId ||
    user?.uuid ||
    user?.user_metadata?.sub ||
    user?.sub ||
    localStorage.getItem('chat_uniqueUserId') ||
    ''
  ).trim();

  const currentUserName = String(
    user?.displayName ||
    user?.name ||
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    localStorage.getItem('chat_displayName') ||
    ''
  ).trim().toLowerCase();

  const currentUsername = String(
    user?.username ||
    user?.user_metadata?.user_name ||
    user?.handle ||
    (user?.email ? user.email.split('@')[0] : '')
  ).trim().toLowerCase();

  const currentUserEmail = String(user?.email || '').trim().toLowerCase();

  const myId = currentUserId;
  const myName = currentUserName;
  const myUsername = currentUsername;
  const myEmail = currentUserEmail;

  const displayName = user?.displayName || user?.name || localStorage.getItem('chat_displayName') || 'Usuário';

  const checkIsMe = (msg) => {
    if (!msg) return false;
    if (msg.isMine === true || msg.isMe === true || msg.is_outgoing === true || msg.outgoing === true) {
      return true;
    }

    const msgSenderId = String(
      msg.userId ||
      msg.user_id ||
      msg.senderId ||
      msg.sender_id ||
      msg.sender_uuid ||
      (typeof msg.sender === 'object' ? msg.sender?.id : '') ||
      (typeof msg.user === 'object' ? msg.user?.id : '') ||
      ''
    ).trim();

    const msgSenderName = String(
      (typeof msg.sender === 'object' ? (msg.sender?.name || msg.sender?.displayName) : msg.sender) ||
      (typeof msg.user === 'object' ? (msg.user?.name || msg.user?.displayName) : '') ||
      msg.sender_name ||
      msg.userName ||
      msg.user_name ||
      ''
    ).trim().toLowerCase();

    return Boolean(
      (currentUserId && msgSenderId && currentUserId === msgSenderId) ||
      (currentUserName && msgSenderName && currentUserName === msgSenderName) ||
      (currentUsername && msgSenderName && currentUsername === msgSenderName) ||
      (currentUserEmail && msgSenderName && msgSenderName.includes(currentUserEmail)) ||
      msg.is_outgoing === true ||
      msg.outgoing === true
    );
  };

  const { keyboardHeight, isKeyboardVisible } = useKeyboard();
  const [messages, setMessages] = useState(() => {
    try {
      if (!currentRoomId) return [];
      const cached = localStorage.getItem(`chat_room_msgs_${currentRoomId}`);
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [inputText, setInputText] = useState('');
  const [imagePreview, setImagePreview] = useState(null);
  const [showAttachSheet, setShowAttachSheet] = useState(false);
  const [selectedAttachment, setSelectedAttachment] = useState(null);
  const [attachError, setAttachError] = useState(null);
  const imageInputRef = useRef(null);
  const videoInputRef = useRef(null);
  const fileInputRef = useRef(null);
  const [replyingTo, setReplyingTo] = useState(null);
  const [editingMessage, setEditingMessage] = useState(null);
  const [isMembersSheetOpen, setIsMembersSheetOpen] = useState(false);
  const [members, setMembers] = useState([]);
  const [onlinePresence, setOnlinePresence] = useState(() => ({
    users: [{ id: currentUserId, name: displayName }],
    count: 1
  }));

  const [selectedMessage, setSelectedMessage] = useState(null);
  const [isActionSheetOpen, setIsActionSheetOpen] = useState(false);

  const [selectedUserProfile, setSelectedUserProfile] = useState(null);
  const [isProfileSheetOpen, setIsProfileSheetOpen] = useState(false);

  const [typingUser, setTypingUser] = useState(null);
  const [pressingId, setPressingId] = useState(null);
  const [pinnedMessage, setPinnedMessage] = useState(() => {
    try {
      const stored = localStorage.getItem(`chat_pinned_${currentRoomId}`);
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  const messagesEndRef = useRef(null);
  const containerRef = useRef(null);
  const touchTimerRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const messageRefs = useRef({});

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const scrollToMessage = (id) => {
    if (id && messageRefs.current[id]) {
      messageRefs.current[id].scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const pressVisualRef = useRef(null);

  const handleTouchStart = (e, msg) => {
    if (touchTimerRef.current) clearTimeout(touchTimerRef.current);
    if (pressVisualRef.current) clearTimeout(pressVisualRef.current);
    pressVisualRef.current = setTimeout(() => setPressingId(msg.id), 140);
    touchTimerRef.current = setTimeout(() => {
      setSelectedMessage({
        ...msg,
        isMine: checkIsMe(msg),
        isMe: checkIsMe(msg)
      });
      setIsActionSheetOpen(true);
      setPressingId(null);
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(20);
      }
    }, 400);
  };

  const cancelPress = () => {
    if (touchTimerRef.current) {
      clearTimeout(touchTimerRef.current);
      touchTimerRef.current = null;
    }
    if (pressVisualRef.current) {
      clearTimeout(pressVisualRef.current);
      pressVisualRef.current = null;
    }
    setPressingId(null);
  };

  const handleTouchEnd = cancelPress;

  const handleTouchMove = cancelPress;

  const messagesRef = useRef([]);
  useEffect(() => {
    messagesRef.current = messages;
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    if (isKeyboardVisible) {
      requestAnimationFrame(() => scrollToBottom());
    }
  }, [isKeyboardVisible]);

  useEffect(() => {
    if (!currentRoomId) return;

    apiRequest(`/rooms/${currentRoomId}/members`)
      .then((data) => {
        const list = Array.isArray(data) ? data : data?.members || [];
        setMembers(list);
      })
      .catch(() => {});

    apiRequest(`/rooms/${currentRoomId}/messages`)
      .then((response) => {
        const data = Array.isArray(response) ? response : response?.messages;
        if (Array.isArray(data)) {
          const mapped = data.map((m) => {
            const isMe = checkIsMe(m);
            return {
              id: m.id || String(m._id || Date.now()),
              sender: m.user?.displayName || m.sender || m.userName || m.user_name || 'Membro',
              userId: m.user_id || m.userId,
              avatar: m.user?.profilePhoto || m.avatar || null,
              role: m.user?.role || m.role || 'user',
              text: m.content || m.text || m.message || '',
              content: m.content || m.text || m.message || '',
              time: formatMessageTime(m.time, m.created_at || m.timestamp),
              timestamp: m.timestamp || m.created_at || '',
              created_at: m.created_at || m.timestamp || null,
              isMine: isMe,
              isMe: isMe,
              image: m.image_url || m.image || null,
              video: m.video_url || m.video || null,
              file: m.file_url || m.file || null,
              replyTo: m.replyTo || m.reply_to || null,
              reactions: m.reactions || {},
              isEdited: m.isEdited || m.is_edited || false
            };
          });
          setMessages(mapped);
          try {
            localStorage.setItem(`chat_room_msgs_${currentRoomId}`, JSON.stringify(mapped.slice(-50)));
          } catch {}
        }
      })
      .catch((err) => {
        console.warn('Erro ao carregar mensagens da sala:', err.message);
      });
  }, [currentRoomId, currentUserId, displayName, myId, myName, myUsername, myEmail]);

  useEffect(() => {
    if (!currentRoomId) return;

    const joinPayload = {
      roomId: String(currentRoomId),
      room: String(currentRoomId),
      user: {
        id: currentUserId,
        name: displayName,
        email: myEmail
      },
      userId: currentUserId,
      userName: displayName,
      email: myEmail
    };

    const emitJoin = () => {
      socket.emit('joinRoom', joinPayload);
      socket.emit('join_room', joinPayload);
      socket.emit('get_online_users');
    };

    const handleReconnect = () => {
      emitJoin();
      const confirmed = messagesRef.current.filter(
        (m) => !m.tempId && m.status !== 'sending' && m.status !== 'failed' && (m.created_at || m.timestamp)
      );
      const lastTs = confirmed.length > 0
        ? (confirmed[confirmed.length - 1].created_at || confirmed[confirmed.length - 1].timestamp)
        : null;
      const deltaUrl = lastTs
        ? `/rooms/${currentRoomId}/messages?since=${encodeURIComponent(lastTs)}&limit=50`
        : `/rooms/${currentRoomId}/messages?limit=50`;

      apiRequest(deltaUrl)
        .then((response) => {
          const data = Array.isArray(response) ? response : response?.messages;
          if (!Array.isArray(data) || data.length === 0) return;
          const mappedDelta = data.map((m) => {
            const isMe = checkIsMe(m);
            return {
              id: m.id || String(m._id || Date.now()),
              sender: m.user?.displayName || m.sender || m.userName || m.user_name || 'Membro',
              userId: m.user_id || m.userId,
              avatar: m.user?.profilePhoto || m.avatar || null,
              role: m.user?.role || m.role || 'user',
              text: m.content || m.text || m.message || '',
              content: m.content || m.text || m.message || '',
              time: formatMessageTime(m.time, m.created_at || m.timestamp),
              timestamp: m.timestamp || m.created_at || '',
              created_at: m.created_at || m.timestamp || null,
              isMine: isMe,
              isMe: isMe,
              image: m.image_url || m.image || null,
              video: m.video_url || m.video || null,
              attachment: m.attachment || (m.attachment_url ? { url: m.attachment_url, type: m.attachment_type, name: m.attachment_name, size: m.attachment_size } : null),
              file: m.file_url || m.file || null,
              replyTo: m.replyTo || m.reply_to || null,
              reactions: m.reactions || {},
              isEdited: m.isEdited || m.is_edited || false
            };
          });
          setMessages((prev) => {
            const existingIds = new Set(prev.filter((m) => m.id && !m.tempId).map((m) => m.id));
            const fresh = mappedDelta.filter((m) => !existingIds.has(m.id));
            if (fresh.length === 0) return prev;
            const pending = prev.filter((m) => m.tempId || m.status === 'sending' || m.status === 'failed');
            const confirmedPrev = prev.filter((m) => !m.tempId && m.status !== 'sending' && m.status !== 'failed');
            const merged = [...confirmedPrev, ...fresh].sort(
              (a, b) => new Date(a.created_at || a.timestamp || 0) - new Date(b.created_at || b.timestamp || 0)
            );
            return [...merged, ...pending];
          });
        })
        .catch(() => {});
    };

    if (!socket.connected) {
      socket.connect();
    }
    emitJoin();
    socket.on('connect', handleReconnect);

    const handlePresenceUpdated = (data) => {
      if (!data) return;
      if (String(data.roomId) === String(currentRoomId)) {
        const users = Array.isArray(data.onlineUsers) ? data.onlineUsers : [];
        const count = typeof data.onlineCount === 'number' ? data.onlineCount : users.length;
        setOnlinePresence({
          users,
          count: Math.max(count, 1)
        });
      }
    };

    const handleOnlineUsersList = (usersList) => {
      if (Array.isArray(usersList)) {
        setOnlinePresence((prev) => {
          const prevUserIds = new Set((prev.users || []).map((u) => String(u.id || u.userId || u)));
          const updatedUsers = [...(prev.users || [])];
          usersList.forEach((uid) => {
            const idStr = String(uid);
            if (!prevUserIds.has(idStr)) {
              updatedUsers.push({ id: idStr, online: true });
            }
          });
          return {
            users: updatedUsers,
            count: Math.max(prev.count, updatedUsers.length, 1)
          };
        });
      }
    };

    const handleUserPresenceChanged = ({ userId, isOnline }) => {
      if (!userId) return;
      const uidStr = String(userId);
      setOnlinePresence((prev) => {
        let newUsers;
        const currentList = prev.users || [];
        if (isOnline) {
          const exists = currentList.some((u) => String(u.id || u.userId || u) === uidStr);
          newUsers = exists ? currentList : [...currentList, { id: uidStr, online: true }];
        } else {
          newUsers = currentList.filter((u) => String(u.id || u.userId || u) !== uidStr);
        }
        return {
          users: newUsers,
          count: Math.max(newUsers.length, 1)
        };
      });
    };

    const handleNewMessage = (msg) => {
      const isMe = checkIsMe(msg);
      const incomingId = msg.id || msg.messageId;
      setMessages((prev) => {
        if (incomingId && prev.some((m) => m.id === incomingId && !m.tempId)) return prev;

        if (isMe) {
          const tempIdx = prev.findIndex(
            (m) =>
              (m.isMine || m.isMe) &&
              ((m.tempId && (m.tempId === msg.tempId || m.tempId === msg.messageId)) ||
                m.id === msg.messageId ||
                m.id === msg.tempId ||
                (m.tempId &&
                  m.content === (msg.content || msg.text || msg.message) &&
                  Date.now() - new Date(m.created_at || 0).getTime() < 15000))
          );
          if (tempIdx !== -1) {
            const updated = [...prev];
            updated[tempIdx] = {
              ...updated[tempIdx],
              ...msg,
              id: incomingId || updated[tempIdx].id,
              tempId: undefined,
              status: 'sent',
              _retryPayload: undefined,
              userId: msg.user_id || msg.userId || updated[tempIdx].userId,
              user_id: msg.user_id || msg.userId || updated[tempIdx].user_id,
              isMine: true,
              isMe: true,
              isNew: false
            };
            return updated;
          }
        }

        return [
          ...prev,
          {
            id: msg.id || String(Date.now()),
            sender: msg.user?.displayName || msg.sender || msg.userName || msg.user_name || (isMe ? displayName : 'Membro'),
            userId: msg.user_id || msg.userId,
            user_id: msg.user_id || msg.userId,
            avatar: msg.user?.profilePhoto || msg.avatar || null,
            role: msg.user?.role || msg.role || 'user',
            text: msg.content || msg.text || msg.message || '',
            content: msg.content || msg.text || msg.message || '',
            time: formatMessageTime(msg.time, msg.created_at || msg.timestamp),
            timestamp: msg.timestamp || msg.created_at || new Date().toISOString(),
            created_at: msg.created_at || msg.timestamp || new Date().toISOString(),
            isMine: isMe,
            isMe: isMe,
            image: msg.image_url || msg.image || null,
            video: msg.video_url || msg.video || null,
            attachment: msg.attachment || (msg.attachment_url ? { url: msg.attachment_url, type: msg.attachment_type, name: msg.attachment_name, size: msg.attachment_size } : null),
            file: msg.file_url || msg.file || null,
            replyTo: msg.replyTo || msg.reply_to || null,
            reactions: msg.reactions || {},
            isEdited: msg.isEdited || false,
            isNew: true
          }
        ];
      });
    };

    const handleDeleteMessage = ({ messageId }) => {
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
    };

    const handleLikeToggled = ({ messageId, emoji, reactions, count }) => {
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== messageId) return m;
          return {
            ...m,
            reactions: reactions || { ...(m.reactions || {}), [emoji]: count }
          };
        })
      );
    };

    const handleUserTyping = (data) => {
      if (data?.room === String(currentRoomId) && data.userId !== currentUserId) {
        setTypingUser(data.user || 'Alguém');
      }
    };

    const handleUserStopTyping = (data) => {
      if (data?.room === String(currentRoomId) && data.userId !== currentUserId) {
        setTypingUser(null);
      }
    };

    const handleMessageEdited = (data) => {
      if (!data?.messageId) return;
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== data.messageId) return m;
          return {
            ...m,
            content: data.message,
            text: data.message,
            isEdited: true
          };
        })
      );
    };

    const handleSocketError = (payload) => {
      const errText = payload?.error || 'Erro ao processar mensagem no servidor.';
      showFileError(errText);
    };

    socket.on('receive_message', handleNewMessage);
    socket.on('chat_message', handleNewMessage);
    socket.on('message_deleted', handleDeleteMessage);
    socket.on('delete_message', handleDeleteMessage);
    socket.on('like_toggled', handleLikeToggled);
    socket.on('user_typing', handleUserTyping);
    socket.on('user_stop_typing', handleUserStopTyping);
    socket.on('message_edited', handleMessageEdited);
    socket.on('roomPresenceUpdated', handlePresenceUpdated);
    socket.on('online_users_list', handleOnlineUsersList);
    socket.on('user_presence_changed', handleUserPresenceChanged);
    socket.on('rate_limit_error', handleSocketError);
    socket.on('message_error', handleSocketError);

    return () => {
      socket.off('connect', handleReconnect);
      socket.emit('leaveRoom', { roomId: String(currentRoomId), userId: currentUserId });
      socket.emit('leave_room', { room: String(currentRoomId), roomId: String(currentRoomId), userId: currentUserId });
      socket.off('receive_message', handleNewMessage);
      socket.off('chat_message', handleNewMessage);
      socket.off('message_deleted', handleDeleteMessage);
      socket.off('delete_message', handleDeleteMessage);
      socket.off('like_toggled', handleLikeToggled);
      socket.off('user_typing', handleUserTyping);
      socket.off('user_stop_typing', handleUserStopTyping);
      socket.off('message_edited', handleMessageEdited);
      socket.off('roomPresenceUpdated', handlePresenceUpdated);
      socket.off('online_users_list', handleOnlineUsersList);
      socket.off('user_presence_changed', handleUserPresenceChanged);
      socket.off('rate_limit_error', handleSocketError);
      socket.off('message_error', handleSocketError);
    };
  }, [currentRoomId, currentUserId, displayName, myId, myName, myUsername, myEmail]);

  const handleInputChange = (e) => {
    const text = e.target.value;
    setInputText(text);

    if (currentRoomId) {
      socket.emit('user_typing', {
        room: String(currentRoomId),
        user: displayName,
        userId: currentUserId
      });

      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }

      typingTimeoutRef.current = setTimeout(() => {
        socket.emit('user_stop_typing', {
          room: String(currentRoomId),
          user: displayName,
          userId: currentUserId
        });
      }, 1500);
    }
  };

  const formatFileSize = (bytes) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  const showFileError = (message) => {
    setAttachError(message);
    triggerImpact();
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate([30, 50, 30]);
    }
    setTimeout(() => {
      setAttachError(null);
    }, 4000);
  };

  const {
    recording: isRecordingAudio,
    seconds: recordingSeconds,
    startRecording: startAudioRecording,
    cancelRecording: cancelAudioRecording,
    stopAndSendRecording: stopAudioRecording
  } = useAudioRecorder({
    onRecorded: async (att) => {
      await dispatchDirectOrRoomAudio(att);
    },
    onError: showFileError
  });

  const compressImage = (file, maxWidth = 1200, maxHeight = 1200, quality = 0.8) => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new window.Image();
        img.onload = () => {
          let { width, height } = img;
          if (width > maxWidth || height > maxHeight) {
            if (width > height) {
              height = Math.round((height * maxWidth) / width);
              width = maxWidth;
            } else {
              width = Math.round((width * maxHeight) / height);
              height = maxHeight;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, width, height);
            const dataUrl = canvas.toDataURL(file.type || 'image/jpeg', quality);
            resolve(dataUrl);
          } else {
            resolve(e.target.result);
          }
        };
        img.onerror = () => resolve(e.target.result);
        img.src = e.target.result;
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });
  };

  const generateVideoThumbnail = (file) => {
    return new Promise((resolve) => {
      try {
        const video = document.createElement('video');
        video.preload = 'metadata';
        video.muted = true;
        video.playsInline = true;
        const objectUrl = URL.createObjectURL(file);
        video.src = objectUrl;

        let hasResolved = false;
        const cleanUp = () => {
          try {
            URL.revokeObjectURL(objectUrl);
          } catch {}
        };

        const finish = (result) => {
          if (!hasResolved) {
            hasResolved = true;
            cleanUp();
            resolve(result);
          }
        };

        video.onloadeddata = () => {
          video.currentTime = Math.min(0.5, (video.duration || 1) / 2);
        };

        video.onseeked = () => {
          try {
            const canvas = document.createElement('canvas');
            canvas.width = Math.min(video.videoWidth || 320, 320);
            canvas.height = Math.min(video.videoHeight || 240, 240);
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const thumb = canvas.toDataURL('image/jpeg', 0.7);
              finish(thumb);
              return;
            }
          } catch {}
          finish(null);
        };

        video.onerror = () => finish(null);
        setTimeout(() => finish(null), 2500);
      } catch {
        resolve(null);
      }
    });
  };

  const readFileAsDataUrl = (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };

  const handleClearAttachment = () => {
    setSelectedAttachment(null);
    setImagePreview(null);
    if (imageInputRef.current) imageInputRef.current.value = '';
    if (videoInputRef.current) videoInputRef.current.value = '';
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileSelect = async (file, type) => {
    if (!file) return;

    const maxBytes = 5 * 1024 * 1024;
    if (type === 'video') {
      showFileError('Vídeos não são suportados. Envie imagens, documentos ou áudios de até 5 MB.');
      return;
    }

    if (file.size > maxBytes) {
      showFileError('Arquivo muito grande. Limite máximo: 5 MB.');
      return;
    }

    const extension = file.name ? file.name.split('.').pop() : '';
    const formattedSize = formatFileSize(file.size);

    try {
      if (type === 'image') {
        const compressedDataUrl = await compressImage(file);
        setSelectedAttachment({
          type: 'image',
          data: compressedDataUrl,
          name: file.name,
          size: file.size,
          formattedSize,
          extension
        });
        setImagePreview(compressedDataUrl);
      } else if (type === 'file') {
        const attachment = await documentFileToAttachment(file);
        setSelectedAttachment({
          type: 'file',
          attachment,
          data: attachment.url,
          name: attachment.name,
          size: attachment.size,
          formattedSize,
          extension
        });
        setImagePreview(null);
      }
    } catch (err) {
      console.error('Erro ao processar anexo:', err);
      showFileError(err?.message || 'Falha ao processar arquivo.');
    }
  };

  const handleImagePick = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileSelect(file, 'image');
    }
  };

  const handleSendMessage = async (e) => {
    e?.preventDefault();
    if (!inputText.trim() && !imagePreview && !selectedAttachment) return;
    triggerImpact();

    const contentText = inputText.trim();

    if (contentText.length > 1000) {
      showFileError('A mensagem excede o limite máximo de 1.000 caracteres.');
      return;
    }

    if (editingMessage) {
      const editId = editingMessage.id;
      setMessages((prev) =>
        prev.map((m) => (m.id === editId ? { ...m, content: contentText, text: contentText, isEdited: true } : m))
      );
      setInputText('');
      setEditingMessage(null);

      socket.emit('edit_message', {
        room: String(currentRoomId),
        messageId: editId,
        message: contentText
      });

      try {
        await apiRequest(`/messages/${editId}`, {
          method: 'PUT',
          body: JSON.stringify({ content: contentText })
        });
      } catch (err) {
        try {
          await apiRequest(`/rooms/${currentRoomId}/messages/${editId}`, {
            method: 'PUT',
            body: JSON.stringify({ content: contentText })
          });
        } catch {}
      }
      return;
    }

    const imageToSend = selectedAttachment?.type === 'image' ? selectedAttachment.data : (imagePreview || null);
    const attachmentToSend = selectedAttachment?.type === 'file' ? selectedAttachment.attachment : null;

    const tempId = `temp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const retryPayload = {
      content: contentText,
      imageUrl: imageToSend,
      attachment: attachmentToSend,
      replyTo: replyingTo
        ? {
            id: replyingTo.id,
            sender: replyingTo.sender,
            text: replyingTo.content || replyingTo.text || ''
          }
        : null
    };

    const tempMsg = {
      id: tempId,
      tempId,
      status: 'sending',
      _retryPayload: retryPayload,
      room: String(currentRoomId),
      roomId: currentRoomId,
      userId: currentUserId,
      user_id: currentUserId,
      senderId: currentUserId,
      sender: displayName,
      userName: displayName,
      sender_name: displayName,
      author: displayName,
      user: {
        id: currentUserId,
        displayName: displayName,
        name: displayName,
        email: currentUserEmail
      },
      text: contentText,
      content: contentText,
      image: imageToSend,
      attachment: attachmentToSend,
      file: attachmentToSend,
      replyTo: retryPayload.replyTo,
      reactions: {},
      time: formatTimeInTz(new Date()),
      timestamp: new Date().toISOString(),
      created_at: new Date().toISOString(),
      isMine: true,
      isMe: true,
      is_outgoing: true,
      outgoing: true,
      isNew: true
    };

    setMessages((prev) => [...prev, tempMsg]);
    setInputText('');
    handleClearAttachment();
    setReplyingTo(null);

    await dispatchRoomMessage(tempId, retryPayload);
  };

  const dispatchRoomMessage = async (tempId, payload) => {
    try {
      const saved = await apiRequest(`/rooms/${currentRoomId}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          ...payload,
          tempId
        })
      });
      const realId = saved?.id || saved?.messageId;
      setMessages((prev) => {
        const alreadySynced = realId && prev.some((m) => m.id === realId && m.tempId !== tempId);
        if (alreadySynced) {
          return prev.filter((m) => m.tempId !== tempId);
        }
        return prev.map((m) =>
          m.tempId === tempId || m.id === tempId
            ? {
                ...m,
                id: realId || m.id,
                tempId: undefined,
                status: 'sent',
                _retryPayload: undefined
              }
            : m
        );
      });
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) =>
          m.tempId === tempId || m.id === tempId
            ? { ...m, status: 'failed' }
            : m
        )
      );
      showFileError(err?.message || 'Falha ao enviar mensagem.');
    }
  };

  const dispatchDirectOrRoomAudio = async (attachment) => {
    const tempId = `temp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const retryPayload = {
      content: '',
      imageUrl: null,
      attachment,
      replyTo: null
    };
    const tempMsg = {
      id: tempId,
      tempId,
      status: 'sending',
      _retryPayload: retryPayload,
      room: String(currentRoomId),
      roomId: currentRoomId,
      userId: currentUserId,
      user_id: currentUserId,
      senderId: currentUserId,
      sender: displayName,
      userName: displayName,
      sender_name: displayName,
      author: displayName,
      user: { id: currentUserId, displayName, name: displayName, email: currentUserEmail },
      text: '',
      content: '',
      attachment,
      time: formatTimeInTz(new Date()),
      timestamp: new Date().toISOString(),
      created_at: new Date().toISOString(),
      isMine: true,
      isMe: true
    };
    setMessages((prev) => [...prev, tempMsg]);
    await dispatchRoomMessage(tempId, retryPayload);
  };

  const handleRetryMessage = async (msg) => {
    if (!msg?.tempId || !msg?._retryPayload) return;
    setMessages((prev) =>
      prev.map((m) =>
        m.tempId === msg.tempId ? { ...m, status: 'sending' } : m
      )
    );
    await dispatchRoomMessage(msg.tempId, msg._retryPayload);
  };

  const handleReact = (emoji, msg) => {
    if (!msg) return;
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== msg.id) return m;
        const currentCount = m.reactions?.[emoji] || 0;
        return {
          ...m,
          reactions: {
            ...(m.reactions || {}),
            [emoji]: currentCount + 1
          }
        };
      })
    );

    socket.emit('toggle_like', {
      messageId: msg.id,
      emoji,
      roomId: currentRoomId,
      userId: currentUserId
    });
  };

  const handleCopyMessage = (msg) => {
    const textToCopy = msg.content || msg.text || '';
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(textToCopy);
    }
  };

  const handleDeleteMessage = async (msg) => {
    if (!msg) return;
    const msgId = msg.id;
    socket.emit('delete_message', { room: String(currentRoomId), messageId: msgId });
    try {
      await apiRequest(`/messages/${msgId}`, { method: 'DELETE' });
    } catch (e) {
      console.warn('Erro ao excluir mensagem via API:', e.message);
    }
    setMessages((prev) => prev.filter((m) => m.id !== msgId));
  };

  const handleStartEdit = (msg) => {
    setEditingMessage(msg);
    setInputText(msg.content || msg.text || '');
  };

  const handleCancelEdit = () => {
    setEditingMessage(null);
    setInputText('');
  };

  const handleTogglePin = (msg) => {
    if (pinnedMessage?.id === msg.id) {
      setPinnedMessage(null);
      localStorage.removeItem(`chat_pinned_${currentRoomId}`);
    } else {
      const newPin = {
        id: msg.id,
        sender: msg.sender,
        text: msg.content || msg.text || 'Mensagem fixada'
      };
      setPinnedMessage(newPin);
      localStorage.setItem(`chat_pinned_${currentRoomId}`, JSON.stringify(newPin));
    }
  };

  const handleUnpin = () => {
    setPinnedMessage(null);
    localStorage.removeItem(`chat_pinned_${currentRoomId}`);
  };

  const handleReportMessage = async (msg, reason) => {
    try {
      await apiRequest('/reports', {
        method: 'POST',
        body: JSON.stringify({
          message_id: msg.id,
          reason: reason || 'Denúncia pelo chat móvel'
        })
      });
    } catch {
      try {
        await apiRequest('/feedbacks', {
          method: 'POST',
          body: JSON.stringify({
            reason: 'Denúncia',
            message: `Denúncia da mensagem [ID: ${msg.id}] de ${msg.sender}: Motivo: ${reason}`
          })
        });
      } catch {}
    }
  };

  const handleAvatarClick = (msg) => {
    const foundMember = members.find(
      (m) => m.id === msg.userId || m.user_id === msg.userId || m.name === msg.sender
    );
    const userProfile = {
      id: msg.userId || `user_${msg.sender}`,
      userId: msg.userId,
      name: msg.sender,
      username: foundMember?.username || `@${msg.sender.toLowerCase().replace(/\s+/g, '_')}`,
      avatar: msg.avatar || foundMember?.avatar || null,
      status: foundMember?.status || 'Disponível no SkyRipple',
      role: foundMember?.role || msg.role || 'user',
      isOnline: true
    };
    setSelectedUserProfile(userProfile);
    setIsProfileSheetOpen(true);
  };

  const handleStartDirect = (user) => {
    setIsProfileSheetOpen(false);
    setSelectedUserProfile(null);
    const target = {
      id: user.id || user.userId,
      name: user.name || user.displayName,
      avatar: user.avatar,
      isOnline: true
    };
    navigate('/directs', { state: { targetUser: target } });
  };

  const onlineUserIds = useMemo(() => {
    const set = new Set();
    if (currentUserId) set.add(String(currentUserId));
    if (myId) set.add(String(myId));
    if (Array.isArray(onlinePresence.users)) {
      onlinePresence.users.forEach((u) => {
        const id = u?.id || u?.userId || (typeof u === 'string' ? u : null);
        if (id) set.add(String(id));
      });
    }
    return set;
  }, [currentUserId, myId, onlinePresence.users]);

  const enhancedMembers = useMemo(() => {
    return members.map((m) => {
      const memberId = String(m.id || m.userId || m.user_id || '');
      const isSelf = Boolean(
        (currentUserId && memberId === String(currentUserId)) ||
        (myId && memberId === String(myId)) ||
        (myEmail && m.email && m.email.toLowerCase() === myEmail) ||
        (myUsername && m.username && m.username.toLowerCase() === myUsername)
      );
      const isOnline = isSelf || m.isOnline || m.online || onlineUserIds.has(memberId);
      return {
        ...m,
        isSelf,
        isOnline: Boolean(isOnline)
      };
    });
  }, [members, currentUserId, myId, myEmail, myUsername, onlineUserIds]);

  const activeOnlineCount = useMemo(() => {
    const memberOnlineCount = enhancedMembers.filter((m) => m.isOnline).length;
    return Math.max(onlinePresence.count || 0, memberOnlineCount, 1);
  }, [onlinePresence.count, enhancedMembers]);

  const currentUserRole =
    (myId && (roomState?.owner_id === myId || roomState?.created_by === myId)) ||
    (currentUserId && (roomState?.owner_id === currentUserId || roomState?.created_by === currentUserId))
      ? 'owner'
      : enhancedMembers.find(
          (m) =>
            (myId && (m.id === myId || m.user_id === myId)) ||
            (currentUserId && (m.id === currentUserId || m.user_id === currentUserId))
        )?.role || 'user';

  const canModerate = currentUserRole === 'owner' || currentUserRole === 'moderator' || currentUserRole === 'admin';

  return (
    <div className="flex flex-col h-screen w-full max-w-md mx-auto bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 overflow-hidden relative shadow-2xl">
      <header className="shrink-0 pt-[calc(env(safe-area-inset-top,0px)+8px)] px-3 pb-3 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between z-30">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate('/rooms')}
            className="btn-secondary-glossy !w-10 !h-10 min-h-[44px] !p-0 rounded-full inline-flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
            aria-label="Voltar para Salas"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h2 className="text-sm font-bold leading-tight">#{roomTitle}</h2>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.9)]" />
              </span>
              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 tracking-tight flex items-center gap-1">
                <span>{activeOnlineCount} {activeOnlineCount === 1 ? 'online' : 'onlines'}</span>
                {enhancedMembers.length > 0 && (
                  <span className="text-slate-400 dark:text-slate-500 font-normal">
                    de {enhancedMembers.length}
                  </span>
                )}
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsMembersSheetOpen(true)}
          className="btn-secondary-glossy !h-10 min-h-[44px] !px-3 rounded-full inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200 hover:text-sky-600 cursor-pointer shadow-xs"
          title="Ver membros da sala"
          aria-label="Ver membros da sala"
        >
          <Users className="w-4 h-4 text-sky-500" />
          <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
            {activeOnlineCount}
          </span>
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.9)]" />
        </button>
      </header>

      {typingUser && (
        <div className="px-4 py-1.5 text-xs font-medium text-sky-600 dark:text-sky-400 bg-sky-50/80 dark:bg-sky-950/40 border-b border-sky-100 dark:border-sky-900/40 flex items-center gap-2 shrink-0 anim-msg-enter">
          <span className="flex gap-1 items-center">
            <span className="anim-typing-dot w-1.5 h-1.5 rounded-full bg-sky-500" />
            <span className="anim-typing-dot w-1.5 h-1.5 rounded-full bg-sky-500" />
            <span className="anim-typing-dot w-1.5 h-1.5 rounded-full bg-sky-500" />
          </span>
          <span>
            <strong>{typingUser}</strong> está a digitar...
          </span>
        </div>
      )}

      {pinnedMessage && (
        <div className="anim-pin-drop mx-3 mt-2 p-2.5 rounded-2xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-300/70 dark:border-amber-700/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_2px_4px_rgba(245,158,11,0.08)] flex items-center justify-between text-xs text-amber-900 dark:text-amber-200 shrink-0">
          <div
            onClick={() => scrollToMessage(pinnedMessage.id)}
            className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer"
          >
            <Pin className="w-3.5 h-3.5 text-amber-600 shrink-0 fill-amber-500/20" />
            <div className="truncate min-w-0">
              <span className="font-bold mr-1">{pinnedMessage.sender}:</span>
              <span>{pinnedMessage.text}</span>
            </div>
          </div>
          {canModerate && (
            <button
              type="button"
              onClick={handleUnpin}
              className="ml-2 p-1 rounded-full hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
              title="Desfixar mensagem"
            >
              <X className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300" />
            </button>
          )}
        </div>
      )}

      <main
        ref={containerRef}
        style={{
          paddingBottom:
            keyboardHeight > 0
              ? `${keyboardHeight + 84}px`
              : replyingTo || editingMessage
              ? '140px'
              : '96px'
        }}
        className="flex-1 overflow-y-auto px-3 pt-3 skeuo-scrollbar space-y-2.5 transition-[padding] duration-150"
      >
        {messages.length === 0 && (
          <div className="py-20 text-center px-4">
            <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
              Nenhuma mensagem nesta sala
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Envie a primeira mensagem para iniciar a conversa!
            </p>
          </div>
        )}

        {messages.map((msg, index) => {
          const currentDateKey = getMessageDateKey(msg);
          const prevDateKey = index > 0 ? getMessageDateKey(messages[index - 1]) : null;
          const showDateDivider = index === 0 || currentDateKey !== prevDateKey;

          const dateDividerElement = showDateDivider ? (
            <div className="flex items-center justify-center my-3 select-none">
              <span className="px-3.5 py-1 rounded-full text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-white/80 dark:bg-slate-800/80 border border-slate-200/90 dark:border-slate-700/80 shadow-xs backdrop-blur-xs">
                {currentDateKey}
              </span>
            </div>
          ) : null;

          if (msg.isSystem) {
            return (
              <React.Fragment key={msg.id || index}>
                {dateDividerElement}
                <div className="flex justify-center my-2">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 bg-white/70 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 px-3 py-1 rounded-full shadow-xs">
                    {msg.content || msg.text}
                  </span>
                </div>
              </React.Fragment>
            );
          }

          const reactionEntries = Object.entries(msg.reactions || {}).filter(([_, count]) => count > 0);
          const authorMember = members.find(
            (m) => m.id === msg.userId || m.user_id === msg.userId || m.name === msg.sender
          );
          const authorRole = authorMember?.role || msg.role || 'user';

          const msgSenderId = String(
            msg.userId || 
            msg.user_id || 
            msg.senderId || 
            msg.sender_id || 
            msg.sender_uuid || 
            (typeof msg.sender === 'object' ? msg.sender?.id : '') || 
            (typeof msg.user === 'object' ? msg.user?.id : '') || 
            ''
          ).trim();

          const msgSenderName = String(
            (typeof msg.sender === 'object' ? (msg.sender?.name || msg.sender?.displayName) : msg.sender) || 
            (typeof msg.user === 'object' ? (msg.user?.name || msg.user?.displayName) : '') || 
            msg.sender_name || 
            msg.userName || 
            msg.user_name || 
            ''
          ).trim().toLowerCase();

          // A mensagem é do próprio utilizador se o ID ou o nome/username coincidirem:
          const isMe = Boolean(
            msg.isMine === true ||
            msg.isMe === true ||
            (currentUserId && msgSenderId && currentUserId === msgSenderId) ||
            (currentUserName && msgSenderName && currentUserName === msgSenderName) ||
            (currentUsername && msgSenderName && currentUsername === msgSenderName) ||
            (currentUserEmail && msgSenderName && msgSenderName.includes(currentUserEmail)) ||
            msg.is_outgoing === true ||
            msg.outgoing === true
          );

          if (isMe) {
            return (
              <React.Fragment key={msg.id || index}>
                {dateDividerElement}
                <div
                  ref={(el) => {
                    if (el) messageRefs.current[msg.id] = el;
                  }}
                  onTouchStart={(e) => handleTouchStart(e, msg)}
                  onTouchEnd={handleTouchEnd}
                  onTouchMove={handleTouchMove}
                  className={`flex justify-end w-full mb-3 select-none ${msg.isNew ? 'anim-msg-enter' : ''} ${pressingId === msg.id ? 'anim-long-press' : ''}`}
                >
                  <div className="flex flex-col items-end max-w-[85%]">
                    <div className="bubble-lift bg-sky-500 text-white rounded-2xl rounded-br-xs shadow-[0_4px_14px_rgba(14,165,233,0.35)] px-4 py-2 text-sm leading-relaxed relative break-words">
                      {msg.replyTo && (
                        <div className="mb-1.5 p-1.5 px-2.5 rounded-xl bg-white/20 border-l-3 border-white text-xs text-sky-50">
                          <div className="font-bold text-[10px] opacity-90">{msg.replyTo.sender}</div>
                          <div className="truncate text-[11px] opacity-80">{msg.replyTo.text}</div>
                        </div>
                      )}

                      {msg.image && (
                        <img
                          src={msg.image}
                          alt="Upload"
                          loading="lazy"
                          decoding="async"
                          className="rounded-xl max-h-56 w-full object-cover mb-1.5 border border-white/20"
                        />
                      )}

                      {msg.video && (
                        <video
                          src={msg.video}
                          controls
                          playsInline
                          className="rounded-xl max-h-56 w-full object-cover mb-1.5 border border-white/20"
                        />
                      )}

                      {(msg.attachment?.url && (msg.attachment?.kind === 'audio' || (msg.attachment?.type || '').startsWith('audio/'))) && (
                        <audio
                          controls
                          preload="metadata"
                          src={msg.attachment.url}
                          className="max-w-[220px] h-10 mb-1"
                        />
                      )}

                      {(msg.file || (msg.attachment?.url && !(msg.attachment?.type || '').startsWith('audio/') && msg.attachment?.kind !== 'audio')) && (() => {
                        const doc = msg.file || msg.attachment;
                        return (
                          <a
                            href={typeof doc === 'string' ? doc : doc.url}
                            download={typeof doc === 'object' ? (doc.name || 'arquivo') : 'arquivo'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-2.5 p-2 px-3 mb-1.5 rounded-xl bg-white/20 hover:bg-white/30 active:scale-98 transition-all text-white"
                          >
                            <FileText className="w-5 h-5 shrink-0" />
                            <div className="min-w-0 text-left">
                              <div className="text-xs font-semibold truncate">
                                {typeof doc === 'object' ? (doc.name || 'Arquivo anexado') : 'Arquivo anexado'}
                              </div>
                              {typeof doc === 'object' && doc.size && (
                                <div className="text-[10px] opacity-80">{formatFileSize(doc.size)}</div>
                              )}
                            </div>
                          </a>
                        );
                      })()}

                      {msg.content || msg.text ? (
                        <span>{msg.content || msg.text}</span>
                      ) : null}

                      <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-sky-100 font-medium select-none">
                        <span
                          title={formatFullDateTime(msg.time, msg.created_at || msg.timestamp)}
                          className="text-[10px] text-sky-100 font-medium tracking-tight"
                        >
                          {formatMessageTime(msg.time, msg.created_at || msg.timestamp)}
                        </span>
                        {msg.isEdited && <span className="text-[9px] opacity-80 italic">(editada)</span>}
                        {msg.status === 'sending' ? (
                          <Clock className="w-3 h-3 text-sky-100/80 animate-pulse" />
                        ) : msg.status === 'failed' ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-200" />
                        ) : (
                          <CheckCheck className="w-3.5 h-3.5 text-white stroke-[2.5]" />
                        )}
                      </div>
                    </div>

                    {msg.status === 'failed' && (
                      <div className="flex items-center gap-2 mt-1 mr-1">
                        <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                          Falha ao enviar
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRetryMessage(msg)}
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/30 text-[11px] font-bold text-rose-600 dark:text-rose-300 active:scale-95 transition-transform cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Tentar novamente</span>
                        </button>
                      </div>
                    )}

                    {reactionEntries.length > 0 && (
                      <div className="flex items-center gap-1 mt-1 mr-1">
                        {reactionEntries.map(([emoji, count]) => (
                          <span
                            key={emoji}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs shadow-xs"
                          >
                            <span>{emoji}</span>
                            {count > 1 && (
                              <span className="font-bold text-[10px] text-slate-600 dark:text-slate-300">
                                {count}
                              </span>
                            )}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </React.Fragment>
            );
          }

          return (
            <React.Fragment key={msg.id || index}>
              {dateDividerElement}
              <div
                ref={(el) => {
                  if (el) messageRefs.current[msg.id] = el;
                }}
                onTouchStart={(e) => handleTouchStart(e, msg)}
                onTouchEnd={handleTouchEnd}
                onTouchMove={handleTouchMove}
                className={`flex justify-start w-full mb-3 select-none ${msg.isNew ? 'anim-msg-enter' : ''} ${pressingId === msg.id ? 'anim-long-press' : ''}`}
              >
                <div className="flex items-start gap-2 max-w-[85%]">
                  <button
                    type="button"
                    onClick={() => handleAvatarClick(msg)}
                    className="shrink-0 w-8 h-8 rounded-full border border-sky-400 bg-gradient-to-b from-sky-400 to-sky-600 text-white flex items-center justify-center font-bold text-xs shadow-xs mt-0.5 cursor-pointer active:scale-90 transition-transform overflow-hidden"
                  >
                    {msg.avatar ? (
                      <img src={msg.avatar} alt={msg.sender} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                    ) : (
                      (msg.sender || 'U').charAt(0).toUpperCase()
                    )}
                  </button>

                  <div className="flex flex-col items-start min-w-0">
                    <div className="flex items-center gap-1.5 ml-1 mb-0.5">
                      <span
                        onClick={() => handleAvatarClick(msg)}
                        className="text-[11px] font-bold text-slate-700 dark:text-slate-300 hover:text-sky-600 cursor-pointer"
                      >
                        {msg.sender}
                      </span>

                      {authorRole === 'owner' ? (
                        <span className="px-1.5 py-0.2 rounded-md text-[10px] font-extrabold text-amber-800 bg-gradient-to-b from-amber-100 to-amber-200 border border-amber-300 shadow-xs inline-flex items-center gap-1">
                          👑 DONO
                        </span>
                      ) : authorRole === 'moderator' || authorRole === 'admin' ? (
                        <span className="px-1.5 py-0.2 rounded-md text-[10px] font-extrabold text-sky-800 bg-gradient-to-b from-sky-100 to-sky-200 border border-sky-300 shadow-xs inline-flex items-center gap-1">
                          🛡️ MOD
                        </span>
                      ) : null}
                    </div>

                    <div className="bubble-lift skeuo-card bg-slate-800/90 text-slate-100 rounded-2xl rounded-bl-xs px-4 py-2 text-sm leading-relaxed relative break-words shadow-[0_3px_8px_rgba(0,0,0,0.12),inset_0_1px_0_rgba(255,255,255,0.05)] border border-slate-700/60">
                      {msg.replyTo && (
                        <div className="mb-1.5 p-1.5 px-2.5 rounded-xl bg-slate-900/60 border-l-3 border-sky-500 text-xs text-slate-300">
                          <div className="font-bold text-[10px] text-sky-400">
                            {msg.replyTo.sender}
                          </div>
                          <div className="truncate text-[11px] opacity-80">{msg.replyTo.text}</div>
                        </div>
                      )}

                      {msg.image && (
                        <img
                          src={msg.image}
                          alt="Upload"
                          loading="lazy"
                          decoding="async"
                          className="rounded-xl max-h-56 w-full object-cover mb-1.5 border border-slate-700"
                        />
                      )}

                      {msg.video && (
                        <video
                          src={msg.video}
                          controls
                          playsInline
                          className="rounded-xl max-h-56 w-full object-cover mb-1.5 border border-slate-700"
                        />
                      )}

                      {(msg.attachment?.url && (msg.attachment?.kind === 'audio' || (msg.attachment?.type || '').startsWith('audio/'))) && (
                        <audio
                          controls
                          preload="metadata"
                          src={msg.attachment.url}
                          className="max-w-[220px] h-10 mb-1"
                        />
                      )}

                      {(msg.file || (msg.attachment?.url && !(msg.attachment?.type || '').startsWith('audio/') && msg.attachment?.kind !== 'audio')) && (() => {
                        const doc = msg.file || msg.attachment;
                        return (
                          <a
                            href={typeof doc === 'string' ? doc : doc.url}
                            download={typeof doc === 'object' ? (doc.name || 'arquivo') : 'arquivo'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-2.5 p-2 px-3 mb-1.5 rounded-xl bg-slate-700/60 hover:bg-slate-700/80 active:scale-98 transition-all text-slate-100"
                          >
                            <FileText className="w-5 h-5 text-sky-400 shrink-0" />
                            <div className="min-w-0 text-left">
                              <div className="text-xs font-semibold truncate">
                                {typeof doc === 'object' ? (doc.name || 'Arquivo anexado') : 'Arquivo anexado'}
                              </div>
                              {typeof doc === 'object' && doc.size && (
                                <div className="text-[10px] text-slate-400">{formatFileSize(doc.size)}</div>
                              )}
                            </div>
                          </a>
                        );
                      })()}

                      {msg.content || msg.text ? (
                        <span>{msg.content || msg.text}</span>
                      ) : null}

                      <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-slate-400 font-medium select-none">
                        <span
                          title={formatFullDateTime(msg.time, msg.created_at || msg.timestamp)}
                          className="text-[10px] text-slate-400 font-medium tracking-tight"
                        >
                          {formatMessageTime(msg.time, msg.created_at || msg.timestamp)}
                        </span>
                        {msg.isEdited && <span className="text-[9px] opacity-80 italic">(editada)</span>}
                      </div>
                    </div>

                    {reactionEntries.length > 0 && (
                      <div className="flex items-center gap-1 mt-1 ml-1">
                        {reactionEntries.map(([emoji, count]) => (
                          <span
                            key={emoji}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs shadow-xs"
                          >
                            <span>{emoji}</span>
                            {count > 1 && (
                              <span className="font-bold text-[10px] text-slate-600 dark:text-slate-300">
                                {count}
                              </span>
                            )}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </React.Fragment>
          );
        })}
        <div ref={messagesEndRef} />
      </main>

      <footer
        style={{
          paddingBottom:
            keyboardHeight > 0
              ? `${keyboardHeight + 8}px`
              : 'calc(env(safe-area-inset-bottom, 12px) + 8px)'
        }}
        className="fixed bottom-0 inset-x-0 max-w-md mx-auto z-20 pt-2 px-3 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border-t border-slate-200/80 dark:border-slate-800 shadow-[0_-5px_20px_rgba(0,0,0,0.06)] transition-[padding] duration-150"
      >
        {editingMessage && (
          <div className="anim-fade-rise flex items-center justify-between gap-2 p-2 px-3 mb-2 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <Pencil className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span className="font-bold text-amber-700 dark:text-amber-300 truncate">
                A editar mensagem...
              </span>
            </div>
            <button
              type="button"
              onClick={handleCancelEdit}
              className="w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {replyingTo && !editingMessage && (
          <div className="anim-fade-rise flex items-center justify-between gap-2 p-2 px-3 mb-2 rounded-2xl bg-sky-50 dark:bg-slate-800/80 border border-sky-200 dark:border-slate-700 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <Reply className="w-3.5 h-3.5 text-sky-500 shrink-0" />
              <div className="min-w-0">
                <span className="font-bold text-sky-600 dark:text-sky-400 block text-[11px]">
                  Respondendo a {replyingTo.sender}
                </span>
                <span className="text-slate-600 dark:text-slate-300 truncate block text-[11px]">
                  {replyingTo.content || replyingTo.text}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setReplyingTo(null)}
              className="w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {attachError && (
          <div className="anim-fade-rise flex items-center justify-between gap-2 p-2 px-3 mb-2 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-medium">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
              <span className="truncate">{attachError}</span>
            </div>
            <button
              type="button"
              onClick={() => setAttachError(null)}
              className="p-1 rounded-full hover:bg-rose-500/10 shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {selectedAttachment?.type === 'image' && (
          <div className="anim-fade-rise relative inline-block mb-2 ml-1">
            <img
              src={selectedAttachment.data}
              alt="Preview"
              className="w-16 h-16 object-cover rounded-xl border border-sky-400 shadow-md"
            />
            <button
              type="button"
              onClick={handleClearAttachment}
              className="absolute -top-2 -right-2 w-5 h-5 bg-rose-500 text-white rounded-full flex items-center justify-center text-xs font-bold shadow-md cursor-pointer hover:bg-rose-600 transition-colors"
              aria-label="Remover anexo"
            >
              ×
            </button>
          </div>
        )}

        {selectedAttachment?.type === 'video' && (
          <div className="anim-fade-rise flex items-center justify-between gap-3 p-2 px-3 mb-2 rounded-2xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800/60 text-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              {selectedAttachment.thumbnail ? (
                <img
                  src={selectedAttachment.thumbnail}
                  alt="Prévia do vídeo"
                  className="w-12 h-12 object-cover rounded-lg border border-purple-400/30 shrink-0"
                />
              ) : (
                <div className="w-10 h-10 rounded-xl bg-purple-500/20 text-purple-500 flex items-center justify-center border border-purple-400/30 shrink-0">
                  <Video className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0">
                <span className="font-bold text-purple-700 dark:text-purple-300 block truncate text-xs">
                  {selectedAttachment.name}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Vídeo • {selectedAttachment.formattedSize}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClearAttachment}
              className="w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-rose-500 transition-colors shrink-0 cursor-pointer"
              aria-label="Remover vídeo"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {selectedAttachment?.type === 'file' && (
          <div className="anim-fade-rise flex items-center justify-between gap-3 p-2.5 px-3 mb-2 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-500 flex items-center justify-center border border-emerald-400/30 shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <span className="font-bold text-emerald-700 dark:text-emerald-300 block truncate text-xs">
                  {selectedAttachment.name}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 uppercase">
                  {selectedAttachment.extension || 'Arquivo'} • {selectedAttachment.formattedSize}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClearAttachment}
              className="w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-rose-500 transition-colors shrink-0 cursor-pointer"
              aria-label="Remover arquivo"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {imagePreview && !selectedAttachment && (
          <div className="anim-fade-rise relative inline-block mb-2 ml-1">
            <img
              src={imagePreview}
              alt="Preview"
              className="w-14 h-14 object-cover rounded-xl border border-sky-400 shadow-md"
            />
            <button
              type="button"
              onClick={() => setImagePreview(null)}
              className="absolute -top-2 -right-2 w-5 h-5 bg-rose-500 text-white rounded-full flex items-center justify-center text-xs font-bold shadow-md cursor-pointer"
            >
              ×
            </button>
          </div>
        )}

        <input
          type="file"
          ref={imageInputRef}
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.[0]) handleFileSelect(e.target.files[0], 'image');
            e.target.value = '';
          }}
        />
        <input
          type="file"
          ref={videoInputRef}
          accept="video/*"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.[0]) handleFileSelect(e.target.files[0], 'video');
            e.target.value = '';
          }}
        />
        <input
          type="file"
          ref={fileInputRef}
          accept={DOCUMENT_ACCEPT}
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.[0]) handleFileSelect(e.target.files[0], 'file');
            e.target.value = '';
          }}
        />

        {inputText.length >= 800 && (
          <div className="flex justify-end px-2 mb-1">
            <span
              className={`text-[11px] font-semibold tabular-nums ${
                inputText.length > 1000
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-400 dark:text-slate-500'
              }`}
            >
              {inputText.length}/1000
            </span>
          </div>
        )}

        {isRecordingAudio ? (
          <div className="flex items-center gap-2 w-full py-1">
            <div className="flex-1 flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse shrink-0" />
              <span className="text-xs font-bold text-rose-600 dark:text-rose-300 tabular-nums">
                Gravando áudio • {formatDuration(recordingSeconds)}
              </span>
            </div>
            <button
              type="button"
              onClick={cancelAudioRecording}
              className="w-11 h-11 shrink-0 rounded-full skeuo-card flex items-center justify-center text-slate-500 active:scale-95 transition-transform cursor-pointer"
              aria-label="Cancelar gravação"
            >
              <X className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={stopAudioRecording}
              className="skeuo-btn-primary !w-11 !h-11 min-h-[44px] !p-0 rounded-full inline-flex items-center justify-center text-white active:scale-95 transition-transform shadow-md cursor-pointer shrink-0"
              aria-label="Enviar áudio"
            >
              <Send className="w-4 h-4 ml-0.5" />
            </button>
          </div>
        ) : (
          <form onSubmit={handleSendMessage} className="flex items-center gap-2 w-full">
            <button
              type="button"
              onClick={() => setShowAttachSheet(true)}
              className="w-11 h-11 shrink-0 rounded-2xl skeuo-card flex items-center justify-center text-slate-300 active:scale-95 transition-transform"
              aria-label="Abrir menu de anexos"
            >
              <Plus className="w-5 h-5" />
            </button>

            <input
              type="text"
              value={inputText}
              onChange={handleInputChange}
              onFocus={() => requestAnimationFrame(() => scrollToBottom())}
              placeholder={editingMessage ? 'Atualize a sua mensagem...' : 'Digite uma mensagem...'}
              className="skeuo-input flex-1 min-w-0 min-h-[44px] px-4 py-2 text-sm rounded-full text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:ring-2 focus:ring-sky-400"
            />

            <button
              type="button"
              onClick={startAudioRecording}
              className="w-11 h-11 shrink-0 rounded-full skeuo-card flex items-center justify-center text-sky-500 active:scale-95 transition-transform cursor-pointer"
              aria-label="Gravar áudio"
            >
              <Mic className="w-4 h-4" />
            </button>

            <button
              type="submit"
              disabled={(!inputText.trim() && !imagePreview && !selectedAttachment) || inputText.trim().length > 1000}
              className="skeuo-btn-primary !w-11 !h-11 min-h-[44px] !p-0 rounded-full inline-flex items-center justify-center text-white disabled:opacity-50 disabled:pointer-events-none active:scale-95 transition-transform shadow-md cursor-pointer shrink-0"
              aria-label="Enviar mensagem"
            >
              <Send className="w-4 h-4 ml-0.5" />
            </button>
          </form>
        )}
      </footer>

      <RoomMembersSheet
        isOpen={isMembersSheetOpen}
        onClose={() => setIsMembersSheetOpen(false)}
        roomId={roomTitle}
        members={enhancedMembers}
        onlineCount={activeOnlineCount}
        currentUserId={currentUserId}
        currentUserRole={currentUserRole}
      />

      <MessageActionsSheet
        isOpen={isActionSheetOpen}
        onClose={() => {
          setIsActionSheetOpen(false);
          setSelectedMessage(null);
        }}
        message={selectedMessage}
        onReact={handleReact}
        onCopy={handleCopyMessage}
        onReply={(msg) => setReplyingTo(msg)}
        onEdit={handleStartEdit}
        onPin={handleTogglePin}
        isPinned={pinnedMessage?.id === selectedMessage?.id}
        canPin={canModerate}
        onReport={handleReportMessage}
        onDelete={handleDeleteMessage}
      />

      <UserProfileSheet
        isOpen={isProfileSheetOpen}
        onClose={() => {
          setIsProfileSheetOpen(false);
          setSelectedUserProfile(null);
        }}
        user={selectedUserProfile}
        onStartDirect={handleStartDirect}
      />

      <MobileSheet
        isOpen={showAttachSheet}
        onClose={() => setShowAttachSheet(false)}
        title="Enviar Anexo"
      >
        <div className="p-4 grid grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => {
              setShowAttachSheet(false);
              imageInputRef.current?.click();
            }}
            className="flex flex-col items-center justify-center gap-2 p-3.5 rounded-2xl skeuo-card active:scale-95 transition-all text-slate-200"
          >
            <div className="w-12 h-12 rounded-xl bg-sky-500/20 text-sky-400 flex items-center justify-center border border-sky-400/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]">
              <Image className="w-6 h-6" />
            </div>
            <span className="text-xs font-semibold">Imagem</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowAttachSheet(false);
              startAudioRecording();
            }}
            className="flex flex-col items-center justify-center gap-2 p-3.5 rounded-2xl skeuo-card active:scale-95 transition-all text-slate-200"
          >
            <div className="w-12 h-12 rounded-xl bg-rose-500/20 text-rose-400 flex items-center justify-center border border-rose-400/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]">
              <Mic className="w-6 h-6" />
            </div>
            <span className="text-xs font-semibold">Áudio</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowAttachSheet(false);
              fileInputRef.current?.click();
            }}
            className="flex flex-col items-center justify-center gap-2 p-3.5 rounded-2xl skeuo-card active:scale-95 transition-all text-slate-200"
          >
            <div className="w-12 h-12 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-400/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]">
              <FileText className="w-6 h-6" />
            </div>
            <span className="text-xs font-semibold">Arquivo</span>
          </button>
        </div>
      </MobileSheet>
    </div>
  );
}
