import React, { useEffect, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { chatApi } from '../../services/endpoints';
import { ShopAssistantPanel, WhatsAppIcon } from './ShopAssistant';
import { CONTACT } from '../../config/store';

// Pre-filled first message, so the shop sees where the customer came from.
const WHATSAPP_GREETING =
  'Hello Imanya Fancy Goods, I would like to inquire about products and orders.';

const TEXT = {
  whatsapp: 'Chat with us',
  whatsappHint: 'WhatsApp · we reply personally',
  assistant: 'Quick answers',
  assistantHint: 'Instant replies about products, delivery and your order',
  dismiss: 'Hide',
};

/**
 * Support launcher. WhatsApp is the main way to reach the shop: the big button opens
 * WhatsApp straight away. The small button underneath opens the AI assistant, for
 * customers who want an answer without waiting for a reply. The assistant button only
 * appears when the server has the assistant switched on.
 */
export const WhatsAppWidget: React.FC = () => {
  const [assistantEnabled, setAssistantEnabled] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [showHint, setShowHint] = useState(false);

  useEffect(() => {
    chatApi
      .getStatus()
      .then((res) => setAssistantEnabled(Boolean(res.data?.enabled)))
      .catch(() => setAssistantEnabled(false));
  }, []);

  // Point out the assistant once, a few seconds after the page settles, and only until
  // the customer has used it once.
  useEffect(() => {
    if (!assistantEnabled || localStorage.getItem('shop_assistant_seen') === '1') return;
    const timer = setTimeout(() => setShowHint(true), 6000);
    return () => clearTimeout(timer);
  }, [assistantEnabled]);

  const openChat = () => {
    localStorage.setItem('shop_assistant_seen', '1');
    setShowHint(false);
    setChatOpen(true);
  };

  const whatsappHref = `${CONTACT.whatsappUrl}?text=${encodeURIComponent(WHATSAPP_GREETING)}`;

  return (
    <>
      {/* The launcher hides while the chat window is open, so it never covers it. */}
      <div
        className={`fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-40 flex flex-col items-end gap-2 font-sans ${
          chatOpen ? 'hidden' : ''
        }`}
      >
        {/* Hint bubble for the assistant */}
        {showHint && (
          <div className="chat-pop mb-0.5 flex max-w-[16rem] items-start gap-2 rounded-2xl rounded-br-md bg-white dark:bg-[#1b1b1b] px-3 py-2.5 shadow-xl ring-1 ring-slate-200 dark:ring-[#303030]">
            <p className="text-xs leading-snug text-slate-600 dark:text-[#CCCCCC]">
              {TEXT.assistantHint}
            </p>
            <button
              type="button"
              onClick={() => {
                localStorage.setItem('shop_assistant_seen', '1');
                setShowHint(false);
              }}
              title={TEXT.dismiss}
              aria-label={TEXT.dismiss}
              className="-mr-1 -mt-1 shrink-0 rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-[#303030]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Secondary: the AI assistant */}
        {assistantEnabled && (
          <button
            type="button"
            onClick={openChat}
            className="flex items-center gap-1.5 rounded-full bg-white dark:bg-[#1b1b1b] py-2 px-3 text-xs font-bold text-[#2C6291] dark:text-[#9AC640] shadow-md ring-1 ring-slate-200 dark:ring-[#303030] hover:bg-slate-50 dark:hover:bg-[#232323] hover:-translate-y-0.5 active:translate-y-0 transition-all"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {TEXT.assistant}
          </button>
        )}

        {/* Primary: WhatsApp */}
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          title={TEXT.whatsappHint}
          className="group flex items-center gap-2.5 rounded-full bg-[#25D366] hover:bg-[#1FBE5A] py-3 px-4 text-white shadow-lg shadow-[#25D366]/30 hover:-translate-y-0.5 active:translate-y-0 transition-all"
        >
          <WhatsAppIcon className="h-6 w-6" />
          <span className="text-sm font-bold leading-tight">{TEXT.whatsapp}</span>
        </a>
      </div>

      {assistantEnabled && <ShopAssistantPanel open={chatOpen} onClose={() => setChatOpen(false)} />}
    </>
  );
};
