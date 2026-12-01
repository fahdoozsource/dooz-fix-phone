const MISSING_LABEL = "مش لاقي جهازك؟ قولّنا وهنضيفه";
const OTHER_LABEL = "هاتف آخر";
const OTHER_VALUE = "__other__";
const MISSING_VALUE = "__missing__";

const RAW_PHONES = {
  "Samsung": ["Galaxy S26 Ultra","Galaxy S25 Ultra","Galaxy S25+","Galaxy S25","Galaxy S24 Ultra","Galaxy S24+","Galaxy S24","Galaxy S23 Ultra","Galaxy S23","Galaxy S22 Ultra","Galaxy S21","Galaxy Z Fold 7","Galaxy Z Flip 7","Galaxy Z Fold 6","Galaxy Z Flip 6","Galaxy A56","Galaxy A55","Galaxy A36","Galaxy A35","Galaxy A26","Galaxy A25","Galaxy A16","Galaxy A15","Galaxy A06","Galaxy A05","Galaxy M35","Galaxy M15","Galaxy Note 20 Ultra","Galaxy Note 10"],
  "Apple iPhone": ["iPhone 17 Pro Max","iPhone 17 Pro","iPhone 17","iPhone Air","iPhone 16 Pro Max","iPhone 16 Pro","iPhone 16 Plus","iPhone 16","iPhone 16e","iPhone 15 Pro Max","iPhone 15 Pro","iPhone 15 Plus","iPhone 15","iPhone 14 Pro Max","iPhone 14 Pro","iPhone 14","iPhone 13 Pro Max","iPhone 13","iPhone 12","iPhone 11","iPhone XR","iPhone XS Max","iPhone X","iPhone 8 Plus","iPhone 7"],
  "Xiaomi": ["Xiaomi 15T Pro","Xiaomi 15","Xiaomi 14T Pro","Xiaomi 14T","Xiaomi 14","Xiaomi 13T","Xiaomi 13","Redmi Note 15 Pro","Redmi Note 14 Pro+","Redmi Note 14 Pro","Redmi Note 14","Redmi Note 13 Pro+","Redmi Note 13 Pro","Redmi Note 13","Redmi Note 12","Redmi 14C","Redmi 13C","Redmi 13","Redmi 12","Redmi A5","Redmi A3","Poco X7 Pro","Poco X7","Poco F7","Poco F6","Poco M7","Poco C75"],
  "Oppo": ["Find X8 Pro","Find X8","Find X7","Reno 14 Pro","Reno 14","Reno 13","Reno 12","Reno 11","Reno 10","Reno 8","Reno 7","Reno 6","Reno 5","Reno 4","A5 Pro","A5","A5s","A3","A3s","A1k","A12","A15","A16","A17","A17k","A18","A31","A38","A53","A54","A57","A58","A60","A74","A77","A78","A80","A98","F11","F9"],
  "Realme": ["Realme GT 7 Pro","Realme GT 6","Realme 14 Pro+","Realme 14 Pro","Realme 14","Realme 13 Pro","Realme 12 Pro","Realme 11 Pro","Realme 10","Realme C75","Realme C67","Realme C63","Realme C61","Realme C55","Realme C53","Realme C51","Realme Note 60","Realme Note 50","Realme Narzo 70","Realme Narzo 60"],
  "Huawei": ["Pura 70 Ultra","Pura 70 Pro","Pura 70","Mate 70 Pro","Mate 60 Pro","Mate 50","P60 Pro","P50 Pro","P40 Pro","P30 Pro","Nova 13","Nova 12","Nova 11","Nova Y91","Nova Y70","Nova Y61"],
  "Honor": ["Magic 7 Pro","Magic 6 Pro","Magic 5 Pro","Honor 400","Honor 200","Honor 90","Honor 70","Honor X9c","Honor X9b","Honor X8b","Honor X7c","Honor X7b","Honor X6b","Honor X5b"],
  "Vivo": ["X200 Pro","X100 Pro","V50","V40","V30","V29","V27","Y400","Y300","Y100","Y39","Y36","Y28","Y27","Y17s","Y03","Y02"],
  "Infinix": ["Zero 40","Zero 30","Note 50 Pro","Note 40 Pro","Note 40","Note 30","Hot 60 Pro+","Hot 60 Pro","Hot 50 Pro","Hot 40 Pro","Hot 40i","Hot 30","Smart 9","Smart 8","Smart 7"],
  "Tecno": ["Phantom V Fold","Camon 40 Pro","Camon 30","Camon 20","Spark 30 Pro","Spark 20 Pro","Spark 20","Spark 10","Pova 6","Pova 5","Pop 9","Pop 8"],
  "Google Pixel": ["Pixel 10 Pro","Pixel 10","Pixel 9 Pro","Pixel 9","Pixel 8 Pro","Pixel 8","Pixel 7","Pixel 6"],
  "OnePlus": ["OnePlus 13","OnePlus 12","OnePlus 11","OnePlus 10 Pro","OnePlus Nord 4","OnePlus Nord CE 3"],
  "Motorola": ["Edge 60 Pro","Edge 50 Pro","Edge 40","Moto G85","Moto G84","Moto G54","Moto G24","Moto G14","Moto E13"],
  "Nokia": ["Nokia G42","Nokia G22","Nokia C32","Nokia X30"],
  "Sony": ["Xperia 1 VI","Xperia 1 V","Xperia 5 V","Xperia 10 V"],
  "ZTE / Nubia": ["Nubia Red Magic 10 Pro","Nubia Red Magic 9 Pro","ZTE Blade A75","ZTE Blade V50"],
  "Lenovo": ["Legion Y70","Tab M10"],
  "Itel": ["Itel A80","Itel A70","Itel P55","Itel S24"]
};

// آخر خيار في قايمة الموديلات (واختيار "Other" في الماركات) بيفتح نموذج "مش لاقي موديلك؟" على طول
const PHONES = Object.fromEntries(
  Object.entries(RAW_PHONES).map(([brand, models]) => [brand, [...models, MISSING_LABEL]])
);
PHONES["Other"] = [MISSING_LABEL];

// فئات العيوب: العميل يختار الفئة الأول، وبعدها تظهر عيوب الفئة دي بس (الفئة الأولى أول حاجة تظهر)
const FAULT_CATEGORIES = {
  "ميزة أو إعداد مش عارف أشغّله": [
    "نقل البيانات",
    "النسخ الاحتياطي",
    "تغيير الرنة",
    "مشاركة الإنترنت",
    "تسجيل الشاشة",
    "وضع الطوارئ",
    "النقر المزدوج لتشيغل او ايقاف الشاشة",
    "حاجة تانية (هكتبها في الوصف)"
  ],
  "الشاشة واللمس": [
    "اللمس مش بيستجيب أحيانًا",
    "اللمس بيتحرك لوحده",
    "الشاشة بتطفي وتنوّر لوحدها أو بتترعش",
    "السطوع بيتغير لوحده",
    "الشاشة مش بتطفي في أي مكالمة (حساس القرب)"
  ],
  "البطارية والشحن": [
    "البطارية بتخلص بسرعة",
    "النسبة بتعلى أو بتنقص فجأة",
    "الموبايل بيفصل وفيه شحن",
    "بيفصل ولما يفتح النسبة تبقى أعلى أو أقل",
    "النسبة ثابتة وبعدين تقع مرة واحدة",
    "مش بيشحن",
    "الشحن بطيء",
    "الشحن بيفصل ويوصل",
    "البطارية بتسخن وقت الشحن",
    "البطارية منفوخة",
    "الشاحن أو المنفذ فيه مشكلة"
  ],
  "الكاميرا": [
    "الكاميرا الخلفية مش بتفتح",
    "الكاميرا الأمامية مش بتفتح",
    "الصورة مش واضحة",
    "تعديل اعداد الكاميرا",
    "فيه بقعة في الصورة",
    "الكاميرا بتهنج أو بتقفل",
    "الفلاش مش شغال",
    "الفوكس مش بيثبت"
  ],
  "الشبكة والإشارة": [
    "الواي فاي مش بيتصل",
    "الواي فاي بيفصل",
    "البلوتوث مش بيشتغل",
    "البلوتوث مش بيلقط علي الاجهزه",
    "الشريحة مش بتتقرأ",
    "الإشارة ضعيفة",
    "الإنترنت ضعيف أو بيفصل",
    "المكالمات بتفصل لوحدها"
  ],
  "الصوت": [
    "السماعة الخارجية واطية أو بتقطع",
    "مش سامع المتصل (سماعة الأذن)",
    "سماعة الأذن صوتها واطي أو وش",
    "الطرف التاني مش بيسمعني (المايك)",
    "الصوت مشوش",
    "الهيدفون مش بيشتغل"
  ],
  "الأداء والسخونة": [
    "الجهاز بيسخن",
    "الجهاز بطيء أو بيهنج",
    "بيعمل ريستارت لوحده",
    "التطبيقات بتقفل",
    "الذاكرة ممتلئة",
    "مشكلة ظهرت بعد التحديث"
  ],
  "المياه والرطوبة": [
    "جت عليه مية أو سوائل",
    "ظهرت رطوبة تحت الكاميرا أو الشاشة"
  ],
  "الأزرار والحساسات": [
    "زرار الباور مش شغال",
    "زرار الصوت مش شغال",
    "البصمة مش شغالة",
    "الاهتزاز مش شغال",
    "حساس الوجه مش شغال",
    "حساس دوران الشاشة",
    "حساس الإضاءة"
  ],
  "الجهاز لا يعمل": [
    "مش بيفتح",
    "معلق على اللوجو",
    "ريستارت متكرر",
    "الشاشة سودا والجهاز شغال"
  ],
  "أعطال أخرى": [
    "رسالة خطأ على الشاشة",
    "مشكلة بعد تغيير قطعة معينة",
    "سخونة من غير سبب أو استخدام",
    "عيب آخر (هكتبه في الوصف)"
  ]
};

