const User = require('../models/User');
const MentorshipRequest = require('../models/MentorshipRequest');
const ConnectionRequest = require('../models/ConnectionRequest');
const Opportunity = require('../models/Opportunity');
const Message = require('../models/Message');
const Notification = require('../models/Notification');
const RefreshToken = require('../models/RefreshToken');
const ActionToken = require('../models/ActionToken');
const AdminAuditLog = require('../models/AdminAuditLog');
const { disconnectUserSockets } = require('../socket');
const {
  isValidObjectId,
  escapeRegex,
  parseString,
  parseStringList,
  parseEnum,
  parsePagination,
  isSafeHttpUrl,
} = require('../utils/validation');
const {
  PUBLIC_USER_FIELDS,
  PUBLIC_USER_PROJECTION,
  SELF_USER_FIELDS,
  ADMIN_USER_FIELDS,
  SHORT_USER_FIELDS,
} = require('../utils/projections');

const ALLOWED_ROLES = ['student', 'alumni', 'admin'];

/**
 * Attaches caller-specific connectionStatus, isConnected, and mentorshipStatus
 * to a list of public user objects using batched queries (no N+1, no private data leaked).
 */
const attachRelationshipStatuses = async (userObjs, currentUser) => {
  if (!Array.isArray(userObjs) || userObjs.length === 0) return userObjs;

  const targetIds = userObjs.map((u) => u._id);
  const currentUserId = currentUser._id.toString();
  const currentUserConnections = new Set(
    (Array.isArray(currentUser.connections) ? currentUser.connections : []).map((c) => (c._id || c).toString())
  );

  const [connRequests, mentorRequests] = await Promise.all([
    ConnectionRequest.find({
      status: 'pending',
      $or: [
        { from: currentUser._id, to: { $in: targetIds } },
        { from: { $in: targetIds }, to: currentUser._id },
      ],
    }).select('from to status'),
    MentorshipRequest.find({
      $or: [
        { from: currentUser._id, to: { $in: targetIds } },
        { from: { $in: targetIds }, to: currentUser._id },
      ],
    }).select('from to status'),
  ]);

  const connStatusMap = new Map();
  for (const r of connRequests) {
    const fromId = r.from.toString();
    const toId = r.to.toString();
    if (fromId === currentUserId) {
      connStatusMap.set(toId, 'pending_sent');
    } else if (toId === currentUserId) {
      connStatusMap.set(fromId, 'pending_received');
    }
  }

  const mentorStatusMap = new Map();
  for (const r of mentorRequests) {
    const fromId = r.from.toString();
    const toId = r.to.toString();
    if (fromId === currentUserId) {
      mentorStatusMap.set(toId, r.status);
    } else if (toId === currentUserId) {
      mentorStatusMap.set(fromId, `received_${r.status}`);
    }
  }

  return userObjs.map((userObj) => {
    const uid = userObj._id.toString();
    const isConnected = currentUserConnections.has(uid);
    return {
      ...userObj,
      isConnected,
      connectionStatus: isConnected ? 'connected' : connStatusMap.get(uid) || 'none',
      mentorshipStatus: mentorStatusMap.get(uid) || null,
    };
  });
};

// @desc    Get all users with search/filters (excludes private fields like email/bookmarks/connections)
// @route   GET /api/users
exports.getUsers = async (req, res) => {
  try {
    const searchCheck = parseString(req.query.search, { fieldName: 'search', maxLength: 100 });
    if (!searchCheck.ok) return res.status(400).json({ message: searchCheck.error });

    const skillsCheck = parseStringList(req.query.skills, { fieldName: 'skills' });
    if (!skillsCheck.ok) return res.status(400).json({ message: skillsCheck.error });

    const industryCheck = parseString(req.query.industry, { fieldName: 'industry', maxLength: 100 });
    if (!industryCheck.ok) return res.status(400).json({ message: industryCheck.error });

    const roleCheck = parseEnum(req.query.role, ['student', 'alumni'], { fieldName: 'role' });
    if (!roleCheck.ok) return res.status(400).json({ message: roleCheck.error });

    const pagination = parsePagination(req.query, { defaultLimit: 12, maxLimit: 50 });
    if (!pagination.ok) return res.status(400).json({ message: pagination.error });

    const query = { _id: { $ne: req.user._id } };

    if (searchCheck.value) {
      const safeSearch = escapeRegex(searchCheck.value);
      query.$or = [
        { name: { $regex: safeSearch, $options: 'i' } },
        { headline: { $regex: safeSearch, $options: 'i' } },
        { company: { $regex: safeSearch, $options: 'i' } },
        { course: { $regex: safeSearch, $options: 'i' } },
        { location: { $regex: safeSearch, $options: 'i' } },
      ];
    }
    if (skillsCheck.value.length > 0) {
      query.skills = { $in: skillsCheck.value };
    }
    if (industryCheck.value) {
      query.industry = { $regex: escapeRegex(industryCheck.value), $options: 'i' };
    }
    if (roleCheck.value) {
      query.role = roleCheck.value;
    }

    const total = await User.countDocuments(query);
    const users = await User.find(query)
      .select(PUBLIC_USER_FIELDS)
      .skip(pagination.skip)
      .limit(pagination.limit)
      .sort({ createdAt: -1 });

    const currentUser = req.user;
    const currentUserSkills = Array.isArray(currentUser.skills) ? currentUser.skills : [];

    const usersWithMatch = users.map((user) => {
      const userObj = user.toJSON();
      const userSkills = Array.isArray(user.skills) ? user.skills : [];
      if (currentUserSkills.length > 0 && userSkills.length > 0) {
        const sharedSkills = currentUserSkills.filter((s) => userSkills.includes(s));
        userObj.matchPercentage = Math.round(
          (sharedSkills.length / Math.max(currentUserSkills.length, userSkills.length)) * 100
        );
      } else {
        userObj.matchPercentage = 0;
      }
      return userObj;
    });

    const usersWithStatus = await attachRelationshipStatuses(usersWithMatch, currentUser);

    return res.json({
      users: usersWithStatus,
      total,
      page: pagination.page,
      pages: Math.ceil(total / pagination.limit) || 1,
    });
  } catch (error) {
    console.error('Get users error:', error.message);
    return res.status(500).json({ message: 'Server error fetching users' });
  }
};

// @desc    Get user by ID (self gets email/bookmarks/connections; others get public projection only)
// @route   GET /api/users/:id
exports.getUserById = async (req, res) => {
  try {
    const targetId = req.params.id;
    if (!isValidObjectId(targetId)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }

    const isSelf = req.user._id.toString() === targetId;

    let userQuery = User.findById(targetId).select(isSelf ? SELF_USER_FIELDS : `${PUBLIC_USER_FIELDS} connections`);
    if (isSelf) {
      userQuery = userQuery.populate('connections', SHORT_USER_FIELDS);
    }

    const user = await userQuery;
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Increment profile views if not viewing self
    if (!isSelf) {
      await User.findByIdAndUpdate(targetId, { $inc: { profileViews: 1 } });
    }

    const userObj = user.toJSON();

    // Never expose another user's connections ID list; return numeric count only
    if (!isSelf) {
      userObj.connectionsCount = Array.isArray(user.connections) ? user.connections.length : 0;
      delete userObj.connections;
      delete userObj.email;
      delete userObj.bookmarks;
    } else {
      userObj.connectionsCount = Array.isArray(user.connections) ? user.connections.length : 0;
    }

    // Check mentorship status
    const mentorshipSent = await MentorshipRequest.findOne({ from: req.user._id, to: targetId }).select('status');
    const mentorshipReceived = await MentorshipRequest.findOne({ from: targetId, to: req.user._id }).select('status');

    // Check connection status
    const connectionSent = await ConnectionRequest.findOne({
      from: req.user._id,
      to: targetId,
      status: 'pending',
    }).select('_id');
    const connectionReceived = await ConnectionRequest.findOne({
      from: targetId,
      to: req.user._id,
      status: 'pending',
    }).select('_id');

    userObj.mentorshipStatus = mentorshipSent
      ? mentorshipSent.status
      : mentorshipReceived
        ? `received_${mentorshipReceived.status}`
        : null;

    const userConnections = req.user.connections || [];
    userObj.isConnected = userConnections.some((c) => (c._id || c).toString() === user._id.toString());
    userObj.connectionStatus = userObj.isConnected
      ? 'connected'
      : connectionSent
        ? 'pending_sent'
        : connectionReceived
          ? 'pending_received'
          : 'none';

    return res.json({ user: userObj });
  } catch {
    return res.status(500).json({ message: 'Server error fetching user profile' });
  }
};

// @desc    Update profile
// @route   PUT /api/users/profile
exports.updateProfile = async (req, res) => {
  try {
    const body = req.body || {};
    const updates = {};

    const stringLimits = {
      name: { maxLength: 100, allowEmpty: false },
      headline: { maxLength: 200, allowEmpty: true },
      bio: { maxLength: 2000, allowEmpty: true },
      industry: { maxLength: 100, allowEmpty: true },
      course: { maxLength: 150, allowEmpty: true },
      location: { maxLength: 150, allowEmpty: true },
      company: { maxLength: 150, allowEmpty: true },
    };

    for (const [field, opts] of Object.entries(stringLimits)) {
      if (body[field] !== undefined) {
        const check = parseString(body[field], { fieldName: field, ...opts });
        if (!check.ok) return res.status(400).json({ message: check.error });
        updates[field] = check.value;
      }
    }

    if (body.avatar !== undefined) {
      if (typeof body.avatar !== 'string' || !isSafeHttpUrl(body.avatar.trim())) {
        return res.status(400).json({ message: 'Avatar must be a valid HTTPS URL (no data: or javascript: URLs)' });
      }
      updates.avatar = body.avatar.trim();
    }

    if (body.experience !== undefined) {
      const exp = Number(body.experience);
      if (!Number.isFinite(exp) || exp < 0 || exp > 80) {
        return res.status(400).json({ message: 'Experience must be a number between 0 and 80' });
      }
      updates.experience = exp;
    }

    if (body.graduationYear !== undefined) {
      if (body.graduationYear === '' || body.graduationYear === null) {
        updates.graduationYear = null;
      } else {
        const year = Number(body.graduationYear);
        if (!Number.isInteger(year) || year < 1950 || year > 2100) {
          return res.status(400).json({ message: 'Graduation year must be between 1950 and 2100' });
        }
        updates.graduationYear = year;
      }
    }

    if (body.skills !== undefined) {
      if (typeof body.skills === 'string') {
        const check = parseStringList(body.skills, { fieldName: 'skills', maxItems: 30 });
        if (!check.ok) return res.status(400).json({ message: check.error });
        updates.skills = check.value;
      } else if (Array.isArray(body.skills)) {
        if (body.skills.length > 30) {
          return res.status(400).json({ message: 'Skills cannot contain more than 30 items' });
        }
        updates.skills = body.skills
          .filter((s) => typeof s === 'string')
          .map((s) => s.trim())
          .filter((s) => s.length > 0 && s.length <= 50);
      } else {
        return res.status(400).json({ message: 'Skills must be an array of strings or comma-separated string' });
      }
    }

    const user = await User.findByIdAndUpdate(req.user._id, updates, {
      returnDocument: 'after',
      runValidators: true,
    }).select(SELF_USER_FIELDS);

    return res.json({ user: user.toJSON() });
  } catch {
    return res.status(500).json({ message: 'Server error updating profile' });
  }
};

// @desc    Get mentor recommendations (skill-based matching, public fields only)
// @route   GET /api/users/recommendations
exports.getRecommendations = async (req, res) => {
  try {
    const currentUser = req.user;
    if (!currentUser.skills || currentUser.skills.length === 0) {
      const alumni = await User.find({ role: 'alumni', _id: { $ne: currentUser._id } })
        .select(PUBLIC_USER_FIELDS)
        .limit(6);
      const recs = await attachRelationshipStatuses(
        alumni.map((u) => u.toJSON()),
        currentUser
      );
      return res.json({ recommendations: recs });
    }

    const alumni = await User.find({
      role: 'alumni',
      _id: { $ne: currentUser._id },
      skills: { $in: currentUser.skills },
    })
      .select(PUBLIC_USER_FIELDS)
      .limit(20);

    const ranked = alumni
      .map((user) => {
        const shared = currentUser.skills.filter((s) => user.skills.includes(s));
        return {
          ...user.toJSON(),
          matchPercentage: Math.round((shared.length / Math.max(currentUser.skills.length, user.skills.length)) * 100),
        };
      })
      .sort((a, b) => b.matchPercentage - a.matchPercentage)
      .slice(0, 6);

    const recsWithStatus = await attachRelationshipStatuses(ranked, currentUser);

    return res.json({ recommendations: recsWithStatus });
  } catch {
    return res.status(500).json({ message: 'Server error getting recommendations' });
  }
};

// @desc    Get leaderboard (public fields only, no email/bookmarks/connections array)
// @route   GET /api/users/leaderboard
exports.getLeaderboard = async (req, res) => {
  try {
    const topUsers = await User.aggregate([
      { $match: { role: 'alumni' } },
      {
        $addFields: {
          score: {
            $add: [{ $size: { $ifNull: ['$connections', []] } }, { $multiply: ['$profileViews', 0.1] }],
          },
        },
      },
      { $sort: { score: -1 } },
      { $limit: 10 },
      { $project: { ...PUBLIC_USER_PROJECTION, score: 1 } },
    ]);
    return res.json({ leaderboard: topUsers });
  } catch {
    return res.status(500).json({ message: 'Server error getting leaderboard' });
  }
};

// @desc    Get dashboard stats
// @route   GET /api/users/stats
exports.getStats = async (req, res) => {
  try {
    const userId = req.user._id;
    const totalConnections = req.user.connections ? req.user.connections.length : 0;
    const mentorshipsActive = await MentorshipRequest.countDocuments({
      $or: [{ from: userId }, { to: userId }],
      status: 'accepted',
    });
    const mentorshipsPending = await MentorshipRequest.countDocuments({
      $or: [{ from: userId }, { to: userId }],
      status: 'pending',
    });
    const totalAlumni = await User.countDocuments({ role: 'alumni' });
    const totalStudents = await User.countDocuments({ role: 'student' });
    const totalOpportunities = await Opportunity.countDocuments({ isActive: true });

    return res.json({
      stats: {
        connections: totalConnections,
        activeMentorships: mentorshipsActive,
        pendingRequests: mentorshipsPending,
        profileViews: req.user.profileViews || 0,
        totalAlumni,
        totalStudents,
        totalOpportunities,
        profileStrength:
          req.user.profileStrength ||
          (typeof req.user.getProfileStrength === 'function' ? req.user.getProfileStrength() : 50),
      },
    });
  } catch {
    return res.status(500).json({ message: 'Server error getting stats' });
  }
};

// @desc    Get trending skills
// @route   GET /api/users/trending-skills
exports.getTrendingSkills = async (req, res) => {
  try {
    const result = await User.aggregate([
      { $unwind: '$skills' },
      { $group: { _id: '$skills', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 15 },
    ]);
    return res.json({ skills: result.map((r) => ({ name: r._id, count: r.count })) });
  } catch {
    return res.status(500).json({ message: 'Server error getting trending skills' });
  }
};

// ================= ADMIN ENDPOINTS =================

// @desc    Admin: Get all users with stats
// @route   GET /api/users/admin/users
exports.adminGetUsers = async (req, res) => {
  try {
    const searchCheck = parseString(req.query.search, { fieldName: 'search', maxLength: 100 });
    if (!searchCheck.ok) return res.status(400).json({ message: searchCheck.error });

    const roleCheck = parseEnum(req.query.role, ALLOWED_ROLES, { fieldName: 'role' });
    if (!roleCheck.ok) return res.status(400).json({ message: roleCheck.error });

    const pagination = parsePagination(req.query, { defaultLimit: 50, maxLimit: 100 });
    if (!pagination.ok) return res.status(400).json({ message: pagination.error });

    const query = {};
    if (searchCheck.value) {
      const safeSearch = escapeRegex(searchCheck.value);
      query.$or = [
        { name: { $regex: safeSearch, $options: 'i' } },
        { email: { $regex: safeSearch, $options: 'i' } },
        { company: { $regex: safeSearch, $options: 'i' } },
      ];
    }
    if (roleCheck.value) query.role = roleCheck.value;

    const total = await User.countDocuments(query);
    const users = await User.find(query)
      .select(ADMIN_USER_FIELDS)
      .skip(pagination.skip)
      .limit(pagination.limit)
      .sort({ createdAt: -1 });

    const [totalAll, totalAlumni, totalStudents, totalAdmins] = await Promise.all([
      User.countDocuments({}),
      User.countDocuments({ role: 'alumni' }),
      User.countDocuments({ role: 'student' }),
      User.countDocuments({ role: 'admin' }),
    ]);

    return res.json({
      users,
      total,
      stats: {
        total: totalAll,
        alumni: totalAlumni,
        students: totalStudents,
        admins: totalAdmins,
      },
      page: pagination.page,
      pages: Math.ceil(total / pagination.limit) || 1,
    });
  } catch {
    return res.status(500).json({ message: 'Server error in admin users list' });
  }
};

// @desc    Admin: Delete a user
// @route   DELETE /api/users/admin/:id
exports.adminDeleteUser = async (req, res) => {
  try {
    const userId = req.params.id;
    if (!isValidObjectId(userId)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }

    if (userId === req.user._id.toString()) {
      return res.status(400).json({ message: 'Administrators cannot delete their own account from admin panel' });
    }

    const targetUser = await User.findById(userId).select('_id');
    if (!targetUser) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Clean up related data
    await User.findByIdAndDelete(userId);
    await MentorshipRequest.deleteMany({ $or: [{ from: userId }, { to: userId }] });
    await ConnectionRequest.deleteMany({ $or: [{ from: userId }, { to: userId }] });
    await Message.deleteMany({ $or: [{ sender: userId }, { receiver: userId }] });
    await Notification.deleteMany({ $or: [{ user: userId }, { fromUser: userId }] });
    await RefreshToken.deleteMany({ user: userId });
    await ActionToken.deleteMany({ user: userId });
    await User.updateMany({ connections: userId }, { $pull: { connections: userId } });
    await Opportunity.updateMany({}, { $pull: { applicants: userId, savedBy: userId } });

    disconnectUserSockets(userId, 'account_deleted');

    // Best-effort immutable admin audit log (adapted from WebShield AdminService.audit)
    try {
      await AdminAuditLog.create({
        admin: req.user._id,
        action: 'USER_DELETED',
        targetUserId: userId,
        targetResourceId: userId,
        requestId: req.requestId || '',
        summary: 'Administrator deleted user account and associated data',
      });
    } catch {
      // Never block deletion response if audit log write fails
    }

    return res.json({ message: 'User and all associated data deleted successfully', id: userId });
  } catch {
    return res.status(500).json({ message: 'Server error deleting user' });
  }
};

// @desc    Admin: Update user role
// @route   PUT /api/users/admin/:id/role
exports.adminUpdateUserRole = async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }

    const roleCheck = parseEnum(req.body?.role, ALLOWED_ROLES, { fieldName: 'role', allowEmpty: false });
    if (!roleCheck.ok) {
      return res.status(400).json({ message: 'Invalid role' });
    }

    const existingUser = await User.findById(req.params.id).select('_id role');
    if (!existingUser) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Prevent demoting the last remaining admin
    if (existingUser.role === 'admin' && roleCheck.value !== 'admin') {
      const adminCount = await User.countDocuments({ role: 'admin' });
      if (adminCount <= 1) {
        return res.status(400).json({ message: 'Cannot demote the last remaining administrator' });
      }
    }

    const updatedUser = await User.findByIdAndUpdate(
      req.params.id,
      { role: roleCheck.value },
      { returnDocument: 'after' }
    ).select(ADMIN_USER_FIELDS);

    try {
      await AdminAuditLog.create({
        admin: req.user._id,
        action: 'USER_ROLE_CHANGED',
        targetUserId: req.params.id,
        targetResourceId: req.params.id,
        requestId: req.requestId || '',
        summary: `Role changed from ${existingUser.role} to ${roleCheck.value}`,
      });
    } catch {
      // Never block role update response if audit log write fails
    }

    return res.json({ message: `Role updated to ${roleCheck.value}`, user: updatedUser });
  } catch {
    return res.status(500).json({ message: 'Server error updating user role' });
  }
};
