import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, GraduationCap, UserPlus, Check, Handshake, ExternalLink } from 'lucide-react';
import Avatar from './ui/Avatar';
import Badge from './ui/Badge';
import Button from './ui/Button';
import { sendMentorshipRequest } from '../services/mentorshipService';
import { sendConnectionRequest } from '../services/connectionService';
import toast from 'react-hot-toast';

export default function AlumniCard({ user, onConnect }) {
  const [loadingConnect, setLoadingConnect] = useState(false);
  const [loadingMentor, setLoadingMentor] = useState(false);
  const [connOverride, setConnOverride] = useState(null);
  const [mentorOverride, setMentorOverride] = useState(null);

  const baseConnectionStatus = user.isConnected ? 'connected' : user.connectionStatus || 'none';
  const baseMentorshipStatus = user.mentorshipStatus || null;

  const connectionStatus =
    connOverride && connOverride.id === user._id && connOverride.base === baseConnectionStatus
      ? connOverride.value
      : baseConnectionStatus;
  const mentorshipStatus =
    mentorOverride && mentorOverride.id === user._id && mentorOverride.base === baseMentorshipStatus
      ? mentorOverride.value
      : baseMentorshipStatus;

  const handleConnection = async () => {
    setLoadingConnect(true);
    try {
      await sendConnectionRequest({
        to: user._id,
        message: 'I would like to connect on AlumniSphere.',
      });
      setConnOverride({ id: user._id, base: baseConnectionStatus, value: 'pending_sent' });
      toast.success('Connection request sent');
      onConnect?.();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to send connection request');
    } finally {
      setLoadingConnect(false);
    }
  };

  const handleMentorship = async () => {
    setLoadingMentor(true);
    try {
      await sendMentorshipRequest({
        to: user._id,
        message: 'Hello, I would appreciate your guidance and mentorship.',
      });
      setMentorOverride({ id: user._id, base: baseMentorshipStatus, value: 'pending' });
      toast.success('Mentorship request sent');
      onConnect?.();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to send mentorship request');
    } finally {
      setLoadingMentor(false);
    }
  };

  const connDisabled =
    loadingConnect ||
    connectionStatus === 'connected' ||
    connectionStatus === 'pending_sent' ||
    connectionStatus === 'pending_received';

  const mentorDisabled =
    loadingMentor ||
    mentorshipStatus === 'accepted' ||
    mentorshipStatus === 'received_accepted' ||
    mentorshipStatus === 'pending' ||
    mentorshipStatus === 'received_pending';

  return (
    <article className="bg-white border border-outline-variant rounded-xl p-5 flex flex-col justify-between transition-colors duration-150 hover:border-sage">
      <div>
        <div className="flex items-start gap-3">
          <Avatar src={user.avatar} name={user.name} size="lg" />
          <div className="flex-1 min-w-0">
            <Link to={`/profile/${user._id}`} className="hover:underline">
              <h3 className="text-base font-display font-semibold text-charcoal truncate">
                {user.name}
              </h3>
            </Link>
            <p className="text-xs text-on-surface-variant truncate mt-0.5">
              {user.headline || user.company || (user.role === 'alumni' ? 'Alumni' : 'Student')}
            </p>
            {user.course && (
              <p className="text-xs text-sage-dark flex items-center gap-1 mt-1.5 truncate">
                <GraduationCap size={13} className="shrink-0" aria-hidden="true" />
                <span className="truncate">{user.course}</span>
              </p>
            )}
            {user.location && (
              <p className="text-xs text-on-surface-variant flex items-center gap-1 mt-1 truncate">
                <MapPin size={12} className="shrink-0" aria-hidden="true" />
                <span className="truncate">{user.location}</span>
              </p>
            )}
          </div>
          {user.matchPercentage > 0 && (
            <Badge color="sage" size="sm" className="shrink-0">
              {user.matchPercentage}% match
            </Badge>
          )}
        </div>

        {Array.isArray(user.skills) && user.skills.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {user.skills.slice(0, 4).map((skill) => (
              <Badge key={skill} color="neutral" size="sm">
                {skill}
              </Badge>
            ))}
            {user.skills.length > 4 && (
              <Badge color="neutral" size="sm">
                +{user.skills.length - 4}
              </Badge>
            )}
          </div>
        )}
      </div>

      <div className="mt-5 pt-4 border-t border-outline-variant/60 grid grid-cols-2 gap-2">
        <Button
          variant={connectionStatus === 'connected' ? 'secondary' : 'outline'}
          size="sm"
          onClick={handleConnection}
          disabled={connDisabled}
          loading={loadingConnect}
          className={
            connectionStatus === 'connected'
              ? 'bg-status-success-bg text-status-success border-status-success-bg'
              : connectionStatus === 'pending_sent' || connectionStatus === 'pending_received'
              ? 'bg-surface-low text-on-surface-variant border-outline-variant'
              : ''
          }
        >
          {connectionStatus === 'connected' ? (
            <>
              <Check size={14} aria-hidden="true" /> Connected
            </>
          ) : connectionStatus === 'pending_sent' ? (
            'Request sent'
          ) : connectionStatus === 'pending_received' ? (
            'Pending'
          ) : (
            <>
              <UserPlus size={14} aria-hidden="true" /> Connect
            </>
          )}
        </Button>

        {user.role === 'alumni' ? (
          <Button
            variant={
              mentorshipStatus === 'accepted' ||
              mentorshipStatus === 'received_accepted' ||
              mentorshipStatus === 'pending' ||
              mentorshipStatus === 'received_pending'
                ? 'secondary'
                : 'primary'
            }
            size="sm"
            onClick={handleMentorship}
            disabled={mentorDisabled}
            loading={loadingMentor}
            className={
              mentorshipStatus === 'accepted' || mentorshipStatus === 'received_accepted'
                ? 'bg-sage-light text-sage-ink border-sage-light'
                : mentorshipStatus === 'pending' || mentorshipStatus === 'received_pending'
                ? 'bg-surface-low text-on-surface-variant border-outline-variant'
                : ''
            }
          >
            {mentorshipStatus === 'accepted' || mentorshipStatus === 'received_accepted' ? (
              <>
                <Check size={14} aria-hidden="true" /> Mentoring
              </>
            ) : mentorshipStatus === 'pending' || mentorshipStatus === 'received_pending' ? (
              'Mentorship pending'
            ) : (
              <>
                <Handshake size={14} aria-hidden="true" /> Mentor
              </>
            )}
          </Button>
        ) : (
          <Link to={`/profile/${user._id}`} className="w-full">
            <Button variant="secondary" size="sm" className="w-full">
              <ExternalLink size={14} aria-hidden="true" /> Profile
            </Button>
          </Link>
        )}
      </div>
    </article>
  );
}
