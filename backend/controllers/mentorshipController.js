const MentorshipRequest = require('../models/MentorshipRequest');
const Notification = require('../models/Notification');
const User = require('../models/User');
const { isValidObjectId, parseEnum, parseString } = require('../utils/validation');
const { BASIC_USER_FIELDS } = require('../utils/projections');

// @desc    Send mentorship request
// @route   POST /api/mentorship
exports.sendRequest = async (req, res) => {
  try {
    const { to, message } = req.body || {};

    if (!to || !isValidObjectId(String(to))) {
      return res.status(400).json({ message: 'A valid target user ID is required' });
    }

    const toId = String(to);
    if (toId === req.user._id.toString()) {
      return res.status(400).json({ message: 'Cannot send request to yourself' });
    }

    const messageCheck = parseString(message || '', { fieldName: 'Message', maxLength: 1000 });
    if (!messageCheck.ok) {
      return res.status(400).json({ message: messageCheck.error });
    }

    const targetUser = await User.findById(toId).select('_id');
    if (!targetUser) {
      return res.status(404).json({ message: 'User not found' });
    }

    const existing = await MentorshipRequest.findOne({
      $or: [
        { from: req.user._id, to: toId },
        { from: toId, to: req.user._id },
      ],
    });

    if (existing) {
      return res.status(400).json({ message: 'Mentorship request already exists' });
    }

    const request = await MentorshipRequest.create({
      from: req.user._id,
      to: toId,
      message: messageCheck.value,
    });

    // Create notification
    await Notification.create({
      user: toId,
      type: 'mentorship',
      title: 'New Mentorship Request',
      message: `${req.user.name} sent you a mentorship request`,
      fromUser: req.user._id,
      link: '/mentorship',
    });

    const populated = await request.populate([
      { path: 'from', select: `${BASIC_USER_FIELDS} headline` },
      { path: 'to', select: `${BASIC_USER_FIELDS} headline` },
    ]);

    return res.status(201).json({ request: populated });
  } catch (error) {
    console.error('Send mentorship error:', error.message);
    if (error.code === 11000) {
      return res.status(400).json({ message: 'Mentorship request already exists' });
    }
    return res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get mentorship requests
// @route   GET /api/mentorship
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
      query = { from: req.user._id };
    } else if (typeCheck.value === 'received') {
      query = { to: req.user._id };
    } else {
      query = { $or: [{ from: req.user._id }, { to: req.user._id }] };
    }

    const requests = await MentorshipRequest.find(query)
      .populate('from', `${BASIC_USER_FIELDS} headline skills`)
      .populate('to', `${BASIC_USER_FIELDS} headline skills`)
      .sort({ createdAt: -1 });

    return res.json({ requests });
  } catch {
    return res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Update mentorship request
// @route   PUT /api/mentorship/:id
exports.updateRequest = async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid request ID' });
    }

    const statusCheck = parseEnum(req.body?.status, ['accepted', 'rejected'], {
      fieldName: 'status',
      allowEmpty: false,
    });
    if (!statusCheck.ok) {
      return res.status(400).json({ message: 'Invalid status' });
    }

    const request = await MentorshipRequest.findById(req.params.id);
    if (!request) {
      return res.status(404).json({ message: 'Request not found' });
    }

    if (request.to.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized to update this request' });
    }

    if (request.status !== 'pending') {
      return res.status(400).json({ message: 'Mentorship request has already been processed' });
    }

    request.status = statusCheck.value;
    await request.save();

    // If accepted, add each other as connections
    if (statusCheck.value === 'accepted') {
      await User.findByIdAndUpdate(request.from, { $addToSet: { connections: request.to } });
      await User.findByIdAndUpdate(request.to, { $addToSet: { connections: request.from } });
    }

    // Notify sender
    await Notification.create({
      user: request.from,
      type: 'mentorship',
      title: `Mentorship Request ${statusCheck.value.charAt(0).toUpperCase() + statusCheck.value.slice(1)}`,
      message: `${req.user.name} has ${statusCheck.value} your mentorship request`,
      fromUser: req.user._id,
      link: '/mentorship',
    });

    const populated = await request.populate([
      { path: 'from', select: `${BASIC_USER_FIELDS} headline` },
      { path: 'to', select: `${BASIC_USER_FIELDS} headline` },
    ]);

    return res.json({ request: populated });
  } catch {
    return res.status(500).json({ message: 'Server error' });
  }
};
