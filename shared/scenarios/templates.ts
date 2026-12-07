import type { LineTemplate, Localized, ScenarioTemplate } from './types.js';

/**
 * Synthetic calls to a fictional fiber ISP ("NetLine").
 * Placeholders in braces are filled per call: {speed} {price} {amount} {date} {city} {phone}.
 * {price} is the monthly price of the chosen {speed}; {amount} is a random bill or charge.
 *
 * The AI agent knows the basics: what one plan costs, the amount of a bill, how to restart
 * a router. It fails on the complex cases: prices of combinations (bundles, stacked
 * discounts), how a bill is made up, exit fees that depend on one contract, a request
 * with two parts, advanced router settings.
 *
 * Weights are chosen so the expected leaderboard is known in advance:
 * missing knowledge (prices of combinations) first, then missing action (refunds),
 * then misunderstanding.
 */

const bot = (text: Localized): LineTemplate => ({ speaker: 'bot', text });
const caller = (text: Localized): LineTemplate => ({ speaker: 'caller', text });

const GREETING = bot({
  en: "Hi, you've reached NetLine customer service. How can I help?",
  he: 'שלום, הגעת לשירות הלקוחות של נטליין. איך אפשר לעזור?',
});

const GOODBYE = bot({
  en: "You're welcome. Have a good day.",
  he: 'בשמחה. יום טוב.',
});

const RESTART_ROUTER = bot({
  en: 'Please restart your router and wait two minutes.',
  he: 'אנא הפעל מחדש את הראוטר והמתן שתי דקות.',
});

const CHECK_POWER_LIGHT = bot({
  en: "Please check that the router's power light is on.",
  he: 'אנא בדוק שנורת החשמל של הראוטר דולקת.',
});

export const SCENARIO_TEMPLATES: readonly ScenarioTemplate[] = [
  // ---- calls the AI finishes ----
  {
    id: 'outage_status_resolved',
    topic: 'internet_outage',
    category: null,
    ending: 'resolved',
    weight: 10,
    failureTurn: null,
    lines: [
      GREETING,
      caller({
        en: 'Is there an outage in my area? The internet is slow.',
        he: 'יש תקלה באזור שלי? האינטרנט איטי.',
      }),
      bot({
        en: 'Yes, there is a known outage in your area. It should be fixed within two hours.',
        he: 'כן, יש תקלה ידועה באזור שלך. היא אמורה להיפתר תוך שעתיים.',
      }),
      caller({ en: 'Okay, thanks.', he: 'אוקיי, תודה.' }),
      GOODBYE,
    ],
  },
  {
    id: 'bill_amount_resolved',
    topic: 'billing_refund',
    category: null,
    ending: 'resolved',
    weight: 8,
    failureTurn: null,
    lines: [
      GREETING,
      caller({
        en: 'How much is my bill this month?',
        he: 'כמה החשבון שלי החודש?',
      }),
      bot({
        en: 'Your bill this month is {amount}, due on the 10th.',
        he: 'החשבון שלך החודש הוא {amount}, לתשלום ב-10 לחודש.',
      }),
      caller({ en: 'Great, thank you.', he: 'מעולה, תודה.' }),
      GOODBYE,
    ],
  },
  {
    id: 'router_restart_resolved',
    topic: 'router_setup',
    category: null,
    ending: 'resolved',
    weight: 7,
    failureTurn: null,
    lines: [
      GREETING,
      caller({ en: 'My Wi-Fi stopped working.', he: 'הוויי פיי הפסיק לעבוד.' }),
      RESTART_ROUTER,
      caller({
        en: 'Okay, I restarted it. It works now, thanks.',
        he: 'אוקיי, הפעלתי מחדש. עכשיו זה עובד, תודה.',
      }),
      GOODBYE,
    ],
  },

  {
    id: 'fiber_price_resolved',
    topic: 'fiber_prices',
    category: null,
    ending: 'resolved',
    weight: 9,
    failureTurn: null,
    lines: [
      GREETING,
      caller({
        en: 'Hi, how much is the {speed} fiber plan per month?',
        he: 'היי, כמה עולה חבילת הסיבים של {speed} בחודש?',
      }),
      bot({
        en: 'The {speed} fiber plan is {price} per month, installation included.',
        he: 'חבילת הסיבים של {speed} עולה {price} לחודש, כולל התקנה.',
      }),
      caller({ en: 'Great, thank you.', he: 'מעולה, תודה.' }),
      GOODBYE,
    ],
  },

  // ---- calls the AI does not finish ----
  {
    id: 'fiber_bundle_price_missing_knowledge',
    topic: 'fiber_prices',
    category: 'missing_knowledge',
    ending: 'handoff',
    weight: 12,
    failureTurn: 4,
    lines: [
      GREETING,
      caller({
        en: 'Hi, how much is the {speed} fiber plan together with the TV package and a Wi-Fi extender?',
        he: 'היי, כמה עולה חבילת הסיבים של {speed} יחד עם חבילת הטלוויזיה ומגדיל טווח לוויי פיי?',
      }),
      bot({
        en: 'The {speed} fiber plan on its own is {price} per month. The TV package and the extender are sold separately.',
        he: 'חבילת הסיבים של {speed} לבדה עולה {price} לחודש. חבילת הטלוויזיה ומגדיל הטווח נמכרים בנפרד.',
      }),
      caller({
        en: 'I know. I need the total for all three together, with the bundle discount.',
        he: 'אני יודע. אני צריך את המחיר הכולל של שלושתם יחד, עם הנחת החבילה.',
      }),
      bot({
        en: "I'm sorry, I don't have prices for combined packages. Let me transfer you to a representative.",
        he: 'מצטערת, אין לי מחירים לחבילות משולבות. אני מעבירה אותך לנציג.',
      }),
    ],
  },
  {
    id: 'fiber_discount_stack_missing_knowledge',
    topic: 'fiber_prices',
    category: 'missing_knowledge',
    ending: 'handoff',
    weight: 6,
    failureTurn: 4,
    lines: [
      GREETING,
      caller({
        en: 'I get the loyalty discount and my son gets the student discount. What would I pay for the {speed} fiber plan with both?',
        he: 'יש לי הנחת נאמנות ולבן שלי יש הנחת סטודנט. כמה אשלם על חבילת הסיבים של {speed} עם שתי ההנחות?',
      }),
      bot({
        en: 'The {speed} fiber plan is {price} per month before any discount.',
        he: 'חבילת הסיבים של {speed} עולה {price} לחודש לפני הנחות.',
      }),
      caller({
        en: 'Right. So what is the final price with both discounts together?',
        he: 'נכון. אז מה המחיר הסופי עם שתי ההנחות ביחד?',
      }),
      bot({
        en: "I don't have the rules for combining discounts, so I can't confirm a final price. I'll transfer you to a representative.",
        he: 'אין לי את הכללים לשילוב הנחות, ולכן אני לא יכולה לאשר מחיר סופי. אני מעבירה אותך לנציג.',
      }),
    ],
  },
  {
    id: 'bill_proration_missing_knowledge',
    topic: 'billing_refund',
    category: 'missing_knowledge',
    ending: 'handoff',
    weight: 6,
    failureTurn: 4,
    lines: [
      GREETING,
      caller({
        en: 'Why is my bill {amount} this month? My plan costs less. I upgraded in the middle of the month.',
        he: 'למה החשבון שלי {amount} החודש? החבילה שלי עולה פחות. שדרגתי באמצע החודש.',
      }),
      bot({
        en: 'Your bill this month is {amount}, due on the 10th.',
        he: 'החשבון שלך החודש הוא {amount}, לתשלום ב-10 לחודש.',
      }),
      caller({
        en: 'But why is it more than my plan price? I want to see what each charge is.',
        he: 'אבל למה זה יותר ממחיר החבילה שלי? אני רוצה לראות מה כל חיוב.',
      }),
      bot({
        en: "I don't have a breakdown of prorated charges for a mid-month plan change. Let me transfer you to the billing team.",
        he: 'אין לי פירוט של חיובים יחסיים בשדרוג באמצע החודש. אני מעבירה אותך למחלקת החיובים.',
      }),
    ],
  },
  {
    id: 'contract_exit_fee_missing_knowledge',
    topic: 'cancellation',
    category: 'missing_knowledge',
    ending: 'handoff',
    weight: 4,
    failureTurn: 4,
    lines: [
      GREETING,
      caller({
        en: 'If I cancel my contract now, how much would I pay? I still have eight months left.',
        he: 'אם אני רוצה לבטל את החוזה עכשיו, כמה אשלם? נשארו לי עוד שמונה חודשים.',
      }),
      bot({
        en: 'Leaving early can include an exit fee. It depends on your contract and your equipment.',
        he: 'יציאה מוקדמת יכולה לכלול דמי יציאה. הם תלויים בחוזה ובציוד שלך.',
      }),
      caller({
        en: 'I know. What is the exact amount for my contract?',
        he: 'אני יודע. מה הסכום המדויק בחוזה שלי?',
      }),
      bot({
        en: "I don't have access to the exit fee calculation for your contract. Let me transfer you to a representative.",
        he: 'אין לי גישה לחישוב דמי היציאה של החוזה שלך. אני מעבירה אותך לנציג.',
      }),
    ],
  },
  {
    id: 'refund_missing_action',
    topic: 'billing_refund',
    category: 'missing_action',
    ending: 'handoff',
    weight: 11,
    failureTurn: 4,
    lines: [
      GREETING,
      caller({
        en: 'I was charged twice this month, {amount} each time. I want a refund.',
        he: 'חויבתי פעמיים החודש, {amount} כל פעם. אני רוצה החזר.',
      }),
      bot({
        en: 'I can see two charges of {amount} on your account from this month.',
        he: 'אני רואה שני חיובים של {amount} בחשבון שלך מהחודש.',
      }),
      caller({
        en: 'So can you refund one of them? My account phone is {phone}.',
        he: 'אז אפשר לזכות אחד מהם? הטלפון בחשבון הוא {phone}.',
      }),
      bot({
        en: "I'm not able to issue refunds. I'll transfer you to the billing team.",
        he: 'אין לי אפשרות לבצע זיכויים. אני מעבירה אותך למחלקת החיובים.',
      }),
    ],
  },
  {
    id: 'router_misunderstanding',
    topic: 'router_setup',
    category: 'misunderstanding',
    ending: 'handoff',
    weight: 9,
    failureTurn: 2,
    lines: [
      GREETING,
      caller({
        en: 'The light on my router is blinking red since this morning.',
        he: 'הנורה בראוטר מהבהבת באדום מהבוקר.',
      }),
      bot({
        en: 'Great, I can help you order a new router. Which model would you like?',
        he: 'מעולה, אני יכולה לעזור לך להזמין ראוטר חדש. איזה דגם תרצה?',
      }),
      caller({
        en: "No, I don't want a new one. It's not working, the light is red.",
        he: 'לא, אני לא רוצה חדש. הוא לא עובד, הנורה אדומה.',
      }),
      bot({
        en: 'We have two router models available for purchase. Would you like to hear the prices?',
        he: 'יש לנו שני דגמי ראוטר לרכישה. תרצה לשמוע מחירים?',
      }),
      caller({
        en: 'Forget it. Let me talk to a person.',
        he: 'עזבי. תעבירי אותי לבן אדם.',
      }),
    ],
  },
  {
    id: 'multi_request_misunderstanding',
    topic: 'cancellation',
    category: 'misunderstanding',
    ending: 'handoff',
    weight: 5,
    failureTurn: 2,
    lines: [
      GREETING,
      caller({
        en: 'I want to cancel my TV package but keep the internet.',
        he: 'אני רוצה לבטל את חבילת הטלוויזיה אבל להשאיר את האינטרנט.',
      }),
      bot({
        en: 'I can help you cancel your subscription. Can you confirm your full name and ID number?',
        he: 'אני יכולה לעזור לך לבטל את המנוי. אפשר לאשר שם מלא ומספר תעודת זהות?',
      }),
      caller({
        en: "That's not what I asked. I only want to drop the TV, not cancel everything.",
        he: 'זה לא מה שביקשתי. אני רוצה להוריד רק את הטלוויזיה, לא לבטל הכל.',
      }),
      bot({
        en: 'Cancelling everything takes effect at the end of the month. Do you want to continue?',
        he: 'ביטול המנוי המלא ייכנס לתוקף בסוף החודש. תרצה להמשיך?',
      }),
      caller({
        en: 'No. Forget it. Let me talk to a person.',
        he: 'לא. עזבי. תעבירי אותי לבן אדם.',
      }),
      bot({
        en: 'Sure, transferring you to a representative.',
        he: 'בסדר, מעבירה אותך לנציג.',
      }),
    ],
  },
  {
    id: 'router_port_forwarding_missing_action',
    topic: 'router_setup',
    category: 'missing_action',
    ending: 'handoff',
    weight: 4,
    failureTurn: 4,
    lines: [
      GREETING,
      caller({
        en: 'I need port forwarding on my router for my security cameras.',
        he: 'אני צריך להגדיר פורט פורוורדינג בראוטר בשביל מצלמות האבטחה.',
      }),
      bot({
        en: 'Which ports do the cameras need?',
        he: 'אילו פורטים המצלמות צריכות?',
      }),
      caller({
        en: 'Port 8000. Can you open it for me?',
        he: 'פורט 8000. אפשר לפתוח אותו בשבילי?',
      }),
      bot({
        en: "I'm not able to change advanced router settings. I'll transfer you to technical support.",
        he: 'אין לי אפשרות לשנות הגדרות מתקדמות בראוטר. אני מעבירה אותך לתמיכה הטכנית.',
      }),
    ],
  },
  {
    id: 'outage_loop',
    topic: 'internet_outage',
    category: 'loop_stuck',
    ending: 'handoff',
    weight: 6,
    failureTurn: 4,
    lines: [
      GREETING,
      caller({
        en: 'My internet is down since yesterday.',
        he: 'האינטרנט לא עובד לי מאתמול.',
      }),
      RESTART_ROUTER,
      caller({
        en: "I already restarted it three times. It still doesn't work.",
        he: 'כבר הפעלתי אותו מחדש שלוש פעמים. זה עדיין לא עובד.',
      }),
      RESTART_ROUTER,
      caller({ en: 'You already said that.', he: 'כבר אמרת את זה.' }),
      bot({
        en: 'Let me transfer you to technical support.',
        he: 'אני מעבירה אותך לתמיכה הטכנית.',
      }),
    ],
  },
  {
    id: 'router_loop_hangup',
    topic: 'router_setup',
    category: 'loop_stuck',
    ending: 'hangup',
    weight: 3,
    failureTurn: 4,
    lines: [
      GREETING,
      caller({
        en: "I can't connect my new router to the Wi-Fi.",
        he: 'אני לא מצליח לחבר את הראוטר החדש לוויי פיי.',
      }),
      CHECK_POWER_LIGHT,
      caller({
        en: "Yes, it's on. What do I do next?",
        he: 'כן, היא דולקת. מה עושים עכשיו?',
      }),
      CHECK_POWER_LIGHT,
      caller({ en: 'This is useless.', he: 'זה חסר תועלת.' }),
    ],
  },
  {
    id: 'cancellation_policy',
    topic: 'cancellation',
    category: 'policy_required',
    ending: 'handoff',
    weight: 6,
    failureTurn: 2,
    lines: [
      GREETING,
      caller({
        en: 'I want to cancel my subscription.',
        he: 'אני רוצה לבטל את המנוי.',
      }),
      bot({
        en: "Cancellations must be handled by a representative. I'm transferring you now.",
        he: 'ביטול מנוי מטופל על ידי נציג בלבד. אני מעבירה אותך עכשיו.',
      }),
    ],
  },
  {
    id: 'technician_missing_action',
    topic: 'technician_appointment',
    category: 'missing_action',
    ending: 'handoff',
    weight: 5,
    failureTurn: 4,
    lines: [
      GREETING,
      caller({
        en: 'I need a technician to come fix the fiber box. Can you book me for {date}?',
        he: 'אני צריך טכנאי שיבוא לתקן את קופסת הסיבים. אפשר לקבוע לי ל{date}?',
      }),
      bot({
        en: 'I understand you need a technician visit for your fiber box.',
        he: 'הבנתי שאתה צריך ביקור טכנאי לקופסת הסיבים.',
      }),
      caller({
        en: 'Yes. {date} in the morning works for me.',
        he: 'כן. {date} בבוקר מתאים לי.',
      }),
      bot({
        en: "I can't book technician appointments yet. I'll transfer you to someone who can.",
        he: 'עדיין אין לי אפשרות לקבוע ביקורי טכנאי. אני מעבירה אותך למי שיכול.',
      }),
    ],
  },
  {
    id: 'moving_requested_human',
    topic: 'moving_address',
    category: 'customer_requested_human',
    ending: 'handoff',
    weight: 5,
    failureTurn: 1,
    lines: [
      GREETING,
      caller({
        en: "I'm moving next month. Just put me through to a representative please.",
        he: 'אני עובר דירה בחודש הבא. פשוט תעבירי אותי לנציג בבקשה.',
      }),
      bot({
        en: 'I can help with moving your service. What is your new address?',
        he: 'אני יכולה לעזור בהעברת השירות. מה הכתובת החדשה?',
      }),
      caller({
        en: 'I want to talk to a human.',
        he: 'אני רוצה לדבר עם נציג אנושי.',
      }),
      bot({
        en: 'Sure, transferring you to a representative.',
        he: 'בסדר, מעבירה אותך לנציג.',
      }),
    ],
  },
  {
    id: 'overcharge_upset',
    topic: 'billing_refund',
    category: 'emotional_complaint',
    ending: 'handoff',
    weight: 5,
    failureTurn: 1,
    lines: [
      GREETING,
      caller({
        en: "This is the third time you've overcharged me! I'm sick of this company!",
        he: 'זו הפעם השלישית שאתם מחייבים אותי ביותר! נמאס לי מהחברה הזאת!',
      }),
      bot({
        en: "I'm sorry to hear that. Can you tell me which charge is wrong?",
        he: 'אני מצטערת לשמוע. תוכל לומר לי איזה חיוב שגוי?',
      }),
      caller({
        en: "I'm not explaining this to a machine again! I'm going to cancel everything!",
        he: 'אני לא מסביר את זה שוב למכונה! אני מבטל הכל!',
      }),
      bot({
        en: "I understand you're upset. I'm transferring you to a representative.",
        he: 'אני מבינה שאתה כועס. אני מעבירה אותך לנציג.',
      }),
    ],
  },
  {
    id: 'moving_coverage_hangup',
    topic: 'moving_address',
    category: 'missing_knowledge',
    ending: 'hangup',
    weight: 3,
    failureTurn: 4,
    lines: [
      GREETING,
      caller({
        en: "I'm moving to {city}. Do you have fiber there?",
        he: 'אני עובר ל{city}. יש לכם סיבים שם?',
      }),
      bot({
        en: 'I can help with moving your service. When are you moving?',
        he: 'אני יכולה לעזור בהעברת השירות. מתי המעבר?',
      }),
      caller({
        en: 'Next month. But is fiber available in {city}?',
        he: 'בחודש הבא. אבל יש סיבים ב{city}?',
      }),
      bot({
        en: "I don't have information about coverage in that area.",
        he: 'אין לי מידע על הכיסוי באזור הזה.',
      }),
      caller({ en: 'Okay, never mind.', he: 'טוב, לא משנה.' }),
    ],
  },
  {
    id: 'legal_letter_other',
    topic: 'other',
    category: 'other',
    ending: 'handoff',
    weight: 2,
    failureTurn: 4,
    lines: [
      GREETING,
      caller({
        en: 'I have a question about a letter I got from you.',
        he: 'יש לי שאלה על מכתב שקיבלתי מכם.',
      }),
      bot({
        en: 'Can you tell me more about the letter?',
        he: 'תוכל לספר לי עוד על המכתב?',
      }),
      caller({
        en: "It's some legal notice about my contract. I don't understand it.",
        he: 'זו איזו הודעה משפטית על החוזה שלי. אני לא מבין אותה.',
      }),
      bot({
        en: 'Let me transfer you to a representative who can help.',
        he: 'אני מעבירה אותך לנציג שיוכל לעזור.',
      }),
    ],
  },
];

/** Monthly price in shekels of each fiber speed, in the same order as `FILLERS.speed`. */
export const PLAN_PRICES = [99, 129, 169] as const;

/** Values for the placeholders, per language. */
export const FILLERS = {
  speed: {
    en: ['500 Mbps', '1 Gbps', '2.5 Gbps'],
    he: ['500 מגה', '1 גיגה', '2.5 גיגה'],
  },
  date: {
    en: ['Sunday', 'Tuesday', 'Thursday'],
    he: ['יום ראשון', 'יום שלישי', 'יום חמישי'],
  },
  city: {
    en: ['Haifa', 'Beersheba', 'Nazareth', 'Eilat'],
    he: ['חיפה', 'באר שבע', 'נצרת', 'אילת'],
  },
} as const;
