export type Language = 'ar' | 'en';

const ar = {
  switchLanguage: 'English', signIn: 'تسجيل الدخول', signOut: 'تسجيل الخروج',
  workspace: 'مساحة محادثاتك', welcome: 'أهلًا فيك',
  intro: 'سجّل الدخول لبدء محادثة والرجوع إلى محادثاتك السابقة.',
  username: 'اسم المستخدم', password: 'كلمة المرور',
  loginError: 'تأكّد من اسم المستخدم وكلمة المرور.', retryLater: 'محاولات كثيرة. جرّب بعد قليل.',
  requestError: 'تعذّر إكمال الطلب. جرّب مرة ثانية.', retry: 'إعادة المحاولة', loading: 'جارٍ التحميل…',
  tagline: 'المساعد المعرفي', newChat: 'محادثة جديدة', history: 'المحادثات',
  searchHistory: 'البحث في المحادثات', search: 'بحث', clearSearch: 'مسح البحث',
  noSearchResults: 'لم نجد محادثات مطابقة.', invalidSearch: 'اكتب عبارة بحث من 120 حرفًا أو أقل.',
  renameChat: 'إعادة التسمية', chatTitle: 'عنوان المحادثة', saveTitle: 'حفظ العنوان',
  invalidTitle: 'اكتب عنوانًا من 1 إلى 120 حرفًا.', renameFailed: 'تعذّر حفظ العنوان. حاول مرة أخرى.',
  noHistory: 'بتظهر محادثاتك هون.', olderChats: 'عرض محادثات أقدم', olderMessages: 'عرض رسائل أقدم',
  startTitle: 'كيف بقدر أساعدك اليوم؟', startIntro: 'اسأل عن المشروع أو عن طريقة استخدام المساعد.',
  prompt: 'اكتب رسالتك…', messageInput: 'نص الرسالة', send: 'إرسال', sending: 'جارٍ الإرسال…',
  hint: 'Enter للإرسال · Shift + Enter لسطر جديد', you: 'أنت', assistant: 'المساعد',
  stopStream: 'إيقاف عرض الرد تدريجيًا', helpful: 'مفيد', unhelpful: 'غير مفيد',
  deleteChat: 'حذف المحادثة', confirmDelete: 'تحذف هذه المحادثة وكل رسائلها؟', cancel: 'إلغاء',
  menu: 'قائمة المحادثات', closeMenu: 'إغلاق قائمة المحادثات', emptyChat: 'اكتب رسالة لتبدأ المحادثة.',
  suggestions: ['شو هو Chatbot Core؟', 'كيف أحذف محادثة؟', 'كيف بختار اللغة؟'],
};

const en: typeof ar = {
  switchLanguage: 'العربية', signIn: 'Sign in', signOut: 'Sign out',
  workspace: 'Your chat workspace', welcome: 'Welcome back',
  intro: 'Sign in to start a conversation and find your past chats.',
  username: 'Username', password: 'Password',
  loginError: 'Check your username and password.', retryLater: 'Too many attempts. Try again shortly.',
  requestError: 'The request failed. Try again.', retry: 'Try again', loading: 'Loading…',
  tagline: 'Knowledge assistant', newChat: 'New conversation', history: 'Conversations',
  searchHistory: 'Search conversations', search: 'Search', clearSearch: 'Clear search',
  noSearchResults: 'No matching conversations.', invalidSearch: 'Use a search term of 120 characters or fewer.',
  renameChat: 'Rename', chatTitle: 'Conversation title', saveTitle: 'Save title',
  invalidTitle: 'Enter a title with 1 to 120 characters.', renameFailed: 'Could not save the title. Try again.',
  noHistory: 'Your conversations will appear here.', olderChats: 'Show older conversations', olderMessages: 'Show older messages',
  startTitle: 'How can I help today?', startIntro: 'Ask about the project or how to use the assistant.',
  prompt: 'Write a message…', messageInput: 'Message text', send: 'Send', sending: 'Sending…',
  hint: 'Enter to send · Shift + Enter for a new line', you: 'You', assistant: 'Assistant',
  stopStream: 'Stop streaming', helpful: 'Helpful', unhelpful: 'Unhelpful',
  deleteChat: 'Delete conversation', confirmDelete: 'Delete this conversation and all its messages?', cancel: 'Cancel',
  menu: 'Conversation menu', closeMenu: 'Close conversation menu', emptyChat: 'Write a message to start the conversation.',
  suggestions: ['What is Chatbot Core?', 'How do I delete a chat?', 'How do I change the language?'],
};

export type Copy = typeof ar;
export const translations = { ar, en };
