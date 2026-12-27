import { Link } from 'react-router-dom';
import {
  Users,
  Handshake,
  MessageSquare,
  Briefcase,
  ArrowRight,
  GraduationCap,
  ShieldCheck,
  Search,
} from 'lucide-react';
import { useAuth } from '../context/contexts';
import Button from '../components/ui/Button';

const capabilities = [
  {
    icon: Search,
    title: 'Alumni directory',
    description: 'Search alumni and students by department, graduation year, industry, and shared skills.',
  },
  {
    icon: Handshake,
    title: 'Structured mentorship',
    description: 'Send mentorship requests, track pending invitations, and manage active mentor connections.',
  },
  {
    icon: MessageSquare,
    title: 'Real-time messaging',
    description: 'Communicate directly with your connections through instant conversations with message history.',
  },
  {
    icon: Briefcase,
    title: 'Career opportunities',
    description: 'Discover jobs, internships, freelance contracts, and volunteer roles shared by alumni.',
  },
  {
    icon: Users,
    title: 'Networking requests',
    description: 'Build your professional circle by sending, accepting, and organizing connection requests.',
  },
  {
    icon: ShieldCheck,
    title: 'Privacy-first profiles',
    description: 'Private account details remain protected while public skills and career details help others connect.',
  },
];

const steps = [
  {
    step: '01',
    title: 'Create your profile',
    description: 'Register as a student or alumni and add your department, graduation year, and skills.',
  },
  {
    step: '02',
    title: 'Find relevant people',
    description: 'Browse the directory to connect with peers and alumni who share your career interests.',
  },
  {
    step: '03',
    title: 'Collaborate and grow',
    description: 'Exchange messages, request mentorship, and apply to opportunities posted by your community.',
  },
];

export default function LandingPage() {
  const { isAuthenticated } = useAuth();
  const currentYear = new Date().getFullYear();

  return (
    <div className="min-h-screen bg-ivory text-charcoal flex flex-col">
      {/* Minimal Header */}
      <header className="bg-ivory border-b border-outline-variant sticky top-0 z-30">
        <div className="max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-sage-dark flex items-center justify-center shrink-0">
              <GraduationCap size={20} className="text-white" aria-hidden="true" />
            </div>
            <span className="font-display font-semibold text-lg text-charcoal tracking-tight">
              AlumniSphere
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm text-on-surface-variant" aria-label="Landing navigation">
            <a href="#features" className="hover:text-charcoal transition-colors">Features</a>
            <a href="#how-it-works" className="hover:text-charcoal transition-colors">How it works</a>
          </nav>

          <div className="flex items-center gap-2.5">
            {isAuthenticated ? (
              <Link to="/dashboard">
                <Button size="md">
                  Go to dashboard <ArrowRight size={16} aria-hidden="true" />
                </Button>
              </Link>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="ghost" size="md">Sign in</Button>
                </Link>
                <Link to="/register">
                  <Button variant="primary" size="md">Create account</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
          <div className="max-w-2xl">
            <p className="text-xs font-medium uppercase tracking-wider text-sage-dark mb-4">
              Alumni networking & mentorship platform
            </p>
            <h1 className="text-4xl sm:text-5xl font-display font-semibold text-charcoal leading-[1.12] tracking-tight">
              A calm space for students and alumni to connect.
            </h1>
            <p className="mt-5 text-base sm:text-lg text-on-surface-variant leading-relaxed">
              AlumniSphere brings together university students and graduates for direct networking,
              structured mentorship requests, real-time messaging, and career opportunities.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              {isAuthenticated ? (
                <Link to="/dashboard">
                  <Button size="lg">
                    Open dashboard <ArrowRight size={16} aria-hidden="true" />
                  </Button>
                </Link>
              ) : (
                <>
                  <Link to="/register">
                    <Button size="lg">
                      Get started <ArrowRight size={16} aria-hidden="true" />
                    </Button>
                  </Link>
                  <Link to="/login">
                    <Button variant="secondary" size="lg">
                      Sign in
                    </Button>
                  </Link>
                </>
              )}
            </div>
          </div>
        </section>

        {/* Capabilities */}
        <section id="features" className="border-t border-outline-variant bg-surface-low/60">
          <div className="max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
            <div className="max-w-xl mb-10">
              <h2 className="text-2xl sm:text-3xl font-display font-semibold text-charcoal tracking-tight">
                Core platform capabilities
              </h2>
              <p className="mt-2 text-sm sm:text-base text-on-surface-variant leading-relaxed">
                Everything included in the platform is backed by live accounts, real connections, and persistent conversations.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {capabilities.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="bg-white border border-outline-variant rounded-xl p-6"
                  >
                    <div className="w-10 h-10 rounded-lg bg-beige flex items-center justify-center mb-4">
                      <Icon size={18} className="text-sage-dark" aria-hidden="true" />
                    </div>
                    <h3 className="text-base font-display font-semibold text-charcoal">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm text-on-surface-variant leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="border-t border-outline-variant">
          <div className="max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
            <div className="max-w-xl mb-10">
              <h2 className="text-2xl sm:text-3xl font-display font-semibold text-charcoal tracking-tight">
                How it works
              </h2>
              <p className="mt-2 text-sm sm:text-base text-on-surface-variant leading-relaxed">
                Three straightforward steps to start building meaningful academic and career connections.
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-5">
              {steps.map((item) => (
                <div
                  key={item.step}
                  className="bg-white border border-outline-variant rounded-xl p-6"
                >
                  <span className="font-mono text-xs font-medium text-sage-dark">
                    {item.step}
                  </span>
                  <h3 className="mt-3 text-base font-display font-semibold text-charcoal">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm text-on-surface-variant leading-relaxed">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Simple CTA */}
        <section className="border-t border-outline-variant">
          <div className="max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8 py-16">
            <div className="bg-beige border border-outline-variant rounded-xl p-8 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="max-w-xl">
                <h2 className="text-2xl font-display font-semibold text-charcoal tracking-tight">
                  Ready to join your alumni community?
                </h2>
                <p className="mt-2 text-sm text-on-surface-variant leading-relaxed">
                  Register as a student or alumni to discover peers, exchange messages, and share opportunities.
                </p>
              </div>
              <div className="shrink-0">
                <Link to={isAuthenticated ? '/dashboard' : '/register'}>
                  <Button size="lg">
                    {isAuthenticated ? 'Go to dashboard' : 'Create an account'}{' '}
                    <ArrowRight size={16} aria-hidden="true" />
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-outline-variant bg-ivory">
        <div className="max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-on-surface-variant">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-md bg-sage-dark flex items-center justify-center">
              <GraduationCap size={14} className="text-white" aria-hidden="true" />
            </div>
            <span className="font-display font-semibold text-charcoal">AlumniSphere</span>
          </div>
          <p>© {currentYear} AlumniSphere Platform</p>
          <div className="flex items-center gap-4">
            <Link to="/login" className="hover:text-charcoal transition-colors">Sign in</Link>
            <Link to="/register" className="hover:text-charcoal transition-colors">Create account</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
