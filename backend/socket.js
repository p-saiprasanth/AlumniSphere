const jwt = require('jsonwebtoken');
const Message = require('./models/Message');
const User = require('./models/User');
const { isValidObjectId, hasMongoOperator } = require('./utils/validation');
const { validateAttachment } = require('./utils/attachmentValidator');
const { BASIC_USER_FIELDS } = require('./utils/projections');
const { logSecurityEvent } = require('./utils/securityLogger');

const userSockets = new Map(); // userId -> Set of socket.id
let ioInstance = null;

const MAX_MESSAGE_LENGTH = 5000;

/**
 * Immediately emits forceLogout and disconnects every active socket for a user
 * (used on logout-all, password change, password reset, suspension, or deletion).
 */
const disconnectUserSockets = (userId, reason = 'session_revoked') => {
  const id = String(userId || '');
  if (!id || !ioInstance) return 0;

  const socketIds = userSockets.get(id);
  if (!socketIds || socketIds.size === 0) return 0;

  let disconnected = 0;
  for (const sid of Array.from(socketIds)) {
    const sock = ioInstance.sockets.sockets.get(sid);
    if (sock) {
      sock.emit('forceLogout', { reason });
      sock.disconnect(true);
      disconnected++;
    }
  }
  userSockets.delete(id);
  ioInstance.emit('onlineUsers', Array.from(userSockets.keys()));
  return disconnected;
};

const initSocket = (io) => {
  ioInstance = io;

  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token || typeof token !== 'string') {
      return next(new Error('Authentication error: No token provided'));
    }
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      if (!decoded || !isValidObjectId(String(decoded.id || ''))) {
        logSecurityEvent({ event: 'SOCKET_AUTH_FAILED', level: 'warn', outcome: 'denied', reason: 'Invalid token payload' });
        return next(new Error('Authentication error: Invalid token payload'));
      }
      if (decoded.typ && decoded.typ !== 'access') {
        logSecurityEvent({ event: 'SOCKET_AUTH_FAILED', level: 'warn', outcome: 'denied', reason: 'Unexpected token type' });
        return next(new Error('Authentication error: Invalid token type'));
      }
      const user = await User.findById(decoded.id).select('_id tokenVersion suspended');
      if (!user) {
        return next(new Error('Authentication error: User not found'));
      }
      if (user.suspended === true) {
        logSecurityEvent({
          event: 'SOCKET_AUTH_FAILED',
          level: 'warn',
          outcome: 'denied',
          userId: user._id,
          reason: 'Suspended account',
        });
        return next(new Error('Authentication error: Account suspended'));
      }
      const tokenVer = decoded.ver !== undefined ? Number(decoded.ver) : 0;
      const userVer = user.tokenVersion !== undefined ? Number(user.tokenVersion) : 0;
      if (!Number.isInteger(tokenVer) || tokenVer !== userVer) {
        logSecurityEvent({
          event: 'SOCKET_AUTH_FAILED',
          level: 'warn',
          outcome: 'denied',
          userId: user._id,
          reason: 'Token version invalidated',
        });
        return next(new Error('Authentication error: Session expired'));
      }
      socket.userId = user._id.toString();
      socket.tokenVersion = userVer;
      socket.tokenExpMs = decoded.exp ? decoded.exp * 1000 : null;
      return next();
    } catch {
      logSecurityEvent({ event: 'SOCKET_AUTH_FAILED', level: 'warn', outcome: 'denied', reason: 'JWT verification failed' });
      return next(new Error('Authentication error: Invalid or expired token'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.userId;

    // Schedule graceful expiry disconnect when the short-lived access token expires
    let expiryTimer = null;
    if (socket.tokenExpMs) {
      const remainingMs = socket.tokenExpMs - Date.now();
      if (remainingMs > 0) {
        expiryTimer = setTimeout(() => {
          socket.emit('tokenExpired', { reason: 'access_token_expired' });
          socket.disconnect(true);
        }, Math.min(remainingMs, 24 * 60 * 60 * 1000));
        if (typeof expiryTimer.unref === 'function') expiryTimer.unref();
      }
    }

    // Track active socket sessions for this user
    if (!userSockets.has(userId)) {
      userSockets.set(userId, new Set());
    }
    userSockets.get(userId).add(socket.id);

    // Join room named with user's ID so messages can be delivered to all their tabs
    socket.join(userId);

    // Broadcast current online user IDs
    io.emit('onlineUsers', Array.from(userSockets.keys()));

    // Handle send message
    socket.on('sendMessage', async (data) => {
      try {
        if (!data || typeof data !== 'object' || hasMongoOperator(data)) {
          socket.emit('messageError', { error: 'Invalid message payload' });
          return;
        }

        const { receiver, content, attachment } = data;
        if (!receiver || !isValidObjectId(String(receiver))) {
          socket.emit('messageError', { error: 'Invalid receiver ID' });
          return;
        }

        const receiverId = String(receiver);
        if (receiverId === userId) {
          socket.emit('messageError', { error: 'Cannot send a message to yourself' });
          return;
        }

        // Validate attachment strictly (rejects data URLs, HTML/SVG, javascript:, untrusted URLs)
        const attachmentCheck = validateAttachment(attachment);
        if (!attachmentCheck.valid) {
          socket.emit('messageError', { error: attachmentCheck.error });
          return;
        }

        if (content !== undefined && content !== null && typeof content !== 'string') {
          socket.emit('messageError', { error: 'Message content must be a string' });
          return;
        }

        const cleanContent = typeof content === 'string' ? content.trim() : '';
        if (!cleanContent) {
          socket.emit('messageError', { error: 'Message content is required' });
          return;
        }
        if (cleanContent.length > MAX_MESSAGE_LENGTH) {
          socket.emit('messageError', { error: `Message cannot exceed ${MAX_MESSAGE_LENGTH} characters` });
          return;
        }

        const targetUser = await User.findById(receiverId).select('_id');
        if (!targetUser) {
          socket.emit('messageError', { error: 'Recipient not found' });
          return;
        }

        const conversationId = [userId, receiverId].sort().join('_');
        const isReceiverOnline = userSockets.has(receiverId) && userSockets.get(receiverId).size > 0;

        const message = await Message.create({
          sender: userId,
          receiver: receiverId,
          conversationId,
          content: cleanContent,
          delivered: isReceiverOnline,
        });

        const populated = await message.populate([
          { path: 'sender', select: BASIC_USER_FIELDS },
          { path: 'receiver', select: BASIC_USER_FIELDS },
        ]);

        socket.emit('newMessage', populated);
        io.to(receiverId).emit('newMessage', populated);
      } catch (err) {
        console.error('Socket sendMessage error:', err.message);
        socket.emit('messageError', { error: 'Failed to deliver message' });
      }
    });

    socket.on('typing', (payload) => {
      const to = payload?.to;
      if (to && isValidObjectId(String(to))) {
        io.to(String(to)).emit('userTyping', { from: userId });
      }
    });

    socket.on('stopTyping', (payload) => {
      const to = payload?.to;
      if (to && isValidObjectId(String(to))) {
        io.to(String(to)).emit('userStopTyping', { from: userId });
      }
    });

    socket.on('markRead', async (payload) => {
      try {
        const conversationId = payload?.conversationId;
        if (!conversationId || typeof conversationId !== 'string') return;
        const parts = conversationId.split('_');
        if (parts.length !== 2 || !parts.includes(userId)) return;

        await Message.updateMany(
          { conversationId, receiver: userId, read: false },
          { $set: { read: true } }
        );
      } catch (err) {
        console.error('Socket markRead error:', err.message);
      }
    });

    socket.on('disconnect', () => {
      if (expiryTimer) clearTimeout(expiryTimer);
      const sockets = userSockets.get(userId);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          userSockets.delete(userId);
        }
      }
      io.emit('onlineUsers', Array.from(userSockets.keys()));
    });
  });
};

module.exports = {
  initSocket,
  disconnectUserSockets,
  getIO: () => ioInstance,
  onlineUsers: userSockets,
};
