import { useState, useEffect, useCallback } from 'react';
import { Users, Shield, Trash2, Search, GraduationCap, Briefcase } from 'lucide-react';
import { adminGetUsers, adminDeleteUser, adminUpdateUserRole } from '../services/userService';
import PageHeader from '../components/ui/PageHeader';
import StatsCard from '../components/StatsCard';
import Avatar from '../components/ui/Avatar';
import EmptyState from '../components/ui/EmptyState';
import ErrorState from '../components/ui/ErrorState';
import ConfirmModal from '../components/ui/ConfirmModal';
import { SkeletonCard } from '../components/ui/Skeleton';
import toast from 'react-hot-toast';

export default function AdminPage() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [stats, setStats] = useState({ total: 0, alumni: 0, students: 0, admins: 0 });
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setError('');
    try {
      const params = { limit: 100 };
      if (search.trim()) params.search = search.trim();
      if (roleFilter) params.role = roleFilter;

      const { data } = await adminGetUsers(params);
      setUsers(data.users || []);
      setStats(data.stats || { total: 0, alumni: 0, students: 0, admins: 0 });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load user directory. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [search, roleFilter]);

  useEffect(() => {
    const timer = setTimeout(loadData, 250);
    return () => clearTimeout(timer);
  }, [loadData]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminDeleteUser(deleteTarget._id);
      toast.success('User deleted');
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete user');
    } finally {
      setDeleting(false);
    }
  };

  const handleRoleChange = async (id, newRole) => {
    try {
      await adminUpdateUserRole(id, newRole);
      toast.success(`Role updated to ${newRole}`);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update role');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admin console"
        subtitle="Manage registered accounts, roles, and platform metrics."
      />

      {/* Real Database KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard icon={Users} label="Registered members" value={stats.total} />
        <StatsCard icon={Briefcase} label="Alumni" value={stats.alumni} />
        <StatsCard icon={GraduationCap} label="Students" value={stats.students} />
        <StatsCard icon={Shield} label="Administrators" value={stats.admins} />
      </div>

      {error && (
        <ErrorState
          title="Could not load admin directory"
          message={error}
          onRetry={() => {
            setLoading(true);
            loadData();
          }}
        />
      )}

      {/* User Directory Panel */}
      <section className="bg-white border border-outline-variant rounded-xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-base font-display font-semibold text-charcoal">
            Registered accounts ({users.length})
          </h2>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none"
                size={15}
                aria-hidden="true"
              />
              <input
                id="admin-search"
                name="search"
                type="text"
                aria-label="Search members"
                placeholder="Search members"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="input-field pl-9 py-1.5 text-xs bg-surface-low"
              />
            </div>
            <select
              id="admin-role-filter"
              name="roleFilter"
              aria-label="Filter by role"
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                setLoading(true);
              }}
              className="input-field py-1.5 px-3 text-xs w-32"
            >
              <option value="">All roles</option>
              <option value="student">Student</option>
              <option value="alumni">Alumni</option>
              <option value="admin">Admin</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="p-4 space-y-3">
            {[...Array(4)].map((_, i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
        ) : !error && users.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Users}
              title="No accounts found"
              description="Registered accounts matching your search or filter will appear here."
            />
          </div>
        ) : (
          <div className="divide-y divide-outline-variant/60">
            {users.map((u) => (
              <div
                key={u._id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-surface-low/60 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar src={u.avatar} name={u.name} size="md" />
                  <div className="min-w-0">
                    <p className="font-medium text-charcoal text-sm truncate">{u.name}</p>
                    <p className="text-xs text-on-surface-variant truncate">{u.email}</p>
                    <p className="text-[11px] text-on-surface-variant truncate">
                      {u.headline || u.course || 'No headline'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end shrink-0">
                  <select
                    aria-label={`Change role for ${u.name}`}
                    value={u.role}
                    onChange={(e) => handleRoleChange(u._id, e.target.value)}
                    className="input-field py-1.5 px-2.5 text-xs w-28"
                  >
                    <option value="student">Student</option>
                    <option value="alumni">Alumni</option>
                    <option value="admin">Admin</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => setDeleteTarget(u)}
                    className="p-2 rounded-lg text-on-surface-variant hover:text-status-error hover:bg-status-error-bg/50 transition-colors"
                    title="Delete account"
                    aria-label={`Delete account for ${u.name}`}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Delete user account"
        message={`Permanently delete the account for "${deleteTarget?.name || 'this user'}" and associated records? This action cannot be undone.`}
        confirmLabel="Delete account"
        loading={deleting}
      />
    </div>
  );
}
