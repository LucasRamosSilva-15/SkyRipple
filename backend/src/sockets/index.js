const { Server } = require('socket.io');
const { corsOptions } = require('../config/cors');
const socketAuthMiddleware = require('./socketAuth');
const { isTokenRevoked } = require('../utils/security');
const {
  globalOnlineUsers,
  roomPresence,
  handleUserConnect,
  handleJoinRoom,
  handleLeaveRoom,
  handleUserDisconnect
} = require('./presence');
const { registerChatHandlers } = require('./chatHandler');

const initSockets = (server) => {
  const io = new Server(server, {
    cors: corsOptions,
    maxHttpBufferSize: 1e7
  });

  global.io = io;
  global.globalOnlineUsers = globalOnlineUsers;

  io.use(socketAuthMiddleware);

  io.on('connection', (socket) => {
    socket.use((_, next) => {
      if (
        (socket.user?.exp && socket.user.exp * 1000 <= Date.now()) ||
        isTokenRevoked(socket.user)
      ) {
        socket.emit('auth_error', { error: 'Sessão expirada ou revogada.' });
        socket.disconnect(true);
        return next(new Error('Sessão expirada ou revogada'));
      }
      return next();
    });

    handleUserConnect(io, socket);

    const sendOnlineSnapshot = () => {
      const onlineIds = Array.from(globalOnlineUsers.keys()).map(String);
      socket.emit('online_users_list', onlineIds);
      socket.emit('global_presence_updated', { onlineUserIds: onlineIds });
    };

    socket.on('get_online_users', sendOnlineSnapshot);
    socket.on('request_online_users', sendOnlineSnapshot);

    socket.on('joinRoom', (payload) => {
      const roomId = payload?.roomId || payload?.room;
      const authId = socket.user?.id ? String(socket.user.id) : null;
      const user = {
        id: authId,
        name: socket.user?.displayName || payload?.user?.name || 'Usuário',
        email: socket.user?.email || null
      };
      handleJoinRoom(io, socket, { roomId, user });
    });

    socket.on('join_room', (payload) => {
      const roomId = payload?.roomId || payload?.room;
      const authId = socket.user?.id ? String(socket.user.id) : null;
      const user = {
        id: authId,
        name: socket.user?.displayName || payload?.userName || payload?.displayName || 'Usuário',
        email: socket.user?.email || null
      };
      handleJoinRoom(io, socket, { roomId, user });
    });

    socket.on('leaveRoom', (payload) => {
      const roomId = payload?.roomId || payload?.room;
      const authId = socket.user?.id ? String(socket.user.id) : null;
      handleLeaveRoom(io, socket, { roomId, userId: authId });
    });

    socket.on('leave_room', (payload) => {
      const roomId = payload?.roomId || payload?.room;
      const authId = socket.user?.id ? String(socket.user.id) : null;
      handleLeaveRoom(io, socket, { roomId, userId: authId });
    });

    registerChatHandlers(io, socket);

    socket.on('disconnect', () => {
      handleUserDisconnect(io, socket);
    });
  });

  return io;
};

module.exports = {
  initSockets,
  globalOnlineUsers,
  roomPresence
};
