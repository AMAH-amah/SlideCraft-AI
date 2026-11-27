import express from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import path from 'path';
import { readJSON, writeJSON, ensureDir, dataPath } from '../fileStore.js';
import { generateToken, verifyToken } from '../middleware/auth.js';
import { sendVerificationEmail, sendAccountExistsNotice, sendPasswordResetEmail } from '../mailer.js';

const router = express.Router();
const USERS_FILE = path.join(dataPath, 'users.json');

const getUsers = async () => await readJSON(USERS_FILE, []);
const saveUsers = async (users) => await writeJSON(USERS_FILE, users);

const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

const validatePasswordStrength = (password) => {
  const errors = [];
  if (password.length < 8) errors.push('8 أحرف على الأقل');
  if (!/[a-z]/.test(password)) errors.push('حرف صغير واحد على الأقل (a-z)');
  if (!/[A-Z]/.test(password)) errors.push('حرف كبير واحد على الأقل (A-Z)');
  if (!/[0-9]/.test(password)) errors.push('رقم واحد على الأقل (0-9)');
  if (!/[^a-zA-Z0-9]/.test(password)) errors.push('رمز مميز واحد على الأقل (!@#$%...)');
  return errors;
};

const generateOTP = () => Math.floor(100000 + Math.random() * 900000).toString();
const OTP_EXPIRY_MS = 10 * 60 * 1000;

// ── تجزئة (hash) رمز OTP قبل تخزينه — لا نحتفظ بالرمز الصريح أبدًا ────────
const hashOTP = (code) => crypto.createHash('sha256').update(code).digest('hex');

const authAttempts = new Map();
const AUTH_WINDOW = 15 * 60 * 1000;
const AUTH_MAX = 5;

function authRateLimit(req, res, next) {
  const key = `${req.ip}:${(req.body?.email || '').toLowerCase()}`;
  const now = Date.now();
  const entry = authAttempts.get(key);

  if (!entry || now - entry.start > AUTH_WINDOW) {
    authAttempts.set(key, { start: now, count: 1 });
    return next();
  }
  entry.count++;
  if (entry.count > AUTH_MAX) {
    return res.status(429).json({ error: 'محاولات كثيرة جدًا. الرجاء المحاولة بعد 15 دقيقة.' });
  }
  next();
}

const otpSendAttempts = new Map();
const OTP_SEND_WINDOW = 60 * 1000;
function otpSendRateLimit(req, res, next) {
  const key = (req.body?.email || '').toLowerCase();
  const now = Date.now();
  const last = otpSendAttempts.get(key);
  if (last && now - last < OTP_SEND_WINDOW) {
    return res.status(429).json({ error: 'يرجى الانتظار قليلًا قبل طلب رمز جديد.' });
  }
  otpSendAttempts.set(key, now);
  next();
}

const writeLocks = new Set();
const USERS_LOCK_KEY = 'users-file';
const acquireLock = async (key) => {
  while (writeLocks.has(key)) {
    await new Promise(resolve => setTimeout(resolve, 30));
  }
  writeLocks.add(key);
};
const releaseLock = (key) => writeLocks.delete(key);

router.post('/register', authRateLimit, otpSendRateLimit, async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) return res.status(400).json({ error: 'Email and password required' });

    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'صيغة البريد الإلكتروني غير صحيحة' });
    }

    const passwordErrors = validatePasswordStrength(password);
    if (passwordErrors.length > 0) {
      return res.status(400).json({
        error: 'كلمة المرور ضعيفة',
        details: `يجب أن تحتوي كلمة المرور على: ${passwordErrors.join('، ')}`
      });
    }

    const normalizedEmail = email.toLowerCase().trim();

    let action;
    let otp;

    await acquireLock(USERS_LOCK_KEY);
    try {
      const users = await getUsers();
      const existingUser = users.find(u => u.email === normalizedEmail);

      if (existingUser && existingUser.verified) {
        action = 'exists_verified';
      } else {
        const salt = await bcrypt.genSalt(10);
        const passwordHash = await bcrypt.hash(password, salt);
        otp = generateOTP();
        const otpExpires = Date.now() + OTP_EXPIRY_MS;

        if (existingUser) {
          existingUser.passwordHash = passwordHash;
          existingUser.verificationCodeHash = hashOTP(otp);
          existingUser.verificationExpires = otpExpires;
          await saveUsers(users);
          action = 'updated_unverified';
        } else {
          const newUser = {
            id: crypto.randomUUID(),
            email: normalizedEmail,
            passwordHash,
            verified: false,
            verificationCodeHash: hashOTP(otp),
            verificationExpires: otpExpires,
            createdAt: Date.now()
          };
          users.push(newUser);
          await saveUsers(users);

          const userProjectsDir = path.join(dataPath, 'projects', newUser.id);
          await ensureDir(userProjectsDir);
          await writeJSON(path.join(userProjectsDir, 'index.json'), []);
          action = 'created';
        }
      }
    } finally {
      releaseLock(USERS_LOCK_KEY);
    }

    if (action === 'exists_verified') {
      try {
        await sendAccountExistsNotice(normalizedEmail);
      } catch (mailError) {
        console.error('Failed to send account-exists notice:', mailError.message);
      }
    } else {
      try {
        await sendVerificationEmail(normalizedEmail, otp);
      } catch (mailError) {
        console.error('Failed to send verification email:', mailError.message);
        return res.status(500).json({ error: 'تعذر إرسال رمز التحقق. تحقق من صحة البريد الإلكتروني.' });
      }
    }

    res.status(201).json({ needsVerification: true, email: normalizedEmail });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Server error during registration' });
  }
});

router.post('/verify-email', authRateLimit, async (req, res) => {
  try {
    const { email, code } = req.body || {};
    if (!email || !code) return res.status(400).json({ error: 'Email and code required' });

    const normalizedEmail = email.toLowerCase().trim();
    const incomingHash = hashOTP(code);

    await acquireLock(USERS_LOCK_KEY);
    let result;
    try {
      const users = await getUsers();
      const user = users.find(u => u.email === normalizedEmail);

      if (!user) { result = { status: 404, body: { error: 'المستخدم غير موجود' } }; }
      else if (user.verified) { result = { status: 400, body: { error: 'الحساب مُفعَّل بالفعل' } }; }
      else if (!user.verificationCodeHash || user.verificationCodeHash !== incomingHash) {
        result = { status: 400, body: { error: 'رمز التحقق غير صحيح' } };
      } else if (Date.now() > user.verificationExpires) {
        result = { status: 400, body: { error: 'انتهت صلاحية الرمز. اطلب رمزًا جديدًا.' } };
      } else {
        user.verified = true;
        delete user.verificationCodeHash;
        delete user.verificationExpires;
        await saveUsers(users);
        const token = generateToken({ userId: user.id, email: user.email });
        result = { status: 200, body: { token, user: { id: user.id, email: user.email } } };
      }
    } finally {
      releaseLock(USERS_LOCK_KEY);
    }

    res.status(result.status).json(result.body);
  } catch (error) {
    console.error('Verification error:', error);
    res.status(500).json({ error: 'Server error during verification' });
  }
});

router.post('/resend-code', otpSendRateLimit, async (req, res) => {
  try {
    const { email } = req.body || {};
    if (!email) return res.status(400).json({ error: 'Email required' });

    const normalizedEmail = email.toLowerCase().trim();
    let otp;
    let errorResult;

    await acquireLock(USERS_LOCK_KEY);
    try {
      const users = await getUsers();
      const user = users.find(u => u.email === normalizedEmail);

      if (!user) { errorResult = { status: 404, body: { error: 'المستخدم غير موجود' } }; }
      else if (user.verified) { errorResult = { status: 400, body: { error: 'الحساب مُفعَّل بالفعل' } }; }
      else {
        otp = generateOTP();
        user.verificationCodeHash = hashOTP(otp);
        user.verificationExpires = Date.now() + OTP_EXPIRY_MS;
        await saveUsers(users);
      }
    } finally {
      releaseLock(USERS_LOCK_KEY);
    }

    if (errorResult) return res.status(errorResult.status).json(errorResult.body);

    await sendVerificationEmail(normalizedEmail, otp);
    res.json({ success: true });
  } catch (error) {
    console.error('Resend code error:', error);
    res.status(500).json({ error: 'تعذر إرسال الرمز' });
  }
});

router.post('/login', authRateLimit, async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) return res.status(400).json({ error: 'Email and password required' });

    const normalizedEmail = email.toLowerCase().trim();
    const users = await getUsers();
    const user = users.find(u => u.email === normalizedEmail);

    if (!user || !user.passwordHash || !user.id) return res.status(401).json({ error: 'Invalid credentials' });

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) return res.status(401).json({ error: 'Invalid credentials' });

    if (!user.verified) {
      return res.status(403).json({ error: 'يرجى تفعيل حسابك أولاً', needsVerification: true, email: user.email });
    }

    const token = generateToken({ userId: user.id, email: user.email });
    res.json({ token, user: { id: user.id, email: user.email } });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Server error during login' });
  }
});

router.post('/forgot-password', otpSendRateLimit, async (req, res) => {
  try {
    const { email } = req.body || {};
    if (!email) return res.status(400).json({ error: 'Email required' });

    const normalizedEmail = email.toLowerCase().trim();
    let otp;
    let userExists = false;

    await acquireLock(USERS_LOCK_KEY);
    try {
      const users = await getUsers();
      const user = users.find(u => u.email === normalizedEmail && u.verified);

      if (user) {
        userExists = true;
        otp = generateOTP();
        user.resetCodeHash = hashOTP(otp);
        user.resetExpires = Date.now() + OTP_EXPIRY_MS;
        await saveUsers(users);
      }
    } finally {
      releaseLock(USERS_LOCK_KEY);
    }

    if (userExists) {
      try {
        await sendPasswordResetEmail(normalizedEmail, otp);
      } catch (mailError) {
        console.error('Failed to send password reset email:', mailError.message);
      }
    }

    res.json({ success: true, message: 'إذا كان البريد مسجَّلًا لدينا، فقد أُرسل رمز إعادة التعيين إليه.' });
  } catch (error) {
    console.error('Forgot password error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/reset-password', authRateLimit, async (req, res) => {
  try {
    const { email, code, newPassword } = req.body || {};
    if (!email || !code || !newPassword) {
      return res.status(400).json({ error: 'Email, code and new password are required' });
    }

    const passwordErrors = validatePasswordStrength(newPassword);
    if (passwordErrors.length > 0) {
      return res.status(400).json({
        error: 'كلمة المرور ضعيفة',
        details: `يجب أن تحتوي كلمة المرور على: ${passwordErrors.join('، ')}`
      });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const incomingHash = hashOTP(code);

    await acquireLock(USERS_LOCK_KEY);
    let result;
    try {
      const users = await getUsers();
      const user = users.find(u => u.email === normalizedEmail);

      if (!user || !user.resetCodeHash) {
        result = { status: 400, body: { error: 'رمز غير صالح أو منتهي الصلاحية' } };
      } else if (user.resetCodeHash !== incomingHash) {
        result = { status: 400, body: { error: 'رمز غير صحيح' } };
      } else if (Date.now() > user.resetExpires) {
        result = { status: 400, body: { error: 'انتهت صلاحية الرمز. اطلب رمزًا جديدًا.' } };
      } else {
        const salt = await bcrypt.genSalt(10);
        user.passwordHash = await bcrypt.hash(newPassword, salt);
        delete user.resetCodeHash;
        delete user.resetExpires;
        await saveUsers(users);
        result = { status: 200, body: { success: true } };
      }
    } finally {
      releaseLock(USERS_LOCK_KEY);
    }

    res.status(result.status).json(result.body);
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/me', verifyToken, async (req, res) => {
  try {
    const users = await getUsers();
    const user = users.find(u => u.id === req.user.userId);

    if (!user) return res.status(404).json({ error: 'User not found' });

    res.json({ id: user.id, email: user.email });
  } catch (error) {
    res.status(500).json({ error: 'Server error' });
  }
});

export default router;