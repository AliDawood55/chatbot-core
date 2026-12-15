export type Language = 'ar' | 'en';

interface Entry {
  id: string;
  source: string;
  ar: { aliases: string[]; answer: string };
  en: { aliases: string[]; answer: string };
  followUp?: Record<Language, string>;
}

export const corpus: readonly Entry[] = [
  {
    id: 'about', source: 'docs/architecture/CHATBOT_ENGINE.md',
    ar: { aliases: ['شو هو Chatbot Core', 'ما هو المشروع', 'كيف يعمل البوت', 'مساعد معرفي', 'محرك الردود'],
      answer: 'Chatbot Core مساعد معرفي يجيب بالعربية والإنجليزية اعتمادًا على قاعدة معرفة المشروع. يبحث عن أقرب موضوع لسؤالك، ويطلب توضيحًا إذا ما لقى جوابًا مناسبًا.' },
    en: { aliases: ['what is Chatbot Core', 'what does this bot do', 'how does the assistant work', 'knowledge assistant', 'answer engine'],
      answer: 'Chatbot Core is a bilingual knowledge assistant. It finds the project topic closest to your question and asks for clarification when the match is weak.' },
  },
  {
    id: 'delete', source: 'docs/api/API_DESIGN.md',
    ar: { aliases: ['كيف أحذف محادثة', 'احذف شات', 'مسح الدردشة', 'إزالة المحادثة', 'حذف سجل محادثة'],
      answer: 'افتح المحادثة من القائمة، واضغط «حذف المحادثة» أعلى الصفحة، ثم أكّد الحذف. تُحذف المحادثة ورسائلها معًا.' },
    en: { aliases: ['delete a chat', 'remove conversation', 'erase discussion', 'permanently delete messages', 'delete transcript'],
      answer: 'Open the conversation, select Delete conversation at the top, and confirm. Its messages are deleted with it.' },
    followUp: { ar: 'عند تأكيد الحذف، تُحذف رسائل المحادثة من السجل ولا يمكن استعادتها من الواجهة.',
      en: 'Confirming deletion removes the conversation and its messages from history. You cannot restore it from the interface.' },
  },
  {
    id: 'language', source: 'docs/REQUIREMENTS.md',
    ar: { aliases: ['كيف بختار اللغة', 'تغيير اللغة', 'تبديل عربي انجليزي', 'واجهة عربية', 'أغير لغة الشاشة'],
      answer: 'اضغط English أو العربية أعلى الصفحة لتبديل لغة الواجهة. اتجاه الصفحة يتبدّل تلقائيًا حسب اللغة.' },
    en: { aliases: ['change the language', 'switch interface language', 'use Arabic', 'change to English', 'switch locale'],
      answer: 'Select English or العربية at the top of the page. The interface changes language and reading direction together.' },
    followUp: { ar: 'تقدر تبدّل اللغة من أعلى الواجهة حتى قبل تسجيل الدخول. المتصفح يتذكر اختيارك على الجهاز نفسه.',
      en: 'You can use the language button on the sign-in screen too. The browser remembers the selection on the same device.' },
  },
  {
    id: 'history', source: 'docs/api/API_DESIGN.md',
    ar: { aliases: ['وين السجل', 'استرجاع محادثاتي', 'محادثات سابقة', 'عرض الشات القديم', 'أفتح رسالة قديمة'],
      answer: 'اضغط اسم المحادثة في قائمة المحادثات لفتح سجلها. على الهاتف افتح قائمة المحادثات أولًا، واضغط «عرض رسائل أقدم» إذا ظهر الخيار.' },
    en: { aliases: ['find old chats', 'open previous conversation', 'show history', 'find my earlier messages', 'where are past chats'],
      answer: 'Open a conversation from the sidebar. On a phone, open the conversation menu first. Use Show older messages to load earlier turns.' },
  },
  {
    id: 'login', source: 'docs/security/SECURITY_ARCHITECTURE.md',
    ar: { aliases: ['تسجيل دخول', 'اسم المستخدم كلمة المرور', 'فشل الدخول', 'ما عم بقدر أفوت', 'مشكلة كلمة السر'],
      answer: 'ادخل اسم المستخدم وكلمة المرور من صفحة تسجيل الدخول. إذا استمر الرفض بعد التحقّق من البيانات، تواصل مع مسؤول المشروع لإدارة حسابك.' },
    en: { aliases: ['sign in', 'log into my account', 'wrong password', 'login fails', 'username credentials'],
      answer: 'Use your username and password on the sign-in page. Ask the project administrator for account help if your credentials keep failing.' },
  },
  {
    id: 'logout', source: 'docs/security/SECURITY_ARCHITECTURE.md',
    ar: { aliases: ['تسجيل الخروج', 'أطلع من الحساب', 'إنهاء جلستي', 'خروج من التطبيق'],
      answer: 'اضغط «تسجيل الخروج» أسفل قائمة المحادثات لإنهاء جلستك الحالية.' },
    en: { aliases: ['sign out', 'logout', 'log out of account', 'end my session'],
      answer: 'Select Sign out at the bottom of the conversation sidebar to end your current session.' },
  },
  {
    id: 'privacy', source: 'docs/security/THREAT_MODEL.md',
    ar: { aliases: ['خصوصية محادثاتي', 'مين بشوف رسائلي', 'مين يقدر يقرأ الشات', 'حماية سجل خاص', 'وصول غيري'],
      answer: 'واجهة التطبيق تعرض لك المحادثات التابعة لحسابك. الخادم يتحقّق من ملكية المحادثة عند قراءة الرسائل أو كتابتها أو حذفها.' },
    en: { aliases: ['are my chats private', 'who can see my messages', 'privacy conversation owner', 'access someone else conversation', 'private transcript'],
      answer: 'Your account can access its own conversations. The server checks ownership before reading, sending, or deleting messages.' },
  },
  {
    id: 'send', source: 'docs/REQUIREMENTS.md',
    ar: { aliases: ['إرسال رسالة', 'كيف أكتب رسالة', 'محادثة جديدة', 'سطر جديد بدون إرسال', 'اختصار انتر'],
      answer: 'ابدأ محادثة جديدة واكتب رسالتك. اضغط «إرسال» أو Enter. لإضافة سطر في نفس الرسالة، استخدم Shift + Enter.' },
    en: { aliases: ['send a message', 'start a new conversation', 'type a question', 'new line in message', 'keyboard shortcut enter'],
      answer: 'Start a new conversation and write your message. Select Send or press Enter. Use Shift + Enter to add a line break.' },
  },
];
