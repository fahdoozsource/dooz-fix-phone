// قاعدة معرفة عائلة الشحن — بيانات منظمة مش جوه البرومت (خطة سلّم الدليل).
// أي رقم متغير بين الموديلات مكتوب كنطاق تقريبي ومعلّم «تقريبي، راجع مخطط الورشة» — ممنوع أرقام مخترعة.
// المستويات: zone (منطقة) ← suspected_part (قطعة مشتبه فيها بقياس) ← confirmed (مؤكدة بالقياس).
// ممنوع قاعدة تسمّي قطعة إلا من قياس فني (rule فيه part). كل قاعدة تحدد next = القياس الحاسم اللي بعدها.

export const MISSING = 'غير متاح';

export const charging = {
  id: 'charging',
  name: { ar: 'الشحن', en: 'Charging' },
  safety: {
    ar: 'ممنوع أي قياس على بطارية منفوخة أو جهاز فيه سوائل — وقف الفحص وروح لفني. افصل الشاحن قبل قياس الاستمرارية، وقياس الجهد بس مع الشاحن والجهاز مطفي. متقيسش المقاومة والجهد في نفس الوقت.',
    en: 'Never take measurements on a swollen battery or a wet device — stop and take it to a technician. Disconnect the charger before continuity checks; measure voltage only with the charger connected and the device off. Never measure resistance and voltage at the same time.'
  },
  zones: [
    { id: 'port', name: { ar: 'منفذ الشحن والفلاتة', en: 'Charging port and flex' } },
    { id: 'power_path', name: { ar: 'مسار الطاقة قبل دائرة الشحن', en: 'Power path before the charging circuit' } },
    { id: 'charging_ic', name: { ar: 'دائرة الشحن (IC الشحن)', en: 'Charging circuit (charging IC)' } },
    { id: 'battery', name: { ar: 'البطارية', en: 'Battery' } },
    { id: 'software', name: { ar: 'السوفت وير والإعدادات', en: 'Software and settings' } },
    { id: 'wireless', name: { ar: 'مسار الشحن اللاسلكي', en: 'Wireless charging path' } }
  ],
  // أسماء القطع — للمدقق فقط: ممنوع تتكتب للعميل في مستوى zone.
  // البطارية مش هنا (اسمها اسم منطقة كمان) — بتتفحص بـ assertion pattern في src/analysis.js.
  partNames: ['فلاتة الشحن', 'الفلاتة', 'سوكت الشحن', 'السوكت', 'آيسي الشحن', 'آيسي', 'IC الشحن', 'المقاومة', 'المكثف'],
  symptoms: [
    { id: 'no-charge', name: { ar: 'مش بيشحن خالص', en: 'Not charging at all' }, startZone: 'power_path' },
    { id: 'slow-charge', name: { ar: 'الشحن بطيء', en: 'Slow charging' }, startZone: 'charging_ic' },
    { id: 'intermittent-charge', name: { ar: 'الشحن متقطع', en: 'Intermittent charging' }, startZone: 'port' },
    { id: 'port-loose', name: { ar: 'المنفذ سائب أو مش بيقرا', en: 'Port loose or not connecting' }, startZone: 'port' },
    { id: 'wireless-no', name: { ar: 'الشحن اللاسلكي مش شغال', en: 'Wireless charging not working' }, startZone: 'wireless' },
    { id: 'heat-while-charging', name: { ar: 'سخونة وقت الشحن', en: 'Heating while charging' }, startZone: 'battery' }
  ],
  // القياسات بالترتيب — الأداة/النقطة/القيمة المتوقعة/تفسير كل نتيجة
  measurements: [
    {
      id: 'port-physical',
      title: { ar: 'فحص المنفذ', en: 'port inspection' },
      order: 1,
      tool: { ar: 'فحص بصري (ممكن بالكاميرا)', en: 'visual inspection (camera helps)' },
      point: { ar: 'منفذ الشحن من جوه', en: 'inside the charging port' },
      expected: { ar: 'منفذ نظيف من غير تلف أو أرجل مكسورة', en: 'port clean, no damage or bent pins' },
      rules: [
        {
          id: 'port-dirty', when: { kind: 'text', equals: 'dirty' }, next: 'vbus',
          level: 'zone', zone: 'port', confidence: 'منخفض',
          note: { ar: 'اتساق في المنفذ ممكن يمنع التلامس — ده دليل على منطقة المنفذ، والتأكيد بالقياس الجاي.', en: 'Lint in the port can block contact — evidence for the port area; the next measurement confirms.' }
        },
        {
          id: 'port-damaged', when: { kind: 'text', equals: 'damaged' }, next: 'flex-continuity',
          level: 'zone', zone: 'port', confidence: 'منخفض',
          note: { ar: 'المنفذ ظاهر عليه تلف — ده بس شكل، ولازم قياس استمرارية قبل تسمية أي قطعة.', en: 'The port looks damaged — that is only visual; a continuity measurement is required before naming any part.' }
        },
        {
          id: 'port-clean', when: { kind: 'text', equals: 'clean' }, next: 'vbus',
          level: 'zone', zone: 'power_path', confidence: 'منخفض',
          note: { ar: 'المنفذ نظيف — نكمّل بالقياسات الكهربية.', en: 'Port is clean — move on to electrical measurements.' }
        }
      ]
    },
    {
      id: 'vbus',
      title: { ar: 'قياس جهد المنفذ', en: 'port voltage check' },
      order: 2,
      tool: { ar: 'ملتيميتر على وضع الجهد المستمر DC V', en: 'multimeter in DC voltage mode' },
      point: { ar: 'رجلات منفذ الشحن (VBUS والجرد) والجهاز مطفي ومعاه شاحن', en: 'port pins (VBUS and GND), device off, charger connected' },
      expected: { ar: 'حوالي 5 فولت (تقريبي، راجع مخطط الورشة)', en: 'about 5 V (approximate — check the workshop schematic)' },
      rules: [
        {
          id: 'vbus-ok', when: { kind: 'range', min: 4.4, max: 5.5 }, next: 'ibus',
          level: 'zone', zone: 'charging_ic', confidence: 'منخفض', rulesOut: ['power_path'],
          note: { ar: 'الجهد واصل للمنفذ — المشكلة بعد المنفذ، في مسار أو دائرة الشحن.', en: 'Voltage reaches the port — the fault is after the port, in the power path or charging circuit.' }
        },
        {
          id: 'vbus-zero', when: { kind: 'max', max: 0.4 }, next: 'flex-continuity',
          level: 'zone', zone: 'power_path', confidence: 'متوسط',
          note: { ar: 'مفيش جهد على المنفذ — العطل قبل دائرة الشحن (منفذ أو فلاتة أو مسار).', en: 'No voltage at the port — the fault is before the charging circuit (port, flex or path).' }
        },
        {
          id: 'vbus-low', when: { kind: 'range', min: 0.5, max: 4.39 }, next: 'flex-continuity',
          level: 'zone', zone: 'power_path', confidence: 'متوسط',
          note: { ar: 'الجهد أقل من الطبيعي — مقاومة في المسار أو تلامس ضعيف (تقريبي، راجع مخطط الورشة).', en: 'Voltage below normal — resistance in the path or weak contact (approximate — check the workshop schematic).' }
        }
      ]
    },
    {
      id: 'flex-continuity',
      title: { ar: 'قياس الاستمرارية', en: 'continuity check' },
      order: 3,
      tool: { ar: 'ملتيميتر على وضع الاستمرارية أو الديود', en: 'multimeter in continuity or diode mode' },
      point: { ar: 'من رجلات المنفذ لطرف الفلاتة على اللوحة (الشاحن مفصول)', en: 'from the port pins to the flex end on the board (charger disconnected)' },
      expected: { ar: 'استمرارية كاملة (تقريبي، راجع مخطط الورشة)', en: 'full continuity (approximate — check the workshop schematic)' },
      rules: [
        {
          id: 'flex-open', when: { kind: 'text', equals: 'open' }, next: null,
          level: 'confirmed', zone: 'port', part: 'فلاتة الشحن', confidence: 'عالي', rulesOut: ['power_path'],
          note: { ar: 'قياس الاستمرارية أكّد قطيعة الفلاتة (المقاس: مفتوح — والمتوقع: استمرارية).', en: 'Continuity measurement confirmed the flex is open (measured: open — expected: continuity).' }
        },
        {
          id: 'flex-weak', when: { kind: 'text', equals: 'weak' }, next: 'ibus',
          level: 'suspected_part', zone: 'port', part: 'فلاتة الشحن', confidence: 'متوسط',
          note: { ar: 'الاستمرارية ضعيفة — الفلاتة مشتبه فيها بس محتاجة تأكيد.', en: 'Weak continuity — the flex is suspected but needs confirmation.' }
        },
        {
          id: 'flex-ok', when: { kind: 'text', equals: 'ok' }, next: 'ibus',
          level: 'zone', zone: 'charging_ic', confidence: 'منخفض', rulesOut: ['port'],
          note: { ar: 'الفلاتة سليمة — الشبهة في دائرة الشحن أو البطارية.', en: 'The flex is fine — suspicion moves to the charging circuit or battery.' }
        }
      ]
    },
    {
      id: 'ibus',
      title: { ar: 'قياس تيار الشحن', en: 'charging current check' },
      order: 4,
      tool: { ar: 'أميتير الشاحن أو سوبلاي الورشة على وضع التيار', en: 'charger USB ammeter or bench supply in current mode' },
      point: { ar: 'في مسار الشحن مع الشاحن والجهاز شغال', en: 'in the charging path, charger connected, device on' },
      expected: { ar: 'تيار شحن طبيعي حسب الشاحن والبطارية (تقريبي، راجع مخطط الورشة)', en: 'normal charging current for the charger and battery (approximate — check the workshop schematic)' },
      rules: [
        {
          id: 'ibus-zero', when: { kind: 'max', max: 5 }, next: 'vbat',
          level: 'zone', zone: 'charging_ic', confidence: 'متوسط',
          note: { ar: 'الجهد واصل بس التيار مش بيدخل — دائرة الشحن مش بتبدأ أو البطارية مانعة.', en: 'Voltage present but no current — the charging circuit is not starting, or the battery is blocking it.' }
        },
        {
          id: 'ibus-fluct', when: { kind: 'text', equals: 'fluctuating' }, next: 'flex-continuity',
          level: 'zone', zone: 'port', confidence: 'متوسط',
          note: { ar: 'التيار متقطع — تلامس ضعيف في المنفذ أو الفلاتة أرجح.', en: 'Current fluctuating — weak contact at the port or flex is most likely.' }
        },
        {
          id: 'ibus-low', when: { kind: 'range', min: 6, max: 300 }, next: 'vbat',
          level: 'zone', zone: 'battery', confidence: 'منخفض',
          note: { ar: 'التيار أقل من المعتاد — شحن ضعيف (تقريبي): بطارية ضعيفة أو دائرة شحن بتقصّر.', en: 'Current below normal — weak charging (approximate): tired battery or a limiting charging circuit.' }
        },
        {
          id: 'ibus-ok', when: { kind: 'min', min: 301 }, next: 'temp',
          level: 'zone', zone: 'software', confidence: 'منخفض', rulesOut: ['port', 'power_path'],
          note: { ar: 'الشحن كهربائيًا شغال — لو العطل مستمر يبقى السوفت وير أو البطارية نفسها.', en: 'Charging electrically works — if the fault persists, suspect software or the battery itself.' }
        }
      ]
    },
    {
      id: 'vbat',
      title: { ar: 'قياس جهد البطارية', en: 'battery voltage check' },
      order: 5,
      tool: { ar: 'ملتيميتر على وضع الجهد المستمر DC V', en: 'multimeter in DC voltage mode' },
      point: { ar: 'على أطراف البطارية (الجهاز مطفي)', en: 'on the battery terminals (device off)' },
      expected: { ar: 'بين 3.5 و 4.4 فولت تقريبًا (تقريبي، راجع مخطط الورشة)', en: 'roughly 3.5–4.4 V (approximate — check the workshop schematic)' },
      rules: [
        {
          id: 'vbat-dead', when: { kind: 'max', max: 2.99 }, next: 'temp',
          level: 'suspected_part', zone: 'battery', part: 'البطارية', confidence: 'متوسط',
          note: { ar: 'جهد البطارية أقل من حد التشغيل — تفريغ عميق أو بطارية تالفة (تقريبي). مقارنة الحمل هتحسم.', en: 'Battery voltage below the operating cutoff — deep discharge or a dead battery (approximate). A load test decides.' }
        },
        {
          id: 'vbat-ok', when: { kind: 'range', min: 3.0, max: 4.5 }, next: 'temp',
          level: 'zone', zone: 'charging_ic', confidence: 'منخفض',
          note: { ar: 'جهد البطارية في المدى الطبيعي — البطارية أرجح إنها سليمة (تقريبي).', en: 'Battery voltage in the normal range — the battery is likely healthy (approximate).' }
        },
        {
          id: 'vbat-high', when: { kind: 'min', min: 4.51 }, next: 'temp',
          level: 'zone', zone: 'charging_ic', confidence: 'متوسط',
          note: { ar: 'جهد أعلى من المعتاد — افحص دائرة الشحن (تقريبي، راجع مخطط الورشة).', en: 'Voltage above normal — check the charging circuit (approximate — check the workshop schematic).' }
        }
      ]
    },
    {
      id: 'temp',
      title: { ar: 'قياس الحرارة', en: 'temperature check' },
      order: 6,
      tool: { ar: 'قراءة التطبيق (حرارة الجهاز) أو ميزان حرارة', en: 'app reading (device temperature) or thermometer' },
      point: { ar: 'أثناء الشحن', en: 'while charging' },
      expected: { ar: 'أقل من حوالي 40 درجة (تقريبي، راجع مخطط الورشة)', en: 'below about 40 °C (approximate — check the workshop schematic)' },
      rules: [
        {
          id: 'temp-hot', when: { kind: 'min', min: 42 }, next: null,
          level: 'zone', zone: 'battery', confidence: 'متوسط',
          note: { ar: 'سخونة وقت الشحن — وقّف الشحن فورًا. بطارية أو دائرة شحن (تقريبي).', en: 'Heating while charging — stop charging immediately. Battery or charging circuit (approximate).' }
        },
        {
          id: 'temp-ok', when: { kind: 'max', max: 41.9 }, next: null,
          level: 'zone', zone: 'battery', confidence: 'منخفض',
          note: { ar: 'الحرارة في المدى الطبيعي أثناء الشحن (تقريبي).', en: 'Temperature is normal while charging (approximate).' }
        }
      ]
    }
  ],
  // حالات تقييم (5 على الأقل) — كل واحدة بنتيجة متوقعة (المستوى، المنطقة، القطعة، القياس التالي)
  cases: [
    {
      id: 'case-port-dead',
      symptom: 'no-charge',
      measurements: [{ id: 'port-physical', value: 'clean' }, { id: 'vbus', value: '0' }],
      expected: { level: 'zone', zone: 'power_path', next: 'flex-continuity' }
    },
    {
      id: 'case-vbus-ok-ibus-zero',
      symptom: 'no-charge',
      measurements: [{ id: 'vbus', value: '5' }, { id: 'ibus', value: '0' }],
      expected: { level: 'zone', zone: 'charging_ic', next: 'vbat' }
    },
    {
      id: 'case-flex-open',
      symptom: 'intermittent-charge',
      measurements: [{ id: 'vbus', value: '0' }, { id: 'flex-continuity', value: 'open' }],
      expected: { level: 'confirmed', zone: 'port', part: 'فلاتة الشحن', next: null }
    },
    {
      id: 'case-vbat-dead',
      symptom: 'slow-charge',
      measurements: [{ id: 'vbus', value: '5' }, { id: 'ibus', value: '120' }, { id: 'vbat', value: '2.7' }],
      expected: { level: 'suspected_part', zone: 'battery', part: 'البطارية', next: 'temp' }
    },
    {
      id: 'case-no-measurements',
      symptom: 'no-charge',
      measurements: [],
      expected: { level: 'zone', zone: 'power_path', next: 'port-physical' }
    }
  ]
};
