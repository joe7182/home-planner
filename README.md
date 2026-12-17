# Home Planner - مخطط بيتك

**⬇ تنزيل الأداة:** افتح صفحة [الإصدارات (Releases)](../../releases/latest) في هذا المستودع، ونزّل الملف `home-planner.html`
من آخر إصدار، وافتحه في Chrome أو Edge. لا يحتاج تثبيتاً ولا إنترنت.

**⬇ Download the tool:** open this repository's [Releases page](../../releases/latest), download `home-planner.html` from
the latest release, and open it in Chrome or Edge. Nothing to install, no internet needed.

> **⚠ Before anyone builds from these numbers, read [`docs/to-verify.md`](docs/to-verify.md).** It lists every value
> that comes from a paid standard not re-read for this project, or that is only an estimate, with the doubtful ones
> first. The app shows the same status next to every result that depends on them.
>
> **⚠ قبل البناء على هذه الأرقام اقرأ [`docs/to-verify.md`](docs/to-verify.md):** قائمة كل قيمة مأخوذة من مواصفة مدفوعة
> لم تُراجَع هنا أو هي تقدير، والقيم المشكوك فيها أولاً. والأداة تُظهر هذه الحالة نفسها بجانب كل نتيجة تعتمد عليها.

صنعه يوسف الجبوري · Made by Yousif Al Jbouri — [yousifaljbouri.com](https://yousifaljbouri.com) · Instagram [yousif_aljbouri](https://www.instagram.com/yousif_aljbouri/)

v3 · النسخة 3.0.0 · نسخة الحسابات 0.15.1 · Version 3.0.0 · calculation version 0.15.1

[العربية](#العربية) · [English](#english)

![The plan editor with the made-up example house «بيت 10 × 20 م، طابقان»](docs/screens/plan-editor.jpg)

<div dir="rtl">

## العربية

### ما هي

أداة مجانية تعمل في المتصفح دون إنترنت لتخطيط بيت في العراق والخليج. تضع فيها مخطط بيتك (من صورته أو ترسمه بيدك)، فتعطيك
حمل التبريد وحجم المكيّفات، والشمس على كل شباك، وأثر الزجاج والعزل، والألواح الشمسية، والأمبيرات، والكميات، ودوائر الكهرباء
ومخططاتها PDF، وفحص المخطط، وتجوّلاً داخل البيت ثلاثي الأبعاد. النتائج أولية للنقاش مع مهندسك وكهربائيك، وليست للتنفيذ.

### صور من الأداة

كل الصور من المثال المرسوم للأداة «بيت 10 × 20 م، طابقان» (بيت غير حقيقي)، بالواجهة العربية.

| | |
|---|---|
| ![شاشة البداية](docs/screens/start.jpg) | **البداية (الوضع البسيط):** أرضك ومدينتك، ثم المخطط من صورة أو بيدك أو من ملف، وثلاثة أمثلة. |
| ![محرّر المخطط](docs/screens/plan-editor.jpg) | **محرّر المخطط:** طوابق وغرف وأبواب وشبابيك ودرج، بمساحة كل غرفة. |
| ![العرض الثلاثي من الخارج](docs/screens/3d-outside.jpg) | **العرض الثلاثي من الخارج:** البيت مع الشمس وظلالها في أي يوم وساعة. |
| ![التجوّل داخل غرفة](docs/screens/walk-room.jpg) | **التجوّل داخل البيت:** تمشي بلوحة المفاتيح أو الفأرة أو الإصبع. |
| ![التجوّل على الدرج](docs/screens/walk-stair.jpg) | **الدرج:** تصعده، أو تنتقل إلى أي غرفة بـ «انتقل إلى». |
| ![جدول الشمس](docs/screens/sun.jpg) | **الشمس:** ساعات الشمس المباشرة وطاقتها على كل شباك صيفاً وشتاءً. |
| ![التبريد والمكيّفات](docs/screens/cooling.jpg) | **التبريد والمكيّفات:** حمل كل غرفة وحجم مكيّفها، والمجموع. |
| ![مقارنة الزجاج](docs/screens/glass.jpg) | **الزجاج والتحسينات:** كم يوفّر كل نوع زجاج أو فيلم أو ستارة أو عزل. |
| ![الألواح الشمسية](docs/screens/solar.jpg) | **الألواح الشمسية:** عدد الألواح والبطاريات والإنفرتر والإنتاج السنوي. |
| ![الأمبيرات](docs/screens/amperes.jpg) | **الأمبيرات:** كم أمبير تطلب من المولّدة، ويوم تموز ساعة بساعة. |
| ![الكميات](docs/screens/quantities.jpg) | **الكميات:** الطابوق والسمنت والرمل والحصى والحديد والكونكريت (دون أسعار مكتوبة). |
| ![الكهرباء](docs/screens/electricity.jpg) | **الكهرباء:** ظروف الكابلات وتيار المكيّفات والتنبيهات والدوائر. |
| ![نقاط الكهرباء](docs/screens/electrical-points.jpg) | **نقاط الكهرباء:** كل ضوء ومفتاح وفيش على المخطط وعلى واجهات الحيطان. |
| ![ورقة E-101](docs/screens/pdf-e101-lighting.jpg) | **من مخططات الكهرباء PDF:** E-101 مخطط الإنارة والمفاتيح (A3 طولي، 1:75). |
| ![ورقة غرفة](docs/screens/pdf-e503-room-sheet.jpg) | **ورقة غرفة (E-503):** جدول نقاطها ومخططها وواجهات حيطانها بالارتفاعات. |
| ![جدول اللوحة](docs/screens/pdf-e401-board.jpg) | **جدول اللوحة والدوائر (E-401).** |

### ماذا تفعل (ما الذي تجيب عنه كل صفحة)

- **المخطط:** من صورة مخططك يقرؤها مساعد ذكاء اصطناعي يقرأ الصور تختاره أنت (نسخ ولصق، لا اتصال من داخل الأداة)، أو ترسمه
  بيدك، أو تفتح ملف مشروع. ثلاثة أمثلة مرسومة للأداة (10 × 20 م بطابقين، 7.5 × 20 م بطابقين، 12 × 20 م بطابق واحد) في تبويب
  «ابدأ هنا» في الوضع «بسيط». الأمثلة للتجربة فقط وليست تصاميم يُنصح بها: فحص المخطط فيها يقول «لا يحقق» للتهوية المتقاطعة في
  عدة غرف.
- **التبريد والمكيّفات:** كم واط تبريد تحتاج كل غرفة في أحرّ ساعة، وأي مكيّف يكفيها. طريقة ساعية مبسّطة (منحنى المدى اليومي
  من ASHRAE وحرارة الهواء الشمسي) لـ 37 مدينة: محافظات العراق الـ 18 ومدن الخليج.
- **الشمس:** متى وكم تدخل الشمس من كل شباك، صيفاً وشتاءً، مع ظلال في العرض الثلاثي.
- **الزجاج والتحسينات:** كم ينقص الحمل إن غيّرت الزجاج أو أضفت فيلماً أو ستائر أو عزلاً.
- **الألواح الشمسية:** كم لوحاً وبطارية وأي إنفرتر لما تشغّله، من بيانات PVGIS مضمّنة.
- **الأمبيرات:** كم أمبير تطلب من المولّدة الأهلية لما تريد تشغيله، ومتى تأتي الكهرباء من الوطنية أو المولّدة أو الألواح.
- **الكميات:** كم طابوق أو بلوك وسمنت ورمل وحصى وحديد وكونكريت وإنهاءات. الكلفة تظهر فقط إن كتبت أسعارك بنفسك.
- **الكهرباء ونقاط الكهرباء:** أين كل ضوء ومفتاح وفيش، والدوائر والقواطع ومقاطع الأسلاك على طريقة BS 7671 و IET On-Site Guide.
- **مخططات الكهرباء (PDF):** غلاف وفهرس، ومفتاح الرموز، ولكل طابق مخطط الإنارة والمفاتيح والأفياش ومسارات الكابلات (إرشادية)،
  وجدول اللوحة والدوائر، ومخطط أحادي الخط، وورقة لكل غرفة. على كل ورقة: «أولي، للنقاش مع كهربائي مرخّص؛ ليس للتنفيذ».
- **فحص المخطط:** هل مساحات الغرف وعرض الممرات ومساحة الشبابيك والتهوية المتقابلة والوصول بين الغرف فوق حدود دنيا تغيّرها بنفسك.
- **القيم المعتمدة:** كل قيمة تستعملها الحسابات ومصدرها ودرجة الثقة بها. وكل رقم في النتائج يُضغط ليُظهر كيف حُسب.
- **التصدير:** تقرير للطباعة أو PDF، ملف Excel، ملفات CSV، ومخطط DXF بطبقات.
- **ثلاثي الأبعاد:** البيت من الخارج مع الشمس، والتجوّل داخله.

### كيف تستعملها في خمس خطوات

1. نزّل `home-planner.html` من [آخر إصدار](../../releases/latest) وافتحه في Chrome أو Edge. تبدأ الأداة في الوضع «بسيط»
   على تبويب «ابدأ هنا».
2. اكتب مقاس الأرض واختر المدينة.
3. ضع المخطط:
   - **من صورة:** صوّر كل طابق كاملاً من فوق في ضوء النهار، واضغط «انسخ الطلب»، والصق الطلب مع الصور في أي مساعد ذكاء
     اصطناعي يقرأ الصور، ثم الصق جوابه في الأداة واضغط «افتح المخطط». **جُرّب هذا مع Claude فقط**، وقد يخطئ أي مساعد:
     قارن القراءة مع الرسم غرفة غرفة وصحّحها في المحرّر.
   - أو ارسمه بيدك، أو افتح ملف مشروع، أو جرّب مثالاً أولاً.
4. اقرأ النتائج: الأرقام المهمة في الوضع «بسيط»، وكل الصفحات في الوضع «مهندس» (تبويب «النتائج»). اضغط أي رقم لترى كيف
   حُسب، وتجوّل داخل البيت في «ثلاثي الأبعاد».
5. احفظ مشروعك في ملف («حفظ في ملف»)، وصدّر مخططات الكهرباء والتقرير وملف Excel أو DXF لتناقشها مع مهندسك وكهربائيك.

### كيف تحفظ مخططات الكهرباء PDF

1. بدّل إلى الوضع «مهندس» من الشريط العلوي، وافتح تبويب «الملف والاستيراد».
2. اضغط «مخططات الكهرباء (PDF)». تفتح نافذة الطباعة في المتصفح **على الطابعة الافتراضية لجهازك** (قد تكون طابعة حقيقية
   وقد تطبع عشرات الأوراق).
3. **قبل أن تضغط أي شيء:** غيّر «الوجهة» إلى «حفظ بصيغة PDF».
4. من «مزيد من الإعدادات» أزل علامة «الرؤوس والتذييلات»، واترك الهوامش والمقياس على «افتراضي» حتى يبقى كل مخطط بمقياسه.
   مقاس كل ورقة (A3 أو A4) تحدده المجموعة نفسها.
5. اضغط «حفظ» واختر اسم الملف. صفحة الأداة خلف النافذة تتوقف ما دامت نافذة الطباعة مفتوحة، وتعود بعد إغلاقها.

الخطوات نفسها مكتوبة بجانب الزر وعلى غلاف المجموعة. وكذلك «طباعة التقرير (أو حفظه PDF)».

### ما ليست هذه الأداة

- **نتائجها أولية وليست للتنفيذ.** هي لتفهم بيتك وتناقشه مع مهندسك وكهربائيك، لا لتبني منها مباشرة. وليست بديلاً عن مهندس.
- **قيم «يحتاج تحقّقاً» لم يراجعها مهندس مرخَّص**، ومنها مقاطع أسلاك الكهرباء وقواطعها. وقيم «تقدير» بلا مصدر منشور. كلها في
  [`docs/to-verify.md`](docs/to-verify.md).
- **لا تصميم إنشائي ولا صحي:** لا أعمدة ولا جسور ولا أسس ولا تسليح ولا أقطار أنابيب. كميات الحديد والكونكريت تقديرية.
- **الكهرباء:** التأريض وحماية RCD/RCBO وحماية الصواعق وتوازن الأطوار غير مصمَّمة. يجب أن يراجعها كهربائي مرخَّص حسب الكود المحلي.
- **لا أسعار مضمّنة:** الكلفة تظهر فقط لأسعار تكتبها بنفسك.
- **لا تدفئة:** تحسب ذروة التبريد في الصيف فقط؛ حمل التدفئة في الشتاء مخطط لمرحلة لاحقة.
- **لا رسم تلقائي للمخطط:** أُوقف في هذا الإصدار لأنه ليس دقيقاً بما يكفي.
- **لا اتصال بالإنترنت وقت الاستعمال**، ولا خدمة ذكاء اصطناعي داخل الأداة. لا يُرسَل شيء من مشروعك إلى أي خادم.

### حدود معروفة في هذا الإصدار

جُرّبت الأداة من أولها إلى آخرها على بيت حقيقي بطابقين قُرئ مخططه من صوره. ما يلي كل ما وُجد، دون استثناء.

**الكهرباء**

- **القاطع الرئيسي وأقصى الطلب:** على بيت كبير قد تُظهر لوحة كل طابق قاطعاً رئيسياً 125 أمبير وطلباً قريباً منه (في البيت
  المجرَّب نحو 360 م² كان المجموع نحو 243 أمبير). هذا رقم احتياطي أعلى تعطيه قواعد الأداة (كل مكيّف بـ 100 %، وكل دائرة
  أفياش بسعة قاطعها)، وليس توصية بحجم التغذية. بيت بهذا الحجم يحتاج تغذية ثلاثية الطور يحدّدها كهربائي مرخَّص. يظهر الرقم في
  الورقة E-401، وفي ملخّص الوضع «بسيط» (125 أمبير لكل طابق مع «!»)، وفي صفحة «الكهرباء». وتقول الورقة E-401 حينها:
  «أقصى الطلب … أمبير بعد التنوع أكبر مما تعطيه تغذية أحادية الطور عادة، فهو يعني تغذية ثلاثية الطور يوزَّع عليها الحمل؛
  يحددها الكهربائي مع جهة التوزيع. تقدير الأمبيرات لما تشغّله فعلاً في صفحة «الأمبيرات».»
- **مكان المفاتيح بقواعد لا بفهم:** أضواء الغرفة على مفتاح عند بابها الأول، فقد يقع المفتاح عند الباب الخطأ (مثلاً عند باب
  الحمام الداخلي لا عند باب الدخول)، والغرفة التي لا مفتاح لها يشغّل أضواءها أقرب مفتاح في غرفة مجاورة (مثلاً المطبخ من
  المخزن). راجع كل ورقة غرفة، وانقل أي ضوء إلى مفتاح آخر في صفحة «نقاط الكهرباء».
- **النقاط بقواعد حسب نوع الغرفة:** قد تظهر دائرة غسالة في أكثر من غرفة (ثلاث في البيت المجرَّب)، وقد لا يأخذ سطح مكشوف أو
  حوض سباحة ضوءاً، وقد توضع اللوحة في غرفة غسيل. السبوتات على شبكة لا تزيد المسافة فيها على 2 م، وليست تصميم إنارة.
- **جداول التصدير (Excel و CSV):** سطر المجموع في جدول كل لوحة يجمع سعات القواطع. هذا المجموع ليس حملاً ولا سعة لأي شيء؛
  الطلب الأقصى للوحة في سطره الخاص.
- **قيم الأسلاك والقواطع** معلَّمة «يحتاج تحقّقاً» حتى يراجعها كهربائي.

**الطباعة**

- زر «مخططات الكهرباء (PDF)» و«طباعة التقرير» يفتحان نافذة الطباعة على الطابعة الافتراضية للجهاز؛ اختر «حفظ بصيغة PDF» قبل
  الضغط، وأزل «الرؤوس والتذييلات». الصفحة خلف النافذة متوقفة ما دامت مفتوحة.
- لم تُجرَّب نافذة الطباعة نفسها بالحفظ اليدوي في الاختبارات الآلية: صُنعت ملفات PDF بمحرّك الطباعة نفسه في Chrome.
- في المخططات المزدحمة تتراكب بعض الكتابات، وتغطي أسماء الأثاث (سرير، دولاب) أسماء الغرف؛ وقد تأتي صفحة تكملة لورقة غرفة
  شبه فارغة؛ وقد يمتد خط مسار كابل إلى حافة الورقة.
- في المجموعة الإنكليزية تبقى أسماء الغرف والطوابق كما كُتبت (بالعربية)، فتختلط الاتجاهات في بعض العناوين.

**المخطط من صورة**

- القراءة تعتمد على المساعد (جُرّبت مع Claude فقط). راجع كل غرفة مع الرسم.
- **الشرفات والتراسات قد تظهر «غير قابلة للوصول»** لأن الطلب يقرأ الزجاج من الأرض إلى السقف شباكاً لا باباً. أضف باباً في
  المحرّر.
- **اتجاه الشمال:** إن لم يكن على الرسم سهم شمال يكون الشمال 0؛ صحّحه في «الأرض والإعدادات»، فهو يغيّر الشمس والتبريد.
- **الغرف المتداخلة:** حتى 15 سم يُحسب بينهما جدار واحد؛ التداخل الأكبر يبقى جدارين قد يسدّ أحدهما باباً أو فتحة درج في العرض
  الثلاثي. المحرّر يُظهر التداخل ويسهل تصحيحه.
- يذكر تقرير الاستيراد وصفحة الملف «الأداتان القديمتان A و B»: هما نسختان سابقتان من هذه الأداة، تفتح v3 ملفاتهما وتعيد
  نتائجهما للمقارنة. يمكنك تجاهل هذه الأسطر.

**الحسابات**

- **التبريد صيفي فقط**، ولا حساب للتدفئة.
- **الشرفة المسقوفة لا تُنقص الشمس على غرفتها بعد:** غرفتان متشابهتان، واحدة منهما بشرفة مسقوفة، تأخذان الحمل الشمسي نفسه.
- ظلال العرض الثلاثي توضيحية؛ اتجاه الشمس هو نفسه في الحسابات.

**التجوّل ثلاثي الأبعاد**

- صعود الدرج يحتاج تمريناً: لا يظهر على الشاشة أي اتجاه تلتفت عند البسطة، وقد تصطدم بالحيطان وأطراف الأبواب. «انتقل إلى»
  ينقلك إلى أي غرفة مباشرة، لكن قائمته تكرّر الأسماء (ممر، حمام، درج) دون اسم الطابق.
- غرفة الدرج القصيرة بالنسبة لارتفاع الطابق تُرسم درجاتها ضحلة.

**الكتابة والشاشة**

- في صفحة «القيم المعتمدة» تظهر أسماء برمجية لبعض القيم ومعادلة وعبارة إنكليزية؛ وفي الصفحات العربية وحدات إنكليزية (h, kWh,
  W) وسطر مصدر إنكليزي طويل؛ و«لـ ASHRAE» تظهر بترتيب خاطئ؛ وعبارة «طريقة اللومن وحدها تعطي 0» غير واضحة.
- عند عرض 1366 بكسل وعلى الهاتف تُقطع كتابة الحالة في الشريط العلوي، والشريط يقفز بين سطر وسطرين بين الصفحات؛ على الهاتف في
  الوضع «مهندس» يبدأ تبويب «ثلاثي الأبعاد» خارج الشاشة (اسحب صف التبويبات)؛ وكتابة الطابق المختار في الوضع «بسيط» باهتة.
- ملف المشروع و«نزّل JSON» يُحفظان بالاسم نفسه؛ وبعد فتح مشروع من ملف يبقى الشريط يقول «لم يُحفظ في ملف بعد».
- في ملف DXF تصبح كل المساحات الخارجية (حوض، حديقة، تراس، مظلة سيارة) «Open air» برقم.

**لم يُجرَّب بعد**

هاتف حقيقي (جُرّب حجم شاشة الهاتف فقط)، Firefox و Safari، فتح DXF في AutoCAD أو أي برنامج CAD (اجتاز فحص مكتبة ezdxf فقط)،
فتح ملف Excel أو CSV في Excel نفسه، الطباعة على ورق، مساعدات غير Claude لقراءة الصور، الحفظ اليدوي من نافذة الطباعة، والاستضافة
على GitHub Pages.

### كيف تشغّلها وأين يُحفظ عملك

- **ملف واحد** `home-planner.html`: نزّله من صفحة [الإصدارات](../../releases/latest) (آخر إصدار) وافتحه بالمتصفح مباشرة.
  لا يتصل بالإنترنت ولا يحتاج خادماً ولا تثبيتاً. احفظه في مجلد تعرفه وافتحه منه في كل مرة.
- **تطبيق ويب** (`dist/site/`): يُستضاف على أي موقع ثابت مثل GitHub Pages ([`docs/hosting.md`](docs/hosting.md)). بعد أول
  زيارة يعمل دون إنترنت ويمكن تثبيته. عند صدور نسخة جديدة لا يتغيّر شيء إلا بعد أن تختار «أعد التحميل الآن».
- **للمطوّرين:** الملفّان يُصنعان من المصدر بـ `npm ci` ثم `npm run build` (في `dist/`). جُرّبت الأداة في Chrome و Edge
  على الحاسوب.
- **عملك:** في ملف تحفظه أنت («حفظ في ملف») وهو النسخة الدائمة الوحيدة، وحفظ تلقائي في هذا المتصفح فقط يعود عند فتح الأداة
  مرة أخرى فيه، ويُمسح إذا مُسحت بيانات المتصفح.

### الاختبارات

598 اختباراً تُشغَّل خارج هذا المستودع على مخططات بيوت لا يمكن نشرها؛ في هذا المستودع 164 منها (`npm test` و
`npm run test:all`). تفاصيلها في القسم الإنكليزي.

### الإبلاغ عن مشكلة

افتح بلاغاً (Issue) في صفحة هذا المستودع على GitHub: ما الذي فعلته، وما الذي ظهر، وما الذي توقّعته، مع رقم النسخة ونسخة الحسابات
(أسفل الأداة) والمتصفح. لا ترفق ملف مشروعك إلا إن قبلت أن يراه الجميع: فيه مخطط بيتك.

### الصانع والترخيص

صنعه يوسف الجبوري. الترخيص MIT (انظر [`LICENSE`](LICENSE)). الأجزاء المضمّنة من غيره مذكورة في القسم الإنكليزي.

</div>

## English

### What it is

A free planner for houses in Iraq and the Gulf that runs in the browser with no internet. Put in your house plan (from a
photo or drawn by hand) and it gives the cooling load and AC sizes, sun on each window, glass and insulation upgrades,
solar PV, generator amperes, quantities, electrical circuits with a PDF drawing set, plan checks, and a 3D walk inside.
Results are preliminary, for discussion with your engineer and electrician, not for construction.

### Screenshots

All from the made-up example «بيت 10 × 20 م، طابقان» (House 10 × 20 m, two floors; not a real house), Arabic interface.

| | |
|---|---|
| ![Start screen](docs/screens/start.jpg) | **Start (simple mode):** plot and city, then the plan from a photo, by hand or from a file, and three examples. |
| ![Plan editor](docs/screens/plan-editor.jpg) | **Plan editor:** floors, rooms, doors, windows and stairs, with each room's area. |
| ![3D outside](docs/screens/3d-outside.jpg) | **3D outside:** the house with the sun and its shadows on any day and hour. |
| ![Walk in a room](docs/screens/walk-room.jpg) | **Walk inside:** keys, mouse or a finger. |
| ![Walk on the stair](docs/screens/walk-stair.jpg) | **The stair:** climb it, or jump to any room with "Go to". |
| ![Sun table](docs/screens/sun.jpg) | **Sun:** direct sun hours and energy on each window, summer and winter. |
| ![Cooling and AC](docs/screens/cooling.jpg) | **Cooling & AC:** each room's load and AC size, and the total. |
| ![Glass comparison](docs/screens/glass.jpg) | **Glass & upgrades:** what each glass, film, curtain or insulation saves. |
| ![Solar PV](docs/screens/solar.jpg) | **Solar PV:** panels, batteries, inverter and yearly output. |
| ![Amperes](docs/screens/amperes.jpg) | **Amperes:** what to ask of the neighbourhood generator, and a July day hour by hour. |
| ![Quantities](docs/screens/quantities.jpg) | **Quantities:** bricks, cement, sand, gravel, steel and concrete (no prices typed). |
| ![Electrical](docs/screens/electricity.jpg) | **Electrical:** cable conditions, AC currents, warnings and circuits. |
| ![Electrical points](docs/screens/electrical-points.jpg) | **Electrical points:** every light, switch and socket on the plan and on the wall views. |
| ![Sheet E-101](docs/screens/pdf-e101-lighting.jpg) | **From the electrical PDF:** E-101 lighting and switch plan (A3 portrait, 1:75). |
| ![Room sheet](docs/screens/pdf-e503-room-sheet.jpg) | **A room sheet (E-503):** its points schedule, plan and wall views with heights. |
| ![Board schedule](docs/screens/pdf-e401-board.jpg) | **Board and circuit schedule (E-401).** |

### What it does (what each page answers)

- **Plan:** from a photo of your drawing read by an image-reading AI assistant you choose (copy and paste; the tool
  makes no connection), drawn by hand, or opened from a project file. Three examples made up for the tool (10 × 20 m on
  two floors, 7.5 × 20 m on two floors, 12 × 20 m on one floor) are on the "Start here" tab in Simple mode. They are for
  trying the tool, not recommended designs: their plan check fails cross ventilation in several rooms.
- **Cooling & AC:** how many watts of cooling each room needs at the hottest hour, and which AC covers it. A simplified
  hourly method (ASHRAE daily-range profile, sol-air temperature) for 37 places: the 18 Iraqi governorates and Gulf cities.
- **Sun:** when and how much sun comes through each window, summer and winter, with shadows in 3D.
- **Glass & upgrades:** how much the load drops with other glass, a film, curtains or insulation.
- **Solar PV:** how many panels and batteries and which inverter for what you run, from embedded PVGIS data.
- **Amperes:** how many amperes to ask of the neighbourhood generator for what you want to run, and when power comes
  from the grid, the generator or the panels.
- **Quantities:** bricks or blocks, cement, sand, gravel, steel, concrete and finishes. Cost appears only if you type
  your own prices.
- **Electrical and Electrical points:** where each light, switch and socket goes; circuits, breakers and cable sizes by
  the methods of BS 7671 and the IET On-Site Guide.
- **Electrical drawings (PDF):** a cover and index, a legend, and for each floor a lighting and switch plan, a power plan
  and cable routes (indicative); the board and circuit schedule, a single-line diagram and a sheet per room. Every sheet
  says "Preliminary, for discussion with a licensed electrician; not for construction".
- **Plan checks:** are room areas, corridor widths, window areas, cross ventilation and access between rooms above
  minimums you can change.
- **Values used:** every value the calculations use, its source and how sure it is. Every result number can be clicked
  to show how it was worked out.
- **Exports:** printable report (or PDF), Excel workbook, CSV files and a DXF plan with layers
  ([`docs/exports/`](docs/exports/)).
- **3D:** the house outside with the sun, and a walk inside.

### How to use it, in five steps

1. Download `home-planner.html` from the [latest release](../../releases/latest) and open it in Chrome or Edge. It starts
   in Simple mode on "Start here".
2. Type the plot size and choose the city.
3. Put in the plan:
   - **From a photo:** photograph each floor whole, from above, in daylight; press "Copy the request"; paste the request
     with the photos into any AI assistant that reads images; paste its answer back into the tool and press "Open the
     plan". **This was tried with Claude only**, and any assistant can misread a drawing: compare the reading with the
     drawing room by room and correct it in the editor.
   - Or draw it by hand, open a project file, or try an example first.
4. Read the results: the key numbers in Simple mode, every page in Engineer mode ("Results" tab). Click any number to
   see how it was worked out, and walk inside in "3D".
5. Save your project to a file ("Save to file"), and export the electrical drawings, the report, Excel or DXF to discuss
   with your engineer and electrician.

### How to save the electrical drawings as a PDF

1. Switch to Engineer mode in the top bar and open the "File & import" tab.
2. Press "Electrical drawings (PDF)". The browser's print window opens **on your computer's default printer** (it may be
   a real printer, and the set has dozens of sheets).
3. **Before pressing anything else,** change "Destination" to "Save as PDF".
4. Under "More settings", untick "Headers and footers", and leave margins and scale at "Default" so each plan keeps its
   scale. Each sheet sets its own paper size (A3 or A4).
5. Press "Save" and choose a file name. The tool's page behind the window is paused while the print window is open; it
   comes back when the window closes.

The same steps are written next to the button and on the set's cover sheet. "Print the report (or save as PDF)" works
the same way.

### What it is not

- **Preliminary, not for construction**, and not a substitute for an engineer.
- **Values marked "verify" have not been checked by a licensed engineer**, the electrical cable sizes and breakers among
  them; values marked "estimate" have no published source. All are in [`docs/to-verify.md`](docs/to-verify.md).
- **No structural or plumbing design:** no columns, beams, foundations, reinforcement or pipe sizing. Steel and concrete
  quantities are rough take-offs.
- **Electrical:** earthing, RCD/RCBO protection, surge protection and phase balancing are not designed. A licensed
  electrician must check against the local code.
- **No built-in prices:** costs appear only for prices you type yourself. No payback period and no PV-versus-generator
  comparison.
- **No heating:** only the summer cooling peak; winter heating is planned for a later phase.
- **No automatic plan drawing:** switched off in this release, as it is not accurate enough.
- **No network at use**, and no AI service inside the tool. Nothing from your project is sent to any server.

### Known limits in this release

The tool was tried end to end on a real two-floor house whose plan was read from photos. Everything found is listed
here.

**Electrical**

- **Main breakers and maximum demand:** on a large house each floor's board can show a 125 A main breaker with demand
  close to it (on the tested house, about 360 m², about 243 A in all). This is a cautious upper figure from the tool's
  rules (every AC at 100 %, every socket circuit at its breaker rating), not a supply recommendation. A house that size
  needs a three-phase supply sized by a licensed electrician. The figure appears on sheet E-401, in the Simple-mode
  summary (125 A per floor with a "!") and on the "Electrical" page. Sheet E-401 then says: "A maximum demand of … A
  after diversity is more than a single-phase supply usually gives, so it means a three-phase supply with the load
  split over the phases; the electrician sets it with the distribution company. The amperes for what you actually run
  are on the Amperes page."
- **Switch positions follow rules, not understanding:** a room's lights are on a switch at its first door, so a switch
  can land by the wrong door (for example by the en-suite door, not the entry door), and a room with no switch of its
  own is worked by the nearest switch of a room beside it (for example the kitchen from the pantry). Review every room
  sheet, and move any light to another switch on the "Electrical points" page.
- **Points follow rules by room type:** a washing-machine circuit can appear in more than one room (three on the tested
  house), an open deck or pool may get no light, and the board can be placed in a laundry. Downlights are set on a grid
  at most 2 m apart, not by a lighting design.
- **Table exports (Excel, CSV):** the subtotal row of each board's schedule adds up the breaker ratings. That sum is not
  a load or a rating of anything; the board's maximum demand is on its own row.
- **Cable and breaker values** are marked "verify" until an electrician checks them.

**Printing**

- "Electrical drawings (PDF)" and "Print the report" open the print window on the computer's default printer; choose
  "Save as PDF" before pressing anything, and untick "Headers and footers". The page behind is paused while the window
  is open.
- Saving by hand through the print window itself has not been done by the automatic tests: the PDFs were made with
  Chrome's own print-to-PDF engine.
- On busy plans some labels overlap, and furniture labels (bed, wardrobe) can cover room names; a room sheet can have an
  almost empty continuation page; a cable-route line can run to the sheet edge.
- In the English set, room and floor names stay as typed (Arabic), so some titles mix directions.

**Plan from a photo**

- The reading depends on the assistant (tried with Claude only). Check every room against the drawing.
- **Balconies and terraces can come out "unreachable"**, because the request reads floor-to-ceiling glass as a window,
  not a door. Add a door in the editor.
- **North:** if the drawing has no north arrow, north is 0; set it in "Plot & settings", as it changes sun and cooling.
- **Overlapping rooms:** up to 15 cm, the two rooms share one wall; a larger overlap keeps two walls, one of which can
  block a door or a stair opening in 3D. The editor shows the overlap and it is easy to fix.
- The import report and the File page mention "the old tools A and B": these are two earlier versions of this tool;
  v3 can open their files and reproduce their results for comparison. You can ignore those lines.

**Calculations**

- **Cooling is summer only**; there is no heating calculation.
- **A covered balcony does not yet reduce the sun on its room:** two similar rooms, one with a covered balcony, get the
  same sun load.
- 3D shadows are illustrative; the sun direction is the one the calculations use.

**3D walk**

- Climbing the stairs takes practice: nothing on screen says which way to turn on the landing, and walls and door
  leaves can block you. "Go to" jumps to any room, but its list repeats names (corridor, bath, stair) without the floor.
- A stair room short for its storey height gets shallow steps.

**Text and screen**

- The "Values used" page shows some code names, a formula and an English phrase as values; Arabic pages have English
  units (h, kWh, W) and a long English source line; «لـ ASHRAE» shows in the wrong order; the phrase "the lumen method
  alone gives 0" is unclear.
- At 1366 px wide and on a phone the status text in the top bar is cut, and the top bar jumps between one and two rows
  between pages; on a phone in Engineer mode the "3D" tab starts off screen (swipe the tab row); the selected floor's
  label in Simple mode is faint.
- The project file and "Download JSON" save under the same file name; after opening a project from a file the top bar
  still says it has not been saved to a file.
- In the DXF, all outdoor spaces (pool, lawn, deck, carport) become "Open air" with a number.

**Not tried yet**

A real phone (only a phone-sized window), Firefox and Safari, opening the DXF in AutoCAD or any CAD program (it passes
the ezdxf library's audit only), opening the Excel or CSV files in Excel itself, printing on paper, assistants other
than Claude for reading photos, saving by hand from the print window, and hosting on GitHub Pages.

### How to run it, and where your work is kept

- **Single file** `home-planner.html`: download it from the [Releases page](../../releases/latest) (latest release) and
  open it in a browser. It makes no network requests and needs no server or installation. Keep it in a folder you know
  and open it from there each time.
- **Web app** (`dist/site/`): for any static host such as GitHub Pages ([`docs/hosting.md`](docs/hosting.md)). After
  the first visit it works offline and can be installed. When a new version is published nothing changes until you
  choose "Reload now".
- **For developers:** both are made from the source with `npm ci` and then `npm run build` (into `dist/`). Tried in
  Chrome and Edge on a computer.
- **Your work:** in a file you save ("Save to file"), the only lasting copy; and autosave in this browser only, which
  comes back when you open the tool again in the same browser and is removed if the browser's data is cleared.

Exports in detail:

- **Excel file (XLSX):** the recommended way to open the schedules in Excel.
- **CSV:** UTF-8 with a byte order mark. "Standard" uses a comma and a dot decimal mark. "For Excel on this computer"
  uses the separator Excel expects in the browser's region (`;` with a decimal comma where the region writes 1,5); if a
  CSV opens in one column, use the other format.
- **DXF:** Latin text by default, so it reads in any CAD program; "Names as typed" keeps Arabic names on layer
  `Fn-TEXT-NAMES` with text style `ROOMNAMES` (give it an Arabic-capable font). Details:
  [`docs/exports/dxf.md`](docs/exports/dxf.md).
- **Looks:** «الحوش» Courtyard and «ورقة الرسم» Drafting sheet, each light or dark (palette icon in the top bar).

### Tests

- `npm test` runs the calculation and unit tests; `npm run test:all` also runs the built single file and the web app in
  Chrome. See [`CONTRIBUTING.md`](CONTRIBUTING.md).
- The full suite (598 tests) runs privately on house plans that cannot be published; 164 of them ship in this
  repository (6 are skipped because the plan drawing is off). Replacing the rest with made-up plans is planned.
- Every value the calculations use, with its source and status: [`docs/assumptions.md`](docs/assumptions.md). Hand
  calculations the tests check: [`docs/worked-examples/`](docs/worked-examples/).

### Reporting a problem

Open an issue on this repository's GitHub page: what you did, what appeared, what you expected, with the app version and
calculation version (at the foot of the tool) and your browser. Attach your project file only if you are happy for anyone
to see it: it holds your house plan.

### Credit and licence

Made by Yousif Al Jbouri ([yousifaljbouri.com](https://yousifaljbouri.com)). MIT, see [`LICENSE`](LICENSE). Embedded,
nothing fetched:

- three.js r128 (3D view), MIT: `vendor/three/LICENSE`.
- Fonts Cairo and DM Mono, subsets, SIL Open Font License 1.1: `src/ui/theme/fonts/OFL.txt` (made by
  `scripts/fonts.py`).
- Solar data: "Data and calculations based on PVGIS – © European Union, Joint Research Centre", embedded at build
  time (https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis_en; terms in
  `docs/sources/pvgis.md`).
