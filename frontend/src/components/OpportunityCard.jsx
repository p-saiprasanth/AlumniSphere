import { useState } from 'react';
import { MapPin, Bookmark, BookmarkCheck, Trash2 } from 'lucide-react';
import Badge from './ui/Badge';
import Button from './ui/Button';
import ConfirmModal from './ui/ConfirmModal';
import { saveOpportunity, applyOpportunity, deleteOpportunity } from '../services/opportunityService';
import toast from 'react-hot-toast';
import { useAuth } from '../context/contexts';

const typeColors = {
  job: 'sage',
  internship: 'purple',
  freelance: 'green',
  volunteer: 'amber',
};

export default function OpportunityCard({ opportunity, onUpdate }) {
  const { user } = useAuth();
  const currentUserId = (user?.id || user?._id)?.toString();
  const posterId = (opportunity.postedBy?._id || opportunity.postedBy)?.toString();

  const isOwner = Boolean(currentUserId && posterId && currentUserId === posterId);
  const isAdmin = user?.role === 'admin';

  const [saved, setSaved] = useState(
    opportunity.savedBy?.some((id) => (id._id || id).toString() === currentUserId)
  );
  const [applied, setApplied] = useState(
    opportunity.applicants?.some((id) => (id._id || id).toString() === currentUserId)
  );
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const handleSave = async () => {
    try {
      const { data } = await saveOpportunity(opportunity._id);
      setSaved(data.saved);
      toast.success(data.saved ? 'Opportunity saved' : 'Removed from bookmarks');
    } catch {
      toast.error('Failed to update bookmark');
    }
  };

  const handleApply = async () => {
    setLoading(true);
    try {
      await applyOpportunity(opportunity._id);
      setApplied(true);
      toast.success('Application submitted');
      onUpdate?.();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit application');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmDelete = async () => {
    setDeleting(true);
    try {
      await deleteOpportunity(opportunity._id);
      toast.success('Opportunity deleted');
      setConfirmOpen(false);
      onUpdate?.();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete opportunity');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <article className="bg-white border border-outline-variant rounded-xl p-5 flex flex-col justify-between transition-colors hover:border-sage">
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
              <Badge color={typeColors[opportunity.type] || 'sage'} size="sm" className="capitalize">
                {opportunity.type}
              </Badge>
              {opportunity.deadline && (
                <span className="text-xs text-on-surface-variant">
                  Due {new Date(opportunity.deadline).toLocaleDateString()}
                </span>
              )}
            </div>
            <h3 className="text-base font-display font-semibold text-charcoal leading-snug">
              {opportunity.title}
            </h3>
            <p className="text-sm text-sage-dark font-medium mt-0.5">{opportunity.company}</p>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleSave}
              className="p-2 rounded-lg text-on-surface-variant hover:text-charcoal hover:bg-surface-low transition-colors"
              title={saved ? 'Remove bookmark' : 'Bookmark opportunity'}
              aria-label={saved ? 'Remove bookmark' : 'Bookmark opportunity'}
            >
              {saved ? (
                <BookmarkCheck size={18} className="text-sage-dark" aria-hidden="true" />
              ) : (
                <Bookmark size={18} aria-hidden="true" />
              )}
            </button>
            {(isOwner || isAdmin) && (
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                className="p-2 rounded-lg text-on-surface-variant hover:text-status-error hover:bg-status-error-bg/50 transition-colors"
                title="Delete opportunity"
                aria-label="Delete opportunity"
              >
                <Trash2 size={17} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <p className="mt-3 text-sm text-on-surface-variant line-clamp-3 leading-relaxed">
          {opportunity.description}
        </p>

        <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-on-surface-variant">
          {opportunity.location && (
            <span className="flex items-center gap-1">
              <MapPin size={12} aria-hidden="true" />
              {opportunity.location}
            </span>
          )}
          {opportunity.salary && (
            <span className="font-medium text-charcoal">{opportunity.salary}</span>
          )}
        </div>

        {Array.isArray(opportunity.skills) && opportunity.skills.length > 0 && (
          <div className="mt-3.5 flex flex-wrap gap-1.5">
            {opportunity.skills.map((s) => (
              <Badge key={s} color="neutral" size="sm">
                {s}
              </Badge>
            ))}
          </div>
        )}
      </div>

      <div className="mt-5 pt-4 border-t border-outline-variant/60">
        <Button
          onClick={handleApply}
          loading={loading}
          disabled={applied}
          size="sm"
          className="w-full"
          variant={applied ? 'secondary' : 'primary'}
        >
          {applied ? 'Applied' : 'Apply now'}
        </Button>
      </div>

      <ConfirmModal
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleConfirmDelete}
        title="Delete opportunity"
        message={`Are you sure you want to delete "${opportunity.title}"? This action cannot be undone.`}
        confirmLabel="Delete"
        loading={deleting}
      />
    </article>
  );
}
