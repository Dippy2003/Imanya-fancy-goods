import { describe, expect, it } from 'vitest';
import { CONTACT } from '../config/store';
import { STORE_WHATSAPP_NUMBER, toStoreWhatsAppUrl, buildWhatsAppOrderUrl } from './whatsapp';
import type { Order } from '../types/index';

describe('order WhatsApp links', () => {
  it('uses the same number as the Chat with us button', () => {
    expect(CONTACT.whatsappUrl).toBe(`https://wa.me/${STORE_WHATSAPP_NUMBER}`);
  });

  it('replaces the number the server sent and keeps its message', () => {
    expect(toStoreWhatsAppUrl('https://wa.me/94766611606?text=Hello%20Imanya')).toBe(
      `https://wa.me/${STORE_WHATSAPP_NUMBER}?text=Hello%20Imanya`
    );
    expect(toStoreWhatsAppUrl(undefined)).toBe('');
  });

  it('builds new order links with the shop number', () => {
    const order = { order_number: 'ORD-1', items: [], total_amount: 0, store_whatsapp_number: '94766611606' } as unknown as Order;
    expect(buildWhatsAppOrderUrl(order).startsWith(`https://wa.me/${STORE_WHATSAPP_NUMBER}?text=`)).toBe(true);
  });
});
