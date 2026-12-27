import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Users, UserPlus, Inbox, Check, X, MessageSquare, UserMinus } from 'lucide-react';
import {
  getConnections,
  getConnectionRequests,
  respondConnectionRequest,
  cancelConnectionRequest,
  removeConnection,
} from '../services/connectionService';
import PageHeader from '../components/ui/PageHeader';
import Avatar from '../components/ui/Avatar';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import ErrorState from '../components/ui/ErrorState';
import ConfirmModal from '../components/ui/ConfirmModal';
import { SkeletonCard } from '../components/ui/Skeleton';
import toast from 'react-hot-toast';

export default function ConnectionsPage() {
  const [tab, setTab] = useState('connections');
  const [connections, setConnections] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [disconnectTarget, setDisconnectTarget] = useState(null);
  const [disconnecting, setDisconnecting] = useState(false);

  const fetchData = useCallback(async () => {
    setError('');
    try {
      if (tab === 'connections') {
        const { data } = await getConnections();
        setConnections(data.connections || []);
      } else {
        const { data } = await getConnectionRequests(tab);
        setRequests(data.requests || []);
      }
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.message || 'Unable to load connections. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        if (tab === 'connections') {
          const { data } = await getConnections();
          if (!cancelled) {
            setConnections(data.connections || []);
            setError('');
          }
        } else {
          const { data } = await getConnectionRequests(tab);
          if (!cancelled) {
            setRequests(data.requests || []);
            setError('');
          }
        }
      } catch (err) {
        console.error(err);
        if (!cancelled) {
          setError(err.response?.data?.message || 'Unable to load connections. Please try again.');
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

  const handleRespond = async (id, status) => {
    try {
      await respondConnectionRequest(id, status);
      toast.success(`Request ${status}`);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update request');
    }
  };

  const handleCancel = async (id) => {
    try {
      await cancelConnectionRequest(id);
      toast.success('Connection request cancelled');
      fetchData();
    } catch {
      toast.error('Failed to cancel request');
    }
  };

  const handleConfirmDisconnect = async () => {
    if (!disconnectTarget) return;
    setDisconnecting(true);
    try {
      await removeConnection(disconnectTarget._id);
      toast.success('Connection removed');
      setDisconnectTarget(null);
      fetchData();
    } catch {
      toast.error('Failed to remove connection');
    } finally {
      setDisconnecting(false);
    }
  };

  const tabs = [
    { key: 'connections', label: 'Connected' },
    { key: 'received', label: 'Received requests' },
    { key: 'sent', label: 'Sent requests' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Connections & requests"
        subtitle="Manage your network connections, incoming invitations, and sent requests."
        action={
          <Link to="/discover">
            <Button variant="secondary" size="sm">
              <UserPlus size={14} aria-hidden="true" /> Browse directory
            </Button>
          </Link>
        }
      />

      {/* Underline Tabs matching Stitch */}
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
        <ErrorState title="Could not load connections" message={error} onRetry={() => { setLoading(true); fetchData(); }} />
      )}

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : tab === 'connections' ? (
        !error && connections.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No connections yet"
            description="Browse the alumni directory to connect with graduates and peers in your field."
            action={
              <Link to="/discover">
                <Button variant="primary" size="sm">Browse alumni directory</Button>
              </Link>
            }
          />
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {connections.map((c) => (
              <article
                key={c._id}
                className="bg-white border border-outline-variant rounded-xl p-5 flex flex-col justify-between transition-colors hover:border-sage"
              >
                <div>
                  <div className="flex items-start gap-3">
                    <Avatar src={c.avatar} name={c.name} size="lg" />
                    <div className="flex-1 min-w-0">
                      <Link to={`/profile/${c._id}`} className="hover:underline">
                        <h3 className="text-base font-display font-semibold text-charcoal truncate">
                          {c.name}
                        </h3>
                      </Link>
                      <p className="text-xs text-on-surface-variant truncate mt-0.5">
                        {c.headline || c.company || (c.role === 'alumni' ? 'Alumni' : 'Student')}
                      </p>
                      <Badge color="sage" size="sm" className="mt-2 capitalize">
                        {c.role}
                      </Badge>
                    </div>
                  </div>

                  {Array.isArray(c.skills) && c.skills.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {c.skills.slice(0, 3).map((skill) => (
                        <Badge key={skill} color="neutral" size="sm">
                          {skill}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-5 pt-4 border-t border-outline-variant/60 flex items-center justify-between gap-2">
                  <Link
                    to={`/profile/${c._id}`}
                    className="text-xs font-medium text-sage-dark hover:underline"
                  >
                    View profile
                  </Link>
                  <div className="flex items-center gap-1.5">
                    <Link
                      to={`/messages?userId=${encodeURIComponent(c._id)}`}
                      state={{ recipient: c }}
                    >
                      <Button size="sm" variant="secondary">
                        <MessageSquare size={14} aria-hidden="true" /> Message
                      </Button>
                    </Link>
                    <button
                      type="button"
                      onClick={() => setDisconnectTarget(c)}
                      title="Remove connection"
                      aria-label={`Remove connection with ${c.name}`}
                      className="p-1.5 rounded-lg text-on-surface-variant hover:text-status-error hover:bg-status-error-bg/50 transition-colors"
                    >
                      <UserMinus size={15} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )
      ) : !error && requests.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="No pending requests"
          description={
            tab === 'received'
              ? 'Incoming connection invitations will appear here.'
              : 'Connection requests you have sent will appear here.'
          }
        />
      ) : (
        <div className="space-y-3">
          {requests.map((req) => {
            const isReceived = tab === 'received';
            const otherUser = isReceived ? req.from : req.to;
            return (
              <div
                key={req._id}
                className="bg-white border border-outline-variant rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                  <Avatar src={otherUser?.avatar} name={otherUser?.name} size="lg" />
                  <div className="min-w-0">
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
                    <p className="text-xs text-on-surface-variant truncate mt-0.5">
                      {otherUser?.headline || otherUser?.company || 'Member'}
                    </p>
                    {req.message && (
                      <p className="text-xs text-on-surface-variant mt-1.5 italic">
                        "{req.message}"
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isReceived ? (
                    <>
                      <Button size="sm" variant="primary" onClick={() => handleRespond(req._id, 'accepted')}>
                        <Check size={14} aria-hidden="true" /> Accept
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => handleRespond(req._id, 'rejected')}>
                        <X size={14} aria-hidden="true" /> Decline
                      </Button>
                    </>
                  ) : (
                    <Button size="sm" variant="secondary" onClick={() => handleCancel(req._id)}>
                      Cancel request
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(disconnectTarget)}
        onClose={() => setDisconnectTarget(null)}
        onConfirm={handleConfirmDisconnect}
        title="Remove connection"
        message={`Are you sure you want to remove ${disconnectTarget?.name || 'this member'} from your connections?`}
        confirmLabel="Remove"
        loading={disconnecting}
      />
    </div>
  );
}
