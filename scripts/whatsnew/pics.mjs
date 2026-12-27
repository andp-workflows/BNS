// The part of each picture that is shown: [file, x, y, w, h, box around the change]. b = before, a = after; stack = one above the other.
const B = (f) => `before/${f}.png`, A = (f) => `after/${f}.png`;
const phone = (f) => [A(f), 0, 0, 390, 844, null];
export const PICS = {
  band: { b: [[B('shop-home-top-1440'), 0, 0, 960, 900, null]], a: [[A('shop-home-top-1440'), 0, 0, 960, 900, [4, 102, 952, 46]]] },
  reviews: { b: [[B('shop-home-reviews-1440'), 0, 90, 860, 800, null]], a: [[A('shop-home-reviews-1440'), 0, 90, 860, 800, null]] },
  story: { b: [[B('shop-our-story-founder-1440'), 280, 90, 900, 650, null]], a: [[A('shop-our-story-founder-1440'), 170, 90, 1100, 800, null]] },
  also: { b: [[B('shop-product-bottom-1440'), 80, 610, 1300, 290, null]], a: [[A('shop-product-bottom-1440'), 80, 300, 1280, 600, null]] },
  order: { b: [[B('ops-order-page-1440'), 700, 130, 700, 560, [855, 236, 238, 76]]], a: [[A('ops-order-page-1440'), 290, 95, 1122, 690, [995, 204, 385, 75]]] },
  shipping: { b: [[B('ops-order-new-1440'), 285, 300, 720, 430, null]], a: [[A('ops-order-new-1440'), 290, 190, 720, 430, [302, 402, 245, 85]]] },
  bill: { b: [[B('ops-invoices-1440'), 285, 255, 770, 220, [300, 318, 745, 32]]], a: [[A('ops-order-page-1440'), 700, 190, 712, 510, [995, 204, 190, 75]]] },
  pending: { b: [[B('ops-payment-record-1440'), 285, 525, 720, 372, null]], a: [[A('ops-payment-record-1440'), 680, 372, 720, 330, [845, 436, 525, 70]]] },
  pack: { b: [[B('ops-batch-pack-1440'), 285, 370, 1120, 345, null]], a: [[A('ops-batch-pack-1440'), 285, 160, 1120, 590, [300, 306, 1095, 280]]] },
  packed: { b: [[B('ops-stock-1440'), 285, 280, 1120, 615, null]], a: [[A('ops-batch-packed-1440'), 285, 0, 820, 280, null], [A('ops-stock-packed-1440'), 285, 285, 1125, 470, [290, 512, 1112, 238]]], stack: true },
  steps: { b: [[B('ops-market-day-1440'), 285, 100, 1120, 800, null]], a: [[A('ops-market-plan-1440'), 285, 20, 1130, 800, [285, 160, 1125, 60]]] },
  form: { a: [[A('ops-market-import-1440'), 285, 150, 1130, 740, [303, 350, 362, 110]]] },
  low: { a: [[A('ops-market-check-1440'), 285, 20, 1130, 640, [285, 456, 1125, 145]]] },
  load: { a: [[A('ops-market-load-1440'), 285, 150, 1130, 700, [300, 365, 1095, 375]]] },
  phone: { a: ['ops-market-handover-390', 'ops-market-pay-390', 'ops-market-upi-390', 'ops-market-sale-saved-390'].map(phone) },
  close: { b: [[B('ops-market-day-bottom-1440'), 285, 600, 1120, 280, null]], a: [[A('ops-market-report-1440'), 285, 160, 1130, 735, [1125, 290, 258, 54]]] },
  website: { a: [[A('ops-website-hero-1440'), 330, 175, 1035, 720, null], [A('ops-website-founders-1440'), 330, 175, 1035, 720, null]] },
};
