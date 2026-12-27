import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Handshake,
  Clock,
  Eye,
  Briefcase,
  Search,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../context/contexts';
import {
  getStats,
  getRecommendations,
  getTrendingSkills,
  getLeaderboard,
} from '../services/userService';
import { getOpportunities } from '../services/opportunityService';
import PageHeader from '../components/ui/PageHeader';
import StatsCard from '../components/StatsCard';
import AlumniCard from '../components/AlumniCard';
import Badge from '../components/ui/Badge';
import Avatar from '../components/ui/Avatar';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import ErrorState from '../components/ui/ErrorState';
import { SkeletonCard } from '../components/ui/Skeleton';

export default function DashboardPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [recommendations, setRecommendations] = useState([]);
  const [trending, setTrending] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [opportunities, setOpportunities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const results = await Promise.allSettled([
        getStats(),
        getRecommendations(),
        getTrendingSkills(),
        getLeaderboard(),
        getOpportunities({ limit: 4 }),
      ]);

      const anyFailed = results.some((r) => r.status === 'rejected');
      if (results[0].status === 'fulfilled') setStats(results[0].value.data.stats || null);
      if (results[1].status === 'fulfilled') setRecommendations(results[1].value.data.recommendations || []);
      if (results[2].status === 'fulfilled') setTrending(results[2].value.data.skills || []);
      if (results[3].status === 'fulfilled') setLeaderboard(results[3].value.data.leaderboard || []);
      if (results[4].status === 'fulfilled') setOpportunities(results[4].value.data.opportunities || []);

      if (anyFailed) {
        const allFailed = results.every((r) => r.status === 'rejected');
        setError(
          allFailed
            ? 'Unable to load dashboard data. Please check your connection and try again.'
            : 'Some dashboard sections could not be loaded. Showing available live data.'
        );
      }
    } catch {
      setError('Unable to load dashboard data. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const results = await Promise.allSettled([
          getStats(),
          getRecommendations(),
          getTrendingSkills(),
          getLeaderboard(),
          getOpportunities({ limit: 4 }),
        ]);
        if (cancelled) return;

        const anyFailed = results.some((r) => r.status === 'rejected');
        if (results[0].status === 'fulfilled') setStats(results[0].value.data.stats || null);
        if (results[1].status === 'fulfilled') setRecommendations(results[1].value.data.recommendations || []);
        if (results[2].status === 'fulfilled') setTrending(results[2].value.data.skills || []);
        if (results[3].status === 'fulfilled') setLeaderboard(results[3].value.data.leaderboard || []);
        if (results[4].status === 'fulfilled') setOpportunities(results[4].value.data.opportunities || []);

        if (anyFailed) {
          const allFailed = results.every((r) => r.status === 'rejected');
          setError(
            allFailed
              ? 'Unable to load dashboard data. Please check your connection and try again.'
              : 'Some dashboard sections could not be loaded. Showing available live data.'
          );
        }
      } catch {
        if (!cancelled) setError('Unable to load dashboard data. Please try again.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <div className="skeleton h-8 w-48" />
          <div className="skeleton h-4 w-72" />
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => <SkeletonCard key={i} />)}
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          {[...Array(2)].map((_, i) => <SkeletonCard key={i} />)}
        </div>
      </div>
    );
  }

  const firstName = user?.name ? user.name.trim().split(/\s+/)[0] : '';
  const hasSkills = Array.isArray(user?.skills) && user.skills.length > 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title={firstName ? `Welcome back, ${firstName}` : 'Dashboard'}
        subtitle="Your overview of connections, mentorship activity, and recent updates."
        action={
          <div className="flex items-center gap-2">
            <Link to="/profile">
              <Button variant="secondary" size="sm">Edit profile</Button>
            </Link>
            <Link to="/discover">
              <Button variant="primary" size="sm">
                <Search size={14} aria-hidden="true" /> Search alumni
              </Button>
            </Link>
          </div>
        }
      />

      {error && (
        <ErrorState
          title="Dashboard data issue"
          message={error}
          onRetry={loadDashboard}
        />
      )}

      {/* Real Database KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Link to="/connections" className="block">
          <StatsCard
            icon={Users}
            label="Connections"
            value={stats?.connections ?? 0}
            subtitle={stats?.connections ? 'Active network' : 'No connections yet'}
          />
        </Link>
        <Link to="/mentorship" className="block">
          <StatsCard
            icon={Handshake}
            label="Active mentorships"
            value={stats?.activeMentorships ?? 0}
            subtitle={stats?.activeMentorships ? 'Ongoing mentorship' : 'No active mentorships'}
          />
        </Link>
        <Link to="/mentorship" className="block">
          <StatsCard
            icon={Clock}
            label="Pending requests"
            value={stats?.pendingRequests ?? 0}
            subtitle={stats?.pendingRequests ? 'Awaiting response' : 'No pending requests'}
          />
        </Link>
        <StatsCard
          icon={Eye}
          label="Profile views"
          value={stats?.profileViews ?? 0}
          subtitle="Total profile visits"
        />
      </div>

      {/* Main Content Grid */}
      <div className="grid lg:grid-cols-3 gap-6">
        {/* Left Column */}
        <div className="lg:col-span-2 space-y-6">
          {/* Recommended Mentors */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-display font-semibold text-charcoal">
                Recommended mentors
              </h2>
              <Link to="/discover" className="text-xs font-medium text-sage-dark hover:underline">
                View directory
              </Link>
            </div>

            {recommendations.length > 0 ? (
              <div className="grid sm:grid-cols-2 gap-4">
                {recommendations.slice(0, 4).map((rec) => (
                  <AlumniCard key={rec._id} user={rec} onConnect={loadDashboard} />
                ))}
              </div>
            ) : (
              <EmptyState
                icon={Users}
                title={hasSkills ? 'No matching mentors found yet' : 'Complete your profile for matches'}
                description={
                  hasSkills
                    ? 'We could not find alumni sharing your current skills yet. Browse the directory or add more skills to broaden your matches.'
                    : 'Add your skills and department to your profile so we can suggest relevant alumni mentors.'
                }
                action={
                  <>
                    <Link to="/discover">
                      <Button variant="primary" size="sm">Search alumni</Button>
                    </Link>
                    <Link to="/profile">
                      <Button variant="secondary" size="sm">Edit profile</Button>
                    </Link>
                  </>
                }
              />
            )}
          </section>

          {/* Latest Opportunities */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-display font-semibold text-charcoal">
                Latest opportunities
              </h2>
              <Link to="/opportunities" className="text-xs font-medium text-sage-dark hover:underline">
                View all
              </Link>
            </div>

            {opportunities.length === 0 ? (
              <EmptyState
                icon={Briefcase}
                title="No opportunities posted yet"
                description="Internships, jobs, and roles shared by alumni will appear here."
                action={
                  <Link to="/opportunities">
                    <Button variant="secondary" size="sm">Browse opportunities</Button>
                  </Link>
                }
              />
            ) : (
              <div className="space-y-3">
                {opportunities.map((opp) => (
                  <Link key={opp._id} to="/opportunities" className="block">
                    <div className="bg-white border border-outline-variant rounded-xl p-4 flex items-center justify-between gap-3 transition-colors hover:border-sage">
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-charcoal truncate">{opp.title}</h3>
                        <p className="text-xs text-on-surface-variant truncate mt-0.5">
                          {opp.company}
                          {opp.location ? ` · ${opp.location}` : ''}
                        </p>
                      </div>
                      <Badge color="sage" size="sm" className="shrink-0 capitalize">
                        {opp.type}
                      </Badge>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Sidebar */}
        <div className="space-y-6">
          {/* Trending Skills */}
          <section className="bg-white border border-outline-variant rounded-xl p-5">
            <h2 className="text-sm font-display font-semibold text-charcoal flex items-center gap-2 mb-3">
              <TrendingUp size={16} className="text-sage-dark" aria-hidden="true" />
              Skills in the network
            </h2>
            {trending.length === 0 ? (
              <p className="text-xs text-on-surface-variant">
                Skills will appear here as members complete their profiles.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {trending.slice(0, 12).map((s) => (
                  <Badge key={s.name} color="neutral" size="sm">
                    {s.name} ({s.count})
                  </Badge>
                ))}
              </div>
            )}
          </section>

          {/* Top Alumni Mentors */}
          <section className="bg-white border border-outline-variant rounded-xl p-5">
            <h2 className="text-sm font-display font-semibold text-charcoal mb-3">
              Active alumni
            </h2>
            {leaderboard.length === 0 ? (
              <p className="text-xs text-on-surface-variant">
                Alumni profiles will appear here as graduates join the directory.
              </p>
            ) : (
              <div className="space-y-2">
                {leaderboard.slice(0, 5).map((u) => (
                  <Link
                    key={u._id}
                    to={`/profile/${u._id}`}
                    className="flex items-center gap-3 p-2 -mx-2 rounded-lg hover:bg-surface-low transition-colors"
                  >
                    <Avatar src={u.avatar} name={u.name} size="sm" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-charcoal truncate">{u.name}</p>
                      <p className="text-[11px] text-on-surface-variant truncate">
                        {u.company || u.headline || 'Alumni'}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
