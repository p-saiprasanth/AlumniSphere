import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, Users } from 'lucide-react';
import { getUsers } from '../services/userService';
import PageHeader from '../components/ui/PageHeader';
import AlumniCard from '../components/AlumniCard';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import ErrorState from '../components/ui/ErrorState';
import { SkeletonCard } from '../components/ui/Skeleton';

const SKILL_FILTERS = [
  'React', 'Node.js', 'Python', 'Machine Learning', 'UI/UX',
  'Product Management', 'Java', 'AWS', 'Data Analytics', 'AutoCAD', 'SolidWorks', 'VLSI Design',
];

const DEPARTMENT_FILTERS = [
  { label: 'All departments', val: '' },
  { label: 'Computer Science / IT', val: 'Computer' },
  { label: 'Mechanical', val: 'Mechanical' },
  { label: 'ECE', val: 'ECE' },
  { label: 'Civil', val: 'Civil' },
  { label: 'Data Science', val: 'Data Science' },
];

export default function DiscoveryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlSearch = searchParams.get('search') || '';

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [prevUrlSearch, setPrevUrlSearch] = useState(urlSearch);
  const [search, setSearch] = useState(urlSearch);
  const [selectedSkills, setSelectedSkills] = useState([]);
  const [roleFilter, setRoleFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Sync local search input if URL query changes externally
  if (urlSearch !== prevUrlSearch) {
    setPrevUrlSearch(urlSearch);
    setSearch(urlSearch);
    setPage(1);
  }

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 12 };
      const combinedSearch = [search.trim(), deptFilter].filter(Boolean).join(' ');
      if (combinedSearch) params.search = combinedSearch;
      if (selectedSkills.length) params.skills = selectedSkills.join(',');
      if (roleFilter) params.role = roleFilter;

      const { data } = await getUsers(params);
      setUsers(data.users || []);
      setTotalPages(data.pages || 1);
    } catch (err) {
      console.error('Fetch users error:', err);
      setUsers([]);
      setError(err.response?.data?.message || 'Unable to load directory profiles. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [search, selectedSkills, roleFilter, deptFilter, page]);

  useEffect(() => {
    const timer = setTimeout(fetchUsers, 300);
    return () => clearTimeout(timer);
  }, [fetchUsers]);

  const toggleSkill = (skill) => {
    setSelectedSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill]
    );
    setPage(1);
  };

  const resetFilters = () => {
    setSearch('');
    setSelectedSkills([]);
    setRoleFilter('');
    setDeptFilter('');
    setPage(1);
    if (urlSearch) setSearchParams({}, { replace: true });
  };

  const hasActiveFilters = Boolean(search || selectedSkills.length || roleFilter || deptFilter);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Alumni directory"
        subtitle="Search members by name, department, industry, role, or shared skills."
      />

      {/* Filter Bar */}
      <section className="bg-white border border-outline-variant rounded-xl p-4 sm:p-5 space-y-4">
        <div className="grid sm:grid-cols-3 gap-3">
          <div className="relative sm:col-span-2">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none"
              size={17}
              aria-hidden="true"
            />
            <input
              id="discover-search"
              name="search"
              type="text"
              aria-label="Search alumni"
              placeholder="Search alumni"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="input-field pl-10"
            />
          </div>

          <select
            id="discover-department"
            name="department"
            aria-label="Filter by department"
            value={deptFilter}
            onChange={(e) => {
              setDeptFilter(e.target.value);
              setPage(1);
            }}
            className="input-field"
          >
            {DEPARTMENT_FILTERS.map((d) => (
              <option key={d.label} value={d.val}>
                {d.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-outline-variant/60">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-on-surface-variant mr-1">Role:</span>
            {[
              { label: 'All', val: '' },
              { label: 'Alumni', val: 'alumni' },
              { label: 'Students', val: 'student' },
            ].map((r) => {
              const active = roleFilter === r.val;
              return (
                <button
                  key={r.label}
                  type="button"
                  onClick={() => {
                    setRoleFilter(r.val);
                    setPage(1);
                  }}
                  aria-pressed={active}
                  className={`px-3 py-1 rounded-md text-xs font-medium border transition-colors ${
                    active
                      ? 'bg-sage-dark text-white border-sage-dark'
                      : 'bg-white text-charcoal border-outline-variant hover:border-sage'
                  }`}
                >
                  {r.label}
                </button>
              );
            })}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-medium text-on-surface-variant hover:text-charcoal underline-offset-2 hover:underline"
            >
              Reset filters
            </button>
          )}
        </div>

        {/* Skill Filter Chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-on-surface-variant mr-1">Skills:</span>
          {SKILL_FILTERS.map((skill) => {
            const active = selectedSkills.includes(skill);
            return (
              <button
                key={skill}
                type="button"
                onClick={() => toggleSkill(skill)}
                aria-pressed={active}
                className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                  active
                    ? 'bg-sage-light text-sage-ink border-sage-dark/40'
                    : 'bg-surface-low text-on-surface-variant border-outline-variant hover:border-sage'
                }`}
              >
                {skill}
              </button>
            );
          })}
        </div>
      </section>

      {/* Error State */}
      {error && (
        <ErrorState
          title="Could not load directory"
          message={error}
          onRetry={fetchUsers}
        />
      )}

      {/* Results */}
      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : !error && users.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No alumni profiles to display"
          description={
            hasActiveFilters
              ? 'No members match your current search or filter selection.'
              : 'Profiles will appear here as students and graduates join the directory.'
          }
          action={
            hasActiveFilters ? (
              <Button variant="secondary" size="sm" onClick={resetFilters}>
                Reset filters
              </Button>
            ) : null
          }
        />
      ) : (
        <>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {users.map((u) => (
              <AlumniCard key={u._id} user={u} onConnect={fetchUsers} />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex justify-center items-center gap-2 pt-4">
              {[...Array(totalPages)].map((_, i) => {
                const pageNum = i + 1;
                const active = page === pageNum;
                return (
                  <button
                    key={pageNum}
                    type="button"
                    onClick={() => setPage(pageNum)}
                    aria-current={active ? 'page' : undefined}
                    className={`w-9 h-9 rounded-lg text-sm font-medium border transition-colors ${
                      active
                        ? 'bg-sage-dark text-white border-sage-dark'
                        : 'bg-white text-charcoal border-outline-variant hover:border-sage'
                    }`}
                  >
                    {pageNum}
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
