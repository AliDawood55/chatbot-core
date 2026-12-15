const ar = {
  continueGuest: 'تابع كضيف', guest: 'وضع الضيف', guestIntro: 'تقدر تسأل الآن. سجّل الدخول لحفظ محادثاتك.',
  promptTitle: 'خلّي محادثاتك محفوظة', close: 'إغلاق',
  register: 'إنشاء حساب', forgot: 'نسيت كلمة المرور؟', reset: 'إعادة تعيين كلمة المرور',
  email: 'البريد الإلكتروني', confirmation: 'تأكيد كلمة المرور', newPassword: 'كلمة المرور الجديدة',
  showPassword: 'إظهار كلمة المرور', hidePassword: 'إخفاء كلمة المرور', changeEmail: 'تغيير البريد',
  sendCode: 'إرسال رمز التحقق', resend: 'إرسال رمز جديد', code: 'رمز التحقق',
  codeHint: 'إذا كان البريد مرتبطًا بحساب، سيصل رمز صالح لمدة دقيقة.',
  expires: 'الثواني المتبقية', expired: 'انتهت الدقيقة. اطلب رمزًا جديدًا.',
  savePassword: 'حفظ كلمة المرور', resetDone: 'تغيّرت كلمة المرور. سجّل الدخول بالكلمة الجديدة.',
  created: 'تم إنشاء الحساب. سجّل الدخول باسم المستخدم وكلمة المرور.',
  mismatch: 'كلمتا المرور غير متطابقتين.', invalidPassword: 'اختر كلمة مرور من 15 حرفًا على الأقل.',
  invalidFields: 'تحقّق من اسم المستخدم والبريد وبقية الحقول.',
  unavailable: 'اسم المستخدم أو البريد مستخدم بالفعل.',
  invalidCode: 'الرمز غير صحيح أو انتهت صلاحيته.',
  recoveryUnavailable: 'خدمة استعادة كلمة المرور غير متاحة الآن.',
};

const en: typeof ar = {
  continueGuest: 'Continue as guest', guest: 'Guest mode', guestIntro: 'Ask a question now. Sign in to save your conversations.',
  promptTitle: 'Save your conversations', close: 'Close',
  register: 'Create an account', forgot: 'Forgot your password?', reset: 'Reset password',
  email: 'Email address', confirmation: 'Confirm password', newPassword: 'New password',
  showPassword: 'Show password', hidePassword: 'Hide password', changeEmail: 'Change email',
  sendCode: 'Send verification code', resend: 'Send a new code', code: 'Verification code',
  codeHint: 'If that email is linked to an account, it will receive a code that expires after one minute.',
  expires: 'Seconds remaining', expired: 'The minute has ended. Request a new code.',
  savePassword: 'Save password', resetDone: 'Password changed. Sign in with your new password.',
  created: 'Account created. Sign in with your username and password.',
  mismatch: 'The passwords do not match.', invalidPassword: 'Choose a password with at least 15 characters.',
  invalidFields: 'Check the username, email and other fields.',
  unavailable: 'The username or email is already in use.',
  invalidCode: 'The code is incorrect or has expired.',
  recoveryUnavailable: 'Password recovery is temporarily unavailable.',
};

export type AccessCopy = typeof ar;
export const accessTranslations = { ar, en };
