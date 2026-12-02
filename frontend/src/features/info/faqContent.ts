import { CONTACT, DELIVERY, FREE_SHIPPING_THRESHOLD } from '../../config/store';
import { formatCurrency } from '../../utils/formatters';

export interface FaqItem {
  question: string;
  /** Plain text: used on the page and in the FAQPage structured data. */
  answer: string;
}

export interface FaqGroup {
  title: string;
  items: FaqItem[];
}

const couriers = DELIVERY.couriers.join(' and ');
const freeFrom = formatCurrency(FREE_SHIPPING_THRESHOLD);

// Only facts that are true for this shop. Add returns and exchanges here once the policy is confirmed.
export const FAQ_GROUPS: FaqGroup[] = [
  {
    title: 'Ordering',
    items: [
      {
        question: 'How do I place an order?',
        answer:
          'Browse the shop, add products to your cart and go to checkout. After you place the order, send your bank transfer slip to us on WhatsApp. We confirm and pack your order once the payment is verified.',
      },
      {
        question: 'Do I need an account to order?',
        answer:
          'No. You can check out as a guest with your name, WhatsApp number and delivery address. A free customer account adds order history, saved addresses, faster checkout and membership tiers.',
      },
      {
        question: 'Is there a minimum order quantity?',
        answer:
          'Some products have a minimum order quantity, shown on the product card and product page. The cart will not let you order less than that amount.',
      },
      {
        question: 'Do you sell wholesale and retail?',
        answer:
          'Yes. Our catalogue shows prices for each item, and many products are sold in wholesale quantities. Message us on WhatsApp for large or regular orders.',
      },
    ],
  },
  {
    title: 'Payment',
    items: [
      {
        question: 'How do I pay?',
        answer:
          'Pay by bank transfer to one of the official bank accounts listed on our website, then send the transfer slip to us on WhatsApp with your order number.',
      },
      {
        question: 'When is my order confirmed?',
        answer:
          'Your order is confirmed after we verify your payment. You can see the payment and order status in My Orders, or on the Track Order page.',
      },
    ],
  },
  {
    title: 'Delivery',
    items: [
      {
        question: 'Do you deliver island-wide?',
        answer: `Yes. We deliver to all districts of Sri Lanka using ${couriers}.`,
      },
      {
        question: 'How long does delivery take?',
        answer: `Delivery usually takes ${DELIVERY.days} after your order is dispatched.`,
      },
      {
        question: 'How much is delivery?',
        answer: `Delivery is free for orders of ${freeFrom} or more. For smaller orders, the delivery charge is calculated when your order is dispatched.`,
      },
      {
        question: 'How can I track my order?',
        answer:
          'Use the Track Order page with your order number and WhatsApp number, or open My Orders if you have an account. Once your order ships, you will see the courier and tracking number there.',
      },
    ],
  },
  {
    title: 'Account & Help',
    items: [
      {
        question: 'I forgot my password. What should I do?',
        answer:
          'On the sign-in page, click "Forgot Password?" and enter your email address. We will email you a 6-digit code to set a new password.',
      },
      {
        question: 'What is the customer membership?',
        answer:
          'Registered customers move up membership tiers (Bronze, Silver, Gold and Platinum) automatically as they shop with us. You can see your tier on the Membership page.',
      },
      {
        question: 'How do I contact you?',
        answer: `Message us on WhatsApp at ${CONTACT.whatsappDisplay} or email ${CONTACT.email}. We are open ${CONTACT.hours}.`,
      },
    ],
  },
];

export const ALL_FAQS: FaqItem[] = FAQ_GROUPS.flatMap((g) => g.items);
