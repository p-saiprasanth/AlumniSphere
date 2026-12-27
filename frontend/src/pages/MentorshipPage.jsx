import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Check, X, Handshake, Search, MessageSquare } from 'lucide-react';
import { getMentorshipRequests, updateMentorshipRequest } from '../services/mentorshipService';
import { useAuth } from '../context/contexts';
import PageHeader from '../components/ui/PageHeader';
import Avatar from '../components/ui/Avatar';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import ErrorState from '../components/ui/ErrorState';
import { SkeletonCard } from '../components/ui/Skeleton';
import toast from 'react-hot-toast';

export default function MentorshipPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState('all');
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const currentUserId = (user?.id || user?._id)?.toString();

  const fetchRequests = useCallback(async () => {
    setError('');
    try {
      const { data } = await getMentorshipRequests(tab);
      setRequests(data.requests || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load mentorship requests. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const { data } = await getMentorshipRequests(tab);
        if (!cancelled) {
          setRequests(data.requests || []);
          setError('');
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.response?.data?.message || 'Unable to load mentorship requests. Please try again.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [tab]);

  const handleUpdate = async (id, status) => {
    try {
      await updateMentorshipRequest(id, status);
      toast.success(`Mentorship request ${status}`);
      fetchRequests();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update request');
    }
  };

  const statusColors = {
    pending: 'amber',
    accepted: 'green',
    rejected: 'red',
  };

  const tabs = [
    { key: 'all', label: 'All' },
    { key: 'received', label: 'Incoming' },
    { key: 'sent', label: 'Outgoing' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mentorship requests"
        subtitle="Track mentorship requests you have sent or received."
        action={
          <Link to="/discover">
            <Button variant="primary" size="sm">
              <Search size={14} aria-hidden="true" /> Find a mentor
            </Button>
          </Link>
        }
      />

      {/* Underline Tabs */}
      <div className="border-b border-outline-variant flex items-center gap-6 overflow-x-auto" role="tablist">
        {tabs.map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                if (t.key !== tab) {
                  setLoading(true);
                  setError('');
                  setTab(t.key);
                }
              }}
              className={`pb-3 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
                active
                  ? 'border-sage-dark text-charcoal'
                  : 'border-transparent text-on-surface-variant hover:text-charcoal'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {error && (
        <ErrorState
          title="Could not load mentorship requests"
          message={error}
          onRetry={() => {
            setLoading(true);
            fetchRequests();
          }}
        />
      )}

      {loading ? (
        <div className="space-y-3">
          {[...Array(3)].map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : !error && requests.length === 0 ? (
        <EmptyState
          icon={Handshake}
          title="No mentorship requests yet"
          description="When students request your mentorship or you apply to an alumni mentor, requests will appear here."
          action={
            <Link to="/discover">
              <Button variant="secondary" size="sm">Browse alumni mentors</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {requests.map((req) => {
            const isReceived = (req.to?._id || req.to)?.toString() === currentUserId;
            const otherUser = isReceived ? req.from : req.to;
            return (
              <article
                key={req._id}
                className="bg-white border border-outline-variant rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <Avatar src={otherUser?.avatar} name={otherUser?.name} size="lg" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      {otherUser?._id ? (
                        <Link to={`/profile/${otherUser._id}`} className="hover:underline">
                          <h3 className="text-base font-display font-semibold text-charcoal truncate">
                            {otherUser.name}
                          </h3>
                        </Link>
                      ) : (
                        <h3 className="text-base font-display font-semibold text-charcoal truncate">
                          {otherUser?.name}
                        </h3>
                      )}
                      <Badge color={statusColors[req.status] || 'neutral'} size="sm" className="capitalize">
                        {req.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-on-surface-variant truncate mt-0.5">
                      {otherUser?.headline || (isReceived ? 'Incoming request' : 'Sent request')}
                    </p>
                    {req.message && (
                      <p className="text-xs text-on-surface-variant mt-2 italic leading-relaxed">
                        "{req.message}"
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isReceived && req.status === 'pending' && (
                    <>
                      <Button size="sm" variant="primary" onClick={() => handleUpdate(req._id, 'accepted')}>
                        <Check size={14} aria-hidden="true" /> Accept
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => handleUpdate(req._id, 'rejected')}>
                        <X size={14} aria-hidden="true" /> Decline
                      </Button>
                    </>
                  )}
                  {req.status === 'accepted' && otherUser?._id && (
                    <Link
                      to={`/messages?userId=${encodeURIComponent(otherUser._id)}`}
                      state={{ recipient: otherUser }}
                    >
                      <Button size="sm" variant="secondary">
                        <MessageSquare size={14} aria-hidden="true" /> Message
                      </Button>
                    </Link>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
