import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Award,
  ArrowRight,
  ArrowLeft,
  GraduationCap,
} from 'lucide-react';
import { useAuth } from '../context/contexts';
import Input from '../components/ui/Input';
import Button from '../components/ui/Button';
import TurnstileWidget from '../components/ui/TurnstileWidget';
import toast from 'react-hot-toast';

const SKILLS_OPTIONS = [
  'React', 'Node.js', 'Python', 'JavaScript', 'TypeScript', 'Java', 'Machine Learning', 'UI/UX', 'Figma',
  'Data Analytics', 'SQL', 'MongoDB', 'AWS', 'Product Management', 'Agile', 'System Design', 'TensorFlow', 'Deep Learning',
  'AutoCAD', 'SolidWorks', 'Thermodynamics', 'VLSI Design', 'Embedded Systems', 'IoT', 'C++',
];

const STEP_LABELS = ['Role & account', 'Academic details', 'Skills & industry'];

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [errors, setErrors] = useState({});
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    role: 'student',
    headline: '',
    course: '',
    skills: [],
    industry: '',
    graduationYear: '',
  });

  const handleSkillToggle = (skill) => {
    setForm((prev) => ({
      ...prev,
      skills: prev.skills.includes(skill)
        ? prev.skills.filter((s) => s !== skill)
        : [...prev.skills, skill],
    }));
  };

  const validateStep1 = () => {
    const nextErrors = {};
    if (!form.name.trim()) nextErrors.name = 'Full name is required';
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!form.email.trim()) {
      nextErrors.email = 'Email address is required';
    } else if (!emailRegex.test(form.email.trim())) {
      nextErrors.email = 'Please enter a valid email address';
    }
    if (!form.password) {
      nextErrors.password = 'Password is required';
    } else if (form.password.length < 6) {
      nextErrors.password = 'Password must be at least 6 characters long';
    }
    if (!form.confirmPassword) {
      nextErrors.confirmPassword = 'Please confirm your password';
    } else if (form.password !== form.confirmPassword) {
      nextErrors.confirmPassword = 'Passwords do not match';
    }

    setErrors(nextErrors);
    const firstError = Object.values(nextErrors)[0];
    if (firstError) {
      toast.error(firstError);
      return false;
    }
    return true;
  };

  const handleSubmit = async () => {
    if (!validateStep1()) {
      setStep(1);
      return;
    }
    setLoading(true);
    try {
      await register({
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        password: form.password,
        role: form.role,
        headline: form.headline.trim() || `${form.role === 'alumni' ? 'Alumni' : 'Student'} at AlumniSphere`,
        course: form.course.trim(),
        skills: form.skills,
        industry: form.industry.trim(),
        ...(turnstileToken ? { turnstileToken } : {}),
        graduationYear: form.graduationYear ? parseInt(form.graduationYear, 10) : undefined,
      });
      navigate('/dashboard');
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Registration failed');
      setTurnstileToken('');
      setTurnstileResetKey((k) => k + 1);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-ivory text-charcoal flex flex-col">
      {/* Minimal Top Bar */}
      <header className="max-w-[1120px] w-full mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-sage-dark flex items-center justify-center shrink-0">
            <GraduationCap size={18} className="text-white" aria-hidden="true" />
          </div>
          <span className="font-display font-semibold text-base text-charcoal tracking-tight">
            AlumniSphere
          </span>
        </Link>
        <Link
          to="/login"
          className="text-sm font-medium text-charcoal hover:text-sage-dark transition-colors"
        >
          Sign in
        </Link>
      </header>

      {/* Centered Multi-Step Registration Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-xl bg-white border border-outline-variant rounded-xl p-6 sm:p-8">
          {/* Step Header & Progress */}
          <div className="flex items-center justify-between gap-4 mb-3">
            <p className="text-xs font-medium text-on-surface-variant">
              Step {step} of 3 — {STEP_LABELS[step - 1]}
            </p>
            <div className="flex items-center gap-1.5" aria-hidden="true">
              {[1, 2, 3].map((s) => (
                <div
                  key={s}
                  className={`h-1.5 w-7 rounded-full transition-colors ${
                    s <= step ? 'bg-sage-dark' : 'bg-beige'
                  }`}
                />
              ))}
            </div>
          </div>

          <h1 className="text-2xl font-display font-semibold text-charcoal tracking-tight">
            Create your AlumniSphere account
          </h1>
          <p className="text-sm text-on-surface-variant mt-1.5 leading-relaxed">
            Select your role and complete your profile to join the network.
          </p>

          <form
            noValidate
            className="mt-6"
            onSubmit={(e) => {
              e.preventDefault();
              if (step === 1) {
                if (validateStep1()) setStep(2);
              } else if (step === 2) {
                setStep(3);
              } else {
                handleSubmit();
              }
            }}
          >
            {step === 1 && (
              <div className="space-y-4">
                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium text-charcoal">I am registering as</legend>
                  <div className="grid sm:grid-cols-2 gap-3">
                    {[
                      {
                        role: 'student',
                        icon: BookOpen,
                        label: 'Student',
                        desc: 'Currently enrolled and seeking mentorship or connections',
                      },
                      {
                        role: 'alumni',
                        icon: Award,
                        label: 'Alumni',
                        desc: 'Graduate looking to connect, mentor, or share opportunities',
                      },
                    ].map((opt) => {
                      const Icon = opt.icon;
                      const selected = form.role === opt.role;
                      return (
                        <button
                          key={opt.role}
                          type="button"
                          onClick={() => setForm({ ...form, role: opt.role })}
                          aria-pressed={selected}
                          className={`p-4 rounded-xl border text-left transition-colors ${
                            selected
                              ? 'bg-sage-light/45 border-sage-dark'
                              : 'bg-white border-outline-variant hover:border-sage'
                          }`}
                        >
                          <Icon
                            size={18}
                            className={selected ? 'text-sage-dark' : 'text-on-surface-variant'}
                            aria-hidden="true"
                          />
                          <p className="mt-2.5 text-sm font-semibold text-charcoal">{opt.label}</p>
                          <p className="mt-1 text-xs text-on-surface-variant leading-relaxed">
                            {opt.desc}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                <Input
                  id="register-name"
                  name="name"
                  label="Full name *"
                  placeholder="Enter your full name"
                  autoComplete="name"
                  value={form.name}
                  error={errors.name}
                  onChange={(e) => {
                    setForm({ ...form, name: e.target.value });
                    if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                  }}
                  required
                />

                <Input
                  id="register-email"
                  name="email"
                  label="Email address *"
                  type="email"
                  placeholder="Enter your email address"
                  autoComplete="email"
                  value={form.email}
                  error={errors.email}
                  onChange={(e) => {
                    setForm({ ...form, email: e.target.value });
                    if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                  }}
                  required
                />

                <div className="grid sm:grid-cols-2 gap-4">
                  <Input
                    id="register-password"
                    name="password"
                    label="Password *"
                    type="password"
                    placeholder="Create a password"
                    autoComplete="new-password"
                    value={form.password}
                    error={errors.password}
                    onChange={(e) => {
                      setForm({ ...form, password: e.target.value });
                      if (errors.password || errors.confirmPassword) {
                        setErrors((prev) => ({
                          ...prev,
                          password: undefined,
                          confirmPassword: undefined,
                        }));
                      }
                    }}
                    required
                  />
                  <Input
                    id="register-confirm-password"
                    name="confirmPassword"
                    label="Confirm password *"
                    type="password"
                    placeholder="Confirm your password"
                    autoComplete="new-password"
                    value={form.confirmPassword}
                    error={errors.confirmPassword}
                    onChange={(e) => {
                      setForm({ ...form, confirmPassword: e.target.value });
                      if (errors.confirmPassword) {
                        setErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                      }
                    }}
                    required
                  />
                </div>

                <div className="pt-2 flex justify-end">
                  <Button type="submit" size="lg" className="w-full sm:w-auto">
                    Continue to academic details <ArrowRight size={16} aria-hidden="true" />
                  </Button>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4">
                <Input
                  id="register-headline"
                  name="headline"
                  label="Headline or current role"
                  placeholder="Enter your current role or headline"
                  value={form.headline}
                  onChange={(e) => setForm({ ...form, headline: e.target.value })}
                />
                <Input
                  id="register-course"
                  name="course"
                  label="Course or major"
                  placeholder="Enter your course or major"
                  value={form.course}
                  onChange={(e) => setForm({ ...form, course: e.target.value })}
                />
                <Input
                  id="register-graduation-year"
                  name="graduationYear"
                  label="Graduation year"
                  type="number"
                  min="1950"
                  max="2100"
                  placeholder="Enter graduation year"
                  value={form.graduationYear}
                  onChange={(e) => setForm({ ...form, graduationYear: e.target.value })}
                />

                <div className="pt-2 flex items-center justify-between gap-3">
                  <Button type="button" variant="secondary" size="lg" onClick={() => setStep(1)}>
                    <ArrowLeft size={16} aria-hidden="true" /> Back
                  </Button>
                  <Button type="submit" size="lg">
                    Continue to skills <ArrowRight size={16} aria-hidden="true" />
                  </Button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-5">
                <div className="space-y-2">
                  <p className="text-sm font-medium text-charcoal">
                    Select skills (optional)
                  </p>
                  <div className="flex flex-wrap gap-2 max-h-56 overflow-y-auto p-3 rounded-lg bg-surface-low border border-outline-variant">
                    {SKILLS_OPTIONS.map((skill) => {
                      const selected = form.skills.includes(skill);
                      return (
                        <button
                          key={skill}
                          type="button"
                          onClick={() => handleSkillToggle(skill)}
                          aria-pressed={selected}
                          className={`px-3 py-1 rounded-md text-xs font-medium transition-colors border ${
                            selected
                              ? 'bg-sage-dark text-white border-sage-dark'
                              : 'bg-white text-charcoal border-outline-variant hover:border-sage'
                          }`}
                        >
                          {skill}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <Input
                  id="register-industry"
                  name="industry"
                  label="Industry"
                  placeholder="Enter your industry"
                  value={form.industry}
                  onChange={(e) => setForm({ ...form, industry: e.target.value })}
                />

                <TurnstileWidget action="register" resetKey={turnstileResetKey} onVerify={setTurnstileToken} />

                <div className="pt-2 flex items-center justify-between gap-3">
                  <Button type="button" variant="secondary" size="lg" onClick={() => setStep(2)}>
                    <ArrowLeft size={16} aria-hidden="true" /> Back
                  </Button>
                  <Button type="submit" loading={loading} size="lg">
                    Complete registration
                  </Button>
                </div>
              </div>
            )}
          </form>

          <div className="mt-6 pt-5 border-t border-outline-variant text-center text-xs text-on-surface-variant">
            Already have an account?{' '}
            <Link to="/login" className="font-medium text-sage-dark hover:underline">
              Sign in
            </Link>
          </div>
        </div>
      </main>

      {/* Subtle Footer */}
      <footer className="max-w-[1120px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-on-surface-variant">
        <span>AlumniSphere Platform</span>
        <span>University community</span>
      </footer>
    </div>
  );
}
