import { useState, useEffect, useCallback } from 'react';
import { Plus, Search, Briefcase } from 'lucide-react';
import { getOpportunities, createOpportunity } from '../services/opportunityService';
import { useAuth } from '../context/contexts';
import PageHeader from '../components/ui/PageHeader';
import OpportunityCard from '../components/OpportunityCard';
import Modal from '../components/ui/Modal';
import Input from '../components/ui/Input';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import ErrorState from '../components/ui/ErrorState';
import { SkeletonCard } from '../components/ui/Skeleton';
import toast from 'react-hot-toast';

export default function OpportunitiesPage() {
  const { user } = useAuth();
  const [opportunities, setOpportunities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    title: '',
    company: '',
    description: '',
    type: 'job',
    skills: '',
    location: '',
    salary: '',
    deadline: '',
  });

  const fetchOpportunities = useCallback(async () => {
    setError('');
    try {
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (typeFilter) params.type = typeFilter;
      const { data } = await getOpportunities(params);
      setOpportunities(data.opportunities || []);
    } catch (err) {
      setOpportunities([]);
      setError(err.response?.data?.message || 'Unable to load opportunities. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [search, typeFilter]);

  useEffect(() => {
    const timer = setTimeout(fetchOpportunities, 300);
    return () => clearTimeout(timer);
  }, [fetchOpportunities]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.company.trim() || !form.description.trim()) {
      toast.error('Please fill title, company, and description');
      return;
    }
    setCreating(true);
    try {
      const skillsArray = form.skills
        ? form.skills.split(',').map((s) => s.trim()).filter(Boolean)
        : [];

      await createOpportunity({
        title: form.title.trim(),
        company: form.company.trim(),
        description: form.description.trim(),
        type: form.type,
        location: form.location.trim(),
        salary: form.salary.trim(),
        skills: skillsArray,
        deadline: form.deadline ? new Date(form.deadline) : undefined,
      });

      toast.success('Opportunity posted');
      setShowCreate(false);
      setForm({
        title: '',
        company: '',
        description: '',
        type: 'job',
        skills: '',
        location: '',
        salary: '',
        deadline: '',
      });
      setLoading(true);
      fetchOpportunities();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to post opportunity');
    } finally {
      setCreating(false);
    }
  };

  const canPost = user?.role === 'alumni' || user?.role === 'admin';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Opportunities"
        subtitle="Internships, jobs, freelance contracts, and volunteer roles shared by alumni."
        action={
          canPost ? (
            <Button onClick={() => setShowCreate(true)} size="sm">
              <Plus size={15} aria-hidden="true" /> Post opportunity
            </Button>
          ) : null
        }
      />

      {/* Search & Filter Bar */}
      <section className="bg-white border border-outline-variant rounded-xl p-4 sm:p-5">
        <div className="grid sm:grid-cols-3 gap-3">
          <div className="relative sm:col-span-2">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none"
              size={17}
              aria-hidden="true"
            />
            <input
              id="opportunities-search"
              name="search"
              type="text"
              aria-label="Search opportunities"
              placeholder="Search opportunities"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setLoading(true);
              }}
              className="input-field pl-10"
            />
          </div>
          <select
            id="opportunities-type-filter"
            name="type"
            aria-label="Filter by opportunity type"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setLoading(true);
            }}
            className="input-field"
          >
            <option value="">All types</option>
            <option value="job">Job</option>
            <option value="internship">Internship</option>
            <option value="freelance">Freelance</option>
            <option value="volunteer">Volunteer</option>
          </select>
        </div>
      </section>

      {error && (
        <ErrorState
          title="Could not load opportunities"
          message={error}
          onRetry={() => {
            setLoading(true);
            fetchOpportunities();
          }}
        />
      )}

      {loading ? (
        <div className="grid sm:grid-cols-2 gap-4">
          {[...Array(4)].map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : !error && opportunities.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No opportunities posted yet"
          description={
            search || typeFilter
              ? 'No opportunities match your current search or filter.'
              : 'Internships, fellowships, and job openings shared by alumni will appear here.'
          }
          action={
            canPost && !search && !typeFilter ? (
              <Button size="sm" onClick={() => setShowCreate(true)}>
                <Plus size={14} aria-hidden="true" /> Post opportunity
              </Button>
            ) : null
          }
        />
      ) : (
        <div className="grid sm:grid-cols-2 gap-4">
          {opportunities.map((opp) => (
            <OpportunityCard key={opp._id} opportunity={opp} onUpdate={fetchOpportunities} />
          ))}
        </div>
      )}

      {/* Post Opportunity Modal */}
      <Modal
        isOpen={showCreate}
        onClose={() => setShowCreate(false)}
        title="Post opportunity"
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <Input
            id="opp-title"
            name="title"
            label="Role or job title *"
            placeholder="Enter role or job title"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            required
          />
          <Input
            id="opp-company"
            name="company"
            label="Company name *"
            placeholder="Enter company name"
            value={form.company}
            onChange={(e) => setForm({ ...form, company: e.target.value })}
            required
          />
          <div className="space-y-1.5">
            <label htmlFor="opp-description" className="block text-sm font-medium text-charcoal">
              Description *
            </label>
            <textarea
              id="opp-description"
              name="description"
              className="input-field min-h-[100px] resize-none"
              placeholder="Outline responsibilities, team, and requirements"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              required
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="opp-type" className="block text-sm font-medium text-charcoal">
                Opportunity type
              </label>
              <select
                id="opp-type"
                name="type"
                className="input-field"
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value })}
              >
                <option value="job">Job</option>
                <option value="internship">Internship</option>
                <option value="freelance">Freelance</option>
                <option value="volunteer">Volunteer</option>
              </select>
            </div>
            <Input
              id="opp-location"
              name="location"
              label="Location"
              placeholder="Enter location or Remote"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <Input
              id="opp-salary"
              name="salary"
              label="Compensation (optional)"
              placeholder="Enter salary or stipend range"
              value={form.salary}
              onChange={(e) => setForm({ ...form, salary: e.target.value })}
            />
            <Input
              id="opp-deadline"
              name="deadline"
              label="Application deadline (optional)"
              type="date"
              value={form.deadline}
              onChange={(e) => setForm({ ...form, deadline: e.target.value })}
            />
          </div>
          <Input
            id="opp-skills"
            name="skills"
            label="Required skills (optional)"
            placeholder="Enter skills separated by commas"
            value={form.skills}
            onChange={(e) => setForm({ ...form, skills: e.target.value })}
          />
          <div className="flex justify-end gap-2.5 pt-2">
            <Button type="button" variant="secondary" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={creating}>
              Publish opportunity
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
