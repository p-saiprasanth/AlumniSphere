/**
 * Explicit positive MongoDB field projections based on caller permission level.
 * Prevents accidental exposure of password hashes, emails, bookmarks, or private connection lists.
 */

// Public profile visible to other authenticated members (no email, password, bookmarks, or connection IDs)
const PUBLIC_USER_FIELDS = 'name avatar headline bio skills industry course experience location company graduationYear role profileViews createdAt updatedAt';

// Public profile projection object for aggregation $project stages
const PUBLIC_USER_PROJECTION = {
  _id: 1,
  name: 1,
  avatar: 1,
  headline: 1,
  bio: 1,
  skills: 1,
  industry: 1,
  course: 1,
  experience: 1,
  location: 1,
  company: 1,
  graduationYear: 1,
  role: 1,
  profileViews: 1,
  createdAt: 1,
  updatedAt: 1,
};

// Full profile visible only to the authenticated owner (excludes password)
const SELF_USER_FIELDS = 'name email role avatar headline bio skills industry course experience location company graduationYear connections bookmarks profileViews createdAt updatedAt';

// User listing visible to admins (excludes password and private bookmarks/connections lists)
const ADMIN_USER_FIELDS = 'name email role avatar headline company course location graduationYear createdAt updatedAt';

// Established connection listing (no email leakage by default)
const CONNECTION_USER_FIELDS = 'name avatar headline role company skills location course graduationYear';

// Lightweight populated user reference
const SHORT_USER_FIELDS = 'name avatar headline role company';

// Minimal sender/receiver info for messages and notifications
const BASIC_USER_FIELDS = 'name avatar role';

module.exports = {
  PUBLIC_USER_FIELDS,
  PUBLIC_USER_PROJECTION,
  SELF_USER_FIELDS,
  ADMIN_USER_FIELDS,
  CONNECTION_USER_FIELDS,
  SHORT_USER_FIELDS,
  BASIC_USER_FIELDS,
};
