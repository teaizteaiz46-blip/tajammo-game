# ردود الفعل بالمبارزة: التصميم (مسودة ٢، 2026-12-19)

> **طلبك:** كل لاعب يكدر يسوي ريكشن، وبيها ٣ جمل جاهزة يختار منها، **مو بكيفه يكتب**،
> مثل «ما اخليك تفوز 😏».
>
> هذا تصميم بس. ما انبنى شي ولا انرفع شي، وما انلمس `tajammo-match`.
> - الصور: `reactions-design.png` (الكل) و`frame-1.png` … `frame-4.png` (كل شاشة بروحها)
> - النموذج: `mockup.html`، وينرسم بـ`node render.js`
> - النصوص الحرفية للسياسة والشروط والدعم والمتاجر: `store-texts-3.7.draft.md`
> - نص آبل الجاهز: `apple-notes-3.7.draft.txt`
>
> التصميم والجمل كلها من عندنا، وما مأخوذ شي من أي تطبيق ثاني.
>
> **المسودة ٢:** راجعها مراجع مستقل على الكود الحقيقي، وكل اللي لكاه انصلح هنا وبالصور.

---

## ١. الفكرة بسطر

زر «😀» بالمبارزة يفتح قائمة صغيرة بيها **٦ إيموجي و٣ جمل كتبها فريقنا**. تختار وحدة، فتطلع
فقاعة فوك مربعك عند كل اللي بالغرفة لمدة ٢٫٥ ثانية وتختفي. **ماكو كتابة أبداً.**

---

## ٢. شلون يشتغل

### وين الزر، ومتى توصلك ردود الباقين

| الشاشة | الزر | ردود الباقين |
|---|---|---|
| غرفة بكود: الانتظار (اللوبي) | بزاوية اللوحة الفوكانية اليسرى | تطلع |
| «لكينالك لاعب! 🎉» (العشوائي) | **ماكو** | ما تطلع |
| العد ٣-٢-١ | بآخر شريط اللاعبين (يسار) | تطلع |
| السؤال، **قبل ما تجاوب** | **شغّال** (تعديل 2026-12-19 — چان باهت ومقفول) | **تطلع** (تعديل 2026-12-19 — چانت تنرمى) |
| السؤال، بعد ما تجاوب | يشعل ذهبي | تطلع |
| الكشف | شغّال | تطلع |
| النهاية | بزاوية اللوحة الفوكانية اليسرى، ويتقفل وقت الإعلان | تطلع |
| «طلع / انقطع» | **ماكو** | — |
| ضد الكمبيوتر | **ماكو** | — |

- ~~ليش قبل الجواب الزر مقفول؟ حتى ضغطة غلط ما تضيّع نقاط السرعة.~~ **انشال — شوف التعديل الثاني تحت.**
- **✏️ تعديل 2026-12-19 (قرار صاحب التطبيق بعد التجربة على جهاز): ردود الباقين تطلعلك حتى وانت تفكر.**
  چانت تنرمى، بس بين لاعبين الكشف يبدي أول ما الثاني يجاوب، فردود السريع ما توصل أبداً وكل ردود
  الفعل تنحصر بالكشف (٢٫٦ ثانية) — صاحب التطبيق: «الفرق بين الأسئلة كلش قليل… خلي مفتوح».
  اللي قبلناه: اثنين متفقين يكدرون يلمّحون (😂 = الخيار الأول)، بس هذا بس بين أصدقاء بغرفة كود
  (وهمّه يكدرون يحچون بالتلفون أصلاً)؛ الغريب بالعشوائي ما يربح شي إذا لمّح لخصمه، والرد ما يحمل
  نص (رقم من قائمتنا). التشتيت: الفقاعة فوك مربع صاحبها بالشريط، ما تغطي الخيارات، ٢ بالسؤال
  بالأكثر، و«🔇» يسكّته. (الصورة «أ» بـ`mockup.html` تبين القاعدة القديمة.)
- **✏️ تعديل ثاني بنفس اليوم: الزر شغّال طول اللعبة، حتى قبل ما تجاوب.** صاحب التطبيق: «ليش متخلي
  مفتوح بكل وقت، هو الي يريد يدز ايموجي والي ميريد ميدز». الثمن على المرسل بس: الوقت يمشي عليه
  (نقاط السرعة). الزر يشعل ذهبي بعد ما تجاوب (تلميح، مو قفل). الحدود نفسها (٢ بالسؤال، ١٥ بالجولة).
- **إذا ماكو أحد ثاني بالغرفة نسخته جديدة**، الزر ما يطلع أصلاً، وما ندز شي.
- **ليش فوك مو تحت؟** بتطبيق المتجر اكو شريط إعلان تحت (لحد ٩٠ بكسل)، وخيارات الجواب بالنص.

### القائمة (تنفتح تحت الزر، صورة «ب»)
- سطر ٦ إيموجي، وتحته ٣ جمل بعرض القائمة. **ضغطة وحدة وتنرسل** وتنسد، بلا «إرسال».
- تحتها «🔇 سكّت:» ويمها أزرار اللاعبين، وبعدها مفتاح **«ردود الفعل»** (يبدي شغّال، وينحفظ
  بالموبايل).
- إذا أحد بالغرفة نسخته قديمة يطلع سطر: «لاعب ٤ نسخته قديمة، ما يشوف ردود الفعل».
- **ما تقرب من الإعلان:** تبقى ١٦ بكسل بالأقل فوك مكان الإعلان، وإذا ما كفت تتمرر من داخلها.
- **تنسد وحدها** بكل تغيير بالمرحلة: سؤال جديد، الكشف، النهاية، العد، الطلعة. وتنسد إذا انفتحت
  نافذة (دخول، بلاغ، اسم) أو بدا إعلان. فما تغطي الخيارات ولا الكشف أبداً.

### الفقاعة (صورة «ج» و«د»)
- **أثناء اللعب** تطلع فوك مربع اللي دزها، وبيها وجهه و«لاعب ٢» ورد الفعل. **رقم بس،
  ماكو اسم** (مثل اليوم بالضبط).
- **تمشي ويّا الصفحة** (مو ثابتة بالشاشة). فإذا الكشف نزّل الصفحة، الفقاعة تبقى فوك الشريط
  وما تغطي الخيارات أبداً، حتى لو معناها ما تشوفها.
- إذا الشريط ترتّب من جديد (الكشف يرتّب بالنقاط) أو تمرر، الفقاعة **تلحك مربع صاحبها**.
- إذا مربعه مخفي (١٠ لاعبين والشريط يتمرر، أو تحت مربعك)، تطلع فوك طرف الشريط من جهته،
  ووجهه ورقمه بيها فتعرف منو.
- مربعه يلمع **بحلقة فاتحة تنبض**، مو ذهبي، حتى ما يتلخبط ويّا مربعك.
- **باللوبي والنهاية**: تطلع فوك الشاشة بالنص، **تحت الشريط العلوي** (رجوع والشعار)، وتبقى
  ظاهرة حتى لو نزلت.
- **تاخذ الضغطة:** ضغطة عليها تخفيها بس، وما توصل للي تحتها. هذا مهم لأن «رجوع» والشعار
  يطلعونك من الغرفة، وبغرفة لاعبين هذا يخلّص اللعبة على صاحبك.
- تبقى **٢٫٥ ثانية**، والخط الذهبي اللي بيها يخلص وياها. **بالأكثر ٣ سوا**، ونفس اللاعب
  يبدّل فقاعته.
- ردّ فعلك إنت يطلعلك هم، بحد ذهبي، حتى تعرف إنه انرسل.
- **ماكو صوت ولا اهتزاز.** أصوات اللعبة إلها معنى (صح/غلط).
- قارئ الشاشة ما يقراها وقت السؤال، وبباقي الشاشات يقراها بهدوء. و«تقليل الحركة» يشيل القفزة.

---

## ٣. القائمة المقترحة

**الرقم هو الشي الوحيد اللي ينرسل بالشبكة.**

| الرقم | رد الفعل | |
|---|---|---|
| ٠ | 😂 | |
| ١ | 🔥 | |
| ٢ | 👏 | |
| ٣ | 😮 | |
| ٤ | 😅 | |
| ٥ | 😎 | |
| ٦ | **ما اخليك تفوز 😏** | جملتك (مزح) |
| ٧ | **عاشت ايدك 👏** | مدح |
| ٨ | **هاي جانت صعبة 😅** | يضحك على نفسه |

**بدائل تكدر تبدّل بيها:** «يلا ركّز 💪» · «هاي سهلة 😎» · «لعبة حلوة 🤝»، وإيموجي: 🤔 💪 🎯.

**شلون اخترناها:** المزاح الحلو مسموح، والقائمة متوازنة بين تحدي ومدح ويضحك على نفسه. والممنوع:
- إهانة حتى لو مزح، فشار، تهديد حتى لو مثل («أذبحك»)
- دين أو قسم أو طائفة أو عشيرة أو أهل أو شكل
- غزل، سؤال شخصي أو تواصل برّا اللعبة («منين انت؟» / «ضيفني»)، رهان
- ماركات أو مشاهير، أو جملة تدّعي إنها من الفريق أو الكمبيوتر
- شي يشبه زر حقيقي باللعبة (مثلاً «جولة ثانية؟»، لأن اللاعب يحسب صوّت)

وبالإيموجي: ماكو حيوانات ولا أحذية (إهانة بالعراقي)، ولا أعلام ولا رموز دينية.

**الأرقام ما تتغير أبداً.** إذا شلنا جملة يبقى رقمها فاضي، والجديدة تاخذ رقم جديد (٩، ١٠…).
وأي تغيير بالقائمة يعني تحديث للتطبيق ومراجعة وسطر بالسجل.

---

## ٤. الحماية

1. **ماكو نص يمشي بالشبكة.** اللي ينرسل رقم بس (مثلاً ٦)، وكل موبايل يطلّع النص من قائمته هو.
   رقم ما يعرفه، أو نص، أو أي شي غريب: يتجاهله. فحتى التطبيق المعدّل ما يكدر يطلّع كلمة عند أحد.
2. **حد للسرعة.**
   - **المرسل:** وحدة كل ٣ ثواني. و٢ بالسؤال الواحد (ويّا كشفه). و١٥ بالجولة (من العد لآخر
     كشف). و١٠ باللوبي لكل دخلة للغرفة. و٥ بشاشة النهاية. الزر يعدّ (دائرة ٣-٢-١، صورة «د»).
   - **المستلم (الحد الحقيقي):** من نفس الرقم وحدة كل ثانيتين و٢٠ بالجولة، والزايد ينرمى.
     **وللغرفة كلها:** إذا وصل خلال ١٠ ثواني أكثر من ضعف عدد اللاعبين الثانين (٦ بالأقل)،
     ردود الفعل كلها تتوقف ٣٠ ثانية بهذا الموبايل.
   - **ليش مهم:** Supabase يحسب كل رسالة توصل لكل لاعب، وإذا المشروع كله عبر ٥٠٠ بالثانية يقطع
     **كل** المبارزات سوا. بهالحدود أسوأ غرفة (١٠ لاعبين) توصل تقريباً ١٥٠٠ رسالة بالجولة كلها.
   - ما ندز إلا إذا القناة متصلة، وإلا إذا أكو واحد بالأقل يستلم.
3. **الرقم ممكن ينزوّر.** الرسائل بالغرفة بلا توقيع، فاللي يعرف أو يخمّن كود الغرفة (٤ أرقام)
   يكدر يدز رد فعل **من القائمة** باسم «لاعب ٣» البريء، ويتجاوز 🔇 بتبديل الرقم. اللي يحده:
   ما يكدر يكتب شي، وحد الغرفة يوقفه، و«ردود الفعل» (تطفيها كلها) هو الحل الأخير. العشوائي
   محمي (رقم الغرفة طويل وعشوائي). هذا امتداد لمخاطرة «اللي يدز على القناة» اللي وافقت عليها
   (قرار ٩).
4. **🔇 سكّت** تشتغل على أي لاعب، حتى الضيف (الضيف ما ينبلّغ عليه ولا ينحظر). تبقى لحد ما تطلع
   من الغرفة، وتلكاها بالقائمة وجنب كل لاعب بالنهاية. **بس صريحاً:** 🔇 توقف اللاعب الصادق،
   والمزوّر يتجاوزها، فمفتاح «ردود الفعل» هو اللي يوقف الكل.
5. **الحظر.** نكتب بس اللي نكدر نوفي بيه:
   - «🚫 احظر» بالنهاية يسكّته هم لباقي الغرفة.
   - بالنهاية، اللاعب اللي السيرفر يكول «إنت حاظره» ينسكّت لباقي الغرفة.
   - العشوائي ما يجمع ثنين حاظرين بعض، **إذا الثنين مسجّلين دخول** (موجود من قبل).
   - بغرفة الكود وأثناء اللعب الموبايل ما يعرف منو «لاعب ٣»، فهنا 🔇 تغطيها.
6. **زر إطفاء للكل** بلوحة الإدارة. إذا جملة طلعت مو حلوة أو صار سوء استخدام، تطفيها من
   عندك بلا تحديث: الزر يختفي، واللي يوصل ينرمى. يحتاج تعديل صغير بالسيرفر (قرار ١٠).
7. **صفحة الفريق** تشوف ردود الفعل، وزرها يفتح «🔇 سكّت» بس (بلا إيموجي ولا جمل)، و**ما تدز
   أبداً**. قواعد الفريق تكول «ما يتواصل ويّا اللاعب».
8. **الكمبيوتر ما يتفاعل** حتى ما يبين إنسان. و**«متفاهمين؟» تبقى بلاها** (صفحاتها تكول «ماكو كتابة»).
9. ردود الفعل ما تنحفظ بأي مكان (ولا جدول ولا لوك ولا إحصائية)، وما تنطي كوينز ولا تفتح إعلان،
   والبلاغ يبقى بأسبابه الحالية.
10. **بالواجهة** نسمّيها «ردود الفعل» أو «ردّ فعل»، أبداً مو «رسائل/مسجات/دردشة».

---

## ٥. النسخ القديمة

النسخ القديمة (3.3–3.6) ما تخرب ولا تتأثر، بس ما تشوفها. الويب وصفحة الفريق يتحدثون أول ما
ندمج، فندمج **ويّا 3.7 بس**، بعد ما 3.6 تنقبل. (التفاصيل التقنية بالملحق.)

---

## ٦. شنو يتغير بالمتاجر

النص الحرفي لكل تعديل (قديم ← جديد، ويّا عدد الحروف) بـ`store-texts-3.7.draft.md`.

### يبقى مثل ما هو
- **App Privacy بآبل:** ولا تغيير. ردود الفعل تمر لحظياً وما تنحفظ، وتعريف آبل لـ«Collect» ما يشملها.
- **تصنيف IARC بكوكل:** ماكو شهادة جديدة، لأن «Users Interact» أصلاً Yes. إذا طلع سؤال «online
  interaction with strangers»: Yes، ويّا الوصف الجديد (بالملف).
- **الشروط تبقى 1.1:** ماكو موافقة جديدة، والضيف يكدر يدز.
- **وصف المتجر:** ما يحتاج تغيير. إذا ذكرناها نكتب «ردود فعل جاهزة (بلا كتابة)»، وممنوع
  «دردشة/رسائل/مسجات/شات/تكلّم ويّا اللاعبين/اكتب/تعرّف على ناس».
- **آبل 1.2** (مثل Chatroulette): بعده ما ينطبق، لأن القائمة مسكّرة وكتبناها إحنا.

### يتغير
1. **آبل، التصنيف العمري:** «Messaging and Chat» من No إلى **Yes** (قرار ١). يبقى 13+، ونتأكد قبل الحفظ.
2. **كوكل، Data safety:** نضيف **Messages ← Other in-app messages**: Collected، Processed
   ephemerally، مو Shared، Optional، App functionality (قرار ٢). هيچ المتجرين يكولون نفس الشي.
3. **آبل، Notes:** أول سطر يصير «NEW IN 3.7: duel reactions…»، وجملة «no free-text chat or messaging
   anywhere» تتصلّح. المسودة `apple-notes-3.7.draft.txt` (٣٨١٧ حرف، وويّا الحساب B تقريباً ٣٨٣٧ من ٤٠٠٠).
4. **آبل، المرفق:** قسم جديد «DUEL REACTIONS» بأوله، و٦ جمل تتعدّل.
5. **كوكل، App access:** نص جديد لحساب A (٤٨٢ من ٥٠٠)، وحساب B يبقى مثل ما هو.
6. **privacy.html:** ٦ تعديلات (منها «ماكو دردشة ولا رسائل بين اللاعبين» اللي صارت مو صحيحة) والتاريخ.
7. **terms.html:** بند جديد «ردود الفعل بالمبارزة» و٣ تعديلات (منها إن الفريق «ولا يدزون ردود
   فعل»)، والتاريخ. النسخة تبقى 1.1.
8. **support.html:** ٤ تعديلات، وسؤال جديد «شنو ردود الفعل بالمبارزة؟ وشلون أسكّتها؟»، والتاريخ.
9. **What's New:** آبل بلا إيموجي، وكوكل وياها (السطرين بالملف).
10. **السيرفر (قرار ١٠):** `tajammo_app_gate_get` يرجّع حقل `rx` (شغّال/مطفي)، وزر بـ`admin.html`.
    الويب وصفحة الفريق يقرونها لمن تنفتح المبارزة (إعداد عام، ما ينرسل شي من الجهاز). ينطبق
    بموافقتك قبل إرسال 3.7، بنفس طريقة الفحص ثم التطبيق.
11. **سجل الامتثال** يتحدّث بنفس التغيير:
    - §2 (مفتاح «ردود الفعل» بالجهاز بس)، §3 (الويب صار يقرا `tajammo_app_gate_get`)، §4، §5، §6
    - §7: قراراتك، والقائمة حرفياً، وجواب قرار ٧ (تحت قاعدتك) وقرار ٩ (تحت «اللي يدز على القناة»)
    - §8: بند جديد: أي تغيير بالقائمة = مراجعة + سطر بالسجل، والأرقام ما تتغير
    - §9، §10-ب (Messages)، §10-ج، §10-د، §10-هـ، §10-و

**هالاستنتاجات تبقى صحيحة بس إذا:** ما حفظنا ردود الفعل بأي مكان، ولا سوّينا الحد بالسيرفر،
ولا جمعنا إحصائية لكل لاعب، ولا ربطناها بالبلاغات، ولا مشيناها بالـpresence. إذا صار أي شي
من هذني، ينعاد التحليل.

---

## ٧. قرارات تنتظرك

1. **«Messaging and Chat» بآبل:** **Yes** (مقترح). هيچ أصدق، وما يغيّر الـ13+.
2. **Data safety بكوكل:** نضيف «Messages ← Other in-app messages» (لحظي، مو Shared، اختياري).
   **مقترح: إي**، حتى ما يكول متجر «ماكو رسائل» والثاني «أكو».
3. **القائمة:** الـ٦ إيموجي والـ٣ جمل اللي فوك، أو تبدّل من البدائل. **مقترح: مثل ما هي.**
4. **الحدود:** وحدة كل ٣ ثواني، و٢ بالسؤال، و١٥ بالجولة، و٥ بالنهاية. **مقترح: هيچ.**
5. **العشوائي (غرباء):** ردود الفعل شغّالة بيه هم؟ **مقترح: إي**، بنفس القائمة والحدود و🔇.
6. **صفحة الفريق:** تشوف وتسكّت بس وما تدز، والكمبيوتر ما يتفاعل. **مقترح: هيچ.**
7. **قاعدتك بالسجل:** «أي اسم أو نص جديد يظهر للغريب داخل اللعبة يحتاج الثلاثة (فلترة، بلاغ،
   حظر) + إعادة تقييم التصنيف». النص كله من الفريق فالفلترة ما إلها داعي، والبلاغ والحظر
   بالنهاية للمسجّلين، و🔇 للكل حتى الضيف، والتصنيف ينعاد (قرار ١). **نعتبرها مغطّاة؟ مقترح: إي.**
8. **مفتاح «ردود الفعل»:** يبدي شغّال (يعني ردود الفعل تبين). **مقترح: شغّال.**
9. **المخاطرة:** اللي يعرف كود الغرفة يكدر يدز رد فعل من القائمة باسم لاعب ثاني (§٤-٣). ما
   يكدر يكتب، والعشوائي محمي. **توافق عليها مثل ما وافقت على «اللي يدز على القناة»؟ مقترح: إي.**
10. **زر الإطفاء بلوحة الإدارة:** تعديل صغير بالسيرفر وزر. **مقترح: إي**، حتى أي مشكلة تنحل بدقيقة
    مو بتحديث للمتاجر.

---

## Technical appendix (English)

**Base.** `C:\Users\HP\tajammo-match`, branch `duel-names` (3.6). Line refs are `js/game-duel.js` unless noted.

### Wire and old clients
- New broadcast event `rx`, **broadcast only** (never `track()`): `duelSend('rx', { from: duel.myKey, r })` → `{ round, from, r }`, about 40 bytes.
- 3.3–3.6 bind only roster/start/q/ans/reveal/end/full/bye/fr (L1241-1250) and never `'*'`; supabase-js only delivers broadcasts to a matching event name, so `rx` never reaches them.
- Send only when `duel.channel.state === 'joined'` (avoids the REST fallback) **and** at least one other present player has the flag.
- **Capability flag** ships as `look.rx = 1` from day one (no new top-level presence key; meta already carries up to 11). The new `duelSafeLook` (L375) keeps `rx` only when it is exactly `1`; old clients drop it because their `duelSafeLook` returns only `{a,f,t}`.
- **Do not bump `DUEL_PROTO_VER`** (L234), so random matching doesn't split 3.6 / 3.7.

### Table and limits
```js
// append-only: never reorder or reuse an index; a removed entry becomes null
const DUEL_RX = ['😂','🔥','👏','😮','😅','😎',
                 'ما اخليك تفوز 😏','عاشت ايدك 👏','هاي جانت صعبة 😅'];
const DUEL_RX_GAP_MS = 3000, DUEL_RX_PER_Q = 2, DUEL_RX_PER_ROUND = 15, DUEL_RX_LOBBY = 10, DUEL_RX_END = 5;
const DUEL_RX_SHOW_MS = 2500, DUEL_RX_MAX_ON_SCREEN = 3;
const DUEL_RX_RECV_GAP_MS = 2000, DUEL_RX_RECV_PER_ROUND = 20;          // per sender: excess dropped (no auto-mute: `from` is spoofable)
const DUEL_RX_ROOM_WIN_MS = 10000, DUEL_RX_ROOM_PAUSE_MS = 30000;       // room cap = max(6, 2 * other players present)
const DUEL_RX_OFF_KEY = 'tajammo.duelRxOff.v1';                         // device only
```

### Counters (exact reset points)
| Counter | Reset in | Notes |
|---|---|---|
| `perQ` | `duelShowQuestion` (L1754) | runs for host **and** guest (`duelOnQuestion` L1743 is guest-only); covers that question's reveal |
| `perRound` | `duelBeginCountdown` (L1675) only | **not** `duelResetRoundEnd` (also runs in `duelShowEnd` L1918) |
| `end` | `duelShowEnd` (L1911) | cap 5; persists across rematch waits until the next `duelShowEnd` |
| `lobby` | room entry (`duelSubscribe`) and `leaveDuel` | cap 10 per room entry |
| mutes | `leaveDuel` only | `duel.members` is wiped in `duelResetRoundEnd`, so mutes live in `duel.rx.muted` |

### Receive: `duelOnRx(p)`
Drop the message unless **all** of these hold:
- remote switch on and local switch on; room not paused.
- `p` is an object, `p.round === duel.round`.
- `Number.isInteger(p.r)`, `0 <= p.r < DUEL_RX.length`, `DUEL_RX[p.r] !== null`.
- `DUEL_KEY_RE.test(p.from)`, `p.from !== duel.myKey`, `duelPlayer(p.from)` exists, `!duel.gone[p.from]`, not muted.
- `!duel.bot`, `!duel.inAd`, phase in waiting / countdown / question / reveal / end.
- **not** `duel.phase === 'question' && duel.myPick === null` (drop, never queue).
- the per-sender throttle passes; then count it toward the room window (over the cap → pause 30 s and clear bubbles).

Render **only** `DUEL_RX[p.r]` via `textContent`. Never read any other payload field.

### Hook points
| Where | Change |
|---|---|
| consts ~L180-200 | `DUEL_RX*` above |
| `duel` state ~L343 | `rx: { muted:{}, sentAt:0, perQ:0, perRound:0, lobby:0, end:0, recv:{}, room:[], pausedTill:0, glow:{}, shown:[], timers:[], open:false }` |
| `duelSubscribe` L1241-1250 | `ch.on('broadcast', { event: 'rx' }, m => duelOnRx(m.payload));` |
| `duelPresenceMeta` L393 | `look: Object.assign(duelMyLook(), { rx: 1 })` |
| `duelOthers` L1103 | `rx: !!(meta.look && meta.look.rx === 1)` |
| `duelShowQuestion` L1754 | `duelRxClose(); perQ = 0` |
| `duelShowReveal` L1858, `duelShowEnd` L1911, `duelBeginCountdown` L1675, `duelEndForMe` L1619, `leaveDuel` L1133 | `duelRxClose()` (+ counter resets per the table; `leaveDuel` also clears timers, layer, lane, mutes) |
| `duelMarkBlocked` L2198, end-screen members load (`blocked_by_me`) | `duelRxMute(key)` |
| `duelRankStrip` L3146 | wrap strip + `.duel-rx-btn` in a row; `data-pk` on chips; add `rx-glow` with `animation-delay:-(elapsed)ms` while `duel.rx.glow[key] > Date.now()` |
| `duelLobbyHtml` L3071, `duelRankListHtml` L3196 | `data-pk` on seats/rows + same glow; `🔇 سكّت` in `.duel-mod` for every human row except me and the bot (guests included) |
| `renderDuelPlay` L3208 / `renderDuelEnd` L3291 / `renderDuelWait` L3087 | button (hidden when no other present player has `rx`; disabled under `duel.inAd`, L3347); at the end, `requestAnimationFrame(duelRxReanchor)` |
| `duelOverlayOpen()` L738 | when true, close the picker and hold bubbles |
| `data-k` | **not used** for players: it already means the option index on `.duel-opt` (L3256/L3287) |

### Rendering
- **In-play layer** `#duel-rx-layer`: appended to `document.body`, `position:absolute; top:0; left:0` (document coordinates), z-index 40. `render()` wipes `#app` (render-core L31) but not this layer.
  - Bubble anchor = sender chip: `top = rect.top + scrollY - h - 6`, clamped to `>= .topbar bottom + 4` (document coords) and horizontally to the viewport (two bubbles need the full width; one may briefly overlap `.duel-rx-btn`, and a tap just hides it).
  - A chip counts as visible only inside the `.duel-rank` clip rect and not under the sticky `.duel-chip.me` (styles L937); otherwise anchor at the strip edge on the chip's side.
  - Re-anchor in `requestAnimationFrame` after every duel render (chips re-sort at reveal via `duelRanking()`), on `.duel-rank` `scroll`, and on `resize`.
  - Never a fixed lane during question/reveal: `duelRevealIntoView` (L1889) scrolls `.duel-opts` to the top, so a fixed bubble would cover the correct answer. If the strip is off-screen, the bubble is off-screen too.
- **Lobby/end lane** `#duel-rx-lane`: `position:fixed`, top = `max(env(safe-area-inset-top) + 8px, .topbar bottom + 6px)`, centred.
- **Bubbles take the tap** (`pointer-events:auto`; a tap hides that bubble and stops propagation). The logo (`goto('hub')`, render-core L147-163) and «→ رجوع» lead to `duelCleanupIfLeft` → `leaveDuel` → `bye`, which ends a 2-player game.
- **Picker** `#duel-rx-sheet`: fixed, z-index 41 (below `.overlay` 50 and `.app-gate` 10000), placed under the button; `max-height = innerHeight - top - (90px + env(safe-area-inset-bottom)) - 16px`, `overflow-y:auto` (adaptive banner, admob.js L142-147, BOTTOM_CENTER, margin 0, up to 90 px on tablets; body reserves only 60 px, styles L28).
- **Glow** is a distinct ivory pulsing ring (not the `.me` gold), drawn **inside** the chip (border + inset shadow) because `.duel-rank` is `overflow-x:auto` and clips outer shadows; drawn from state with a negative `animation-delay` so it survives re-renders.
- **Cooldown ring**: CSS animation with a negative `animation-delay` from the time left.
- **Timers** in `duel.rx.timers`, never `duel.timers`/`duelLater` (`duelClearTimers` L636 wipes those every question).
- **A11y.** `aria-hidden` during the question phase; polite live region otherwise; `prefers-reduced-motion`; no `playTick`.

### Remote switch
- SQL: `tajammo_app_gate_get()` returns an extra top-level key `rx` (boolean, default true) next to `android`/`ios`; old clients read only `res.data[platform]`. Admin toggle in `admin.html` via a new `tajammo_app_gate_set_rx(boolean)` (authenticated + `is_app_admin()`). Test SQL first, then apply with owner approval.
- Native: read it in the existing `appGateCheck` (main.js L113). Web and staff page: call it when duel screens open if the last read is older than 10 min. Fail-open on error.
- Off: hide the button and drop every incoming `rx`.

### Staff page
- `function duelRxCanSend(){…}` must be a **function declaration** so `staff/staff.js` can replace it by assignment (`duelRxCanSend = () => false`); every send path calls it.
- `staff/staff.css` hides `.rx-emojis, .rx-phrases` inside the picker, so the button opens a mute-only picker. Then `npm run stamp-staff`. `duelShowQuestion` is wrapped by staff.js L600 but still calls the original, so the hook runs there too.

### Tests (`test/e2e.js`)
- Two-page code room: a reaction appears on the other page with the right label and text.
- **Host page**: the picker closes and `perQ` resets on a new question (host path `duelHostAsk` → `duelShowQuestion`).
- Picker closes on reveal, end, countdown, leave.
- Receiver still thinking: reaction shown (changed 2026-12-19 — it used to be dropped; with 2 players the reveal starts as soon as the second answers, so the fast player's reactions never arrived).
- Sender: the button works during the whole question, before answering too (changed 2026-12-19 — it used to be locked until you answered; sending first only costs the sender time). It glows gold after answering.
- Crafted payloads ignored, no DOM text from the payload: `{r:99}`, `{r:1.5}`, `{r:'<img>'}`, `{text:'x'}`, `{from:'host-unknown'}`, wrong `round`.
- Cooldown, per-question cap, end-screen cap; `perRound` not reset by `duelShowEnd`.
- Room-wide pause after a flood with rotating `from`.
- Bubble click doesn't reach `.brand` / `#back-arrow` (still in the room afterwards).
- Bubble follows its chip after the reveal re-sort; never overlaps `.duel-opts` after `duelRevealIntoView`.
- No button when no other player has `look.rx`; nothing sent.
- Remote switch off: no button, incoming dropped.
- Mute and block-to-mute. No button in bot games or on the random-matched splash. Staff page: mute-only, no send. Dropped while `inAd`.
- Old-client simulation: a channel without an `rx` binding gets no error, and the game proceeds.

### Size
`game-duel.js` about +300 lines, `styles.css` about +90, `staff/*` about +10, `main.js` about +15, `admin.html` about +30, `e2e.js` about +260, one small SQL file, policy pages about 20 text edits, compliance log updates. Roughly 1.5–2 dev days plus review.
