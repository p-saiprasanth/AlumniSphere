const Notification = require('../models/Notification');
const { isValidObjectId } = require('../utils/validation');
const { BASIC_USER_FIELDS } = require('../utils/projections');

exports.getNotifications = async (req, res) => {
  try {
    const notifications = await Notification.find({ user: req.user._id })
      .populate('fromUser', BASIC_USER_FIELDS)
      .sort({ createdAt: -1 })
      .limit(20);
    const unreadCount = await Notification.countDocuments({ user: req.user._id, read: false });
    return res.json({ notifications, unreadCount });
  } catch {
    return res.status(500).json({ message: 'Server error fetching notifications' });
  }
};

exports.markAsRead = async (req, res) => {
  try {
    const notificationId = req.params.id;
    if (!isValidObjectId(notificationId)) {
      return res.status(400).json({ message: 'Invalid notification ID' });
    }

    // SECURITY: Scope update to BOTH notification ID and authenticated owner
    const notification = await Notification.findOneAndUpdate(
      { _id: notificationId, user: req.user._id },
      { $set: { read: true } },
      { returnDocument: 'after' }
    );

    if (!notification) {
      return res.status(404).json({ message: 'Notification not found' });
    }

    return res.json({ success: true, notification });
  } catch {
    return res.status(500).json({ message: 'Server error updating notification' });
  }
};

exports.markAllRead = async (req, res) => {
  try {
    await Notification.updateMany({ user: req.user._id, read: false }, { $set: { read: true } });
    return res.json({ success: true });
  } catch {
    return res.status(500).json({ message: 'Server error updating notifications' });
  }
};
