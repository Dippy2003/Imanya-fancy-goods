import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUp, MessageCircle, Package, RotateCcw, Search, Truck, X, ClipboardList } from 'lucide-react';
import { chatApi, type ChatMessage, type ChatProductCard } from '../../services/endpoints';
import { formatCurrency } from '../../utils/formatters';
import { CONTACT } from '../../config/store';

type Lang = 'en' | 'si';

interface ChatEntry extends ChatMessage {
  products?: ChatProductCard[];
}

const STORAGE_KEY = 'shop_assistant_conversation';
const LANG_KEY = 'shop_assistant_language';
const MAX_LENGTH = 1500;

const TEXT = {
  en: {
    launcher: 'Chat with us',
    title: 'Imanya Assistant',
    status: 'Online · replies in seconds',
    greeting:
      'Hi there! 👋 I am the Imanya Fancy Goods assistant. Ask me about products, prices, delivery, payment or your order.',
    quickTitle: 'Popular questions',
    suggestions: [
      { icon: Search, label: 'Find a product', question: 'What products do you have?' },
      { icon: ClipboardList, label: 'How to order', question: 'How do I place an order?' },
      { icon: Package, label: 'Track my order', question: 'Where is my order?' },
      { icon: Truck, label: 'Delivery', question: 'How much is delivery and how long does it take?' },
    ],
    placeholder: 'Ask about products, delivery or your order…',
    disclaimer: 'AI assistant · it can make mistakes',
    human: 'Talk to a person',
    newChat: 'New chat',
    close: 'Close chat',
    send: 'Send',
    min: 'Min',
    outOfStock: 'Out of stock',
    view: 'View',
    error: 'The assistant could not answer right now. Please try again, or message us on WhatsApp.',
  },
  si: {
    launcher: 'අපෙන් අහන්න',
    title: 'Imanya සහායක',
    status: 'සබැඳිව · ඉක්මනින් පිළිතුරු',
    greeting:
      'ආයුබෝවන්! 👋 මම Imanya Fancy Goods සහායකයා. භාණ්ඩ, මිල, බෙදාහැරීම, ගෙවීම් හෝ ඔබේ ඇණවුම ගැන මගෙන් අහන්න.',
    quickTitle: 'නිතර අසන ප්‍රශ්න',
    suggestions: [
      { icon: Search, label: 'භාණ්ඩයක් සොයන්න', question: 'ඔබ ළඟ තියෙන භාණ්ඩ මොනවාද?' },
      { icon: ClipboardList, label: 'ඇණවුම් කරන හැටි', question: 'ඇණවුමක් කරන්නේ කොහොමද?' },
      { icon: Package, label: 'මගේ ඇණවුම', question: 'මගේ ඇණවුම කොහෙද?' },
      { icon: Truck, label: 'බෙදාහැරීම', question: 'බෙදාහැරීමේ ගාස්තුව කීයද? කොච්චර දවස් යනවද?' },
    ],
    placeholder: 'භාණ්ඩ, බෙදාහැරීම හෝ ඔබේ ඇණවුම ගැන අහන්න…',
    disclaimer: 'AI සහායක · වැරදි විය හැක',
    human: 'කෙනෙකු සමඟ කතා කරන්න',
    newChat: 'නව කතාබහ',
    close: 'වසන්න',
    send: 'යවන්න',
    min: 'අවම',
    outOfStock: 'තොගයේ නැත',
    view: 'බලන්න',
    error: 'දැන් පිළිතුරු දිය නොහැක. නැවත උත්සාහ කරන්න, නැතහොත් WhatsApp හරහා අපට පණිවිඩයක් එවන්න.',
  },
} as const;

/** Friendly names for links to pages of this site. */
const PAGE_LABELS: Record<Lang, [RegExp, string][]> = {
  en: [
    [/^\/products\//, 'View product'],
    [/^\/categories\//, 'View category'],
    [/^\/track-order/, 'Track Order page'],
    [/^\/orders/, 'My Orders'],
    [/^\/shop/, 'Shop'],
    [/^\/cart/, 'Cart'],
    [/^\/faq/, 'FAQ'],
    [/^\/shipping/, 'Shipping & Delivery'],
    [/^\/register/, 'Create an account'],
    [/^\/forgot-password/, 'Reset password'],
    [/^\/membership/, 'Membership'],
  ],
  si: [
    [/^\/products\//, 'භාණ්ඩය බලන්න'],
    [/^\/categories\//, 'කාණ්ඩය බලන්න'],
    [/^\/track-order/, 'ඇණවුම සොයන පිටුව'],
    [/^\/orders/, 'මගේ ඇණවුම්'],
    [/^\/shop/, 'වෙළඳසැල'],
    [/^\/cart/, 'Cart'],
    [/^\/faq/, 'නිතර අසන ප්‍රශ්න'],
    [/^\/shipping/, 'බෙදාහැරීම'],
    [/^\/register/, 'ගිණුමක් සාදන්න'],
    [/^\/forgot-password/, 'මුරපදය යළි සකසන්න'],
    [/^\/membership/, 'සාමාජිකත්වය'],
  ],
};

const greetingFor = (lang: Lang): ChatEntry => ({ role: 'assistant', content: TEXT[lang].greeting });

const loadConversation = (lang: Lang): ChatEntry[] => {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || '[]');
    if (Array.isArray(saved) && saved.length > 0) return saved;
  } catch {
    // ignore a damaged saved conversation
  }
  return [greetingFor(lang)];
};

const URL_PATTERN = /(https?:\/\/[^\s<>()*]+)/g;
const BOLD_PATTERN = /\*\*([^*\n]+)\*\*/g;

/** Plain text, with **bold** shown as bold (models sometimes use it despite being asked not to). */
const PlainText: React.FC<{ text: string }> = ({ text }) => (
  <>
    {text.split(BOLD_PATTERN).map((part, i) =>
      i % 2 === 1 ? <strong key={i}>{part}</strong> : <React.Fragment key={i}>{part}</React.Fragment>
    )}
  </>
);

/** The assistant's answer: line breaks kept, links clickable, links to this site shown by page name. */
const MessageText: React.FC<{ text: string; lang: Lang; onNavigate: () => void }> = ({ text, lang, onNavigate }) => (
  <>
    {text.split(URL_PATTERN).map((part, i) => {
      if (i % 2 === 0) return <PlainText key={i} text={part} />;
      const trailing = part.match(/[.,!?:;]+$/)?.[0] ?? '';
      const raw = trailing ? part.slice(0, -trailing.length) : part;
      let url: URL | null = null;
      try {
        url = new URL(raw);
      } catch {
        return <React.Fragment key={i}>{part}</React.Fragment>;
      }
      const linkClass = 'font-semibold text-[#2C6291] underline decoration-[#2C6291]/30 underline-offset-2 hover:decoration-[#2C6291] break-words';
      // Same site (protocol ignored): open inside the app instead of a new tab.
      if (url.hostname === window.location.hostname) {
        const path = url.pathname + url.search;
        const label = PAGE_LABELS[lang].find(([re]) => re.test(url!.pathname))?.[1] ?? path;
        return (
          <React.Fragment key={i}>
            <Link to={path} onClick={onNavigate} className={linkClass}>
              {label}
            </Link>
            {trailing}
          </React.Fragment>
        );
      }
      const label = url.hostname === 'wa.me' ? 'WhatsApp' : url.hostname + (url.pathname === '/' ? '' : url.pathname);
      return (
        <React.Fragment key={i}>
          <a href={url.href} target="_blank" rel="noopener noreferrer" className={linkClass}>
            {label}
          </a>
          {trailing}
        </React.Fragment>
      );
    })}
  </>
);

const ProductCards: React.FC<{ products: ChatProductCard[]; lang: Lang; onNavigate: () => void }> = ({ products, lang, onNavigate }) => {
  const t = TEXT[lang];
  return (
    <div className="mt-2 -mx-1 px-1 flex gap-2 overflow-x-auto pb-1 snap-x">
      {products.map((p) => {
        const discounted = p.discounted_price && p.discounted_price < p.price;
        return (
          <Link
            key={p.link}
            to={p.link}
            onClick={onNavigate}
            className="snap-start shrink-0 w-36 rounded-xl bg-white dark:bg-[#111111] border border-slate-200 dark:border-[#303030] overflow-hidden hover:border-[#9AC640]/50 hover:shadow-md transition-all group"
          >
            <div className="aspect-square bg-slate-100 dark:bg-[#111111] flex items-center justify-center overflow-hidden">
              {p.image_url ? (
                <img src={p.image_url} alt={p.name} loading="lazy" className="h-full w-full object-cover group-hover:scale-105 transition-transform" />
              ) : (
                <Package className="h-8 w-8 text-slate-300" />
              )}
            </div>
            <div className="p-2 space-y-1">
              <p className="text-xs font-semibold text-slate-800 leading-snug line-clamp-2 min-h-[2rem]">{p.name}</p>
              <div className="flex items-baseline gap-1.5">
                <span className="text-sm font-bold text-slate-900">{formatCurrency(discounted ? p.discounted_price! : p.price)}</span>
                {discounted && <span className="text-[11px] text-slate-400 line-through">{formatCurrency(p.price)}</span>}
              </div>
              <div className="flex items-center justify-between text-[11px]">
                {p.in_stock ? (
                  <span className="text-slate-500">
                    {t.min} {p.min_order_quantity}
                  </span>
                ) : (
                  <span className="font-semibold text-red-600">{t.outOfStock}</span>
                )}
                <span className="font-bold text-[#2C6291]">{t.view} →</span>
              </div>
            </div>
          </Link>
        );
      })}
    </div>
  );
};

const Avatar: React.FC<{ size?: string }> = ({ size = 'h-7 w-7' }) => (
  <div className={`${size} shrink-0 rounded-full bg-white ring-1 ring-slate-200 overflow-hidden flex items-center justify-center`}>
    <img src="/logo.png" alt="" className="h-full w-full object-contain p-0.5" />
  </div>
);

const WhatsAppIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.21 3.08.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.22 1.36.19 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35M12.05 21.5h-.01a9.4 9.4 0 0 1-4.8-1.31l-.34-.2-3.57.93.95-3.48-.22-.36a9.4 9.4 0 0 1-1.44-5.02c0-5.2 4.23-9.43 9.44-9.43 2.52 0 4.89.98 6.67 2.77a9.37 9.37 0 0 1 2.76 6.67c0 5.2-4.24 9.43-9.44 9.43m8.03-17.46A11.27 11.27 0 0 0 12.05.72C5.79.72.7 5.8.7 12.06c0 2 .52 3.95 1.52 5.67L.6 23.28l5.7-1.5a11.33 11.33 0 0 0 5.75 1.47h.01c6.25 0 11.34-5.09 11.34-11.34 0-3.03-1.18-5.88-3.32-8.02" />
  </svg>
);

/** Floating "Chat with us" button and the chat window. Full screen on phones. */
export const ShopAssistantWidget: React.FC = () => {
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem(LANG_KEY) === 'si' ? 'si' : 'en'));
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatEntry[]>(() => loadConversation(lang));
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const t = TEXT[lang];
  const started = messages.length > 1;

  useEffect(() => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
  }, [messages]);

  useEffect(() => {
    if (open) listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, sending, open]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  // Grow the text box with what is typed, up to a few lines.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [input]);

  // Phones: the chat covers the page, so stop the page behind it from scrolling.
  useEffect(() => {
    if (!open || window.innerWidth >= 640) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  const switchLang = (next: Lang) => {
    setLang(next);
    localStorage.setItem(LANG_KEY, next);
    // Before the conversation starts, greet in the chosen language.
    if (!started) setMessages([greetingFor(next)]);
  };

  // On phones the chat covers the page: close it when a link inside it opens a page.
  const closeOnPhone = () => {
    if (window.innerWidth < 640) setOpen(false);
  };

  const send = async (text: string) => {
    const question = text.trim().slice(0, MAX_LENGTH);
    if (!question || sending) return;

    const next: ChatEntry[] = [...messages, { role: 'user', content: question }];
    setMessages(next);
    setInput('');
    setError('');
    setSending(true);
    try {
      // The server only needs the words; product cards stay in this browser.
      const history: ChatMessage[] = next.map(({ role, content }) => ({ role, content }));
      const res = await chatApi.send(history, lang);
      setMessages([...next, { role: 'assistant', content: res.data.reply, products: res.data.products }]);
    } catch (err: any) {
      // Take the question back out so the conversation still alternates, and let them retry.
      setMessages(messages);
      setInput(question);
      setError(err?.response?.data?.error?.message || t.error);
    } finally {
      setSending(false);
    }
  };

  const restart = () => {
    setMessages([greetingFor(lang)]);
    setError('');
    setInput('');
    inputRef.current?.focus();
  };

  return (
    <>
      {/* Launcher */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open chat"
          className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-40 flex items-center gap-2.5 pl-1.5 pr-4 py-1.5 rounded-full bg-[#9AC640] hover:bg-[#88B035] text-[#111111] shadow-lg shadow-black/30 hover:-translate-y-0.5 active:translate-y-0 transition-all"
        >
          <span className="relative">
            <Avatar size="h-9 w-9" />
            <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-400 ring-2 ring-[#2C6291]" />
          </span>
          <span className="text-sm font-bold">{t.launcher}</span>
        </button>
      )}

      {/* Chat window */}
      {open && (
        <div
          role="dialog"
          aria-label={t.title}
          className="chat-pop fixed z-50 inset-0 sm:inset-auto sm:bottom-5 sm:right-5 sm:w-[400px] sm:h-[min(640px,calc(100vh-2.5rem))] flex flex-col bg-white dark:bg-[#111111] sm:rounded-2xl shadow-2xl sm:border sm:border-slate-200 dark:border-[#303030] overflow-hidden font-sans"
        >
          {/* Header */}
          <div className="bg-[#111111] border-b border-[#303030] text-white px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
            <div className="flex items-center gap-3">
              <div className="relative">
                <Avatar size="h-10 w-10" />
                <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-emerald-400 ring-2 ring-[#25587f]" />
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-[15px] font-bold leading-tight truncate">{t.title}</h2>
                <p className="text-xs text-blue-100/90 truncate">{t.status}</p>
              </div>
              {started && (
                <button
                  type="button"
                  onClick={restart}
                  title={t.newChat}
                  aria-label={t.newChat}
                  className="h-9 w-9 rounded-full hover:bg-white/15 flex items-center justify-center text-white/90"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                title={t.close}
                aria-label={t.close}
                className="h-9 w-9 rounded-full hover:bg-white/15 flex items-center justify-center text-white/90"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-3 flex items-center justify-between gap-2">
              {/* Language */}
              <div className="inline-flex rounded-full bg-white/10 p-0.5 text-xs font-semibold" role="group" aria-label="Language">
                {(['en', 'si'] as Lang[]).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => switchLang(l)}
                    aria-pressed={lang === l}
                    className={`px-3 py-1 rounded-full transition-colors ${lang === l ? 'bg-white text-[#2C6291]' : 'text-white/85 hover:text-white'}`}
                  >
                    {l === 'en' ? 'English' : 'සිංහල'}
                  </button>
                ))}
              </div>
              <a
                href={CONTACT.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 hover:bg-emerald-400 px-3 py-1 text-xs font-semibold text-white transition-colors"
              >
                <WhatsAppIcon className="h-3.5 w-3.5" />
                {t.human}
              </a>
            </div>
          </div>

          {/* Messages */}
          <div ref={listRef} className="flex-1 overflow-y-auto bg-slate-50 dark:bg-[#111111] px-3 py-4 space-y-4" aria-live="polite">
            {messages.map((m, i) =>
              m.role === 'user' ? (
                <div key={i} className="flex justify-end">
                  <div className="max-w-[80%] rounded-2xl rounded-br-md bg-[#2C6291] text-white px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words shadow-sm">
                    {m.content}
                  </div>
                </div>
              ) : (
                <div key={i} className="flex items-end gap-2">
                  <Avatar />
                  <div className="min-w-0 max-w-[85%]">
                    <div className="rounded-2xl rounded-bl-md bg-white dark:bg-[#111111] text-slate-800 dark:text-[#FFFFFF] border border-slate-200/80 dark:border-[#303030] px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words shadow-sm">
                      <MessageText text={m.content} lang={lang} onNavigate={closeOnPhone} />
                    </div>
                    {m.products && m.products.length > 0 && <ProductCards products={m.products} lang={lang} onNavigate={closeOnPhone} />}
                  </div>
                </div>
              )
            )}

            {/* Popular questions, before the conversation starts */}
            {!started && !sending && (
              <div className="pl-9">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400 mb-2">{t.quickTitle}</p>
                <div className="grid grid-cols-2 gap-2">
                  {t.suggestions.map(({ icon: Icon, label, question }) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => send(question)}
                      className="flex items-center gap-2 rounded-xl bg-white dark:bg-[#111111] border border-slate-200 dark:border-[#303030] px-3 py-2.5 text-left text-xs font-semibold text-slate-700 dark:text-[#CCCCCC] hover:border-[#9AC640]/50 hover:text-[#9AC640] hover:shadow-sm transition-all"
                    >
                      <span className="h-7 w-7 shrink-0 rounded-lg bg-[#EBF2F7] text-[#2C6291] flex items-center justify-center">
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {sending && (
              <div className="flex items-end gap-2" data-typing>
                <Avatar />
                <div className="rounded-2xl rounded-bl-md bg-white dark:bg-[#111111] border border-slate-200/80 dark:border-[#303030] px-4 py-3 shadow-sm flex gap-1">
                  {[0, 1, 2].map((d) => (
                    <span key={d} className="chat-dot h-2 w-2 rounded-full bg-[#2C6291]" style={{ animationDelay: `${d * 0.15}s` }} />
                  ))}
                </div>
              </div>
            )}

            {error && (
              <div className="mx-auto max-w-[90%] rounded-xl bg-red-50 border border-red-100 px-3 py-2 text-xs text-red-700 text-center">{error}</div>
            )}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
            className="border-t border-slate-200 dark:border-[#303030] bg-white dark:bg-[#111111] px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          >
            <div className="flex items-end gap-2 rounded-2xl border border-slate-200 dark:border-[#303030] bg-slate-50 dark:bg-[#111111] focus-within:bg-white dark:focus-within:bg-[#111111] focus-within:border-[#9AC640]/50 focus-within:ring-4 focus-within:ring-[#9AC640]/10 transition-all pl-3.5 pr-1.5 py-1.5">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value.slice(0, MAX_LENGTH))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    send(input);
                  }
                }}
                rows={1}
                placeholder={t.placeholder}
                aria-label={t.placeholder}
                className="flex-1 resize-none bg-transparent py-1.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                title={t.send}
                aria-label={t.send}
                className="h-9 w-9 shrink-0 rounded-full bg-[#2C6291] hover:bg-[#235077] disabled:bg-slate-300 text-white flex items-center justify-center transition-colors"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 flex items-center justify-center gap-1 text-[11px] text-slate-400">
              <MessageCircle className="h-3 w-3" />
              {t.disclaimer}
            </p>
          </form>
        </div>
      )}
    </>
  );
};
