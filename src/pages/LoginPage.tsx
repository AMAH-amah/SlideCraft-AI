import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Loader2, LogIn, UserPlus, Check, X, ShieldCheck, KeyRound } from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore';
import { useAppStore } from '../store/useAppStore';
import {
  login as loginApi,
  register as registerApi,
  verifyEmail as verifyEmailApi,
  resendCode as resendCodeApi,
  forgotPassword as forgotPasswordApi,
  resetPassword as resetPasswordApi,
} from '../services/authApi';
import { createProjectOnServer } from '../services/api';
import { useToast } from '../components/Toast';

// ── قواعد قوة كلمة المرور ────────────────────────────────────────────────
const passwordRules = [
  { label: '8 أحرف على الأقل', test: (p: string) => p.length >= 8 },
  { label: 'حرف كبير (A-Z)', test: (p: string) => /[A-Z]/.test(p) },
  { label: 'حرف صغير (a-z)', test: (p: string) => /[a-z]/.test(p) },
  { label: 'رقم (0-9)', test: (p: string) => /[0-9]/.test(p) },
  { label: 'رمز مميز (!@#$...)', test: (p: string) => /[^a-zA-Z0-9]/.test(p) },
];

type ViewMode = 'auth' | 'verify' | 'forgot' | 'reset';

export default function LoginPage() {
  const [view, setView] = useState<ViewMode>('auth');
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isMigrating, setIsMigrating] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);

  // ── حالة شاشة التحقق من الرمز (تفعيل الحساب) ───────────────────────────
  const [verificationEmail, setVerificationEmail] = useState('');
  const [code, setCode] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  // ── حالة شاشتي نسيت كلمة المرور / إعادة التعيين ─────────────────────────
  const [forgotEmail, setForgotEmail] = useState('');
  const [isSendingReset, setIsSendingReset] = useState(false);
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newPasswordFocused, setNewPasswordFocused] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);

  const { setAuth } = useAuthStore();
  const { loadAllProjects } = useAppStore();
  const toast = useToast();

  const isPasswordValid = passwordRules.every(rule => rule.test(password));
  const showPasswordHints = !isLogin && (passwordFocused || password.length > 0);

  const isNewPasswordValid = passwordRules.every(rule => rule.test(newPassword));
  const showNewPasswordHints = newPasswordFocused || newPassword.length > 0;

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown(resendCooldown - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const handleMigration = async () => {
    const localDataStr = localStorage.getItem('pitchforge-v2-storage');
    if (!localDataStr) return;

    try {
      setIsMigrating(true);
      const localData = JSON.parse(localDataStr);
      if (localData?.state?.projects && Array.isArray(localData.state.projects)) {
        const projects = localData.state.projects;
        let migratedCount = 0;

        for (const proj of projects) {
          try {
            await createProjectOnServer(proj);
            migratedCount++;
          } catch (e) {
            console.error('Failed to migrate project:', proj.name, e);
          }
        }

        if (migratedCount > 0) {
          toast.success('Presentations Migrated', `Successfully imported ${migratedCount} presentation(s) from your browser.`);
          localStorage.removeItem('pitchforge-v2-storage');
        }
      }
    } catch (e) {
      console.error('Migration error:', e);
    } finally {
      setIsMigrating(false);
    }
  };

  const completeLogin = async (userData: any, token: string) => {
    setAuth(userData, token);
    setTimeout(async () => {
      await handleMigration();
      await loadAllProjects();
    }, 100);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isLogin && !isPasswordValid) {
      toast.error('كلمة المرور ضعيفة', 'يرجى استيفاء جميع الشروط الموضحة أسفل الحقل.');
      return;
    }

    setIsLoading(true);

    try {
      if (isLogin) {
        const data = await loginApi(email, password);
        toast.success('Welcome back!');
        await completeLogin(data.user, data.token);
      } else {
        const data = await registerApi(email, password);
        if (data.needsVerification) {
          setVerificationEmail(data.email);
          setView('verify');
          setResendCooldown(60);
          toast.success('تم إرسال رمز التحقق', 'تحقق من بريدك الإلكتروني وأدخل الرمز المكوّن من 6 أرقام.');
        }
      }
    } catch (error: any) {
      const errData = error.response?.data;

      if (errData?.needsVerification) {
        setVerificationEmail(errData.email);
        setView('verify');
        setResendCooldown(60);
        toast.error('الحساب غير مُفعَّل', 'يرجى إدخال رمز التحقق المُرسل إلى بريدك.');
        return;
      }

      toast.error(
        isLogin ? 'Login failed' : 'Registration failed',
        errData?.error || errData?.details || 'An unexpected error occurred'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.length !== 6) {
      toast.error('رمز غير صالح', 'الرمز يجب أن يتكون من 6 أرقام.');
      return;
    }

    setIsVerifying(true);
    try {
      const data = await verifyEmailApi(verificationEmail, code);
      toast.success('تم تفعيل الحساب بنجاح!');
      await completeLogin(data.user, data.token);
    } catch (error: any) {
      toast.error('فشل التحقق', error.response?.data?.error || 'رمز غير صحيح أو منتهي الصلاحية');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0) return;
    setIsResending(true);
    try {
      await resendCodeApi(verificationEmail);
      toast.success('تم إرسال رمز جديد', 'تحقق من بريدك الإلكتروني.');
      setResendCooldown(60);
    } catch (error: any) {
      toast.error('فشل إرسال الرمز', error.response?.data?.error || 'حاول مرة أخرى لاحقًا');
    } finally {
      setIsResending(false);
    }
  };

  // ── نسيت كلمة المرور: الخطوة 1 (طلب الرمز) ──────────────────────────────
  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSendingReset(true);
    try {
      await forgotPasswordApi(forgotEmail);
      toast.success('تم إرسال الرمز', 'إذا كان البريد مسجَّلًا لدينا، فستجد رمزًا في بريدك الوارد.');
      setView('reset');
    } catch (error: any) {
      toast.error('حدث خطأ', error.response?.data?.error || 'حاول مرة أخرى لاحقًا');
    } finally {
      setIsSendingReset(false);
    }
  };

  // ── نسيت كلمة المرور: الخطوة 2 (تأكيد الرمز + كلمة مرور جديدة) ──────────
  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resetCode.length !== 6) {
      toast.error('رمز غير صالح', 'الرمز يجب أن يتكون من 6 أرقام.');
      return;
    }
    if (!isNewPasswordValid) {
      toast.error('كلمة المرور ضعيفة', 'يرجى استيفاء جميع الشروط الموضحة أسفل الحقل.');
      return;
    }

    setIsResettingPassword(true);
    try {
      await resetPasswordApi(forgotEmail, resetCode, newPassword);
      toast.success('تم تغيير كلمة المرور بنجاح!', 'يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة.');
      setView('auth');
      setIsLogin(true);
      setEmail(forgotEmail);
      setPassword('');
      setForgotEmail('');
      setResetCode('');
      setNewPassword('');
    } catch (error: any) {
      toast.error('فشلت العملية', error.response?.data?.error || error.response?.data?.details || 'حاول مرة أخرى');
    } finally {
      setIsResettingPassword(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-base p-4">
      {/* Background elements */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-blue-600/10 rounded-full blur-[160px]" />
        <div className="absolute bottom-0 right-1/4 w-80 h-80 bg-purple-600/10 rounded-full blur-[160px]" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md relative z-10"
      >
        <AnimatePresence mode="wait">
          {view === 'verify' ? (
            // ══════════════════════ شاشة تفعيل الحساب ══════════════════════
            <motion.div key="verify" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
              <div className="text-center mb-8">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-blue-600/10 text-blue-400 mb-4 border border-blue-500/20">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <h1 className="text-3xl font-bold text-primary mb-2">تحقق من بريدك</h1>
                <p className="text-secondary text-sm">
                  أرسلنا رمزًا مكوّنًا من 6 أرقام إلى <span className="text-blue-400 font-medium">{verificationEmail}</span>
                </p>
              </div>

              <div className="glass-card rounded-2xl p-6 md:p-8">
                <form onSubmit={handleVerify} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-secondary mb-1.5 uppercase tracking-wider">رمز التحقق</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                      className="w-full bg-surface border border-subtle focus:border-blue-500/50 rounded-xl px-4 py-3 text-center text-2xl tracking-[0.5em] font-mono text-primary outline-none transition-colors"
                      placeholder="000000"
                      autoFocus
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isVerifying || code.length !== 6}
                    className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 active:scale-[0.98] text-white rounded-xl font-semibold text-sm transition-all duration-150 shadow-lg shadow-blue-600/25 hover:shadow-xl hover:shadow-blue-500/40 disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 mt-2"
                  >
                    {isVerifying ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                    {isVerifying ? 'جارٍ التحقق...' : 'تفعيل الحساب'}
                  </button>
                </form>

                <div className="mt-6 flex flex-col items-center gap-3">
                  <button
                    type="button"
                    onClick={handleResend}
                    disabled={resendCooldown > 0 || isResending}
                    className="text-sm text-faint hover:text-primary active:opacity-70 transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {isResending ? 'جارٍ الإرسال...' : resendCooldown > 0 ? `إعادة الإرسال بعد ${resendCooldown} ثانية` : 'لم يصلك الرمز؟ إعادة الإرسال'}
                  </button>

                  <button
                    type="button"
                    onClick={() => { setView('auth'); setCode(''); }}
                    className="text-xs text-faint hover:text-primary transition-colors duration-150"
                  >
                    ← الرجوع لتسجيل الدخول
                  </button>
                </div>
              </div>
            </motion.div>
          ) : view === 'forgot' ? (
            // ══════════════════════ شاشة نسيت كلمة المرور (الخطوة 1) ══════════════════════
            <motion.div key="forgot" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
              <div className="text-center mb-8">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-blue-600/10 text-blue-400 mb-4 border border-blue-500/20">
                  <KeyRound className="w-6 h-6" />
                </div>
                <h1 className="text-3xl font-bold text-primary mb-2">استعادة كلمة المرور</h1>
                <p className="text-secondary text-sm">أدخل بريدك الإلكتروني وسنرسل لك رمزًا لإعادة تعيين كلمة المرور</p>
              </div>

              <div className="glass-card rounded-2xl p-6 md:p-8">
                <form onSubmit={handleForgotSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-secondary mb-1.5 uppercase tracking-wider">Email Address</label>
                    <input
                      type="email"
                      required
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      className="w-full bg-surface border border-subtle focus:border-blue-500/50 rounded-xl px-4 py-3 text-sm text-primary outline-none transition-colors"
                      placeholder="you@example.com"
                      autoFocus
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSendingReset}
                    className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 active:scale-[0.98] text-white rounded-xl font-semibold text-sm transition-all duration-150 shadow-lg shadow-blue-600/25 hover:shadow-xl hover:shadow-blue-500/40 disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 mt-2"
                  >
                    {isSendingReset ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                    {isSendingReset ? 'جارٍ الإرسال...' : 'إرسال رمز الاستعادة'}
                  </button>
                </form>

                <div className="mt-6 flex flex-col items-center gap-3">
                  <button
                    type="button"
                    onClick={() => { setView('auth'); setForgotEmail(''); }}
                    className="text-xs text-faint hover:text-primary transition-colors duration-150"
                  >
                    ← الرجوع لتسجيل الدخول
                  </button>
                </div>
              </div>
            </motion.div>
          ) : view === 'reset' ? (
            // ══════════════════════ شاشة إعادة تعيين كلمة المرور (الخطوة 2) ══════════════════════
            <motion.div key="reset" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
              <div className="text-center mb-8">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-blue-600/10 text-blue-400 mb-4 border border-blue-500/20">
                  <KeyRound className="w-6 h-6" />
                </div>
                <h1 className="text-3xl font-bold text-primary mb-2">تعيين كلمة مرور جديدة</h1>
                <p className="text-secondary text-sm">
                  أدخل الرمز المُرسل إلى <span className="text-blue-400 font-medium">{forgotEmail}</span> مع كلمة المرور الجديدة
                </p>
              </div>

              <div className="glass-card rounded-2xl p-6 md:p-8">
                <form onSubmit={handleResetSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-secondary mb-1.5 uppercase tracking-wider">رمز التحقق</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value.replace(/\D/g, ''))}
                      className="w-full bg-surface border border-subtle focus:border-blue-500/50 rounded-xl px-4 py-3 text-center text-2xl tracking-[0.5em] font-mono text-primary outline-none transition-colors"
                      placeholder="000000"
                      autoFocus
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-secondary mb-1.5 uppercase tracking-wider">كلمة المرور الجديدة</label>
                    <input
                      type="password"
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      onFocus={() => setNewPasswordFocused(true)}
                      onBlur={() => setNewPasswordFocused(false)}
                      className="w-full bg-surface border border-subtle focus:border-blue-500/50 rounded-xl px-4 py-3 text-sm text-primary outline-none transition-colors"
                      placeholder="••••••••"
                    />

                    <AnimatePresence>
                      {showNewPasswordHints && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          className="overflow-hidden"
                        >
                          <div className="mt-3 p-3 rounded-xl bg-surface/50 border border-subtle space-y-1.5">
                            {passwordRules.map((rule) => {
                              const passed = rule.test(newPassword);
                              return (
                                <div key={rule.label} className="flex items-center gap-2 text-xs">
                                  {passed ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                  ) : (
                                    <X className="w-3.5 h-3.5 text-faint shrink-0" />
                                  )}
                                  <span className={passed ? 'text-emerald-400' : 'text-faint'}>{rule.label}</span>
                                </div>
                              );
                            })}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  <button
                    type="submit"
                    disabled={isResettingPassword || resetCode.length !== 6 || !isNewPasswordValid}
                    className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 active:scale-[0.98] text-white rounded-xl font-semibold text-sm transition-all duration-150 shadow-lg shadow-blue-600/25 hover:shadow-xl hover:shadow-blue-500/40 disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 mt-2"
                  >
                    {isResettingPassword ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                    {isResettingPassword ? 'جارٍ الحفظ...' : 'تعيين كلمة المرور'}
                  </button>
                </form>

                <div className="mt-6 flex flex-col items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setView('forgot')}
                    className="text-sm text-faint hover:text-primary active:opacity-70 transition-colors duration-150"
                  >
                    لم يصلك الرمز؟ العودة لإعادة الإرسال
                  </button>
                  <button
                    type="button"
                    onClick={() => { setView('auth'); setForgotEmail(''); setResetCode(''); setNewPassword(''); }}
                    className="text-xs text-faint hover:text-primary transition-colors duration-150"
                  >
                    ← الرجوع لتسجيل الدخول
                  </button>
                </div>
              </div>
            </motion.div>
          ) : (
            // ══════════════════════ شاشة تسجيل الدخول / إنشاء حساب ══════════════════════
            <motion.div key="auth" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }}>
              <div className="text-center mb-8">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-blue-600/10 text-blue-400 mb-4 border border-blue-500/20">
                  <Sparkles className="w-6 h-6" />
                </div>
                <h1 className="text-3xl font-bold text-primary mb-2">SlideCraft AI</h1>
                <p className="text-secondary text-sm">
                  {isLogin ? 'Sign in to access your presentations' : 'Create an account to start forging'}
                </p>
              </div>

              <div className="glass-card rounded-2xl p-6 md:p-8">
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-secondary mb-1.5 uppercase tracking-wider">Email Address</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full bg-surface border border-subtle focus:border-blue-500/50 rounded-xl px-4 py-3 text-sm text-primary outline-none transition-colors"
                      placeholder="you@example.com"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-semibold text-secondary uppercase tracking-wider">Password</label>
                      {isLogin && (
                        <button
                          type="button"
                          onClick={() => { setView('forgot'); setForgotEmail(email); }}
                          className="text-[11px] text-blue-400 hover:text-blue-300 transition-colors duration-150"
                        >
                          نسيت كلمة المرور؟
                        </button>
                      )}
                    </div>
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      onFocus={() => setPasswordFocused(true)}
                      onBlur={() => setPasswordFocused(false)}
                      className="w-full bg-surface border border-subtle focus:border-blue-500/50 rounded-xl px-4 py-3 text-sm text-primary outline-none transition-colors"
                      placeholder="••••••••"
                    />

                    <AnimatePresence>
                      {showPasswordHints && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          className="overflow-hidden"
                        >
                          <div className="mt-3 p-3 rounded-xl bg-surface/50 border border-subtle space-y-1.5">
                            {passwordRules.map((rule) => {
                              const passed = rule.test(password);
                              return (
                                <div key={rule.label} className="flex items-center gap-2 text-xs">
                                  {passed ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                  ) : (
                                    <X className="w-3.5 h-3.5 text-faint shrink-0" />
                                  )}
                                  <span className={passed ? 'text-emerald-400' : 'text-faint'}>{rule.label}</span>
                                </div>
                              );
                            })}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading || isMigrating || (!isLogin && !isPasswordValid)}
                    className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 active:scale-[0.98] text-white rounded-xl font-semibold text-sm transition-all duration-150 shadow-lg shadow-blue-600/25 hover:shadow-xl hover:shadow-blue-500/40 disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 mt-2"
                  >
                    {isLoading || isMigrating ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : isLogin ? (
                      <LogIn className="w-4 h-4" />
                    ) : (
                      <UserPlus className="w-4 h-4" />
                    )}
                    {isMigrating ? 'Migrating data...' : isLoading ? 'Please wait...' : isLogin ? 'Sign In' : 'Create Account'}
                  </button>
                </form>

                <div className="mt-6 text-center">
                  <button
                    type="button"
                    onClick={() => setIsLogin(!isLogin)}
                    className="text-sm text-faint hover:text-primary active:opacity-70 transition-colors duration-150"
                  >
                    {isLogin ? "Don't have an account? Sign up" : "Already have an account? Sign in"}
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}