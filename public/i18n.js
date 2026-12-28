// اللغة: الافتراضي عربي للكل، والإنجليزي اختيار صريح (زرار التبديل أو ?lang=en). الاختيار بيتحفظ.
(function () {
  var KEY = 'dfp_lang_v1', lang = null, q = location.search.match(/[?&]lang=(ar|en)/);
  try { if (q) localStorage.setItem(KEY, q[1]); lang = localStorage.getItem(KEY); } catch (_) {}
  if (q) lang = q[1];
  // الافتراضي عربي للكل (بدون أي كشف خاص بالبوتات — ممنوع cloaking) والإنجليزي اختيار صريح
  if (lang !== 'ar' && lang !== 'en') lang = 'ar';
  var EN = lang === 'en';
  var D = {
 "الاقتراحات والشكاوي": "Suggestions and complaints",
 "💡 الاقتراحات والشكاوي": "💡 Suggestions and complaints",
 "روابط الموقع": "Site links",
 "تم ✓": "Done ✓",
 "اسمع": "Listen",
 "إيقاف": "Stop",
 "اكتب نوع الهاتف أو الموديل، أو اكتبه في خانة شرح المشكلة.": "Write the phone type or model, or write it in the problem description box.",
 "اتحلت": "Solved",
 "بحوّل صوتك لنص...": "Converting your voice to text...",
 "معرفتش أشغّل الصوت دلوقتي، جرّب تاني.": "Couldn't play the audio right now, try again.",
 "هاتف آخر": "Other phone",
 "لتشخيص مشاكل وأعطال الهواتف": "Phone problem and fault diagnosis",
 "اشرح مشكلة موبايلك واعرف السبب والحل في دقايق": "Describe your phone problem and learn the cause and fix in minutes",
 "تشخيص أدق": "More accurate diagnosis",
 "درع الحماية": "Protection shield",
 "اسأل Zimil Ai": "Ask Zimil Ai",
 "اسحب الدائرة لتحريكها — اضغط لفتح الدردشة": "Drag the circle to move it — tap to open chat",
 "Zimil Ai — المساعد الذكي": "Zimil Ai — smart assistant",
 "أهلاً 👋 اسألني عن أي حاجة — الموقع، تشخيص الموبايلات، أو أي سؤال عام.": "Hi 👋 Ask me anything — the site, phone diagnosis, or any general question.",
 "اكتب سؤالك... (600 حرف كحد أقصى)": "Type your question... (max 600 chars)",
 "بيفكر... ⏳": "Thinking... ⏳",
 "حصلت مشكلة في الاتصال. حاول تاني.": "Connection problem. Try again.",
 "الحد المؤقت للزوار — استنى شوية وجرّب تاني 🙏": "Guest rate limit — wait a bit and retry 🙏",
 "الخدمة نايمة دلوقتي — جرّب بعد شوية 😴": "The service is sleeping right now — try again later 😴",
 "الرسالة أطول من 600 حرف — اختصرها شوية 🙏": "Message is over 600 chars — shorten it 🙏",
 "حمّل التطبيق وفحص موبايلك من جوه": "Get the app and check your phone from the inside",
 "الماركة": "Brand",
 "الموديل": "Model",
 "إعلان": "Ad",
 "نظام التشغيل وإصداره": "Operating system and version",
 "اختياري": "optional",
 "مثال: أندرويد 15": "e.g. Android 15",
 "نوع العيب": "Fault category",
 "العيب بالتحديد": "Exact fault",
 "اشرح المشكلة بالتفصيل": "Describe the problem in detail",
 "اكتب أي حاجة حصلت للجهاز قبل العطل، بتساعدنا نحدد السبب بدقة.": "Write anything that happened to the device before the fault; it helps us find the cause.",
 "مثال: الشاشة اتغيرت وحساس المكالمات مش شغال...": "e.g. The screen was replaced and the proximity sensor stopped working...",
 "اكتب اسم هاتفك وموديله في وصف المشكلة، عشان الفني يعرفه.": "Write your phone name and model in the description so the technician knows it.",
 "ابدأ الكلام مع الفني": "Start chatting with the technician",
 "اقتراح لتطوير الموقع": "Suggest an improvement",
 "🔗 شارك الموقع": "🔗 Share the site",
 "عروض ومحتوى مُموَّل قد يهمك": "Sponsored offers you may like",
 "↩ اختيار جهاز تاني": "↩ Choose another device",
 "💡 اقتراح لتطوير الموقع": "💡 Suggest an improvement",
 "المشكلة ماتحلتش معايا": "Not solved",
 "اتحلت ✅": "Solved ✅",
 "🔗 شارك الموقع مع حد محتاجه": "🔗 Share with someone who needs it",
 "نسخ المحادثة": "Copy conversation",
 "تم النسخ ✓": "Copied ✓",
 "اكتب ردك هنا...": "Write your reply here...",
 "إلغاء الصورة": "Remove photo",
 "ارفع صورة": "Upload a photo",
 "سجّل رسالة صوتية": "Record a voice message",
 "اكتب بصوتك": "Dictate",
 "إرسال": "Send",
 "خلصت المحادثة": "Conversation finished",
 "لو لسه محتاج مساعدة، ابدأ مشكلة جديدة.": "If you still need help, start a new problem.",
 "ابدأ من جديد": "Start again",
 "أدلة أعطال الموبايلات الشائعة": "Common phone fault guides",
 "سياسة الخصوصية": "Privacy policy",
 "مش لاقي جهازك؟": "Can't find your device?",
 "اكتب اسم موبايلك وهنضيفه في الموقع قريب.": "Write your phone name and we'll add it soon.",
 "اسم الموديل": "Model name",
 "أي تفاصيل تانية (اختياري)": "Any other details (optional)",
 "وسيلة تواصل (اختياري): رقم هاتف أو إيميل أو طريقة تواصل لو حابب نتواصل معاك بعد تحديث البيانات": "Contact (optional): phone, email or another way, if you want us to reach you after the update",
 "ممكن تسيبها فاضية": "You can leave it empty",
 "إلغاء": "Cancel",
 "قول لنا إيه اللي نضيفه أو نحسنه.": "Tell us what to add or improve.",
 "اقتراحك": "Your suggestion",
 "وسيلة تواصل (اختياري): رقم هاتف أو إيميل أو طريقة تواصل لو حابب نتواصل معاك": "Contact (optional): phone, email or another way, if you want us to reach you",
 "المشكلة ماتحلتش معاك؟": "Problem not solved?",
 "هنبعت المحادثة كاملة لفريق الورشة عشان يراجعوها. سيب وسيلة تواصل لو حابب نتواصل معاك لما نلاقي حل.": "We'll send the full conversation to the workshop team to review. Leave a contact if you want us to reach you when we find a solution.",
 "تفاصيل إضافية (اختياري)": "More details (optional)",
 "وسيلة تواصل (اختياري): رقم هاتف أو إيميل أو طريقة تواصل": "Contact (optional): phone, email or another way",
 "الحمد لله! 🎉": "Great news! 🎉",
 "قولّنا إيه اللي حلها؟": "Tell us what fixed it",
 "تخطي": "Skip",
 "🔗 ابعت الموقع لصاحبك": "🔗 Send the site to a friend",
 "إغلاق": "Close",
 "لو الموقع فادك، ابعته لصاحبك اللي ممكن يحتاجه.": "If the site helped you, send it to a friend who may need it.",
 "الحمد لله ✓": "Thanks ✓",
 "مش لاقي جهازك؟ قولّنا وهنضيفه": "Can't find your device? Tell us",
 "مش لاقي موديل جهازك": "Can't find your model",
 "مش لاقي جهازك": "Can't find your device",
 "اختار فئة العيب...": "Choose a fault category...",
 "اختار العيب...": "Choose the fault...",
 "اختار فئة العيب وبعدها العيب بالتحديد الأول.": "First choose the fault category and then the exact fault.",
 "اكتب المشكلة في خانة الشرح الأول.": "Write the problem in the description box first.",
 "معرفتش أقرأ الصورة، جرب صورة تانية.": "I couldn't read the photo, try another one.",
 "جاري مراجعة مشكلتك...": "Reviewing your problem...",
 "الفني بيراجع ردك...": "The technician is reading your reply...",
 "جرّب تاني": "Try again",
 "السيرفر رد بشكل غير متوقع.": "The server replied unexpectedly.",
 "الرد اتأخر أكتر من المعتاد.": "The reply took longer than usual.",
 "مفيش اتصال بالنت أو السيرفر مش متاح دلوقتي.": "No internet connection, or the server is unavailable.",
 "حصلت مشكلة غير متوقعة.": "Something unexpected went wrong.",
 "معنديش إجابة دلوقتي، جرب تاني.": "I don't have an answer right now, try again.",
 "الرد ماوصلش قبل ما الصفحة تتقفل.": "The reply didn't arrive before the page was closed.",
 "دي صورة المشكلة، حللي إيه العطل والحل.": "This is a photo of the problem. What is the fault and the fix?",
 "المتصفح ده مش بيدعم تسجيل الصوت، اكتب رسالتك.": "This browser doesn't support recording, please type your message.",
 "لازم تسمح للموقع باستخدام الميكروفون عشان تسجّل صوتك.": "Allow microphone access to record your voice.",
 "التسجيل قصير أوي، جرّب تاني.": "The recording is too short, try again.",
 "سمعناك 👂 بنكتب كلامك...": "We heard you 👂 writing it down...",
 "كلامك بيتكتب دلوقتي ✍️": "Your words are being written ✍️",
 "لحظات والكلام يظهر قدامك...": "Your text will appear in a moment...",
 "معرفتش أحوّل الصوت لنص، جرّب تاني.": "I couldn't convert the audio to text, try again.",
 "معرفتش أحوّل الصوت لنص، جرّب تاني أو اكتب رسالتك.": "I couldn't convert the audio, try again or type your message.",
 "جاري الإرسال...": "Sending...",
 "حصلت مشكلة في الإرسال، جرب تاني.": "Sending failed, try again.",
 "تم الإرسال، شكرًا ليك.": "Sent, thank you.",
 "حصلت مشكلة في الاتصال، جرب تاني.": "Connection problem, try again.",
 "اكتب اسم الموديل أولًا.": "Write the model name first.",
 "اكتب اقتراحك أولًا.": "Write your suggestion first.",
 "تشخيص عطل موبايلك بالعربي ومجانًا": "Free phone fault diagnosis",
 "انسخ الرابط:": "Copy the link:",
 "تم نسخ الرابط ✓": "Link copied ✓",
 "وضع صاحب الموقع شغال ✓": "Owner mode is on ✓",
 "مفتاح صاحب الموقع مش مطابق للسر في Cloudflare ⚠️": "The owner key doesn't match the Cloudflare secret ⚠️",
 "ميزة أو إعداد مش عارف أشغّله": "A feature or setting I can't use",
 "نقل البيانات": "Data transfer",
 "النسخ الاحتياطي": "Backup",
 "تغيير الرنة": "Changing the ringtone",
 "مشاركة الإنترنت": "Internet sharing",
 "تسجيل الشاشة": "Screen recording",
 "وضع الطوارئ": "Emergency mode",
 "حاجة تانية (هكتبها في الوصف)": "Something else (I'll describe it)",
 "الشاشة واللمس": "Screen and touch",
 "اللمس مش بيستجيب أحيانًا": "Touch sometimes doesn't respond",
 "اللمس بيتحرك لوحده": "Touch moves by itself",
 "الشاشة بتطفي وتنوّر لوحدها أو بتترعش": "Screen turns off and on or flickers",
 "السطوع بيتغير لوحده": "Brightness changes by itself",
 "خطوط خضرا أو وردي في الشاشة": "Green or pink lines on the screen",
 "الشاشة بيضا أو خضرا بالكامل": "Screen fully white or green",
 "مفيش إضاءة في الشاشة": "No screen backlight",
 "مشكلة في المفصلة أو الشاشة القابلة للطي": "Hinge or foldable screen problem",
 "البطارية والشحن": "Battery and charging",
 "البطارية بتخلص بسرعة": "Battery drains fast",
 "النسبة بتعلى أو بتنقص فجأة": "Percentage jumps up or down",
 "الموبايل بيفصل وفيه شحن": "Phone shuts off while it has charge",
 "بيفصل ولما يفتح النسبة تبقى أعلى أو أقل": "Shuts off, then percentage is higher or lower",
 "النسبة ثابتة وبعدين تقع مرة واحدة": "Percentage stuck, then drops suddenly",
 "مش بيشحن": "Not charging",
 "الشحن بطيء": "Slow charging",
 "الشحن بيفصل ويوصل": "Charging disconnects and reconnects",
 "البطارية بتسخن وقت الشحن": "Battery gets hot while charging",
 "البطارية منفوخة": "Swollen battery",
 "الشاحن أو المنفذ فيه مشكلة": "Charger or port problem",
 "الشحن السريع مش شغال": "Fast charging not working",
 "رسالة رطوبة في منفذ الشحن": "Moisture warning in charging port",
 "الكاميرا": "Camera",
 "الكاميرا الخلفية مش بتفتح": "Rear camera won't open",
 "الكاميرا الأمامية مش بتفتح": "Front camera won't open",
 "الصورة مش واضحة": "Picture is not clear",
 "فيه بقعة في الصورة": "Spot in the picture",
 "الكاميرا بتهنج أو بتقفل": "Camera freezes or closes",
 "الفلاش مش شغال": "Flash not working",
 "الفوكس مش بيثبت": "Focus is unstable",
 "الشبكة والإشارة": "Network and signal",
 "الواي فاي مش بيتصل": "Wi-Fi won't connect",
 "الواي فاي بيفصل": "Wi-Fi disconnects",
 "البلوتوث مش بيشتغل": "Bluetooth not working",
 "البلوتوث مش بيلقط": "Bluetooth can't find devices",
 "الشريحة مش بتتقرأ": "SIM not detected",
 "الشبكة ضعيفة دايمًا": "Signal always weak",
 "الإنترنت ضعيف أو بيفصل": "Internet weak or dropping",
 "المكالمات بتفصل لوحدها": "Calls drop by themselves",
 "الصوت": "Sound",
 "السماعة الخارجية واطية أو بتقطع": "Loudspeaker quiet or choppy",
 "مش سامع المتصل (سماعة الأذن)": "Can't hear the caller (earpiece)",
 "سماعة الأذن صوتها واطي أو وش": "Earpiece quiet or noisy",
 "الطرف التاني مش بيسمعني (المايك)": "The other side can't hear me (mic)",
 "الصوت مشوش": "Distorted sound",
 "الهيدفون مش بيشتغل": "Headphones not working",
 "الأداء والسخونة": "Performance and heat",
 "الجهاز بيسخن": "Device gets hot",
 "الجهاز بطيء أو بيهنج": "Device slow or freezing",
 "بيعمل ريستارت لوحده": "Restarts by itself",
 "التطبيقات بتقفل": "Apps close",
 "الذاكرة ممتلئة": "Storage full",
 "مشكلة ظهرت بعد التحديث": "Problem appeared after an update",
 "المياه والرطوبة": "Water and moisture",
 "نزلت عليه مية أو سوائل": "Water or liquid got on it",
 "ظهرت رطوبة جوه الكاميرا": "Moisture inside the camera",
 "ظهرت رطوبة تحت الشاشة": "Moisture under the screen",
 "الأزرار والحساسات": "Buttons and sensors",
 "زرار الباور": "Power button",
 "زرار الصوت": "Volume button",
 "البصمة": "Fingerprint",
 "الاهتزاز": "Vibration",
 "حساس المكالمات": "Proximity sensor",
 "حساس دوران الشاشة": "Screen rotation sensor",
 "حساس الإضاءة": "Light sensor",
 "الجهاز لا يعمل": "Device not working",
 "مش بيفتح": "Won't turn on",
 "معلق على اللوجو": "Stuck on the logo",
 "ريستارت متكرر": "Boot loop",
 "الشاشة سودا والجهاز شغال": "Black screen while the device is on",
 "اللوحة الأم": "Motherboard",
 "مشكلة بعد تغيير قطعة معينة": "Problem after replacing a part",
 "سخونة من غير سبب أو استخدام": "Heat without reason or use",
 "أعطال أخرى": "Other faults",
 "رسالة خطأ على الشاشة": "Error message on screen",
 "رسالة قطعة غير معروفة": "Unknown part message",
 "الشبكة أو الصوت فصلوا بعد وقعة": "Network or sound lost after a drop",
 "عيب آخر (هكتبه في الوصف)": "Other fault (I'll describe it)",
 "الكاميرا المنبثقة مش بتطلع": "Pop-up camera not moving",
  "تحميل التطبيق": "Download the app",
  "⬇ حمّل التطبيق": "⬇ Download the app"
};
  // نصوص فيها أرقام متغيرة
  var P = [
    [/^الفني بيحلل حالتك بالتفصيل\.\.\. الرد متوقع خلال حوالي (\d+) ثانية$/, function (m) { return 'The technician is analyzing your case in detail... expected reply in about ' + m[1] + ' seconds'; }],
    [/^الفني بيراجع ردك\.\.\. الرد متوقع خلال حوالي (\d+) ثانية$/, function (m) { return 'The technician is reviewing your reply... expected reply in about ' + m[1] + ' seconds'; }],
    [/^باقي لك (\d+) رسائل$/, function (m) { return m[1] + ' messages left'; }],
    [/^لسه بيجهز الرد\.\.\. عدّى (\d+) ثانية، استنى شوية$/, function (m) { return 'Still preparing the reply... ' + m[1] + ' seconds so far, please wait'; }],
    [/^خلصت التشخيصات المتاحة ليك خلال آخر 24 ساعة\. تشخيص جديد بعد (.+)$/, function (m) { return "You've used all diagnoses for the last 24 hours. New diagnosis in " + m[1]; }],
    [/^باقي لك (.+) \(بتتجدد كل 24 ساعة\)$/, function (m) { var n = m[1] === 'تشخيص واحد' ? 1 : m[1] === 'تشخيصين' ? 2 : parseInt(m[1], 10); return n + (n === 1 ? ' diagnosis' : ' diagnoses') + ' left (renews every 24 hours)'; }],
    [/^([\s\S]*)\nرسالتك متسجّلة، دوس "جرّب تاني"\.$/, function (m) { return T(m[1]) + '\nYour message is saved, tap "Try again".'; }],
    [/^كود: (.+)$/, function (m) { return 'Code: ' + m[1]; }]
  ];
  function T(s) {
    if (!EN) return s;
    var k = String(s).trim();
    if (!k) return s;
    if (Object.prototype.hasOwnProperty.call(D, k)) return String(s).replace(k, function () { return D[k]; });
    for (var i = 0; i < P.length; i++) { var m = k.match(P[i][0]); if (m) return P[i][1](m); }
    return s;
  }
  var CODES = {
    timeout: 'The reply took longer than usual.', busy: 'The service is busy right now.', config: 'There is a problem with the site settings.',
    upstream: 'There was a temporary problem with the service.', network: "Couldn't reach the service right now.", rate: 'Too many requests in a short time. Wait a bit and try again.',
    limit: 'The daily diagnosis limit for your network has been reached.', empty: "I didn't hear clear speech, record again.", audio: 'The recording is empty or too long, record again.'
  };
  window.EN = EN; window.T = T;
  window.errText = function (j) { return CODES[j && j.code] || 'Something unexpected went wrong.'; };
  var root = document.documentElement;
  if (EN) { root.lang = 'en'; root.dir = 'ltr'; }

  function fixNode(n) {
    if (n.nodeType === 3) {
      var p = n.parentNode;
      if (!p || /^(SCRIPT|STYLE|TEXTAREA)$/.test(p.nodeName) || (p.closest && p.closest('.msg.me, #langBtn'))) return;
      var v = T(n.nodeValue);
      if (v !== n.nodeValue) n.nodeValue = v;
    } else if (n.nodeType === 1) {
      ['placeholder', 'title', 'aria-label'].forEach(function (a) {
        var o = n.getAttribute(a);
        if (o && T(o) !== o) n.setAttribute(a, T(o));
      });
      if (!/^(SCRIPT|STYLE)$/.test(n.nodeName)) for (var c = n.firstChild; c; c = c.nextSibling) fixNode(c);
    }
  }

  // اتساق metadata كامل في وضع EN: العنوان والوصف والـ og والـ JSON-LD بتتترجم مع بعض (مفيش عنوان إنجليزي مع وصف عربي)
  function syncEnMeta() {
    try {
      var set = function (sel, val) { var el = document.querySelector(sel); if (el) el.setAttribute('content', val); };
      set('meta[name="description"]', 'Know the cause of your phone problem and how to fix it: screen, battery, charging, network, camera and software. Phone fault diagnosis in English for Samsung, iPhone, Xiaomi, Oppo, Realme and more.');
      set('meta[property="og:title"]', 'DOOZ FIX PHONE | Phone fault diagnosis and fixes');
      set('meta[property="og:description"]', 'Know the cause of your phone problem and how to fix it: screen, battery, charging, network, camera and software. Phone fault diagnosis in English.');
      set('meta[property="og:locale"]', 'en_US');
      var ld = document.querySelector('script[type="application/ld+json"]');
      if (ld && ld.textContent) {
        var j = JSON.parse(ld.textContent);
        j.description = 'Know the cause of your phone problem and how to fix it: screen, battery, charging, network, camera and software.';
        j.inLanguage = 'en';
        ld.textContent = JSON.stringify(j);
      }
    } catch (_) {}
  }

  function addToggle() {
    var b = document.createElement('button');
    b.id = 'langBtn'; b.type = 'button';
    b.textContent = EN ? '🌐 العربية' : '🌐 English';
    b.lang = EN ? 'ar' : 'en';
    b.style.cssText = 'display:block;width:auto;margin:0 0 6px;margin-inline-start:auto;padding:5px 12px;min-height:0;font:600 13px system-ui,sans-serif;color:#e8ecfa;background:#1b2350;border:1px solid #22d3ee;border-radius:999px;cursor:pointer';
    b.addEventListener('click', function () {
      try { localStorage.setItem(KEY, EN ? 'ar' : 'en'); } catch (_) {}
      var u = location.pathname + location.search.replace(/([?&])lang=(ar|en)&?/, '$1').replace(/[?&]$/, '');
      try { localStorage.getItem(KEY); location.replace(u); } catch (_) { location.replace(location.pathname + '?lang=' + (EN ? 'ar' : 'en')); }
    });
    var bar = document.querySelector('.topbar');
    if (bar) bar.appendChild(b); // زرار اللغة في الشريط = عكس زرار التطبيق تلقائيًا مع اتجاه الصفحة
    else {
      var host = document.querySelector('.box') || document.querySelector('main');
      if (host) host.insertBefore(b, host.firstChild);
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    var tpl = document.getElementById('en'), main = document.querySelector('main');
    if (EN && tpl && main) { main.innerHTML = tpl.innerHTML; if (tpl.dataset.title) document.title = tpl.dataset.title; }
    if (EN && !tpl && /[\u0600-\u06FF]/.test(document.title)) document.title = 'DOOZ FIX PHONE | Phone fault diagnosis and fixes';
    if (EN) syncEnMeta();
    addToggle();
  });
  // الصفحة الرئيسية: بنترجم أول بأول (القوايم والرسائل بتتبني بالسكريبت)
  if (EN) {
    new MutationObserver(function (list) {
      list.forEach(function (r) {
        if (r.type === 'childList') r.addedNodes.forEach(fixNode);
        else fixNode(r.target);
      });
    }).observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['placeholder', 'title'] });
  }
})();
