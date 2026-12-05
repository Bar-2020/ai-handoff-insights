import type { LineTemplate, Localized, ScenarioTemplate } from './types.js';

/**
 * Synthetic calls to a fictional fiber ISP ("NetLine").
 * Placeholders in braces are filled per call: {speed} {amount} {date} {city} {phone}.
 * Weights are chosen so the expected leaderboard is known in advance:
 * missing knowledge (fiber prices) first, then missing action (refunds),
 * then misunderstanding.
 */

const bot = (text: Localized): LineTemplate => ({ speaker: 'bot', text });
const caller = (text: Localized): LineTemplate => ({ speaker: 'caller', text });

const GREETING = bot({
  en: "Hi, you've reached NetLine customer service. How can I help?",
  he: 'שלום, הגעת לשירות הלקוחות של נטליין. איך אפשר לעזור?',
  ar: 'مرحبا، وصلت إلى خدمة عملاء نت لاين. كيف يمكنني المساعدة؟',
});

const GOODBYE = bot({
  en: "You're welcome. Have a good day.",
  he: 'בשמחה. יום טוב.',
  ar: 'على الرحب والسعة. يوما سعيدا.',
});

const RESTART_ROUTER = bot({
  en: 'Please restart your router and wait two minutes.',
  he: 'אנא הפעל מחדש את הראוטר והמתן שתי דקות.',
  ar: 'يرجى إعادة تشغيل الراوتر والانتظار دقيقتين.',
});

const CHECK_POWER_LIGHT = bot({
  en: "Please check that the router's power light is on.",
  he: 'אנא בדוק שנורת החשמל של הראוטר דולקת.',
  ar: 'يرجى التأكد من أن ضوء الطاقة في الراوتر مضاء.',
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
        ar: 'هل يوجد عطل في منطقتي؟ الإنترنت بطيء.',
      }),
      bot({
        en: 'Yes, there is a known outage in your area. It should be fixed within two hours.',
        he: 'כן, יש תקלה ידועה באזור שלך. היא אמורה להיפתר תוך שעתיים.',
        ar: 'نعم، يوجد عطل معروف في منطقتك. من المتوقع إصلاحه خلال ساعتين.',
      }),
      caller({ en: 'Okay, thanks.', he: 'אוקיי, תודה.', ar: 'حسنا، شكرا.' }),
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
        ar: 'كم فاتورتي هذا الشهر؟',
      }),
      bot({
        en: 'Your bill this month is {amount}, due on the 10th.',
        he: 'החשבון שלך החודש הוא {amount}, לתשלום ב-10 לחודש.',
        ar: 'فاتورتك هذا الشهر {amount}، مستحقة في اليوم العاشر.',
      }),
      caller({ en: 'Great, thank you.', he: 'מעולה, תודה.', ar: 'ممتاز، شكرا.' }),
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
      caller({ en: 'My Wi-Fi stopped working.', he: 'הוויי פיי הפסיק לעבוד.', ar: 'توقف الواي فاي عن العمل.' }),
      RESTART_ROUTER,
      caller({
        en: 'Okay, I restarted it. It works now, thanks.',
        he: 'אוקיי, הפעלתי מחדש. עכשיו זה עובד, תודה.',
        ar: 'حسنا، أعدت تشغيله. يعمل الآن، شكرا.',
      }),
      GOODBYE,
    ],
  },

  // ---- calls the AI does not finish ----
  {
    id: 'fiber_prices_missing_knowledge',
    topic: 'fiber_prices',
    category: 'missing_knowledge',
    ending: 'handoff',
    weight: 17,
    failureTurn: 4,
    lines: [
      GREETING,
      caller({
        en: 'Hi, how much is the {speed} fiber plan per month?',
        he: 'היי, כמה עולה חבילת הסיבים של {speed} בחודש?',
        ar: 'مرحبا، كم سعر باقة الألياف {speed} في الشهر؟',
      }),
      bot({
        en: 'Our fiber plans come in several speeds. Which speed are you interested in?',
        he: 'יש לנו חבילות סיבים בכמה מהירויות. איזו מהירות מעניינת אותך?',
        ar: 'لدينا باقات ألياف بعدة سرعات. أي سرعة تهمك؟',
      }),
      caller({
        en: '{speed}. I just need the price.',
        he: '{speed}. אני רק צריך את המחיר.',
        ar: '{speed}. أحتاج السعر فقط.',
      }),
      bot({
        en: "I'm sorry, I don't have the current prices for that plan. Let me transfer you to a representative.",
        he: 'מצטערת, אין לי את המחירים העדכניים לחבילה הזו. אני מעבירה אותך לנציג.',
        ar: 'عذرا، ليست لدي الأسعار الحالية لهذه الباقة. سأحولك إلى ممثل خدمة.',
      }),
    ],
  },
  {
    id: 'refund_missing_action',
    topic: 'billing_refund',
    category: 'missing_action',
    ending: 'handoff',
    weight: 13,
    failureTurn: 4,
    lines: [
      GREETING,
      caller({
        en: 'I was charged twice this month, {amount} each time. I want a refund.',
        he: 'חויבתי פעמיים החודש, {amount} כל פעם. אני רוצה החזר.',
        ar: 'تم خصم {amount} مرتين هذا الشهر. أريد استرداد المبلغ.',
      }),
      bot({
        en: 'I can see two charges of {amount} on your account from this month.',
        he: 'אני רואה שני חיובים של {amount} בחשבון שלך מהחודש.',
        ar: 'أرى خصمين بقيمة {amount} في حسابك هذا الشهر.',
      }),
      caller({
        en: 'So can you refund one of them? My account phone is {phone}.',
        he: 'אז אפשר לזכות אחד מהם? הטלפון בחשבון הוא {phone}.',
        ar: 'إذن هل يمكنك إرجاع أحدهما؟ رقم الهاتف في الحساب {phone}.',
      }),
      bot({
        en: "I'm not able to issue refunds. I'll transfer you to the billing team.",
        he: 'אין לי אפשרות לבצע זיכויים. אני מעבירה אותך למחלקת החיובים.',
        ar: 'لا أستطيع إجراء استرداد المبالغ. سأحولك إلى قسم الفواتير.',
      }),
    ],
  },
  {
    id: 'router_misunderstanding',
    topic: 'router_setup',
    category: 'misunderstanding',
    ending: 'handoff',
    weight: 12,
    failureTurn: 2,
    lines: [
      GREETING,
      caller({
        en: 'The light on my router is blinking red since this morning.',
        he: 'הנורה בראוטר מהבהבת באדום מהבוקר.',
        ar: 'الضوء في الراوتر يومض باللون الأحمر منذ الصباح.',
      }),
      bot({
        en: 'Great, I can help you order a new router. Which model would you like?',
        he: 'מעולה, אני יכולה לעזור לך להזמין ראוטר חדש. איזה דגם תרצה?',
        ar: 'ممتاز، يمكنني مساعدتك في طلب راوتر جديد. أي طراز تريد؟',
      }),
      caller({
        en: "No, I don't want a new one. It's not working, the light is red.",
        he: 'לא, אני לא רוצה חדש. הוא לא עובד, הנורה אדומה.',
        ar: 'لا، لا أريد راوترا جديدا. إنه لا يعمل، الضوء أحمر.',
      }),
      bot({
        en: 'We have two router models available for purchase. Would you like to hear the prices?',
        he: 'יש לנו שני דגמי ראוטר לרכישה. תרצה לשמוע מחירים?',
        ar: 'لدينا طرازان من الراوتر للشراء. هل تريد سماع الأسعار؟',
      }),
      caller({
        en: 'Forget it. Let me talk to a person.',
        he: 'עזבי. תעבירי אותי לבן אדם.',
        ar: 'انسَ الأمر. أريد التحدث مع شخص.',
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
        ar: 'الإنترنت لا يعمل عندي منذ أمس.',
      }),
      RESTART_ROUTER,
      caller({
        en: "I already restarted it three times. It still doesn't work.",
        he: 'כבר הפעלתי אותו מחדש שלוש פעמים. זה עדיין לא עובד.',
        ar: 'أعدت تشغيله ثلاث مرات. ما زال لا يعمل.',
      }),
      RESTART_ROUTER,
      caller({ en: 'You already said that.', he: 'כבר אמרת את זה.', ar: 'لقد قلت هذا من قبل.' }),
      bot({
        en: 'Let me transfer you to technical support.',
        he: 'אני מעבירה אותך לתמיכה הטכנית.',
        ar: 'سأحولك إلى الدعم الفني.',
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
        ar: 'لا أستطيع توصيل الراوتر الجديد بشبكة الواي فاي.',
      }),
      CHECK_POWER_LIGHT,
      caller({
        en: "Yes, it's on. What do I do next?",
        he: 'כן, היא דולקת. מה עושים עכשיו?',
        ar: 'نعم، إنه مضاء. ماذا أفعل الآن؟',
      }),
      CHECK_POWER_LIGHT,
      caller({ en: 'This is useless.', he: 'זה חסר תועלת.', ar: 'هذا بلا فائدة.' }),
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
        ar: 'أريد إلغاء اشتراكي.',
      }),
      bot({
        en: "Cancellations must be handled by a representative. I'm transferring you now.",
        he: 'ביטול מנוי מטופל על ידי נציג בלבד. אני מעבירה אותך עכשיו.',
        ar: 'يتم التعامل مع إلغاء الاشتراك من قبل ممثل خدمة فقط. سأحولك الآن.',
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
        ar: 'أحتاج فنيا لإصلاح صندوق الألياف. هل يمكنك حجز موعد يوم {date}؟',
      }),
      bot({
        en: 'I understand you need a technician visit for your fiber box.',
        he: 'הבנתי שאתה צריך ביקור טכנאי לקופסת הסיבים.',
        ar: 'فهمت أنك تحتاج زيارة فني لصندوق الألياف.',
      }),
      caller({
        en: 'Yes. {date} in the morning works for me.',
        he: 'כן. {date} בבוקר מתאים לי.',
        ar: 'نعم. صباح يوم {date} يناسبني.',
      }),
      bot({
        en: "I can't book technician appointments yet. I'll transfer you to someone who can.",
        he: 'עדיין אין לי אפשרות לקבוע ביקורי טכנאי. אני מעבירה אותך למי שיכול.',
        ar: 'لا أستطيع حجز مواعيد الفنيين بعد. سأحولك إلى من يستطيع.',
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
        ar: 'سأنتقل الشهر القادم. حولني إلى ممثل خدمة من فضلك.',
      }),
      bot({
        en: 'I can help with moving your service. What is your new address?',
        he: 'אני יכולה לעזור בהעברת השירות. מה הכתובת החדשה?',
        ar: 'يمكنني المساعدة في نقل الخدمة. ما هو عنوانك الجديد؟',
      }),
      caller({
        en: 'I want to talk to a human.',
        he: 'אני רוצה לדבר עם נציג אנושי.',
        ar: 'أريد التحدث مع موظف.',
      }),
      bot({
        en: 'Sure, transferring you to a representative.',
        he: 'בסדר, מעבירה אותך לנציג.',
        ar: 'حسنا، سأحولك إلى ممثل خدمة.',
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
        ar: 'هذه ثالث مرة تخصمون مني أكثر من اللازم! لقد سئمت من هذه الشركة!',
      }),
      bot({
        en: "I'm sorry to hear that. Can you tell me which charge is wrong?",
        he: 'אני מצטערת לשמוע. תוכל לומר לי איזה חיוב שגוי?',
        ar: 'يؤسفني سماع ذلك. هل يمكنك إخباري أي خصم خاطئ؟',
      }),
      caller({
        en: "I'm not explaining this to a machine again! I'm going to cancel everything!",
        he: 'אני לא מסביר את זה שוב למכונה! אני מבטל הכל!',
        ar: 'لن أشرح هذا لآلة مرة أخرى! سألغي كل شيء!',
      }),
      bot({
        en: "I understand you're upset. I'm transferring you to a representative.",
        he: 'אני מבינה שאתה כועס. אני מעבירה אותך לנציג.',
        ar: 'أفهم أنك منزعج. سأحولك إلى ممثل خدمة.',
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
        ar: 'سأنتقل إلى {city}. هل لديكم ألياف هناك؟',
      }),
      bot({
        en: 'I can help with moving your service. When are you moving?',
        he: 'אני יכולה לעזור בהעברת השירות. מתי המעבר?',
        ar: 'يمكنني المساعدة في نقل الخدمة. متى ستنتقل؟',
      }),
      caller({
        en: 'Next month. But is fiber available in {city}?',
        he: 'בחודש הבא. אבל יש סיבים ב{city}?',
        ar: 'الشهر القادم. لكن هل تتوفر الألياف في {city}؟',
      }),
      bot({
        en: "I don't have information about coverage in that area.",
        he: 'אין לי מידע על הכיסוי באזור הזה.',
        ar: 'ليست لدي معلومات عن التغطية في تلك المنطقة.',
      }),
      caller({ en: 'Okay, never mind.', he: 'טוב, לא משנה.', ar: 'حسنا، لا يهم.' }),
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
        ar: 'لدي سؤال عن رسالة وصلتني منكم.',
      }),
      bot({
        en: 'Can you tell me more about the letter?',
        he: 'תוכל לספר לי עוד על המכתב?',
        ar: 'هل يمكنك إخباري المزيد عن الرسالة؟',
      }),
      caller({
        en: "It's some legal notice about my contract. I don't understand it.",
        he: 'זו איזו הודעה משפטית על החוזה שלי. אני לא מבין אותה.',
        ar: 'إنه إشعار قانوني بخصوص عقدي. لا أفهمه.',
      }),
      bot({
        en: 'Let me transfer you to a representative who can help.',
        he: 'אני מעבירה אותך לנציג שיוכל לעזור.',
        ar: 'سأحولك إلى ممثل خدمة يمكنه المساعدة.',
      }),
    ],
  },
];

/** Values for the placeholders, per language. */
export const FILLERS = {
  speed: {
    en: ['500 Mbps', '1 Gbps', '2.5 Gbps'],
    he: ['500 מגה', '1 גיגה', '2.5 גיגה'],
    ar: ['500 ميغا', '1 جيجا', '2.5 جيجا'],
  },
  date: {
    en: ['Sunday', 'Tuesday', 'Thursday'],
    he: ['יום ראשון', 'יום שלישי', 'יום חמישי'],
    ar: ['الأحد', 'الثلاثاء', 'الخميس'],
  },
  city: {
    en: ['Haifa', 'Beersheba', 'Nazareth', 'Eilat'],
    he: ['חיפה', 'באר שבע', 'נצרת', 'אילת'],
    ar: ['حيفا', 'بئر السبع', 'الناصرة', 'إيلات'],
  },
} as const;
