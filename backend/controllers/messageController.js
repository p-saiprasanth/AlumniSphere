const Message = require('../models/Message');
const User = require('../models/User');
const { isValidObjectId, parsePagination, parseString } = require('../utils/validation');
const { validateAttachment } = require('../utils/attachmentValidator');
const { SHORT_USER_FIELDS, BASIC_USER_FIELDS } = require('../utils/projections');

const MAX_MESSAGE_LENGTH = 5000;

// Generate a consistent conversation ID from two user IDs
const getConversationId = (userId1, userId2) => {
  return [userId1, userId2].sort().join('_');
};

// @desc    Get conversations list
// @route   GET /api/messages/conversations
exports.getConversations = async (req, res) => {
  try {
    const userId = req.user._id;

    // Get all unique conversation partners
    const messages = await Message.aggregate([
      { $match: { $or: [{ sender: userId }, { receiver: userId }] } },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: '$conversationId',
          lastMessage: { $first: '$content' },
          lastAttachment: { $first: '$attachment' },
          lastMessageAt: { $first: '$createdAt' },
          sender: { $first: '$sender' },
          receiver: { $first: '$receiver' },
          unreadCount: {
            $sum: {
              $cond: [{ $and: [{ $eq: ['$receiver', userId] }, { $eq: ['$read', false] }] }, 1, 0],
            },
          },
        },
      },
      { $sort: { lastMessageAt: -1 } },
      { $limit: 50 },
    ]);

    // Get the other user's info for each conversation
    const conversationsRaw = await Promise.all(
      messages.map(async (msg) => {
        const otherUserId = msg.sender.toString() === userId.toString() ? msg.receiver : msg.sender;
        const otherUser = await User.findById(otherUserId).select(SHORT_USER_FIELDS);
        if (!otherUser) return null;

        const lastMessageText =
          msg.lastMessage && msg.lastMessage.trim()
            ? msg.lastMessage
            : msg.lastAttachment?.fileName
              ? `📎 ${msg.lastAttachment.fileName}`
              : 'Attachment';

        return {
          conversationId: msg._id,
          user: otherUser,
          lastMessage: lastMessageText,
          lastMessageAt: msg.lastMessageAt,
          unreadCount: msg.unreadCount,
        };
      })
    );

    const conversations = conversationsRaw.filter(Boolean);

    return res.json({ conversations });
  } catch (error) {
    console.error('Get conversations error:', error.message);
    return res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get messages with a user
// @route   GET /api/messages/:userId
exports.getMessages = async (req, res) => {
  try {
    const targetUserId = req.params.userId;
    if (!isValidObjectId(targetUserId)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }

    const pagination = parsePagination(req.query, { defaultLimit: 50, maxLimit: 100 });
    if (!pagination.ok) {
      return res.status(400).json({ message: pagination.error });
    }

    const conversationId = getConversationId(req.user._id.toString(), targetUserId);

    // Fetch latest messages first (descending), then reverse into chronological order
    const [total, rawMessages] = await Promise.all([
      Message.countDocuments({ conversationId }),
      Message.find({ conversationId })
        .sort({ createdAt: -1, _id: -1 })
        .skip(pagination.skip)
        .limit(pagination.limit)
        .populate('sender', BASIC_USER_FIELDS)
        .populate('receiver', BASIC_USER_FIELDS),
    ]);

    const messages = rawMessages.reverse();

    // Mark unread messages addressed to current user as read
    await Message.updateMany(
      { conversationId, receiver: req.user._id, read: false },
      { $set: { read: true } }
    );

    const pages = Math.ceil(total / pagination.limit) || 1;
    const hasMore = pagination.skip + messages.length < total;

    return res.json({
      messages,
      total,
      page: pagination.page,
      pages,
      hasMore,
    });
  } catch {
    return res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Send a message
// @route   POST /api/messages
exports.sendMessage = async (req, res) => {
  try {
    const { receiver, content, attachment } = req.body || {};

    if (!receiver || !isValidObjectId(String(receiver))) {
      return res.status(400).json({ message: 'A valid receiver user ID is required' });
    }

    const receiverId = String(receiver);
    if (receiverId === req.user._id.toString()) {
      return res.status(400).json({ message: 'Cannot send a message to yourself' });
    }

    // Validate attachment strictly (blocks data URLs, HTML/SVG, javascript:, untrusted URLs)
    const attachmentCheck = validateAttachment(attachment);
    if (!attachmentCheck.valid) {
      return res.status(400).json({ message: attachmentCheck.error });
    }

    const contentCheck = parseString(content, {
      fieldName: 'Message content',
      maxLength: MAX_MESSAGE_LENGTH,
      allowEmpty: false,
    });
    if (!contentCheck.ok) {
      return res.status(400).json({ message: contentCheck.error });
    }

    const targetUser = await User.findById(receiverId).select('_id');
    if (!targetUser) {
      return res.status(404).json({ message: 'Recipient not found' });
    }

    const conversationId = getConversationId(req.user._id.toString(), receiverId);

    const message = await Message.create({
      sender: req.user._id,
      receiver: receiverId,
      conversationId,
      content: contentCheck.value,
    });

    const populated = await message.populate([
      { path: 'sender', select: BASIC_USER_FIELDS },
      { path: 'receiver', select: BASIC_USER_FIELDS },
    ]);

    return res.status(201).json({ message: populated });
  } catch (error) {
    console.error('Send message error:', error.message);
    return res.status(500).json({ message: 'Server error' });
  }
};
