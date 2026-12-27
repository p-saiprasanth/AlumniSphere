const ConnectionRequest = require('../models/ConnectionRequest');
const Notification = require('../models/Notification');
const User = require('../models/User');
const { isValidObjectId, parseEnum, parseString } = require('../utils/validation');
const { SHORT_USER_FIELDS, CONNECTION_USER_FIELDS } = require('../utils/projections');

// @desc    Send connection request
// @route   POST /api/connections/request
exports.sendRequest = async (req, res) => {
  try {
    const { to, message } = req.body || {};

    if (!to || !isValidObjectId(String(to))) {
      return res.status(400).json({ message: 'A valid target user ID is required' });
    }

    const toId = String(to);
    if (toId === req.user._id.toString()) {
      return res.status(400).json({ message: 'Cannot connect with yourself' });
    }

    const messageCheck = parseString(message || '', { fieldName: 'Message', maxLength: 500 });
    if (!messageCheck.ok) {
      return res.status(400).json({ message: messageCheck.error });
    }

    const targetUser = await User.findById(toId).select('_id');
    if (!targetUser) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Check if already connected
    if (req.user.connections && req.user.connections.some((id) => id.toString() === toId)) {
      return res.status(400).json({ message: 'Already connected with this user' });
    }

    // Check existing request
    const existing = await ConnectionRequest.findOne({
      $or: [
        { from: req.user._id, to: toId },
        { from: toId, to: req.user._id },
      ],
    });

    if (existing) {
      if (existing.status === 'pending') {
        return res.status(400).json({ message: 'A pending connection request already exists' });
      }
      // If previous was rejected or cancelled, reopen it
      existing.from = req.user._id;
      existing.to = toId;
      existing.status = 'pending';
      existing.message = messageCheck.value;
      await existing.save();

      await Notification.create({
        user: toId,
        type: 'connection',
        title: 'New Connection Request',
        message: `${req.user.name} sent you a connection request`,
        fromUser: req.user._id,
        link: '/connections',
      });

      const populated = await existing.populate([
        { path: 'from', select: SHORT_USER_FIELDS },
        { path: 'to', select: SHORT_USER_FIELDS },
      ]);
      return res.json({ request: populated });
    }

    const request = await ConnectionRequest.create({
      from: req.user._id,
      to: toId,
      message: messageCheck.value,
    });

    await Notification.create({
      user: toId,
      type: 'connection',
      title: 'New Connection Request',
      message: `${req.user.name} sent you a connection request`,
      fromUser: req.user._id,
      link: '/connections',
    });

    const populated = await request.populate([
      { path: 'from', select: SHORT_USER_FIELDS },
      { path: 'to', select: SHORT_USER_FIELDS },
    ]);

    return res.status(201).json({ request: populated });
  } catch (error) {
    console.error('Send connection request error:', error.message);
    if (error.code === 11000) {
      return res.status(400).json({ message: 'A connection request already exists' });
    }
    return res.status(500).json({ message: 'Server error sending connection request' });
  }
};

// @desc    Get connection requests
// @route   GET /api/connections/requests
exports.getRequests = async (req, res) => {
  try {
    const typeCheck = parseEnum(req.query.type || 'all', ['all', 'sent', 'received'], {
      fieldName: 'type',
      allowEmpty: false,
    });
    if (!typeCheck.ok) {
      return res.status(400).json({ message: typeCheck.error });
    }

    let query = {};
    if (typeCheck.value === 'sent') {
      query = { from: req.user._id, status: 'pending' };
    } else if (typeCheck.value === 'received') {
      query = { to: req.user._id, status: 'pending' };
    } else {
      query = { $or: [{ from: req.user._id }, { to: req.user._id }] };
    }

    const requests = await ConnectionRequest.find(query)
      .populate('from', `${SHORT_USER_FIELDS} skills`)
      .populate('to', `${SHORT_USER_FIELDS} skills`)
      .sort({ createdAt: -1 });

    return res.json({ requests });
  } catch {
    return res.status(500).json({ message: 'Server error fetching requests' });
  }
};

// @desc    Respond to connection request (accept/reject)
// @route   PUT /api/connections/respond/:id
exports.respondRequest = async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid request ID' });
    }

    const statusCheck = parseEnum(req.body?.status, ['accepted', 'rejected'], {
      fieldName: 'status',
      allowEmpty: false,
    });
    if (!statusCheck.ok) {
      return res.status(400).json({ message: 'Invalid status. Must be accepted or rejected' });
    }

    const request = await ConnectionRequest.findById(req.params.id);
    if (!request) {
      return res.status(404).json({ message: 'Connection request not found' });
    }

    if (request.to.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized to respond to this request' });
    }

    if (request.status !== 'pending') {
      return res.status(400).json({ message: 'Connection request has already been processed' });
    }

    request.status = statusCheck.value;
    await request.save();

    if (statusCheck.value === 'accepted') {
      await User.findByIdAndUpdate(request.from, { $addToSet: { connections: request.to } });
      await User.findByIdAndUpdate(request.to, { $addToSet: { connections: request.from } });

      await Notification.create({
        user: request.from,
        type: 'connection',
        title: 'Connection Accepted',
        message: `${req.user.name} accepted your connection request`,
        fromUser: req.user._id,
        link: `/profile/${req.user._id}`,
      });
    }

    const populated = await request.populate([
      { path: 'from', select: SHORT_USER_FIELDS },
      { path: 'to', select: SHORT_USER_FIELDS },
    ]);

    return res.json({ request: populated });
  } catch {
    return res.status(500).json({ message: 'Server error responding to connection request' });
  }
};

// @desc    Cancel sent connection request
// @route   DELETE /api/connections/request/:id
exports.cancelRequest = async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid request ID' });
    }

    const request = await ConnectionRequest.findById(req.params.id);
    if (!request) {
      return res.status(404).json({ message: 'Connection request not found' });
    }

    if (request.from.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized to cancel this request' });
    }

    await ConnectionRequest.findByIdAndDelete(req.params.id);
    return res.json({ message: 'Connection request cancelled successfully' });
  } catch {
    return res.status(500).json({ message: 'Server error cancelling request' });
  }
};

// @desc    Get user's connections (no email exposure)
// @route   GET /api/connections
exports.getConnections = async (req, res) => {
  try {
    const user = await User.findById(req.user._id)
      .select('connections')
      .populate({
        path: 'connections',
        select: CONNECTION_USER_FIELDS,
      });

    return res.json({ connections: user?.connections || [] });
  } catch {
    return res.status(500).json({ message: 'Server error fetching connections' });
  }
};

// @desc    Remove an existing connection
// @route   DELETE /api/connections/:userId
exports.removeConnection = async (req, res) => {
  try {
    const targetUserId = req.params.userId;
    if (!isValidObjectId(targetUserId)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }

    await User.findByIdAndUpdate(req.user._id, { $pull: { connections: targetUserId } });
    await User.findByIdAndUpdate(targetUserId, { $pull: { connections: req.user._id } });

    await ConnectionRequest.deleteMany({
      $or: [
        { from: req.user._id, to: targetUserId },
        { from: targetUserId, to: req.user._id },
      ],
    });

    return res.json({ message: 'Connection removed successfully' });
  } catch {
    return res.status(500).json({ message: 'Server error removing connection' });
  }
};
