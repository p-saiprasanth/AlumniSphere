import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck, MessageSquare, UserPlus, Briefcase, Handshake } from 'lucide-react';
import { useNotifications } from '../context/contexts';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import { SkeletonCard } from '../components/ui/Skeleton';
import toast from 'react-hot-toast';

export default function NotificationsPage() {
  const {
    notifications,
    unreadCount,
    loading,
    refreshNotifications,
    markAsRead,
    markAllAsRead,
  } = useNotifications();

  useEffect(() => {
    refreshNotifications();
  }, [refreshNotifications]);

  const handleMarkAll = async () => {
    try {
      await markAllAsRead();
      toast.success('All notifications marked as read');
    } catch {
      toast.error('Failed to mark notifications read');
    }
  };

  const handleMarkSingle = async (id) => {
    try {
      await markAsRead(id);
    } catch {
      toast.error('Failed to mark notification read');
    }
  };

  const getIcon = (type) => {
    switch (type) {
      case 'message':
        return <MessageSquare size={17} className="text-sage-dark" aria-hidden="true" />;
      case 'connection':
        return <UserPlus size={17} className="text-sage-dark" aria-hidden="true" />;
      case 'opportunity':
        return <Briefcase size={17} className="text-terracotta-dark" aria-hidden="true" />;
      case 'mentorship':
        return <Handshake size={17} className="text-sage-dark" aria-hidden="true" />;
      default:
        return <Bell size={17} className="text-on-surface-variant" aria-hidden="true" />;
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        subtitle="Updates on connection requests, mentorship responses, and messages."
        action={
          <Button
            onClick={handleMarkAll}
            size="sm"
            variant="secondary"
            disabled={unreadCount === 0}
          >
            <CheckCheck size={15} aria-hidden="true" /> Mark all as read
          </Button>
        }
      />

      {loading ? (
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="You are all caught up"
          description="There are no new notifications at this time. Activity from your network will appear here."
        />
      ) : (
        <div className="space-y-2.5">
          {notifications.map((n) => (
            <article
              key={n._id}
              onClick={() => handleMarkSingle(n._id)}
              className={`bg-white border border-outline-variant rounded-xl p-4 flex items-start justify-between gap-4 cursor-pointer transition-colors hover:border-sage ${
                !n.read ? 'border-l-4 border-l-sage-dark bg-sage-light/15' : ''
              }`}
            >
              <div className="flex items-start gap-3 flex-1 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-beige flex items-center justify-center shrink-0">
                  {getIcon(n.type)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-charcoal text-sm">{n.title}</p>
                    <span className="text-[11px] text-on-surface-variant shrink-0">
                      {n.createdAt ? new Date(n.createdAt).toLocaleDateString() : 'Recent'}
                    </span>
                  </div>
                  <p className="text-sm text-on-surface-variant mt-0.5 leading-relaxed">
                    {n.message}
                  </p>
                  {n.link && (
                    <Link
                      to={n.link}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!n.read) handleMarkSingle(n._id);
                      }}
                      className="inline-block mt-2 text-xs font-medium text-sage-dark hover:underline"
                    >
                      View details
                    </Link>
                  )}
                </div>
              </div>
              {!n.read && (
                <span
                  className="w-2.5 h-2.5 rounded-full bg-terracotta shrink-0 mt-2"
                  title="Unread"
                  aria-label="Unread"
                />
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
