import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);

export const sendVerificationEmail = async (toEmail, code) => {
  const { error } = await resend.emails.send({
    from: 'SlideCraft AI <onboarding@resend.dev>',
    to: toEmail,
    subject: 'رمز التحقق من حسابك - SlideCraft AI',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; background: #f8f9fa; border-radius: 12px;">
        <h2 style="color: #1e293b;">مرحبًا بك في SlideCraft AI</h2>
        <p style="color: #475569; font-size: 14px;">استخدم الرمز التالي لتفعيل حسابك. صالح لمدة 10 دقائق فقط.</p>
        <div style="background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; text-align: center; margin: 20px 0;">
          <span style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #2563eb;">${code}</span>
        </div>
        <p style="color: #94a3b8; font-size: 12px;">إذا لم تطلب هذا الرمز، يمكنك تجاهل هذه الرسالة بأمان.</p>
      </div>
    `,
  });

  if (error) {
    throw new Error(error.message || 'Failed to send email via Resend');
  }
};

export const sendAccountExistsNotice = async (toEmail) => {
  const { error } = await resend.emails.send({
    from: 'SlideCraft AI <onboarding@resend.dev>',
    to: toEmail,
    subject: 'محاولة تسجيل بحسابك - SlideCraft AI',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; background: #f8f9fa; border-radius: 12px;">
        <h2 style="color: #1e293b;">تنبيه أمني</h2>
        <p style="color: #475569; font-size: 14px;">حاول شخص ما التسجيل بحساب جديد باستخدام بريدك الإلكتروني، لكن لديك حساب مُفعَّل بالفعل على SlideCraft AI.</p>
        <p style="color: #475569; font-size: 14px;">إذا كنت أنت من حاول ذلك، ما عليك سوى تسجيل الدخول بحسابك الحالي. إذا لم تكن أنت، لا داعي لاتخاذ أي إجراء — لم يُنشأ أي حساب جديد ولم تتغير بياناتك.</p>
        <p style="color: #94a3b8; font-size: 12px;">إذا كنت قلقًا بشأن أمان حسابك، ننصحك بتغيير كلمة المرور من داخل التطبيق.</p>
      </div>
    `,
  });

  if (error) {
    throw new Error(error.message || 'Failed to send email via Resend');
  }
};

export const sendPasswordResetEmail = async (toEmail, code) => {
  const { error } = await resend.emails.send({
    from: 'SlideCraft AI <onboarding@resend.dev>',
    to: toEmail,
    subject: 'رمز إعادة تعيين كلمة المرور - SlideCraft AI',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; background: #f8f9fa; border-radius: 12px;">
        <h2 style="color: #1e293b;">طلب إعادة تعيين كلمة المرور</h2>
        <p style="color: #475569; font-size: 14px;">استخدم الرمز التالي لإعادة تعيين كلمة مرورك. صالح لمدة 10 دقائق فقط.</p>
        <div style="background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; text-align: center; margin: 20px 0;">
          <span style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #2563eb;">${code}</span>
        </div>
        <p style="color: #94a3b8; font-size: 12px;">إذا لم تطلب إعادة تعيين كلمة المرور، يمكنك تجاهل هذه الرسالة بأمان — كلمة مرورك الحالية ستبقى كما هي.</p>
      </div>
    `,
  });

  if (error) {
    throw new Error(error.message || 'Failed to send email via Resend');
  }
};