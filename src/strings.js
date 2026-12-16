// كل النصوص الثابتة في مكان واحد. لإضافة لغة جديدة: انسخ كتلة 'ar-eg' وترجمها.
export const DEFAULT_LANG = 'ar-eg';
export const normLang = (l) => (/^en/i.test(String(l || '')) ? 'en' : DEFAULT_LANG);


const ORD = [
  'الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة', 'السابعة', 'الثامنة',
  'التاسعة', 'العاشرة', 'الحادية عشرة', 'الثانية عشرة', 'الثالثة عشرة', 'الرابعة عشرة',
  'الخامسة عشرة', 'السادسة عشرة', 'السابعة عشرة', 'الثامنة عشرة', 'التاسعة عشرة', 'العشرون'
];

function countText(n) {
  if (n === 1) return 'عميل واحد';
  if (n === 2) return 'عميلين';
  if (n <= 10) return n + ' عملاء';
  return n + ' عميل';
}

export const STR = {
  'ar-eg': {
        welcome:
      'وعليكم السلام ورحمة الله وبركاته، أهلًا بك في ورشة «دوز فيكس فون»\n(لتشخيص مشاكل وأعطال الهواتف).',
    intro: 'دي كل المشاكل المحتملة اللي ممكن تكون سبب العطل، تابع معايا خطوة بخطوة، وإن شاء الله مشكلتك هتتحل.',
    outro: '',
    closing:
      'لو المشكلة اتحلت معاك بإذن الله، يا ريت ترجع تقولنا اتحلت إزاي وبأي طريقة، علشان نقدر نساعد غيرك ونحسّن الموقع لتشخيص أعطال الهواتف وحلها.',    thanksReply: 'الشكر لله، تحت أمرك.',
    farewell: 'السلام عليكم ورحمة الله وبركاته.',
    problemTitle: (n) => 'المشكلة ' + (ORD[n - 1] || 'رقم ' + n),
    fixLabel: 'الحل:',
    // بند 20: الأرقام من العدّادات الحقيقية فقط
    proven: (model, n, solution, fromCustomer) =>
      'ملحوظة مهمة: المشكلة دي اتحلت قبل كده على نفس موديلك (' + model + ') عند ' + countText(n) + '، ' +
      (fromCustomer ? 'وقالوا إن اللي حلها: ' : 'بالحل ده: ') + solution +
      '. جرّب الطريقة دي الأول لأنها مجرّبة.',
    // بند 8
    warranty: (year) =>
      'تنبيه الضمان: جهازك نزل سنة ' + year + '، فممكن يكون لسه في الضمان. لو الحل هيحتاج تغيير قطعة، الأفضل تعمل التغيير في الضمان الأول. ' +
      'ده تقدير بس، اتأكد من فاتورة الشراء أو كارت الضمان لأن مدة الضمان بتختلف حسب البلد والوكيل.',
    // بند 11
    priceTitle: 'التكلفة التقريبية:',
    priceRoughTitle: 'بس دي تكلفة تقريبية وليست دقيقة:',
    softLabel: 'مصنعية السوفت وير:',
    partsLabel: 'قطعة الغيار:',
    solderLabel: 'مصنعية اللحام:',
    fitLabel: 'مصنعية الفك والتركيب:',
    totalLabel: 'الإجمالي التقريبي:',
    currency: 'جنيه',
    to: 'إلى',
    selfFix: 'الحل ده تعمله بنفسك ومش هيكلفك حاجة.',
    priceMarket: 'ده سعر السوق حاليًا وممكن يتغير من محل لمحل.',
    priceApprox: 'السعر تقريبي وسعر السوق حاليًا مش واضح.',
    priceFail: 'معرفتش أوصل لسعر مناسب دلوقتي، اسأل فني صيانة قريب منك عن السعر.',
    noAnswer: 'لا توجد إجابة الآن، حاول مرة أخرى.',
    otherDevice: 'لو عندك مشكلة في تليفون تاني، دوس على زرار «اختيار جهاز تاني» اللي فوق الشات، واختار نوع التليفون بتاعك، وابدأ محادثة من الأول، والفني هيرد عليك ويحل معاك المشكلة.',
    dailyLimit: 'وصلتوا للحد اليومي للتشخيصات من نفس الشبكة. جرّب تاني بعد ما العداد يخلص.',
    sourceWord: 'المصدر: ',
    partTypes: null,
    ended: 'انتهت المحادثة.',
    endedHint: 'ابدأ تشخيصًا جديدًا لو محتاج.',
    imgLimit: 'وصلت إلى الحد الأقصى للصور في هذه الجلسة. أكمل وصف المشكلة بالكلام، أو ابدأ تشخيصًا جديدًا.',
    err: {
      timeout: 'الرد اتأخر أكتر من المعتاد.',
      busy: 'الخدمة مشغولة دلوقتي بسبب كتر الطلبات.',
      config: 'في مشكلة في إعدادات الموقع، بلّغ إدارة الموقع.',
      upstream: 'حصلت مشكلة مؤقتة في خدمة التشخيص.',
      network: 'تعذر الاتصال بخدمة التشخيص دلوقتي.',
      unknown: 'حصلت مشكلة غير متوقعة.'
    }
  }
};

STR.en = {
  welcome: 'Hello, and welcome to the "DOOZ FIX PHONE" workshop\n(for diagnosing phone problems and faults).',
  intro: 'Here are all the possible causes of the fault. Follow me step by step, and hopefully your problem will be solved.',
  outro: '',
  closing: 'If the problem gets solved, please come back and tell us how you fixed it, so we can help others and improve this phone diagnosis site.',
  thanksReply: "You're welcome, happy to help.",
  farewell: 'Take care, and thank you for using DOOZ FIX PHONE.',
  problemTitle: (n) => 'Problem ' + n + ':',
  fixLabel: 'Fix:',
  proven: (model, n, solution, fromCustomer) => {
    const who = n === 1 ? 'one customer' : n + ' customers';
    const hasAr = /[\u0600-\u06FF]/.test(String(solution || ''));
    return 'Good to know: this problem was already solved on the same model (' + model + ') by ' + who + '.' +
      (hasAr ? '' : (fromCustomer ? ' What worked for them: ' : ' With this fix: ') + solution + '.') + ' Try this first because it is proven.';
  },
  warranty: (year) =>
    'Warranty note: your phone came out in ' + year + ', so it may still be under warranty. If the fix needs a part replacement, it is better to do it under warranty first. ' +
    'This is only an estimate, so check your purchase invoice or warranty card because warranty length varies by country and seller.',
  priceTitle: 'Approximate cost:',
  priceRoughTitle: 'This is a rough estimate, not an exact price:',
  softLabel: 'Software service fee:',
  partsLabel: 'Spare part:',
  solderLabel: 'Soldering labor:',
  fitLabel: 'Disassembly and fitting labor:',
  totalLabel: 'Approximate total:',
  currency: 'EGP',
  to: 'to',
  selfFix: 'You can do this fix yourself and it should cost you nothing.',
  priceMarket: 'This is the current market price and it can vary from shop to shop.',
  priceApprox: 'The price is approximate and the current market price is not clear.',
  priceFail: "I couldn't find a suitable price right now. Ask a repair technician near you for the price.",
  priceNoSource: "Here we diagnose the fault and give you the technical fixes accurately, but we can't set exact spare-part prices because they vary from place to place and over time. Ask a repair technician for the exact price and the labor cost.",
  noAnswer: 'There is no answer right now, please try again.',
  otherDevice: 'If you have a problem with another phone, tap the "Choose another device" button above the chat, pick your phone type, and start a new chat. The technician will reply and solve it with you.',
  dailyLimit: 'The daily diagnosis limit for this network has been reached. Try again after the counter ends.',
  sourceWord: 'Source: ',
  partTypes: { 'أصلي': 'Original', 'خلع': 'Used genuine (pulled)', 'هاي كوبي': 'High-grade copy', 'كوبي': 'Standard copy' },
  ended: 'The conversation has ended.',
  endedHint: 'Start a new diagnosis if you need to.',
  imgLimit: 'You reached the maximum number of images in this session. Continue describing the problem in words, or start a new diagnosis.',
  err: {
    timeout: 'The reply took longer than usual.',
    busy: 'The service is busy right now because of many requests.',
    config: 'There is a problem with the site settings, please tell the site admin.',
    upstream: 'A temporary problem happened in the diagnosis service.',
    network: 'Could not reach the diagnosis service right now.',
    unknown: 'An unexpected problem happened.'
  }
};

export function getStr(lang) {
  return STR[lang] || STR[normLang(lang)] || STR[DEFAULT_LANG];
}
