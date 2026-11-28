const roomPresence = new Map();
const globalOnlineUsers = new Map();

const getOnlineUserIds = () => Array.from(globalOnlineUsers.keys()).map(String);

const emitGlobalPresence = (io, targetSocket = null) => {
  const onlineIds = getOnlineUserIds();
  if (targetSocket) {
    targetSocket.emit('online_users_list', onlineIds);
    targetSocket.emit('global_presence_updated', { onlineUserIds: onlineIds });
  } else {
    io.emit('online_users_list', onlineIds);
    io.emit('global_presence_updated', { onlineUserIds: onlineIds });
  }
};

const handleLeaveOrDisconnect = (io, socketId, roomId, userId) => {
  if (!roomId || !userId) return;

  if (roomPresence.has(roomId)) {
    const roomUsers = roomPresence.get(roomId);
    if (roomUsers.has(userId)) {
      const userData = roomUsers.get(userId);
      userData.socketIds.delete(socketId);

      if (userData.socketIds.size === 0) {
        roomUsers.delete(userId);
      }
    }

    if (roomUsers.size === 0) {
      roomPresence.delete(roomId);
    } else {
      const onlineUsers = Array.from(roomUsers.values()).map(u => ({ id: u.id, name: u.name, online: true }));
      io.to(roomId).emit('roomPresenceUpdated', {
        roomId,
        onlineUsers,
        onlineCount: onlineUsers.length
      });
    }
  }
};

const handleUserConnect = (io, socket) => {
  const authUserId = socket.user?.id ? String(socket.user.id) : null;
  if (authUserId) {
    socket.userId = authUserId;
    socket.join(`user_${authUserId}`);
    const wasAlreadyOnline = globalOnlineUsers.has(authUserId) && globalOnlineUsers.get(authUserId).size > 0;
    if (!globalOnlineUsers.has(authUserId)) {
      globalOnlineUsers.set(authUserId, new Set());
    }
    globalOnlineUsers.get(authUserId).add(socket.id);
    emitGlobalPresence(io, socket);
    if (!wasAlreadyOnline) {
      io.emit('user_online', { userId: authUserId });
      io.emit('user_presence_changed', { userId: authUserId, isOnline: true });
      emitGlobalPresence(io);
    }
  }
};

const handleJoinRoom = (io, socket, { roomId, user }) => {
  if (!roomId || !user || !user.id) return;
  const uid = String(user.id);

  socket.join(roomId);
  socket.join(`user_${uid}`);
  if (!socket.joinedRooms) {
    socket.joinedRooms = new Set();
  }
  socket.joinedRooms.add(roomId);
  socket.currentRoom = roomId;
  socket.userId = uid;

  const wasAlreadyOnline = globalOnlineUsers.has(uid) && globalOnlineUsers.get(uid).size > 0;
  if (!globalOnlineUsers.has(uid)) {
    globalOnlineUsers.set(uid, new Set());
  }
  globalOnlineUsers.get(uid).add(socket.id);
  if (!wasAlreadyOnline) {
    io.emit('user_online', { userId: uid });
    io.emit('user_presence_changed', { userId: uid, isOnline: true });
    emitGlobalPresence(io);
  }

  if (!roomPresence.has(roomId)) {
    roomPresence.set(roomId, new Map());
  }
  const roomUsers = roomPresence.get(roomId);

  if (!roomUsers.has(uid)) {
    roomUsers.set(uid, {
      id: uid,
      name: user.name,
      email: user.email,
      socketIds: new Set([socket.id])
    });
  } else {
    roomUsers.get(uid).socketIds.add(socket.id);
  }

  const onlineUsers = Array.from(roomUsers.values()).map(u => ({ id: u.id, name: u.name, online: true }));
  io.to(roomId).emit('roomPresenceUpdated', {
    roomId,
    onlineUsers,
    onlineCount: onlineUsers.length
  });
};

const handleLeaveRoom = (io, socket, { roomId, userId }) => {
  if (socket.joinedRooms) {
    socket.joinedRooms.delete(roomId);
  }
  socket.leave(roomId);
  handleLeaveOrDisconnect(io, socket.id, roomId, userId ? String(userId) : userId);
};

const handleUserDisconnect = (io, socket) => {
  const uid = socket.userId ? String(socket.userId) : (socket.user?.id ? String(socket.user.id) : null);
  const roomsToLeave = new Set();
  if (socket.currentRoom) roomsToLeave.add(socket.currentRoom);
  if (socket.joinedRooms) {
    socket.joinedRooms.forEach(r => roomsToLeave.add(r));
  }
  roomsToLeave.forEach(roomId => {
    handleLeaveOrDisconnect(io, socket.id, roomId, uid);
  });

  if (uid && globalOnlineUsers.has(uid)) {
    const userSockets = globalOnlineUsers.get(uid);
    userSockets.delete(socket.id);
    if (userSockets.size === 0) {
      globalOnlineUsers.delete(uid);
      io.emit('user_offline', { userId: uid });
      io.emit('user_presence_changed', { userId: uid, isOnline: false });
      emitGlobalPresence(io);
    }
  }
};

module.exports = {
  roomPresence,
  globalOnlineUsers,
  handleLeaveOrDisconnect,
  handleUserConnect,
  handleJoinRoom,
  handleLeaveRoom,
  handleUserDisconnect
};
