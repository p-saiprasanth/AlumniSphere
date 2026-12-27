import { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  MapPin,
  Briefcase,
  Calendar,
  Edit3,
  Save,
  GraduationCap,
  Key,
  UserPlus,
  Check,
  Handshake,
  MessageSquare,
  Building,
} from 'lucide-react';
import { useAuth } from '../context/contexts';
import { getUserById, updateProfile } from '../services/userService';
import { getMentorshipRequests, sendMentorshipRequest } from '../services/mentorshipService';
import { sendConnectionRequest } from '../services/connectionService';
import PageHeader from '../components/ui/PageHeader';
import Avatar from '../components/ui/Avatar';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import ProgressBar from '../components/ui/ProgressBar';
import Input from '../components/ui/Input';
import Card from '../components/ui/Card';
import Modal from '../components/ui/Modal';
import EmptyState from '../components/ui/EmptyState';
import ErrorState from '../components/ui/ErrorState';
import { SkeletonCard } from '../components/ui/Skeleton';
import toast from 'react-hot-toast';

const SKILLS_OPTIONS = [
  'React', 'Node.js', 'Python', 'JavaScript', 'TypeScript', 'Java', 'Machine Learning', 'UI/UX', 'Figma',
  'Data Analytics', 'SQL', 'MongoDB', 'AWS', 'Product Management', 'Agile', 'System Design', 'TensorFlow',
  'AutoCAD', 'SolidWorks', 'VLSI Design', 'Embedded Systems', 'IoT', 'C++', 'System Architecture',
];

export default function ProfilePage() {
  const { id } = useParams();
  const { user: currentUser, updateUser, changePassword } = useAuth();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [mentorships, setMentorships] = useState([]);

  // Modals state
  const [showEditModal, setShowEditModal] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [passwordLoading, setPasswordLoading] = useState(false);

  // Connection / Mentorship actions
  const [connectLoading, setConnectLoading] = useState(false);
  const [mentorLoading, setMentorLoading] = useState(false);

  const currentId = (currentUser?.id || currentUser?._id)?.toString();
  const isOwnProfile = !id || id === currentId;

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (isOwnProfile) {
        const targetId = currentId;
        if (targetId) {
          const { data: userData } = await getUserById(targetId);
          setProfile(userData.user);
        } else {
          setProfile(null);
        }
        try {
          const { data } = await getMentorshipRequests('all');
          setMentorships((data.requests || []).filter((r) => r.status === 'accepted'));
        } catch {
          setMentorships([]);
        }
      } else {
        const { data } = await getUserById(id);
        setProfile(data.user);
      }
    } catch (err) {
      setProfile(null);
      setError(err.response?.data?.message || 'Unable to load this profile. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [id, currentId, isOwnProfile]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (isOwnProfile) {
          if (currentId) {
            const { data: userData } = await getUserById(currentId);
            if (!cancelled) setProfile(userData.user);
          } else if (!cancelled) {
            setProfile(null);
          }
          try {
            const { data } = await getMentorshipRequests('all');
            if (!cancelled) {
              setMentorships((data.requests || []).filter((r) => r.status === 'accepted'));
            }
          } catch {
            if (!cancelled) setMentorships([]);
          }
        } else {
          const { data } = await getUserById(id);
          if (!cancelled) setProfile(data.user);
        }
      } catch (err) {
        if (!cancelled) {
          setProfile(null);
          setError(err.response?.data?.message || 'Unable to load this profile. Please try again.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, currentId, isOwnProfile]);

  const handleOpenEdit = () => {
    setEditForm({
      name: profile?.name || '',
      headline: profile?.headline || '',
      bio: profile?.bio || '',
      skills: Array.isArray(profile?.skills) ? [...profile.skills] : [],
      industry: profile?.industry || '',
      course: profile?.course || '',
      experience: profile?.experience || 0,
      location: profile?.location || '',
      company: profile?.company || '',
      graduationYear: profile?.graduationYear || '',
      avatar: profile?.avatar || '',
    });
    setShowEditModal(true);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!editForm.name?.trim()) {
      toast.error('Full name is required');
      return;
    }

    setSaving(true);
    try {
      const { data } = await updateProfile({
        name: editForm.name.trim(),
        headline: editForm.headline.trim(),
        bio: editForm.bio.trim(),
        skills: editForm.skills,
        industry: editForm.industry.trim(),
        course: editForm.course.trim(),
        experience: Number(editForm.experience) || 0,
        location: editForm.location.trim(),
        company: editForm.company.trim(),
        graduationYear: editForm.graduationYear ? Number(editForm.graduationYear) : null,
        avatar: editForm.avatar.trim(),
      });

      setProfile((prev) => ({
        ...prev,
        ...data.user,
        connectionsCount: data.user.connectionsCount ?? prev?.connectionsCount ?? data.user.connections?.length ?? 0,
      }));
      updateUser(data.user);
      setShowEditModal(false);
      toast.success('Profile updated successfully');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (!passwordForm.currentPassword || !passwordForm.newPassword) {
      toast.error('Please fill all password fields');
      return;
    }
    if (passwordForm.newPassword.length < 6) {
      toast.error('New password must be at least 6 characters');
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }

    setPasswordLoading(true);
    try {
      await changePassword(passwordForm.currentPassword, passwordForm.newPassword);
      setShowPasswordModal(false);
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update password');
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleConnectOther = async () => {
    setConnectLoading(true);
    try {
      await sendConnectionRequest({ to: profile._id, message: 'I would like to connect with you.' });
      setProfile((prev) => ({ ...prev, connectionStatus: 'pending_sent' }));
      toast.success('Connection request sent');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to send connection request');
    } finally {
      setConnectLoading(false);
    }
  };

  const handleMentorOther = async () => {
    setMentorLoading(true);
    try {
      await sendMentorshipRequest({ to: profile._id, message: 'I would appreciate your mentorship.' });
      setProfile((prev) => ({ ...prev, mentorshipStatus: 'pending' }));
      toast.success('Mentorship request sent');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to send mentorship request');
    } finally {
      setMentorLoading(false);
    }
  };

  const toggleSkill = (skill) => {
    setEditForm((prev) => ({
      ...prev,
      skills: prev.skills?.includes(skill)
        ? prev.skills.filter((s) => s !== skill)
        : [...(prev.skills || []), skill],
    }));
  };

  if (loading) {
    return (
      <div className="space-y-4">
        {[...Array(3)].map((_, i) => (
          <SkeletonCard key={i} />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4">
        <PageHeader title="Profile" />
        <ErrorState title="Unable to load profile" message={error} onRetry={loadProfile} />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="space-y-4">
        <PageHeader title="Profile" />
        <EmptyState
          title="Profile not found"
          description="The requested profile could not be found."
          action={
            <Link to="/discover">
              <Button variant="secondary" size="sm">Browse directory</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const connectionCount = profile.connectionsCount ?? profile.connections?.length ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title={isOwnProfile ? 'Profile & settings' : profile.name}
        subtitle={
          isOwnProfile
            ? 'Manage your public profile, academic details, and account password.'
            : 'Public member profile.'
        }
      />

      {/* Profile Header Card (flat Stitch surface) */}
      <Card>
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
            <Avatar src={profile.avatar} name={profile.name} size="xl" />
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-xl sm:text-2xl font-display font-semibold text-charcoal tracking-tight">
                  {profile.name}
                </h2>
                <Badge color="sage" size="sm" className="capitalize">
                  {profile.role}
                </Badge>
              </div>
              <p className="text-sm text-on-surface-variant mt-1">
                {profile.headline || 'No headline added yet'}
              </p>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-3 text-xs text-on-surface-variant">
                {profile.course && (
                  <span className="flex items-center gap-1.5 text-sage-dark font-medium">
                    <GraduationCap size={14} aria-hidden="true" /> {profile.course}
                  </span>
                )}
                {profile.company && (
                  <span className="flex items-center gap-1.5">
                    <Building size={13} aria-hidden="true" /> {profile.company}
                  </span>
                )}
                {profile.location && (
                  <span className="flex items-center gap-1.5">
                    <MapPin size={13} aria-hidden="true" /> {profile.location}
                  </span>
                )}
                {profile.graduationYear && (
                  <span className="flex items-center gap-1.5">
                    <Calendar size={13} aria-hidden="true" /> Class of {profile.graduationYear}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isOwnProfile ? (
              <>
                <Button size="md" variant="primary" onClick={handleOpenEdit}>
                  <Edit3 size={15} aria-hidden="true" /> Edit profile
                </Button>
                <Button size="md" variant="secondary" onClick={() => setShowPasswordModal(true)}>
                  <Key size={15} aria-hidden="true" /> Password
                </Button>
              </>
            ) : (
              <>
                <Link to={`/messages?userId=${encodeURIComponent(profile._id)}`} state={{ recipient: profile }}>
                  <Button size="md" variant="primary">
                    <MessageSquare size={15} aria-hidden="true" /> Message
                  </Button>
                </Link>

                {profile.isConnected ? (
                  <Badge color="green" size="md">
                    <Check size={13} className="mr-1" aria-hidden="true" /> Connected
                  </Badge>
                ) : profile.connectionStatus === 'pending_sent' ? (
                  <Badge color="neutral" size="md">Request sent</Badge>
                ) : (
                  <Button size="md" variant="secondary" onClick={handleConnectOther} loading={connectLoading}>
                    <UserPlus size={15} aria-hidden="true" /> Connect
                  </Button>
                )}

                {profile.role === 'alumni' &&
                  (profile.mentorshipStatus === 'accepted' || profile.mentorshipStatus === 'received_accepted' ? (
                    <Badge color="sage" size="md">
                      <Check size={13} className="mr-1" aria-hidden="true" /> Mentoring
                    </Badge>
                  ) : profile.mentorshipStatus === 'pending' || profile.mentorshipStatus === 'received_pending' ? (
                    <Badge color="neutral" size="md">Mentorship pending</Badge>
                  ) : (
                    <Button size="md" variant="outline" onClick={handleMentorOther} loading={mentorLoading}>
                      <Handshake size={15} aria-hidden="true" /> Request mentorship
                    </Button>
                  ))}
              </>
            )}
          </div>
        </div>

        {/* Summary Metrics Row */}
        <div className="mt-6 pt-5 border-t border-outline-variant/60 flex flex-wrap items-center gap-6 text-xs text-on-surface-variant">
          <span>
            <strong className="text-charcoal font-semibold text-sm mr-1">{connectionCount}</strong>
            connections
          </span>
          <span>
            <strong className="text-charcoal font-semibold text-sm mr-1">{profile.experience || 0}</strong>
            years experience
          </span>
          <span>
            <strong className="text-charcoal font-semibold text-sm mr-1">{profile.profileViews || 0}</strong>
            profile views
          </span>
        </div>
      </Card>

      {/* Main Content Grid */}
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <h2 className="text-base font-display font-semibold text-charcoal mb-2.5">About</h2>
            <p className="text-sm text-on-surface-variant leading-relaxed whitespace-pre-line">
              {profile.bio || 'No bio added yet.'}
            </p>
          </Card>

          <Card>
            <h2 className="text-base font-display font-semibold text-charcoal mb-3">Skills</h2>
            {Array.isArray(profile.skills) && profile.skills.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {profile.skills.map((s) => (
                  <Badge key={s} color="neutral" size="sm">
                    {s}
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="text-sm text-on-surface-variant">No skills listed yet.</p>
            )}
          </Card>

          <Card>
            <h2 className="text-base font-display font-semibold text-charcoal mb-4 flex items-center gap-2">
              <Briefcase size={16} className="text-sage-dark" aria-hidden="true" />
              Background details
            </h2>
            <div className="grid sm:grid-cols-2 gap-4 text-sm">
              <div className="p-3.5 rounded-lg bg-surface-low border border-outline-variant">
                <p className="text-xs text-on-surface-variant mb-1">Organization or university</p>
                <p className="font-medium text-charcoal">{profile.company || 'Not specified'}</p>
              </div>
              <div className="p-3.5 rounded-lg bg-surface-low border border-outline-variant">
                <p className="text-xs text-on-surface-variant mb-1">Industry</p>
                <p className="font-medium text-charcoal">{profile.industry || 'Not specified'}</p>
              </div>
              <div className="p-3.5 rounded-lg bg-surface-low border border-outline-variant">
                <p className="text-xs text-on-surface-variant mb-1">Degree or major</p>
                <p className="font-medium text-charcoal">{profile.course || 'Not specified'}</p>
              </div>
              <div className="p-3.5 rounded-lg bg-surface-low border border-outline-variant">
                <p className="text-xs text-on-surface-variant mb-1">Location</p>
                <p className="font-medium text-charcoal">{profile.location || 'Not specified'}</p>
              </div>
            </div>
          </Card>

          {isOwnProfile && mentorships.length > 0 && (
            <Card>
              <h2 className="text-base font-display font-semibold text-charcoal mb-3">
                Active mentorships
              </h2>
              <div className="space-y-2.5">
                {mentorships.map((m) => {
                  const other = (m.from?._id || m.from) === currentId ? m.to : m.from;
                  return (
                    <div
                      key={m._id}
                      className="flex items-center gap-3 p-3 rounded-lg bg-surface-low border border-outline-variant"
                    >
                      <Avatar src={other?.avatar} name={other?.name} size="md" />
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-sm text-charcoal truncate">{other?.name}</p>
                        <p className="text-xs text-on-surface-variant truncate">{other?.headline}</p>
                      </div>
                      <Badge color="green" size="sm">Active</Badge>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}
        </div>

        {/* Right Column */}
        <div className="space-y-6">
          <Card>
            <h3 className="text-sm font-display font-semibold text-charcoal mb-3">
              Profile completeness
            </h3>
            <ProgressBar value={profile.profileStrength || 0} />
            <p className="text-xs text-on-surface-variant mt-2.5 leading-relaxed">
              Add your bio, headline, organization, and skills to improve discoverability.
            </p>
          </Card>

          <Card>
            <h3 className="text-sm font-display font-semibold text-charcoal mb-3">
              Account overview
            </h3>
            <div className="divide-y divide-outline-variant/60 text-sm">
              {isOwnProfile && profile.email && (
                <div className="flex justify-between gap-3 py-2.5 first:pt-0">
                  <span className="text-on-surface-variant">Email</span>
                  <span className="font-medium text-charcoal text-xs truncate">{profile.email}</span>
                </div>
              )}
              <div className="flex justify-between gap-3 py-2.5 first:pt-0">
                <span className="text-on-surface-variant">Role</span>
                <span className="font-medium text-sage-dark capitalize">{profile.role}</span>
              </div>
              <div className="flex justify-between gap-3 py-2.5">
                <span className="text-on-surface-variant">Connections</span>
                <span className="font-medium text-charcoal">{connectionCount}</span>
              </div>
              <div className="flex justify-between gap-3 py-2.5 last:pb-0">
                <span className="text-on-surface-variant">Profile views</span>
                <span className="font-medium text-charcoal">{profile.profileViews || 0}</span>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* Edit Profile Modal */}
      <Modal
        isOpen={showEditModal}
        onClose={() => setShowEditModal(false)}
        title="Edit profile details"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Input
              id="profile-name"
              name="name"
              label="Full name *"
              placeholder="Enter your full name"
              value={editForm.name || ''}
              onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
              required
            />
            <Input
              id="profile-headline"
              name="headline"
              label="Headline or role"
              placeholder="Enter your current role or headline"
              value={editForm.headline || ''}
              onChange={(e) => setEditForm({ ...editForm, headline: e.target.value })}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="profile-bio" className="block text-sm font-medium text-charcoal">
              About
            </label>
            <textarea
              id="profile-bio"
              name="bio"
              className="input-field min-h-[96px] resize-none"
              placeholder="Share your background, experience, and goals"
              value={editForm.bio || ''}
              onChange={(e) => setEditForm({ ...editForm, bio: e.target.value })}
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <Input
              id="profile-company"
              name="company"
              label="Company or university"
              placeholder="Enter your company or university"
              value={editForm.company || ''}
              onChange={(e) => setEditForm({ ...editForm, company: e.target.value })}
            />
            <Input
              id="profile-location"
              name="location"
              label="Location"
              placeholder="Enter your city and country"
              value={editForm.location || ''}
              onChange={(e) => setEditForm({ ...editForm, location: e.target.value })}
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <Input
              id="profile-course"
              name="course"
              label="Degree or major"
              placeholder="Enter your degree or major"
              value={editForm.course || ''}
              onChange={(e) => setEditForm({ ...editForm, course: e.target.value })}
            />
            <Input
              id="profile-industry"
              name="industry"
              label="Industry"
              placeholder="Enter your industry"
              value={editForm.industry || ''}
              onChange={(e) => setEditForm({ ...editForm, industry: e.target.value })}
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <Input
              id="profile-experience"
              name="experience"
              label="Years of experience"
              type="number"
              min="0"
              max="80"
              placeholder="Enter years of experience"
              value={editForm.experience ?? 0}
              onChange={(e) => setEditForm({ ...editForm, experience: parseInt(e.target.value, 10) || 0 })}
            />
            <Input
              id="profile-graduation-year"
              name="graduationYear"
              label="Graduation year"
              type="number"
              min="1950"
              max="2100"
              placeholder="Enter graduation year"
              value={editForm.graduationYear || ''}
              onChange={(e) => setEditForm({ ...editForm, graduationYear: parseInt(e.target.value, 10) || '' })}
            />
          </div>

          <Input
            id="profile-avatar"
            name="avatar"
            label="Profile photo HTTPS URL (optional)"
            placeholder="Enter a profile photo HTTPS URL"
            value={editForm.avatar || ''}
            onChange={(e) => setEditForm({ ...editForm, avatar: e.target.value })}
          />

          <div className="space-y-2 pt-1">
            <p className="text-sm font-medium text-charcoal">Skills (click to toggle)</p>
            <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-3 rounded-lg bg-surface-low border border-outline-variant">
              {SKILLS_OPTIONS.map((skill) => {
                const selected = editForm.skills?.includes(skill);
                return (
                  <button
                    key={skill}
                    type="button"
                    onClick={() => toggleSkill(skill)}
                    aria-pressed={selected}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                      selected
                        ? 'bg-sage-dark text-white border-sage-dark'
                        : 'bg-white text-charcoal border-outline-variant hover:border-sage'
                    }`}
                  >
                    {skill}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-3 border-t border-outline-variant">
            <Button type="button" variant="secondary" onClick={() => setShowEditModal(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving} variant="primary">
              <Save size={15} aria-hidden="true" /> Save profile
            </Button>
          </div>
        </form>
      </Modal>

      {/* Password Change Modal */}
      <Modal
        isOpen={showPasswordModal}
        onClose={() => setShowPasswordModal(false)}
        title="Change password"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleChangePassword} className="space-y-4">
          <Input
            id="current-password"
            name="currentPassword"
            label="Current password *"
            type="password"
            autoComplete="current-password"
            value={passwordForm.currentPassword}
            onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
            placeholder="Enter your current password"
            required
          />
          <Input
            id="new-password"
            name="newPassword"
            label="New password *"
            type="password"
            autoComplete="new-password"
            value={passwordForm.newPassword}
            onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
            placeholder="Enter a new password (min. 6 characters)"
            required
          />
          <Input
            id="confirm-new-password"
            name="confirmPassword"
            label="Confirm new password *"
            type="password"
            autoComplete="new-password"
            value={passwordForm.confirmPassword}
            onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
            placeholder="Confirm your new password"
            required
          />
          <Button type="submit" loading={passwordLoading} className="w-full" size="lg">
            Update password
          </Button>
        </form>
      </Modal>
    </div>
  );
}
