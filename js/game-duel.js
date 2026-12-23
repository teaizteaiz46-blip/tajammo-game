/* ============================ مبارزة (أونلاين، لحد ١٠ لاعبين) ============================
 *
 * كل لاعب بموبايله. صاحب الغرفة يختار نوع الأسئلة وعدد اللاعبين (٢–١٠)،
 * ويطلعله كود من ٤ أرقام يدزه لأصدقائه. اللعبة تبدي لحالها لمن تتعبى
 * الغرفة، أو صاحب الغرفة يبديها بنفسه إذا دخل لاعب واحد على الأقل.
 * الكل ياخذون نفس ٧ أسئلة، كل سؤال بـ٣ خيارات ووقته يختاره صاحب الغرفة
 * (٥ أو ١٠ أو ١٥ أو ٢٠ ثانية). الجواب الصح ياخذ ١٠٠ نقطة + لحد ١٠٠ للسرعة
 * (حسب الوقت اللي بقى من وقت السؤال) — بس إذا كل اللي بالجولة بهاي النسخة أو
 * أحدث؛ ويّا نسخة قديمة (3.3/3.4) لحد ٥٠ مثل قبل (شوف «نقاط السرعة» تحت).
 * وبالكشف يطلع وقت جواب كل لاعب جنب نقاطه («+١٤٢ (١٫٥ ث)»).
 *
 * الاتصال: Supabase Realtime (broadcast + presence) بالمفتاح العام نفسه.
 * اللعب نفسه ما ينحفظ — الرسائل تمر بين الأجهزة بس. بالنهاية، اللي عنده
 * حساب ينحفظ سكوره (إحصائيات بس، بلا كوينز) بدالة tajammo_record_duel،
 * وبعدها يكدر يدز طلب صداقة للاعبين اللي عندهم حسابات (js/friends.js).
 * واللي ما مسجّل نطلعله «سجّل حسابك»، وإذا سجّل خلال ١٥ دقيقة ينحفظ.
 *
 * إثبات المكان: القناة عامة، فأي أحد يعرف الكود يكدر يقرا رقم الجولة
 * (gid). فكل جهاز يسوي رمز سري عشوائي (nonce) لما يدخل الغرفة، ويدز
 * بصمته بس (sha256 = sh) ويّا وجوده. صاحب الغرفة يحط بصمة كل لاعب
 * بقائمة البداية — والبصمة لأول مفتاح أعلنها (duelHostSh): اللي ينسخ بصمة
 * غيره من الوجود ويطلع **بعد** صاحبها ما ياخذ شي. وبالحفظ كل لاعب يدز
 * الخريطة كلها (رقم ← بصمة) ورمزه هو. السيرفر يتأكد إن بصمة الرمز = البصمة
 * اللي بمكانه بالخريطة (وإلا BAD_PROOF)، ويجمع الجولة حسب رقمها + بصمة
 * الخريطة: اللي خرائطهم نفسها مجموعة وحدة، وخريطة مختلفة تصير مجموعة
 * لحالها (مو رفض). والأصدقاء (tajammo_duel_members وطلب الصداقة) بس ضمن
 * مجموعتي. فاللي يتنصت على القناة ما يكدر ياخذ مكان لاعب حقيقي (ما يعرف
 * رمزه)، ولا يخرّب حفظ المجموعة الحقيقية (خريطته المزوّرة مجموعة ثانية).
 * الخطر اللي قبلناه (مكتوب بـdocs/store-compliance.md §7 و§10):
 *  - يكدر يحفظ جولة مزيّفة معزولة بحساباته هو بس (ما يعرف رمز غيره) —
 *    فإحصائياته هو تنتفخ، بحدود السيرفر (مبارزة كل ١٥ ثانية، ٣٠٠ خلال ٢٤ ساعة).
 *    والإحصائيات أصلاً ونسة: السكور يحسبه الجهاز (شوف تحت).
 *  - اللي يدخل القناة ويدز (مو بس يقرا) يكدر يدز رسائل مزيّفة (بداية،
 *    سؤال، كشف، نهاية...) ويخربط اللعبة — البث ما بيه توقيع. ويكدر يشيل
 *    إثبات لاعب حقيقي: ينسخ بصمته ويطلع ويّاه بنفس تحديث الوجود (شوف
 *    duelHostSh)، أو يدز بداية مزيّفة — فذاك سكوره ما ينحفظ لهاي الجولة
 *    (NO_PROOF). بس ما ياخذ مكانه ولا يحفظ بداله (ما يعرف رمزه). هذا نفس
 *    اللي يخمّن الكود (٤ أرقام) ويدخل، ونفس ما جان قبل الإثبات.
 * وأثناء اللعب ماكو أسماء (أي جولة، حتى الثانية بنفس الغرفة): كل لاعب يطلع
 * بشكله من متجر الكوينز، واللي ما لابس شي ياخذ وجه حسب رقمه، ويشوف نفسه
 * «أنت» والباقين «لاعب ٢»، «لاعب ٣»...
 * بشاشة نهاية الجولة بس (قرار صاحب التطبيق 2026-12-18، Apple 1.2): المسجّل اللي
 * انحفظت نتيجته يشوف جنب رقم كل لاعب مسجّل «اسم الأصدقاء» مالته — إذا صديقه،
 * أو إذا المشرف وافق على هالاسم بالضبط — وإلا «لاعب N». الاسم يجي من السيرفر
 * بس (tajammo_duel_members) — أبداً مو من القناة/الوجود (أي أحد عنده الكود يكتب
 * بيها)، وما ينحط بـduel.players ولا ينبعث. وجنب كل لاعب مسجّل «🚩 بلّغ» و«🚫 احظر»
 * (بالرقم — tajammo_duel_report / tajammo_duel_block). شوف «السكور والصداقة بالنهاية».
 *
 * منو يدير اللعبة: صاحب الغرفة (host). هو اللي يقرر منو داخل (أول اللي
 * دخلوا لحد العدد)، ويختار الأسئلة من بنكه ويدز **أرقامها بس** — كل جهاز
 * يقرا النص من بنكه هو، فما أحد يكدر يدز نص من عنده (حتى لو عرف الكود).
 * ويطلق كل سؤال، ويجمع الأجوبة، ويحسب المجموع ويعلنه بالكشف — فكل
 * الأجهزة تشوف نفس الترتيب. كل لاعب يحسب نقاط جوابه بجهازه ويدزها (ممكن
 * يغش، بس هاي لعبة ونسة ويّا أصدقاء، مو مسابقة بجوائز). صاحب الغرفة
 * يحدّها بـ٠ لـ(١٠٠ + زيادة السرعة بالجولة) = ٢٠٠، أو ١٥٠ ويّا نسخة قديمة.
 *
 * الانقطاع: الموبايل يقطع الاتصال لمن يطلع للواتساب أو يتبدّل النت. فاللي
 * يختفي ما نعدّه «طلع» إلا بعد مهلة، واللي يرجع يكمل. واللي يطلع بقصد
 * (رجوع، طلعة) يدز «bye» فالباقين يعرفون فوراً.
 *
 * الوقت: كل جهاز يحسب وقت السؤال (اللي اختاره صاحب الغرفة: ٥/١٠/١٥/٢٠) بساعته (Date.now). التأخير بين
 * الأجهزة أجزاء من الثانية، فما يفرق. ووقت جوابي (ms — من لمن طلعلي السؤال
 * لحد ما ضغطت، بنفس الساعة اللي تنحسب بيها النقاط) يروح ويّا الجواب، وصاحب
 * الغرفة يرجّعه بالكشف حتى الكل يشوف وقت كل لاعب.
 *
 * نقاط السرعة: الجواب الصح = ١٠٠ + زيادة لحد duel.bonus حسب الوقت اللي بقى.
 * النسخ القديمة (3.3/3.4) زيادتها لحد ٥٠ وتحدّ نقاط السؤال بـ١٥٠ والمجموع
 * بـ١٠٥٠ — وهي بنفس طابور العشوائي ويّانا (نفس DUEL_PROTO_VER، ما رفعناه حتى ما
 * ينقسم الطابور). فالجهاز الجديد يعلن بوجوده sb = ١٠٠ («أعرف زيادة ١٠٠»)، وصاحب
 * الغرفة الجديد يقرر زيادة كل جولة لحظة البداية (حتى «جولة ثانية» تنحسب من جديد):
 * ١٠٠ بس إذا كل اللي بالجولة أعلنوها، وإلا ٥٠ — ويدزها برسالة البداية (bonus) وتبقى
 * لآخر الجولة. الضيف ياخذها بس إذا ٥٠ أو ١٠٠ بالضبط؛ ماكو (صاحب غرفة قديم) أو
 * غريبة = ٥٠، يعني الحساب القديم بالضبط. ضد الكمبيوتر: ١٠٠ دايماً.
 *
 * لاعب عشوائي («🎲 العب ويّا لاعب عشوائي» — أي أحد، حتى بلا حساب): يختار
 * وقت كل سؤال تحت الزر (٥/١٠/١٥/٢٠، الافتراضي ٢٠ — duel.randomSeconds، منفصل
 * عن وقت غرفة الكود ويبقى طول الجلسة). الجهاز يسوي تذكرة سرية جديدة (٣٢ hex
 * من crypto) لكل بحث، ويسأل السيرفر بيها (tajammo_duel_match: p_ticket، p_ver،
 * p_secs = الوقت اللي اختاره، p_flex = وسّع البحث لو لا) هسه وبعدها كل ثانيتين
 * — طلب واحد بالمرة — لحد ما يطابقه ويّا واحد ثاني بنفس نسخة البروتوكول
 * (DUEL_PROTO_VER: إذا تغيّر شكل الرسائل بنسخة جاية نرفعه، فالجهاز القديم ما
 * يلتقي ويّا الجديد). البحث على مراحل (s.stage):
 *  - strict: أول ٢٠ ثانية (DUEL_STRICT_MS) بس ويّا اللي اختار نفس الوقت (p_flex=false).
 *  - offer: ما لكينا — نكمل ندوّر بنفس الوقت، وعلى نفس الشاشة نطلعله «ما لكينا
 *    أحد اختار <الوقت> هسه» ويّا «🔍 وسّع البحث لكل الأوقات» و«🤖 العب ضد
 *    الكمبيوتر» و«إلغاء». إذا ما ضغط شي، بعد ١٠ ثواني (DUEL_WIDE_MS — يعني ٣٠
 *    ثانية كلها، مثل قبل) «ما لكينا أحد».
 *  - wide: ضغط «وسّع»: ندوّر بكل الأوقات (p_flex=true) ١٠ ثواني من لحظة الضغط
 *    (DUEL_WIDE_MS)، وبعدها «ما لكينا أحد» ويّا الكمبيوتر.
 * وقت اللعبة يقرره السيرفر ويرجّعه ويّا «انطابقت» (secs): إذا الاثنين اختاروا
 * نفس الوقت فهو؛ واحد بس وسّع = وقت اللي ما وسّع؛ الاثنين وسّعوا = وقت صاحب
 * الغرفة (التذكرة الأقدم). ناخذه إذا من الخيارات، وإلا الوقت اللي اخترته. صاحب
 * الغرفة يدزه برسالة البداية والضيف ياخذه منها (مثل غرف الكود)، فكل شاشة من
 * «لكينالك لاعب!» وطالع تبين وقت اللعبة الحقيقي، مو اللي اختاره. النسخ القديمة
 * (الويب المنشور) تدز p_ticket وp_ver بس — السيرفر يعتبرها ٢٠ ثانية بلا توسيع.
 * السيرفر يرجّع رقم غرفة (٣٢ hex) يسوّيه هو، ودور كل واحد (صاحب غرفة/ضيف)، والقناة
 * 'tajammo-duel-r-' + الرقم. الرقم يوصل للاثنين بس، فاللي برّا ما يكدر
 * يخمّنه ولا يدخل الغرفة (مو مثل كود الـ٤ أرقام). الغرفة ٢ بس، أسئلة عامة،
 * بلا كود، وبلا فحص «الكود محجوز» (الثاني ممكن يكون بالقناة قبل صاحب الغرفة —
 * هذا المتوقع). والباقي مثل غرف الكود بالضبط: بلا أسماء أثناء اللعب (والاسم
 * الموافَق عليه بشاشة النهاية بس)، إثبات المكان، حفظ السكور للي عنده حساب،
 * «سجّل حسابك»، جولة ثانية، و«🚩 بلّغ»/«🚫 احظر» وطلب الصداقة من بطاقة النهاية
 * (بنفس الحمايات: فلتر الاسم، التبليغ، الحظر، و٣٠ طلب باليوم). والمسجّل اللي
 * حظر حساب (أو انحظر منه) السيرفر ما يطابقه وياه بالعشوائي (إذا الثنين مسجّلين).
 * إذا الثاني ما وصل للغرفة خلال ١٢ ثانية نرجع ندوّر بتذكرة جديدة — بس بنفس
 * وقت البحث (نفس المرحلة والوقت اللي بقى، ما تبدي من جديد)،
 * وبعد غرفتين ما زبطن ورا بعض (DUEL_RANDOM_MAX_LOST) نعرض الكمبيوتر على طول.
 * وإذا اتصالي أنا بالغرفة فشل (مو الثاني) = «تعذّر الاتصال»، مو «اللاعب الثاني
 * ما وصل». وإذا خلص وقت البحث بلا ما ننطابق نطلع من الطابور
 * (tajammo_duel_unmatch — إذا كال «انطابقت» بآخر لحظة نروح للغرفة) ونعرض
 * الكمبيوتر. busy (الطابور مليان) مو خطأ: السيرفر رد، فنكمل نسأل بهدوء لحد ما
 * يخلص الوقت وبعدها «ما لكينا أحد».
 * وأي طلعة من البحث (إلغاء، رجوع، شاشة ثانية) = نطلع من الطابور (أفضل
 * محاولة؛ التذكرة اللي سكتت ١٥ ثانية تبطل بالسيرفر، بس تنمسح ويّا أول طلب
 * match/unmatch بعدها من أي أحد — ماكو تنظيف دوري). وإذا طلب «انطابقت؟» بعده
 * بالطريق ننتظره يرجع وبعدين نطلع — السيرفر ما يتذكر التذكرة اللي طلعت،
 * فلو وصله الطلب بعد الطلعة يرجّعها للطابور ويطابقها ويّا واحد ينتظر للا شي.
 *
 * الكمبيوتر (لمن ما لكينا أحد، وبشاشة «وسّع البحث» بعد ٢٠ ثانية، وبشاشة «تعذّر
 * الاتصال» هم — ما يحتاج نت): لعبة
 * بالجهاز بس — بلا قناة، ولا رسالة تطلع (duelSend ما تسوي شي)، ولا وجود ولا
 * انقطاع، فتكمل حتى لو راح النت. وما يبدي إلا إذا اللاعب اختاره. يطلع
 * بكل مكان «كمبيوتر 🤖» بوجه روبوت — ما نخليه يبين إنسان أبداً، والعكس:
 * العلامة محلية (duel.bot)، فلاعب حقيقي مفتاحه 'bot-1' يبقى «لاعب ٢». وقت
 * السؤال نفس اللي اختاره للعشوائي (وجولة ثانية تبقى عليه). يجاوب بعد ١٥٪–٦٠٪
 * من وقت السؤال (بس مو أبكر من ٠٫٨ ثانية، ودايماً قبل ما يخلص الوقت بـ٠٫٣ ثانية
 * على الأقل — حتى بالـ٥ ثواني)، صح باحتمال ينختار لكل جولة (٦٥٪–٨٥٪ — شاطر
 * بس ينغلب)، ونقاطه بنفس الحساب. وما ينحفظ سكور، ولا صداقة، ولا «سجّل
 * حسابك»، ولا إعلان قبله (بس لعباته تنحسب بإعلان «كل ٣ لعبات» — شوف
 * «إعلان بين اللعبات»).
 *
 * الخطر اللي قبلناه ويّا العشوائي (زايد على اللي فوق):
 *  - الغريب اللي ينطابق ويّاك يدز على قناتكم، فيكدر يخربط لعبتكم أنتم
 *    الاثنين بس (رسائل مزيّفة، مثل «اللي يدز على القناة» فوق) — ونتيجته
 *    نفس لو طلع بنص اللعبة. ما يكدر يحفظ بمكانك (ما يعرف رمزك).
 *  - واحد يغرق الطابور بتذاكر (بلا حساب)، أو ينطابق ويّا الناس وما يدخل
 *    الغرفة: أقصى شي الناس ما يلكون بعض ويلعبون ضد الكمبيوتر — busy يكمل
 *    بهدوء لحد ما يخلص وقت البحث وبعدها «ما لكينا أحد»، والغرف اللي ما زبطت
 *    ما تصفّر وقت البحث (وبعد غرفتين ورا بعض الكمبيوتر على طول).
 */

const DUEL_Q_COUNT = 7;
/* نقاط السرعة (شوف فوق): زيادة هاي النسخة، وزيادة النسخ القديمة، وأقصى نقاط
   سؤال نقبلها بالعرض من أي أحد (١٠٠ + ١٠٠) */
const DUEL_BONUS = 100;
const DUEL_BONUS_OLD = 50;
const DUEL_PTS_MAX = 100 + DUEL_BONUS;
/* وقت كل سؤال: صاحب الغرفة يختار واحد من هذني، والضيف ياخذه من رسالة
   البداية (أي رقم غيرهن = الافتراضي) */
const DUEL_TIME_CHOICES = [5, 10, 15, 20];
const DUEL_DEFAULT_SECONDS = 20;
const DUEL_GRACE_MS = 1500;        // نطي أجوبة اللاعبين فرصة توصل بعد ما يخلص وقت صاحب الغرفة
const DUEL_REVEAL_MS = 2600;       // شكد يبقى الكشف قبل السؤال الجاي (لحد ٤ لاعبين)
/* غرفة أكبر = قائمة أوقات أطول بالكشف (لحد ١٠ حبوب): ربع ثانية زيادة لكل لاعب فوق ٤،
   لحد ٤٫١ ثانية. صاحب الغرفة بس يقرر (الضيوف يمشون ويّا رسالة السؤال الجاي)، والنسخ
   القديمة تتحمّلها: الضيف ينتظر السؤال الجاي بعد الكشف لحد وقت السؤال + ٩٫١ ثانية */
const DUEL_REVEAL_PER_PLAYER_MS = 250;
const DUEL_REVEAL_MAX_MS = 4100;
function duelRevealMs(n){
  return Math.min(DUEL_REVEAL_MAX_MS, DUEL_REVEAL_MS + DUEL_REVEAL_PER_PLAYER_MS * Math.max(0, (n | 0) - 4));
}
const DUEL_COUNTDOWN = 3;
const DUEL_JOIN_TIMEOUT_MS = 6000; // إذا ما لكينا صاحب الغرفة خلال هالوقت = الكود غلط
const DUEL_MIN_PLAYERS = 2;
const DUEL_MAX_PLAYERS = 10;
/* لاعب اختفى بنص اللعبة (مكالمة، طلع ثواني من التطبيق، تبدّل النت):
   ننتظره هالكثر قبل ما ينعلّم «طلع» */
const DUEL_DROP_GRACE_MS = 5000;
/* صاحب الغرفة اختفى: بنص اللعبة ننتظره شوية، وبالانتظار قبل البداية
   ننتظر هواية — هو اللي يطلع للواتساب يدز الكود لأصدقائه */
const DUEL_HOST_GRACE_MS = 8000;
const DUEL_HOST_AWAY_LOBBY_MS = 3 * 60 * 1000;
/* الضيف: إذا صاحب الغرفة سكت أكثر من سؤال كامل + كشف (فاتتنا رسالة
   النهاية مثلاً) ننهيها له بدل ما يبقى ينتظر للأبد */
function duelSilenceMs(){ return duelQMs() + DUEL_GRACE_MS + DUEL_REVEAL_MAX_MS + 5000; }
/* مفتاح اللاعب بالـpresence: «guest-xxxx». أي شي غيره ينهمل — حتى
   ما يصير مفتاح مثل __proto__ بقوائمنا */
const DUEL_KEY_RE = /^[a-z]{1,8}-[a-z0-9]{1,24}$/;
/* مستويات الأسئلة السبعة بالترتيب — تصعد شوية شوية */
const DUEL_TIERS = [100, 100, 200, 200, 200, 400, 400];
/* «عام» = خليط من هذني الأقسام. الرياضة والمسلسلات والأنمي والألعاب برّا
   الخليط لأن أسئلتها تحتاج متابع (مثلاً مدربين الكلاسيكو)، فتصير المبارزة
   ظلم لبعض اللاعبين. تبقى كل وحدة منها خيار بروحها. */
const DUEL_GENERAL_SECTIONS = ['ألغاز وتحديات', 'علوم', 'طبيعة وجغرافيا', 'تاريخ وثقافة', 'منوعات', 'عراقي'];
/* أقسام ما تطلع كخيار: أسئلتها أغلبها صوت أو تمثيل */
const DUEL_SKIP_SECTIONS = ['أغاني وموسيقى'];
/* وجه كل رقم للي ما لابس صورة من المتجر — حتى ما يصيرون كلهم 👤 */
const DUEL_SLOT_FACES = ['🙂', '😎', '🤓', '🤠', '😺', '🐼', '🦊', '🐸', '🐵', '🐧'];
/* رقم الجولة (gid): صاحب الغرفة يسوي واحد جديد بكل بداية (حتى الجولة
   الثانية)، وبيه ينحفظ سكور كل لاعب مرة وحدة بس. الضيف يقبل هذا الشكل بس */
const DUEL_GID_RE = /^[a-z0-9]{16,32}$/;
const DUEL_GID_LEN = 20;
/* اللي ما مسجّل: سكوره ينتظر بالذاكرة هالكثر — إذا سجّل خلالها ينحفظ */
const DUEL_PENDING_MS = 15 * 60 * 1000;
/* بعد ما ينحفظ سكوري: اللاعبين اللي عندهم حساب (حسب الـpresence) ويمكن
   بعدهم ما حفظوا — نعيد نسأل السيرفر كم مرة خلال ~١٠ ثواني */
const DUEL_FR_RETRY_MS = 2000;
const DUEL_FR_RETRIES = 5;
const DUEL_FR_MAX_POKES = 30;      // سقف «fr» اللي نسأل بعدها السيرفر بالجولة — ضد الإزعاج
const DUEL_FR_STATUSES = ['none', 'outgoing', 'incoming', 'friends', 'unavailable'];
const DUEL_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/* «اسم الأصدقاء» من السيرفر (شاشة النهاية): نشيل رموز التحكم واتجاه النص (حتى
   ما يقلب السطر أو يخفي شي)، وأطول من ٢٠ حرف = ما نعرضه (السيرفر ما يرجّع أطول) */
const DUEL_NAME_MAX = 20;
const DUEL_NAME_STRIP_RE = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;
/* إعلان الدخول: إذا ما جان محمّل ننتظره هالكثر، وأقصى وقت للإعلان كله */
const DUEL_AD_LOAD_WAIT_MS = 3000;
const DUEL_AD_CAP_MS = 45000;
/* بعد إعلان دخول (طلع أو حاولنا نطلّعه) ما نطلّع غيره هالكثر — حتى الكود
   الغلط، الغرفة المليانة، أو «حاول مرة ثانية» ما يصير كل ضغطة إعلان */
const DUEL_AD_COOLDOWN_MS = 3 * 60 * 1000;
/* إعلان بين اللعبات: بعد كل هالكثر لعبات مبارزة خلصت (شوف «إعلان بين اللعبات») */
const DUEL_AD_EVERY_GAMES = 3;
/* صاحب الغرفة: «جولة ثانية» تنتظر كل ضيف يعرف الإعلانات (adw) يخبّر بقراره
   لهاي الجولة (endr، ويّا ad إذا عنده إعلان) — بس لحد هالكثر من النهاية
   (ضيف نته ضعيف أو ما وصلته النهاية ما يعلّك الغرفة) */
const DUEL_AD_DECIDE_MS = 4000;
const DUEL_AD_POLL_MS = 250;
/* الضيف ينتظر السيرفر يأكد علامة «عندي إعلان» هالكثر — ما أكد = بلا إعلان */
const DUEL_AD_TRACK_MS = 1500;
/* بصمة رمز اللاعب (sha256 بالـhex) — أي شكل غيره ينهمل */
const DUEL_SH_RE = /^[0-9a-f]{64}$/;
const DUEL_NONCE_BYTES = 16;       // ٣٢ حرف hex
/* السيرفر يرفض حفظ مبارزتين خلال ١٥ ثانية (TOO_SOON) — نعيد مرة وحدة بعد هالكثر */
const DUEL_TOO_SOON_RETRY_MS = 16000;
/* آخر مرة حاولنا نطلّع إعلان بالمبارزة — دخول أو بين اللعبات (على مستوى
   التطبيق، مو الغرفة). المهلة وحدة للاثنين: ما يطلع إعلانين خلال ٣ دقايق */
let duelEntryAdAt = 0;
/* كم لعبة خلصت من آخر محاولة إعلان، وآخر لعبة انحسبت (حتى نفس النهاية ما
   تنحسب مرتين) */
let duelGamesSinceAd = 0;
let duelCountedGame = '';
/* ---- لاعب عشوائي (شوف فوق) ---- */
const DUEL_PROTO_VER = 1;                // السيرفر يطابق بس النسخ المتساوية
const DUEL_STRICT_MS = 20 * 1000;        // أول هالكثر ندوّر بس على اللي اختار نفس الوقت، وبعدها نعرض «وسّع البحث»
const DUEL_WIDE_MS = 10 * 1000;          // بعدها: وسّع = ندوّر بكل الأوقات هالكثر (من الضغطة)؛ ما وسّع = بعد هالكثر «ما لكينا أحد» (٣٠ كلها)
const DUEL_SEARCH_POLL_MS = 2000;        // كل شكد نسأل السيرفر (وطلب واحد بالمرة)
const DUEL_SEARCH_ERR_MS = 10 * 1000;    // بس أخطاء نت هالكثر = «تعذّر الاتصال» (busy مو خطأ — السيرفر رد)
const DUEL_RANDOM_WAIT_MS = 12 * 1000;   // انطابقنا بس الثاني ما وصل للغرفة = نرجع ندوّر
const DUEL_RANDOM_MAX_LOST = 2;          // غرف ما زبطت ورا بعض بنفس البحث — بعدها «ما لكينا أحد» بدل ما ندوّر للأبد
const DUEL_RANDOM_CAPACITY = 2;
const DUEL_ROOM_RE = /^[0-9a-f]{32}$/;   // رقم الغرفة من السيرفر — أي شكل ثاني ينهمل
const DUEL_TICKET_BYTES = 16;            // التذكرة ٣٢ hex
/* ---- الكمبيوتر ---- */
const DUEL_BOT_KEY = 'bot-1';
const DUEL_BOT_P = [0.65, 0.85];         // احتمال يجاوب صح — ينختار لكل جولة (شاطر بس ينغلب)
const DUEL_BOT_DELAY = [0.15, 0.60];     // يجاوب بعد هالنسبة من وقت السؤال...
const DUEL_BOT_MIN_MS = 800;             // ...بس مو أبكر من هذا (يلحك اللاعب يقرا السؤال)
const DUEL_BOT_EDGE_MS = 300;            // ...ودايماً قبل ما يخلص الوقت بهالكثر على الأقل
/* ---- ردود الفعل (شوف قسم «ردود الفعل» تحت) ---- */
/* الرقم هو الشي الوحيد اللي يمشي بالشبكة، وكل جهاز يطلّع النص من هنا.
   الأرقام ما تتغير أبداً: لا نرتّب ولا نعيد استعمال رقم — اللي ينشال يصير null،
   والجديد ياخذ رقم جديد بالآخر (٩، ١٠...). أي تغيير = تحديث ومراجعة وسطر بالسجل */
const DUEL_RX = Object.freeze(['😂', '🔥', '👏', '😮', '😅', '😎',
                 'ما اخليك تفوز 😏', 'عاشت ايدك 👏', 'هاي جانت صعبة 😅']);
/* رقم صالح = نص بقائمتنا (مو null، ولا فراغ، ولا undefined) */
function duelRxValid(r){ return Number.isInteger(r) && r >= 0 && r < DUEL_RX.length && typeof DUEL_RX[r] === 'string'; }
const DUEL_RX_EMOJIS = [0, 1, 2, 3, 4, 5];  // سطر الإيموجي بالقائمة
const DUEL_RX_PHRASES = [6, 7, 8];          // والجمل تحته
const DUEL_RX_GAP_MS = 3000;             // المرسل: وحدة كل ٣ ثواني...
const DUEL_RX_PER_Q = 2;                 // ...و٢ بالسؤال (ويّا كشفه)...
const DUEL_RX_PER_ROUND = 15;            // ...و١٥ بالجولة (من العد لآخر كشف)...
const DUEL_RX_LOBBY = 10;                // ...و١٠ بالانتظار لكل دخلة للغرفة...
const DUEL_RX_END = 5;                   // ...و٥ بشاشة النتيجة
const DUEL_RX_SHOW_MS = 2500;            // الفقاعة تبقى هالكثر (والتوهج وياها)
const DUEL_RX_MAX_ON_SCREEN = 3;         // بالأكثر ٣ فقاعات سوا
const DUEL_RX_RECV_GAP_MS = 2000;        // المستلم (الحد الحقيقي): من نفس اللاعب وحدة كل ثانيتين...
const DUEL_RX_RECV_PER_ROUND = 20;       // ...و٢٠ بالجولة، والزايد ينرمى (ما نسكّته لحاله: from ممكن ينزوّر)
const DUEL_RX_ROOM_WIN_MS = 10000;       // الغرفة كلها: أكثر من max(٦، ٢ × الباقين) خلال ١٠ ثواني...
const DUEL_RX_ROOM_PAUSE_MS = 30000;     // ...= ردود الفعل توقف ٣٠ ثانية بهذا الجهاز
const DUEL_RX_OFF_KEY = 'tajammo.duelRxOff.v1';   // مفتاح «ردود الفعل» — بالجهاز بس
const DUEL_RX_REMOTE_MS = 10 * 60 * 1000;         // زر الإطفاء من الإدارة: نعيد نسأل بعد هالكثر
const DUEL_RX_REMOTE_WAIT_MS = 8000;              // ...وما ننتظر جوابه أكثر من هذا
const DUEL_RX_AD_PX = 90;                // شريط الإعلان تحت (لحد ٩٠ بالتابلت) — القائمة تبقى فوكه...
const DUEL_RX_AD_GAP_PX = 16;            // ...بهالكثر على الأقل
/* الاختبارات تقصّر المهل (window.__duelSearchMs مثلاً)؛ بالتطبيق ما تنحط
   أبداً فتبقى الافتراضية */
function duelMsOf(key, def){
  const v = window[key];
  return (typeof v === 'number' && isFinite(v) && v > 0) ? v : def;
}
function duelStrictMs(){ return duelMsOf('__duelStrictMs', DUEL_STRICT_MS); }
function duelWideMs(){ return duelMsOf('__duelWideMs', DUEL_WIDE_MS); }
/* البحث كله إذا ما وسّع: نفس الوقت + مهلة الخيار (٢٠ + ١٠ = ٣٠ ثانية، مثل قبل).
   __duelSearchMs (الاختبارات القديمة) يحدده مباشرة */
function duelSearchTotalMs(){ return duelMsOf('__duelSearchMs', duelStrictMs() + duelWideMs()); }

const duel = {
  role: null,          // 'host' | 'guest'
  code: '',
  channel: null,
  myKey: '',           // مفتاح الـpresence مال هذا الجهاز
  phase: 'idle',       // idle | connecting | waiting | countdown | question | reveal | end | left
  section: 'general',
  capacity: 4,         // عدد اللاعبين اللي يختاره صاحب الغرفة (معاه)
  seconds: DUEL_DEFAULT_SECONDS,  // وقت السؤال المختار بشاشة البداية (لما أفتح غرفة)
  randomSeconds: DUEL_DEFAULT_SECONDS, // وقت السؤال للاعب العشوائي والكمبيوتر — منفصل عن غرفة الكود، ويبقى طول الجلسة
  qSeconds: DUEL_DEFAULT_SECONDS, // وقت السؤال بالغرفة الحالية (من صاحب الغرفة)
  round: 0,            // كل جولة إلها رقم — الرسائل القديمة من جولة سابقة تنهمل
  players: [],         // اللاعبين بالغرفة (صاحب الغرفة يقررهم): [{key, slot, look}]
  gone: {},            // key ← true: طلع بنص اللعبة
  endGone: {},         // نسخة من gone لحظة ما خلصت الجولة — الترتيب النهائي ما يتخربط بعدها
  missingSince: {},    // صاحب الغرفة: key ← وكت ما اختفى (قبل ما ينعلّم «طلع»)
  accepted: false,     // الضيف: صاحب الغرفة قبله؟
  hostSeen: false,     // الضيف: شفنا صاحب الغرفة بالـpresence ولو مرة؟
  hostMissingSince: 0, // الضيف: من وكت شكد صاحب الغرفة مختفي
  qs: [],              // [{id, order, t, o:[3], c, topic}] — أو {id, order, missing} إذا ما بالبنك بعد
  i: 0,
  qStartedAt: 0,
  countdownLeft: 0,
  myPick: null,        // رقم الخيار، أو -1 إذا خلص الوقت
  myPts: 0,
  bonus: DUEL_BONUS_OLD, // زيادة السرعة بالجولة الحالية: ١٠٠ أو ٥٠ (شوف «نقاط السرعة» فوق)
  answers: {},         // عند صاحب الغرفة: {i: {key: {pick, pts, ms?}}}
  last: null,          // آخر كشف: {i, picks: {key: {pick, pts, ms?}}} — ms بس إذا وصل (نسخة جديدة)
  rvScrolled: false,   // نزّلنا الصفحة بالكشف حتى تبين الأوقات (نرجع لفوق بالسؤال الجاي)
  scores: {},          // key ← المجموع (من صاحب الغرفة)
  busy: false,
  error: '',
  endReason: '',
  joinInput: '',
  used: new Set(),     // أسئلة طلعت بمبارزات هاي الجلسة — حتى ما تتكرر بالجولة الثانية
  ticker: null,
  timers: [],
  trackAt: 0,
  busyAd: false,       // ننتظر إعلان الدخول (الزر يكول «لحظة»)
  inAd: false,         // إعلان بين اللعبات قرّرناه أو طالع هسه — يطلع بوجودي (ad) حتى صاحب الغرفة ينتظرني، وبطاقة النتيجة مقفولة
  adRound: 0,          // آخر جولة خلصت عندي وقرّرت بيها الإعلان — تطلع بوجودي (endr)
  trackSeq: 0,         // تسلسل كل track — إذا عند لاعب أكثر من نسخة وجود، الأحدث أكبر n
  againWait: false,    // صاحب الغرفة ضغط «جولة ثانية» وينتظر اللي بإعلان يخلص
  rdyRound: 0,         // ضغطت «🔁 جولة ثانية» بنهاية هاي الجولة (رقمها) — يطلع بوجودي (rdy)؛ ٠ = بعد ما ضغطت
  voteSig: '',         // آخر عدّ أصوات «جولة ثانية» انرسم بالبطاقة — نعيد الرسم بس إذا تغيّر
  noVote: new Set(),   // مفاتيح شفناها بهاي الغرفة بلا rdy (نسخ 3.3–3.5) — تبقى «قديمة» حتى لو غابت لحظة
  hostOld: false,      // الضيف: صاحب الغرفة شفناه بلا rdy (نسخة قديمة) — يبقى حتى لو غاب لحظة
  rematchHeld: false,  // صاحب الغرفة: الكل صوّتوا بس البداية وكفت على نافذة فاتحها — تبدي لمن تنسد
  fxDue: false,        // احتفال الفوز (اللي لابسه) ينتظر يطلع بهاي النهاية — بعد الإعلان إذا أكو
  seenNoted: new Set(),// أسئلة هاي الجولة اللي انحسبت «طلعت» بدورة الجهاز — حتى ما تنحسب مرتين
  endAt: 0,            // وكت ما خلصت الجولة الحالية
  endSentAt: {},       // صاحب الغرفة: key ← وكت ما رجعنا دزّينا النهاية للي رجع (مهلة قراره تبدي من هناك)
  // ---- إثبات المكان (شوف فوق) — جديد بكل دخلة غرفة ----
  nonce: '',           // رمزي السري (٣٢ hex) — ما يطلع من الجهاز إلا لدالة الحفظ
  sh: '',              // بصمته (sha256) — هاي اللي تنبعث ويّا وجودي
  roundMap: {},        // خريطة الجولة الحالية من قائمة البداية: '١'..'١٠' ← بصمة
  shOfKey: new Map(),  // صاحب الغرفة: مفتاح ← أول بصمة أعلنها (وأخذها)
  keyOfSh: new Map(),  // صاحب الغرفة: بصمة ← أول مفتاح أعلنها
  // ---- السكور والصداقة بنهاية الجولة ----
  gid: '',             // رقم الجولة الحالية (من صاحب الغرفة)
  playersAtStart: 0,   // كم لاعب بدوا الجولة
  rec: null,           // حفظ سكوري: {gid, status: 'signin'|'saving'|'saved'|'error', msg, retry}
  recTimer: null,      // إعادة الحفظ بعد TOO_SOON
  pending: null,       // سكور ينتظر تسجيل الدخول: {gid, slot, score, place, players, nonce, map, at} — يبقى حتى لو طلع من المبارزة
  members: {},         // slot ← {status, req, name, canReport, blockedByMe}: علاقتي بكل لاعب (من tajammo_duel_members)
  /* «اسم الأصدقاء» للاعبين — مفتاح اللاعب ← الاسم، من tajammo_duel_members بس (كل جواب
     يستبدلها). تبقى بين جولات نفس الغرفة (الأرقام والمفاتيح ثابتة) وتنمسح بـleaveDuel،
     بس تنرسم بشاشة النهاية بس، وبس للصف اللي جواب هاي الجولة غطّاه (duelShownName).
     ممنوع تنحط بـduel.players أو تنبعث */
  names: {},
  namesUid: '',        // الحساب اللي انجابت إله الأسماء — حساب ثاني ما يشوفها
  frBusy: {},          // slot ← true: طلب صداقة شغّال
  modBusy: {},         // slot ← true: «🚫 احظر» شغّال
  blockAsk: 0,         // رقم اللاعب اللي ضغطنا «🚫 احظر» جنبه وننتظر التأكيد (٠ = ماكو)
  frMsg: '',
  frTries: 0,          // كم مرة عدنا نسأل عن اللاعبين اللي بعدهم ما حفظوا
  frPokes: 0,          // كم «fr» سألنا بعدها السيرفر بهاي الجولة
  frPoke: null,
  frFetching: '',      // gid اللي دا نسأل عنه هسه
  frAgain: false,      // وصل تنبيه وإحنا نسأل — نعيد بعد ما يرجع الجواب
  memberSeq: 0,        // يزيد ويّا كل تغيير محلي لـmembers (حظر، طلب...) — جواب انطلب قبله قديم وينهمل
  frTimers: [],        // مؤقتات الإعادة — منفصلة عن timers (تلك تنمسح ويّا كل حدث باللعب)
  // ---- لاعب عشوائي والكمبيوتر ----
  random: false,       // غرفة لاعب عشوائي (بلا كود — رقمها من السيرفر)
  room: '',            // رقم الغرفة العشوائية (٣٢ hex)
  bot: false,          // نلعب ضد الكمبيوتر — بالجهاز بس
  botP: 0,             // احتمال الكمبيوتر يجاوب صح بهاي الجولة
  search: null,        // البحث: {ticket, secs, startedAt, lost, phase: ad|searching|ending|none|error, stage: strict|offer|wide, wideAt, ...}
  searchNote: '',      // سطر صغير فوق البحث (مثلاً «اللاعب الثاني ما وصل»)
  randomBudget: null,  // الغرفة العشوائية قبل ما تبدي: {since, lost, wideAt} من البحث — إذا ما زبطت نكمل بنفس الوقت والمرحلة
  busyRandom: false,   // «العب ويّا لاعب عشوائي» دا يحمّل الأسئلة أو ينتظر الإعلان
  homePick: null,      // اختيارات شاشة البداية (القسم والعدد) — ترجع بعد العشوائي أو الكمبيوتر
  /* ---- ردود الفعل (شوف قسمها) — كلها بالذاكرة بس، ما ينحفظ منها شي ----
     muted: مفتاح ← true (🔇 لحد ما أطلع من الغرفة — مو بـmembers، تلك تنمسح بكل نهاية).
     العدّادات (perQ، perRound، lobby، end) مال اللي دزّيته؛ recv: مفتاح ← {at, n} مال
     اللي وصلني؛ room: أوقات اللي وصل خلال آخر ١٠ ثواني؛ glow: مفتاح ← لوكت شكد يلمع
     مربعه؛ shown: الفقاعات اللي طالعة. مؤقتاتها بـtimers مالتها (مو duel.timers —
     تلك تنمسح بكل سؤال) */
  rx: { muted: {}, sentAt: 0, perQ: 0, perRound: 0, lobby: 0, end: 0, recv: {}, room: [], pausedTill: 0,
        glow: {}, shown: [], timers: [], open: false }
};

/* اللاعب يطلع للواتساب يدز الكود ويرجع: الموبايل ممكن وقّف الاتصال
   بالخلفية، فلمن يرجع للتطبيق نعلن وجودنا من جديد. وإذا جان على شاشة
   النهاية، نسأل السيرفر من جديد عن طلبات الصداقة (يمكن وصلت وهو برّا). */
document.addEventListener('visibilitychange', ()=>{
  if(document.visibilityState !== 'visible') return;
  if(duel.channel && duel.role) duelTrack();
  if(state.screen === 'duel-end' && duel.phase === 'end' && state.user) duelPokeMembers();
});

function duelTrack(){
  if(!duel.channel || !duel.role) return;
  try{ Promise.resolve(duel.channel.track(duelPresenceMeta(duel.role))).catch(()=>{}); }catch(e){}
}

/* ---------------- شكل اللاعب (صورة + إطار + لقب) ----------------
   اللي ينبعث للباقين أرقام الأشكال بس (من متجر الكوينز: نفس اللي يطلع
   جنب الفريق بترتيب الفرق) — مو الاسم، ولا صورة الحساب الحقيقية.
   وكل جهاز يرسم الشكل من قائمته هو: رقم ما يعرفه = شكل افتراضي، فما أحد
   يكدر يدز نص أو صورة من عنده. */
function duelSafeLook(look){
  const l = (look && typeof look === 'object') ? look : {};
  return {
    a: (typeof l.a === 'string' && avatarById(l.a)) ? l.a : null,
    f: l.f === FRAME_GOLD.id ? FRAME_GOLD.id : null,
    t: (typeof l.t === 'string' && titleName(l.t)) ? l.t : null
  };
}

function duelMyLook(){
  const u = state.user;
  return u ? duelSafeLook({ a: u.avatar, f: u.frame, t: u.title }) : duelSafeLook(null);
}

/* acct: «عندي حساب» — تلميح للواجهة بس (منو ممكن يصير صديق)، ما نثق بيه
   بشي: السيرفر هو اللي يعرف منو حفظ سكوره.
   sh: بصمة رمزي السري (مو الرمز نفسه) — صاحب الغرفة يحطها بقائمة البداية.
   at: وقت دخولي حسب ساعتي — معلومة بس، ما نرتب بيها شي (أي جهاز يكتب اللي يريده) */
function duelPresenceMeta(role){
  /* look.rx = 1: هذا الجهاز يعرف ردود الفعل (شوف قسمها). داخل look مو مفتاح جديد —
     النسخ القديمة (3.3–3.6) تشيله بـduelSafeLook مالتها فما يوصل لأي مكان */
  const meta = { role, at: duel.trackAt, look: Object.assign(duelMyLook(), { rx: 1 }) };
  if(state.user) meta.acct = 1;
  if(duel.sh) meta.sh = duel.sh;
  /* إعلان بين اللعبات (شوف هناك): adw = هذا الجهاز يعرف هاي العلامات — صاحب
     الغرفة ينتظر، والضيف يطلّع الإعلان بس إذا صاحب غرفته بيه هاي. endr = آخر
     جولة خلصت عندي وقرّرت بيها، ad = عندي إعلان هسه. n = تسلسل (الأحدث أكبر) */
  meta.n = ++duel.trackSeq;
  meta.adw = 1;
  /* sb: أعرف زيادة سرعة لحد ١٠٠ — صاحب الغرفة يعطي ١٠٠ بس إذا الكل يعلنوها
     (شوف «نقاط السرعة» فوق). النسخ القديمة تهمل الحقل */
  meta.sb = DUEL_BONUS;
  if(duel.adRound) meta.endr = duel.adRound;
  if(duel.inAd) meta.ad = 1;
  /* rdy: رقم الجولة اللي ضغطت بنهايتها «🔁 جولة ثانية» (٠ = بعد ما ضغطت). وجوده
     نفسه يكول «هذا الجهاز يصوّت» — النسخ القديمة (3.3–3.5) بلاه، فصاحب الغرفة يقرر
     عنها مثل قبل، والضيف ويّا صاحب غرفة قديم يرجع لـ«صاحب الغرفة يكدر يبدي».
     رقم بس، ما ينحفظ بمكان — شوف «جولة ثانية: الكل يصوّت» */
  meta.rdy = duel.rdyRound || 0;
  return meta;
}

/* مثل duelTrack بس ننتظر جواب السيرفر (أقصى شي DUEL_AD_TRACK_MS) — علامة
   «عندي إعلان» لازم توصل قبل ما يغطي الإعلان الشاشة. ترجع 'ok' بس إذا السيرفر
   أكدها؛ بلا قناة (ضد الكمبيوتر) ماكو أحد نخبّره = 'ok' */
function duelTrackNow(){
  if(!duel.channel || !duel.role) return Promise.resolve('ok');
  let p;
  try{ p = Promise.resolve(duel.channel.track(duelPresenceMeta(duel.role))).catch(()=> 'error'); }
  catch(e){ return Promise.resolve('error'); }
  return Promise.race([p, new Promise(r => setTimeout(()=> r('timed out'), DUEL_AD_TRACK_MS))]);
}

/* ---------------- إثبات المكان ---------------- */

function duelSafeSh(v){ return (typeof v === 'string' && DUEL_SH_RE.test(v)) ? v : ''; }

function duelHex(bytes){ return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join(''); }

/* رمز جديد وبصمته — مرة وحدة لكل دخلة غرفة، وقبل ما نعلن وجودنا.
   إذا الجهاز ما بيه crypto.subtle: بلا رمز، والسكور ما ينحفظ (بهدوء) */
async function duelMakeProof(){
  duel.nonce = '';
  duel.sh = '';
  try{
    const c = window.crypto;
    if(!c || typeof c.getRandomValues !== 'function' || !c.subtle || typeof c.subtle.digest !== 'function') return;
    const bytes = new Uint8Array(DUEL_NONCE_BYTES);
    c.getRandomValues(bytes);
    const nonce = duelHex(bytes);
    const buf = await c.subtle.digest('SHA-256', new TextEncoder().encode(nonce));
    const sh = duelHex(new Uint8Array(buf));
    if(!DUEL_SH_RE.test(sh)) return;
    duel.nonce = nonce;
    duel.sh = sh;
  }catch(e){ duel.nonce = ''; duel.sh = ''; }
}

/* سطر لاعب بالشكل الموحّد — sh بس إذا صحيحة (وإلا ما تنكتب أصلاً) */
function duelEntry(key, slot, look, acct, sh){
  const p = { key, slot, look: duelSafeLook(look), acct: !!acct };
  const s = duelSafeSh(sh);
  if(s) p.sh = s;
  return p;
}

/* خريطة الجولة من قائمة البداية: رقم اللاعب ← بصمته. صاحب الغرفة ما يدز
   بصمة مكررة أصلاً (duelHostSh)؛ وإذا وصلت وحدة (رسالة مزيّفة) تنشال من كل
   الأماكن — نفس القاعدة بكل الأجهزة، فالخريطة تطلع نفسها عند الكل والسيرفر
   يحطنا بنفس المجموعة (يجمع حسب بصمة الخريطة) */
function duelMapFrom(list){
  const count = {};
  (list || []).forEach(p => { if(p && p.sh) count[p.sh] = (count[p.sh] || 0) + 1; });
  const map = {};
  (list || []).forEach(p => { if(p && p.sh && count[p.sh] === 1) map[String(p.slot)] = p.sh; });
  return map;
}

/* الوجه: الشكل المختار، وإلا وجه رقم اللاعب (أو 👤 إذا ماكو رقم) */
function duelFace(look, size, slot){
  const l = duelSafeLook(look);
  if(l.a) return avatarHtml(l.a, l.f, size);
  const emoji = slot ? DUEL_SLOT_FACES[(slot - 1) % DUEL_SLOT_FACES.length] : '👤';
  const gold = l.f ? ' frame-gold' : '';
  return `<span class="avatar${gold}" style="--s:${size}px" aria-hidden="true">${emoji}</span>`;
}

/* الكمبيوتر: بس إذا هاي لعبة كمبيوتر (علامة محلية) — مفتاح 'bot-1' من
   قناة حقيقية يبقى لاعب عادي */
function duelIsBot(p){ return !!(duel.bot && p && p.key === DUEL_BOT_KEY); }

/* وجه اللاعب بالقوائم: الكمبيوتر دايماً روبوت، والباقين مثل duelFace */
function duelPFace(p, size){
  if(duelIsBot(p)) return `<span class="avatar duel-bot-face" style="--s:${size}px" aria-hidden="true">🤖</span>`;
  return duelFace(p.look, size, p.slot);
}

function duelTitleHtml(look){
  const name = titleName(duelSafeLook(look).t);
  return name ? `<small class="user-title">${escapeAttr(name)}</small>` : '';
}

/* أرقام عربية للعرض */
function duelNum(n){
  return String(n).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
}

/* وقت من الخيارات (٥/١٠/١٥/٢٠) أو ٠ إذا مو منهن */
function duelValidSeconds(n){
  n = parseInt(n, 10);
  return DUEL_TIME_CHOICES.indexOf(n) !== -1 ? n : 0;
}
function duelClampSeconds(n){ return duelValidSeconds(n) || DUEL_DEFAULT_SECONDS; }
/* وقت السؤال بالملي ثانية بالغرفة الحالية */
function duelQMs(){ return duelClampSeconds(duel.qSeconds) * 1000; }

/* ---- نقاط السرعة ووقت الجواب (شوف فوق) ---- */
/* شكد مضى من لمن طلعلي السؤال (بساعة جهازي)، مقصوص ٠..وقت السؤال */
function duelElapsedMs(){ return Math.max(0, Math.min(duelQMs(), Date.now() - duel.qStartedAt)); }
/* نقاط جواب أخذ ms: الصح ١٠٠ + زيادة الجولة حسب الوقت اللي بقى، والغلط ٠ */
function duelPtsFor(right, ms){
  if(!right) return 0;
  const q = duelQMs(), t = Math.max(0, Math.min(q, ms));
  return 100 + Math.round(duel.bonus * (q - t) / q);
}
/* أقصى مجموع بهاي الجولة: ٧ × (١٠٠ + الزيادة) = ١٤٠٠، أو ١٠٥٠ ويّا نسخة قديمة */
function duelRoundMax(){ return DUEL_Q_COUNT * (100 + duel.bonus); }
/* الزيادة من رسالة البداية: ٥٠ أو ١٠٠ بالضبط، وغيرها (أو ماكو — صاحب غرفة قديم) = ٥٠ */
function duelSafeBonus(v){ return (v === DUEL_BONUS || v === DUEL_BONUS_OLD) ? v : DUEL_BONUS_OLD; }
/* وقت جواب جاي من برّا: رقم بس، مقصوص ٠..وقت السؤال — وإلا null (ما نعرضه) */
function duelSafeMs(v){
  return (typeof v === 'number' && isFinite(v)) ? Math.round(Math.max(0, Math.min(duelQMs(), v))) : null;
}
/* صاحب الغرفة، لحظة البداية: ١٠٠ بس إذا كل لاعب بهاي الجولة (غيري) يعلن sb بوجوده
   هسه. واحد بنسخة قديمة، أو غايب لحظة عن الوجود = ٥٠ (الحساب القديم — ما يخرّب
   شي). ضد الكمبيوتر ١٠٠ */
function duelHostBonus(){
  if(duel.bot) return DUEL_BONUS;
  const present = new Map(duelOthers().map(o => [o.key, o]));
  const all = duel.players.every(p => p.key === duel.myKey || (present.has(p.key) && present.get(p.key).sb));
  return all ? DUEL_BONUS : DUEL_BONUS_OLD;
}
/* «١٫٥ ث» — ثواني بمرتبة عشرية وحدة، أرقام عربية وفاصلة «٫» */
function duelSecsTenths(ms){
  return duelNum((Math.round(ms / 100) / 10).toFixed(1)).replace('.', '٫') + ' ث';
}
/* «٥ ثواني»، «٢٠ ثانية» */
function duelSecsText(n){ return duelNum(n) + (n <= 10 ? ' ثواني' : ' ثانية'); }

function duelClampCapacity(n){
  n = parseInt(n, 10);
  if(!isFinite(n)) n = 4;
  return Math.max(DUEL_MIN_PLAYERS, Math.min(DUEL_MAX_PLAYERS, n));
}

/* ---------------- اللاعبين ---------------- */

function duelPlayer(key){ return duel.players.find(p => p.key === key) || null; }
function duelActivePlayers(){ return duel.players.filter(p => !duel.gone[p.key]); }
/* اسم اللاعب كنص سادة — أبداً بلا «اسم الأصدقاء» («أنت» / «كمبيوتر 🤖» / «لاعب N»):
   للـtitle (بعد escapeAttr)، وتأكيد الحظر، ونافذة البلاغ */
function duelLabelText(p){ return p.key === duel.myKey ? 'أنت' : duelIsBot(p) ? 'كمبيوتر 🤖' : 'لاعب ' + duelNum(p.slot); }
/* الاسم القديم — نفس duelLabelText (صفحة الفريق والاختبارات تناديه) */
function duelLabel(p){ return duelLabelText(p); }

/* اسم اللاعب كـHTML بكل مكان بالمبارزة (المقاعد، الشريط، الكشف، الترتيب): «اسم الأصدقاء»
   مالته بس بشاشة النهاية وإذا السيرفر رجّعه — وجنبه رقمه دايماً، حتى ما أحد يسمّي نفسه
   «كمبيوتر» أو «لاعب ٢» ويضيّع الناس. الشرط هنا بالدالة نفسها (مو بكل مكان)، حتى أي
   مكان جديد يستعملها ما يطلّع اسم أثناء اللعب. الاسم من السيرفر — يتهرّب */
function duelLabelHtml(p){
  if(p.key === duel.myKey) return 'أنت';
  if(duelIsBot(p)) return 'كمبيوتر 🤖';
  const name = duelShownName(p);
  if(name) return `<bdi class="duel-name">${escapeHtml(name)}</bdi> <span class="duel-slot-chip">${duelNum(p.slot)}</span>`;
  return 'لاعب ' + duelNum(p.slot);
}

/* «اسم الأصدقاء» اللي يبين للاعب p هسه — '' أثناء اللعب (أي جولة) وبأي شاشة غير
   النهاية، وللحساب اللي ما انجابت إله الأسماء. وبس للصف اللي غطّاه جواب السيرفر مال
   هاي الجولة وبيه أزرار (duelEndRowOk) — حتى اسم من جولة فاتت بنفس الغرفة ما يطلع
   بلا «🚩 بلّغ»/«🚫 احظر» (مثلاً حفظ سكوري فشل هالمرة، أو اللاعب طلع) */
function duelShownName(p){
  if(!p || state.screen !== 'duel-end' || duel.phase !== 'end') return '';
  if(!state.user || !duel.namesUid || state.user.uid !== duel.namesUid) return '';
  if(p.key === duel.myKey || duelIsBot(p)) return '';
  if(!duelEndRowOk(p)) return '';
  const n = duel.names[p.key];
  return typeof n === 'string' ? n : '';
}

/* منو طالع حسب الشاشة: بالنهاية نثبّت القائمة لحظة ما خلصت الجولة، حتى
   اللي يطلع بعدها (أو يرجع) ما يخربط الترتيب النهائي */
function duelOut(){ return duel.phase === 'end' ? duel.endGone : duel.gone; }

/* الترتيب: اللي طلعوا آخر شي، وبعدها الأعلى نقاط، وعند التعادل الرقم الأصغر */
function duelRanking(){
  const out = duelOut();
  return duel.players.slice().sort((a, b) =>
    ((out[a.key] ? 1 : 0) - (out[b.key] ? 1 : 0)) ||
    ((duel.scores[b.key] || 0) - (duel.scores[a.key] || 0)) || (a.slot - b.slot));
}

/* المركز الحقيقي: نفس النقاط = نفس المركز (١، ١، ٣)، واللي طلع ما إله مركز (٠) */
function duelPlace(p){
  const out = duelOut();
  if(!p || out[p.key]) return 0;
  const s = duel.scores[p.key] || 0;
  return 1 + duel.players.filter(q => !out[q.key] && (duel.scores[q.key] || 0) > s).length;
}

/* الرسائل اللي تجي من غيرنا: نقبل بس شكلها المعروف، والأرقام المعقولة */
function duelSafePlayers(list){
  if(!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  list.slice(0, DUEL_MAX_PLAYERS).forEach(p=>{
    if(!p || typeof p.key !== 'string' || !DUEL_KEY_RE.test(p.key) || seen.has(p.key)) return;
    const slot = parseInt(p.slot, 10);
    if(!(slot >= 1 && slot <= DUEL_MAX_PLAYERS)) return;
    seen.add(p.key);
    out.push(duelEntry(p.key, slot, p.look, p.acct === true || p.acct === 1, p.sh));
  });
  return out;
}

function duelSafeScores(obj){
  const out = {};
  if(obj && typeof obj === 'object'){
    duel.players.forEach(p=>{
      const v = Number(obj[p.key]);
      /* الحد للعرض: أقصى شي ممكن بأي جولة (٧ × ٢٠٠) */
      out[p.key] = isFinite(v) ? Math.max(0, Math.min(DUEL_Q_COUNT * DUEL_PTS_MAX, Math.round(v))) : 0;
    });
  }
  return out;
}

function duelSafeGone(list){
  const out = {};
  if(Array.isArray(list)) list.forEach(k => { if(typeof k === 'string' && duelPlayer(k)) out[k] = true; });
  return out;
}

function duelClearTimers(){
  if(duel.ticker){ clearInterval(duel.ticker); duel.ticker = null; }
  duel.timers.forEach(t => clearTimeout(t));
  duel.timers = [];
}
function duelLater(ms, fn){ duel.timers.push(setTimeout(fn, ms)); }

/* تغيير شاشة داخل المبارزة بلا ما تنضاف للتاريخ — زر الرجوع من أي
   شاشة بالمبارزة يرجعك لشاشة البداية، مو لسؤال قديم. */
function duelScreen(s){
  state.screen = s; render();
  if(s !== 'duel-play') duelScrollBack();   // النهاية أو أي شاشة ثانية تبين من راسها
}
/* نزّلنا الصفحة بالكشف حتى تبين الأوقات (duelRevealIntoView): نرجع لفوق بالسؤال الجاي،
   وبالنهاية، ولمن نطلع من اللعبة (حتى صفحة الفريق ترجع لوحتها من راسها) */
function duelScrollBack(){
  if(!duel.rvScrolled) return;
  duel.rvScrolled = false;
  window.scrollTo(0, 0);
}

function openDuel(){
  duel.error = '';
  duelRxRemoteCheck();       // زر إطفاء ردود الفعل (إذا آخر جواب أقدم من ١٠ دقايق)
  goto('duel-home');
  // البنك نحتاجه بس لصاحب الغرفة، بس ننزّله من هسه حتى يكون جاهز
  ensureCategoryDatabase().then(()=>{ if(state.screen === 'duel-home') render(); }).catch(()=>{});
  duelPreloadAd();
}

/* ---------------- إعلان الدخول ----------------
   قبل ما يدخل غرفة («افتح غرفة» أو «ادخل») يطلع إعلان بيني — بالتطبيق بس.
   الجولة الثانية بنفس الغرفة بلا إعلان دخول (بس تنحسب بـ«إعلان بين
   اللعبات» تحت). نحمّله مسبقاً من تنفتح شاشة
   المبارزة، وإذا ما لحق أو فشل أو ماكو إعلان، اللاعب يدخل على طول — الإعلان
   ما يوقف الدخول أبداً (showInterstitialAndWait ترجع دايماً، وعدها سقف).
   وبعد أي محاولة إعلان، ما نطلّع غيره ٣ دقايق (DUEL_AD_COOLDOWN_MS): الكود
   الغلط أو الغرفة المليانة أو الإعادة ما تصير كل وحدة بإعلان. */
function duelPreloadAd(){
  try{ if(typeof preloadInterstitialAd === 'function') preloadInterstitialAd(); }catch(e){}
}

/* stillWanted: بعدنا نريد ندخل؟ (الافتراضي: بعده على شاشة البداية). «🎲 لاعب
   جديد» من بطاقة النهاية يطلّعه على شاشة البحث — بنفس المهلة */
async function duelEntryAd(stillWanted){
  if(typeof showInterstitialAndWait !== 'function') return;
  const native = typeof isNativeApp === 'function' && isNativeApp();
  if(!native) return;                                       // بالمتصفح ماكو إعلانات أصلاً
  if(duelEntryAdAt && Date.now() - duelEntryAdAt < DUEL_AD_COOLDOWN_MS) return;
  const wanted = typeof stillWanted === 'function' ? stillWanted : () => state.screen === 'duel-home';
  duelEntryAdAt = Date.now();                               // ينحسب من المحاولة، طلع لو ما طلع
  duelGamesSinceAd = 0;                                     // «كل ٣ لعبات» تبدي من هنا
  duel.busyAd = true;
  if(wanted()) render();
  try{
    await showInterstitialAndWait({
      loadWaitMs: DUEL_AD_LOAD_WAIT_MS, capMs: DUEL_AD_CAP_MS,
      /* طلع من شاشة المبارزة وهو ينتظر الإعلان يتحمّل: ما نطلّعه */
      stillWanted: wanted
    });
  }catch(e){ /* ما يصير — بس احتياط: نكمل */ }
  duel.busyAd = false;
}

/* ---------------- إعلان بين اللعبات ----------------
   بلا هذا، اللاعب يشوف إعلان الدخول بس ويكمل «جولة ثانية» بنفس الغرفة (أو
   ضد الكمبيوتر) عشرات اللعبات بلا إعلان. فكل DUEL_AD_EVERY_GAMES لعبات
   خلصت (بنفس الغرفة، غرف ورا بعض، أو ضد الكمبيوتر) يطلع إعلان بيني أول ما
   تخلص اللعبة — فاصل طبيعي، مو بنص سؤال. الشروط:
   - بالتطبيق بس، وفاتت مهلة الـ٣ دقايق من آخر إعلان (دخول أو هذا).
   - الإعلان **محمّل من قبل وبعده صالح** (نحمّله من تبدي اللعبة اللي دوره
     بيها): ما ننتظره يتحمّل، حتى ما يطلع متأخر فوق النتيجة. إذا مو جاهز
     نحاول بنهاية اللعبة الجاية (العداد ما ينصفّر).
   - الضيف بغرفة: بس إذا صاحب الغرفة يعلن adw (ينتظر) — صاحب غرفة بنسخة
     قديمة ممكن يبدي الجولة والضيف بعده بالإعلان فيفوته سؤال.
   القرار ينأخذ **قبل ما نرسم النتيجة** (duelEndAd)، فإذا أكو إعلان بطاقة
   النتيجة تنرسم مقفولة من أول لحظة (ولا زر ينضغط بالغلط والإعلان دا يطلع)
   وتنفتح لمن يخلص. والضيف يخبّر صاحب الغرفة بقراره لكل جولة (endr، ويّا ad
   إذا عنده إعلان) — صاحب الغرفة ما يبدي «جولة ثانية» قبل ما يعرف (duelAgain).
   وما نطلّع الإعلان إلا إذا السيرفر أكد العلامة؛ ما أكد = بلا إعلان هالمرة. */

/* لعبة خلصت لهذا الجهاز (مرة وحدة لكل جولة) */
function duelCountGame(){
  const id = duel.gid || (duel.myKey + ':' + duel.round);
  if(id === duelCountedGame) return;
  duelCountedGame = id;
  duelGamesSinceAd++;
}

/* اللعبة اللي بدت هسه راح تكمّل «كل ٣» — نحمّل الإعلان من هسه حتى يكون جاهز بالنهاية */
function duelPreloadBreakAd(){
  if(duelGamesSinceAd + 1 >= DUEL_AD_EVERY_GAMES) duelPreloadAd();
}

/* الإعلان المحمّل جاهز وبعده صالح؟ (إعلانات كوكل تنتهي — نفس عمر preloadInterstitialAd) */
function duelAdReady(){
  const pre = (typeof interstitialPreload !== 'undefined') ? interstitialPreload : null;
  const maxAge = (typeof INTERSTITIAL_MAX_AGE_MS === 'number') ? INTERSTITIAL_MAX_AGE_MS : 50 * 60 * 1000;
  return !!(pre && pre.loaded && Date.now() - pre.at < maxAge);
}

/* نافذة فاتحها اللاعب (دخول، حساب، شروط، اسم الأصدقاء) — ما نطلّع إعلان فوقها
   وهو دا يكتب. نحاول باللعبة الجاية */
function duelOverlayOpen(){
  if(state.showAuthModal || state.showTermsModal || (state.showAccountModal && state.user)) return true;
  /* نافذة الاسم تنرسم بس على شاشتها (renderFriendsOverlay) — اللي بقت مفتوحة من شاشة
     الأصدقاء (رجوع الأندرويد ما يسدها) مخفية هنا، فما تنحسب وإلا توقف الإعلان للأبد */
  if(typeof friends === 'undefined' || !friends || state.screen !== 'duel-end') return false;
  if(friends.nameModal && friends.gateFrom === 'duel') return true;
  /* نافذة «🚩 بلّغ» مال هاي الجولة — يمكن دا يكتب الملاحظة */
  return !!(friends.report && friends.report.kind === 'duel' && friends.report.gid === duel.gid);
}

/* إعلان بين اللعبات دوره هسه؟ (بدون أي انتظار). إذا مو محمّل نبدي نحمّله للمرة الجاية */
function duelBreakAdDue(){
  if(typeof showInterstitialAndWait !== 'function') return false;
  if(!(typeof isNativeApp === 'function' && isNativeApp())) return false;     // بالمتصفح ماكو إعلانات
  if(duelGamesSinceAd < DUEL_AD_EVERY_GAMES) return false;
  const ready = duelAdReady();
  if(!ready) duelPreloadAd();
  if(duelEntryAdAt && Date.now() - duelEntryAdAt < DUEL_AD_COOLDOWN_MS) return false;
  if(duel.role === 'guest' && !duelOthers().some(o => o.role === 'host' && o.adw)) return false;
  if(duelOverlayOpen()) return false;
  return ready;
}

/* نهاية لعبة (من duelShowEnd، قبل ما ترتسم النتيجة): نحسبها ونقرر الإعلان.
   ترجع true إذا راح نحاول نطلّعه — وقتها inAd = true فالبطاقة تنرسم مقفولة */
function duelEndAd(){
  duelCountGame();
  duel.adRound = duel.round;
  duel.inAd = duelBreakAdDue();
  return duel.inAd;
}

async function duelBreakAd(){
  const round = duel.round, gid = duel.gid;
  /* بعده على نفس النتيجة؟ (طلع، أو بدت جولة ثانية): ما نطلّعه */
  const wanted = () => state.screen === 'duel-end' && duel.phase === 'end' && duel.round === round && duel.gid === gid && !duelOverlayOpen();
  /* بعد الإعلان: احتفال الفوز (إذا بعدنا على نفس البطاقة)، وصاحب الغرفة يشوف إذا الكل صوّتوا وهو بالإعلان */
  const done = () => { duel.inAd = false; duelTrack(); duelRenderEnd(); duelMaybeWinFx(); duelRematchCheck(); };
  let sent = 'error';
  try{ sent = await duelTrackNow(); }catch(e){}
  /* السيرفر ما أكد «عندي إعلان» (نت ضعيف): صاحب الغرفة ممكن ما ينتظرنا — فبلا
     إعلان هالمرة، والعداد يبقى (نحاول باللعبة الجاية) */
  if(sent !== 'ok' || !wanted()){ done(); return; }
  duelEntryAdAt = Date.now();                    // المحاولة تنحسب، طلع لو ما طلع (مثل إعلان الدخول)
  duelGamesSinceAd = 0;
  try{
    await showInterstitialAndWait({ loadWaitMs: 500, capMs: DUEL_AD_CAP_MS, stillWanted: wanted });
  }catch(e){ /* ما يصير — بس احتياط */ }
  done();
}

/* «جولة ثانية» (صاحب الغرفة): قبل ما نبدي ننتظر (١) أي لاعب بإعلان بين اللعبات
   (ad بوجوده) لحد ما يخلص — وإلا يرجع يلكى الجولة بادية ويفوته سؤال؛ و(٢) أي
   ضيف يعرف الإعلانات (adw) وبعده ما خبّرنا بقراره لهاي الجولة (endr) — لحد
   DUEL_AD_DECIDE_MS من النهاية (أو من رجعنا دزّيناله النهاية) بس؛ و(٣) أي لاعب
   بالجولة غايب لحظة عن الوجود وبعده ما انعلّم «طلع» (الإعلان ممكن يقطع اتصاله) —
   لحد ما يرجع أو ينعلّم «طلع» (٥ ثواني). أقصى انتظار كله = سقف الإعلان + ٥ ثواني.
   الضيوف بالنسخ القديمة ما ينتظَرون (ما يطلعلهم إعلان بالغرفة أصلاً). وإعلاني
   أنا: البطاقة مقفولة وهو دا يطلع، فما توصل هنا (والشرط احتياط). ضد الكمبيوتر
   ماكو أحد ننتظره */
async function duelAgain(){
  if(duel.role !== 'host' || duel.againWait || duel.inAd) return;
  if(!duel.bot && duel.channel){
    const round = duel.round;
    const still = () => duel.role === 'host' && duel.phase === 'end' && duel.round === round && !!duel.channel;
    const waitFor = () => {
      const present = new Map(duelOthers().map(o => [o.key, o]));
      const now = Date.now();
      return duelActivePlayers().some(p => {
        if(p.key === duel.myKey) return false;
        const o = present.get(p.key);
        if(!o || o.ad) return true;
        const from = Math.max(duel.endAt || 0, duel.endSentAt[p.key] || 0);
        return o.adw && o.endr !== round && now - from < DUEL_AD_DECIDE_MS;
      });
    };
    if(waitFor()){
      duel.againWait = true;
      duelRenderEnd();
      const t0 = Date.now(), cap = DUEL_AD_CAP_MS + 5000;
      /* السقف من ضغطتي — أو من آخر واحد رجع ودزّيناله النهاية (يمكن يطلعله إعلان هسه)،
         بس مو أكثر من ضعف السقف كله */
      const until = () => Math.min(t0 + 2 * cap, Math.max(t0, ...Object.values(duel.endSentAt)) + cap);
      while(still() && waitFor() && Date.now() < until()) await new Promise(r => setTimeout(r, DUEL_AD_POLL_MS));
      duel.againWait = false;
      if(!still()){ duelRenderEnd(); return; }  // طلع، أو انتهت الغرفة وهو ينتظر
    }
  }
  if(duelActivePlayers().length >= DUEL_MIN_PLAYERS) duelStartRound();
  else duelRenderEnd();                          // طلعوا وهو ينتظر: «ما بقى لاعبين»
}

/* ---------------- «🔁 جولة ثانية»: الكل يصوّت (3.6) ----------------
   قبل چانت بيد صاحب الغرفة بس، والضيف (خصوصاً بالعشوائي) يبقى ينتظر. هسه كل
   لاعب يضغط «🔁 جولة ثانية» = صوته (rdy بوجوده = رقم الجولة)، والزر يصير
   «⏳ ينتظر N من M» (N = اللي بعدهم ما ضغطوا، M = اللي بقوا بالغرفة). أول ما
   الكل يصوّتون، جهاز صاحب الغرفة يبدي بنفس duelAgain — فانتظار الإعلانات يبقى
   مثل ما هو: الصوت أبداً ما يبدي جولة تحت إعلان أحد.
   - النسخ القديمة (بلا rdy بوجودها) ما تصوّت: صاحب الغرفة يقرر عنها مثل قبل
     (ضغطته تكفي إذا الباقين كلهم قدام أو صوّتوا).
   - صاحب الغرفة بعد ما يصوّت، إذا أحد بعده ما ضغط، يطلعله «ابدأ هسه» — حتى
     لاعب ساكت ما يوكّف الغرفة كلها (نفس قدرته قبل).
   - الضيف ويّا صاحب غرفة قديم: يرجع للسطر القديم «صاحب الغرفة يكدر يبدي».
   - اللي يطلع ما ينحسب (duelActivePlayers)، والغايب لحظة ينحسب «ما ضغط» — إلا إذا شفناه
     قبل نسخة قديمة (noVote/hostOld): يبقى قديم لآخر الغرفة.
   - صاحب الغرفة صوّت وفتح نافذة (بلاغ، دخول، اسم): الجولة ما تبدي فوقها — تنتظر لمن تنسد.
   - الصوت إله هاي الجولة بس: الجولة الجاية تصفّره (duelBeginCountdown).
   ضد الكمبيوتر ما يتغيّر شي: «جولة ثانية» تبدي فوراً. */
/* منو بالغرفة نسخة قديمة (بلا rdy)؟ نتذكره لآخر الغرفة: الغايب لحظة (طلع للواتساب،
   أو صاحب الغرفة بمهلة الـ٨ ثواني) ما يصير «بعده ما صوّت» — وإلا الضيف ويّا صاحب
   غرفة قديم يشوف زر تصويت ما يسوي شي، والبطاقة تقلب وترجع. نسخة الجهاز ما تتغيّر
   بنص الغرفة، وكل track بـ3.6 بيه rdy (duelPresenceMeta) */
function duelNoteVoters(others){
  others.forEach(o=>{
    if(o.rdy !== -1) return;
    duel.noVote.add(o.key);
    if(o.role === 'host') duel.hostOld = true;
  });
}

function duelVoteState(){
  const round = duel.round;
  const others = duelOthers();
  duelNoteVoters(others);
  const present = new Map(others.map(o => [o.key, o]));
  const active = duelActivePlayers();
  let ready = 0, waiting = 0, readyOthers = 0;
  active.forEach(p=>{
    if(p.key === duel.myKey){ if(duel.rdyRound === round) ready++; else waiting++; return; }
    if(duel.noVote.has(p.key)) return;          // نسخة قديمة (حتى لو غايبة لحظة) — ما تنحسب بالعد
    const o = present.get(p.key);
    if(o && o.rdy === round){ ready++; readyOthers++; }
    else waiting++;
  });
  return { round, total: active.length, ready, waiting, readyOthers, mine: duel.rdyRound === round,
           oldHost: duel.role === 'guest' && duel.hostOld };
}

/* الزر نفسه — أي لاعب. يصوّت مرة وحدة لكل جولة */
function duelVoteAgain(){
  if(duel.bot || duel.phase !== 'end' || duel.inAd || duel.againWait || duel.endReason) return;
  if(duelActivePlayers().length < DUEL_MIN_PLAYERS) return;
  if(duel.rdyRound !== duel.round){
    duel.rdyRound = duel.round;
    duelTrack();
  }
  duel.voteSig = '';
  duelRenderEnd();
  duelRematchCheck();
}

/* صاحب الغرفة: الكل صوّتوا (أو نسخ قديمة) ← نبدي بـduelAgain (هي تنتظر الإعلانات).
   بس مو وهو فاتح نافذة (بلاغ يكتبه، دخول، اسم الأصدقاء، شروط): البداية تسدها
   (duelCloseEndModals) واللي كتبه يروح — قبل 3.6 هو بس چان يبدي، فأبداً ما تنسد
   عليه. ننتظر لمن تنسد (rematchHeld): سدّها يرسم البطاقة، وrenderDuelEnd يرجع يفحص */
function duelRematchCheck(){
  if(duel.role !== 'host' || duel.bot || duel.phase !== 'end' || !duel.channel) return;
  if(duel.inAd || duel.againWait || duel.endReason) return;
  const v = duelVoteState();
  if(!v.mine || v.waiting > 0 || v.total < DUEL_MIN_PLAYERS) return;
  if(duelOverlayOpen()){ duel.rematchHeld = true; return; }
  duel.rematchHeld = false;
  duelAgain();
}

/* وجود تغيّر بالنهاية: نعيد رسم البطاقة بس إذا العد تغيّر (مو بكل track) — ولا
   فوق نافذة مفتوحة (اللي يكتبه بالبلاغ يبقى) */
function duelVotePresence(){
  if(duel.bot || duel.phase !== 'end' || state.screen !== 'duel-end') return;
  const v = duelVoteState();
  const sig = [v.round, v.total, v.ready, v.waiting, v.mine ? 1 : 0, v.oldHost ? 1 : 0].join(',');
  if(sig !== duel.voteSig && !duelOverlayOpen()){ duel.voteSig = sig; duelRenderEnd(); }
  duelRematchCheck();
}

/* احتفال الفوز (اللي لابسه من المتجر) بنهاية المبارزة — مرة وحدة، بس إذا طلعت
   الأول ضد ناس حقيقيين (ولا ضد الكمبيوتر، ولا بالخسارة). إذا أكو إعلان، بعد ما
   ينسد. playWinFx نفسها تحترم «تقليل الحركة» وما تسوي شي إذا ما لابس احتفال */
function duelMaybeWinFx(){
  if(!duel.fxDue || duel.inAd || duel.phase !== 'end' || state.screen !== 'duel-end') return;
  duel.fxDue = false;
  if(typeof playWinFx === 'function') playWinFx();
}

/* ---------------- اختيار الأسئلة (صاحب الغرفة) ---------------- */

function duelSectionOf(topic){
  return (CATEGORY_SECTIONS.byTopic && CATEGORY_SECTIONS.byTopic[topic]) || 'منوعات';
}

/* السؤال يصلح للمبارزة إذا نصّي (بلا صورة ولا صوت) وعنده خيارات غلط مكتوبة.
   duelBankUsable = من البنك نفسه (ثابت) — عليه تخلص دورة «طلعت» بالجهاز؛
   duelUsable = وبعده ما طلع بمبارزات هاي الجلسة */
function duelBankUsable(q){
  return !!(q && !q.mediaType && !q.image && Array.isArray(q.decoys) && q.decoys.length >= 2 && q.text && q.answer);
}
function duelUsable(q){
  return duelBankUsable(q) && !duel.used.has(q.bankId);
}

function duelTopicsFor(section){
  return CATEGORY_TOPICS.filter(t=>{
    const s = duelSectionOf(t);
    if(DUEL_SKIP_SECTIONS.indexOf(s) !== -1) return false;
    return section === 'general' ? DUEL_GENERAL_SECTIONS.indexOf(s) !== -1 : s === section;
  });
}

/* المستويات اللي تنقرا من البنك (نفس أرقام نقاط الفئات) */
const DUEL_BANK_TIERS = [100, 200, 400, 600];

/* (3.6) الأسئلة ما تتكرر بين الجلسات بنفس الجهاز: نفس دورة الفئات
   (seenCycles — pickFromTier/markQuestionSeen بـdb-and-supabase.js، فئة|نقاط).
   الجهاز اللي يختار (صاحب الغرفة، أو ضد الكمبيوتر) ياخذ «اللي ما طالع» أول
   بكل القواعد، وإذا ما بقى ولا واحد ياخذ «مكمّل» (الأقدم ظهوراً أول). و«طلع»
   ينحسب لمن ينفتح السؤال على الشاشة (duelNoteSeen) — بكل جهاز بالجولة، حتى
   الضيوف. البروتوكول ما تغيّر: البداية بعدها {id, order} بس.
   - «ما طالع» أبداً ما يغيّر المستوى: إذا المستوى بالفئة بيه أسئلة تصلح بس كلها
     طالعة، ناخذ من نفس المستوى (فئة ثانية، وإلا مكمّل) — مو من مستوى ثاني. «أي
     مستوى» بس للفئة اللي ما بيها ولا سؤال يصلح بهذا المستوى (مثل قبل 3.6).
   - الدورة تخلص على الأسئلة اللي تصلح للمبارزة بس (cycleAllow) — وإلا سؤال صورة
     واحد بالمستوى يخليها ما تخلص أبداً، والمكمّلات تتكرر بنفس الترتيب كل جلسة */
function duelBuildQuestions(section){
  const topics = shuffled(duelTopicsFor(section));
  const picked = [];
  const pickedIds = new Set();
  const usedTopics = new Set();
  const ok = q => duelUsable(q) && !pickedIds.has(q.bankId);
  /* المستوى بالفئة بيه سؤال يصلح هسه (طالع لو لا)؟ */
  const hasTier = (topic, pts) => ((CATEGORY_DATA[topic] || {})[pts] || []).some(ok);
  /* سؤال من مستوى وحد بفئة وحدة: fresh = بس اللي ما طالع بدورة الجهاز */
  const fromTier = (topic, pts, fresh) => {
    const tier = (CATEGORY_DATA[topic] || {})[pts] || [];
    if(!tier.some(ok)) return null;
    const got = (typeof pickFromTier === 'function')
      ? pickFromTier(tier, topic, pts, 1, { allow: ok, cycleAllow: duelBankUsable })[0]
      : shuffled(tier.filter(ok))[0];
    if(!got || (fresh && got.seenCarry)) return null;
    return Object.assign({}, got, { topic, pts });
  };
  DUEL_TIERS.forEach(tier=>{
    /* نحاول كل سؤال من فئة جديدة؛ إذا خلصت الفئات نسمح بالتكرار.
       وإذا المستوى فاضي بالفئة (ولا سؤال يصلح — مو «كلها طالعة»)، ناخذ من أي مستوى بيها. */
    const attempts = [
      t => !usedTopics.has(t) && tier,
      t => !usedTopics.has(t) && !hasTier(t, tier) && 'any',
      t => tier,
      t => !hasTier(t, tier) && 'any'
    ];
    /* أول لفة: اللي ما طالع بس؛ الثانية: أي واحد (مكمّل) — حتى ما يتكرر سؤال
       وأكو غيره بعده ما طالع بأي فئة تصلح */
    let found = null;
    for(const fresh of [true, false]){
      for(const rule of attempts){
        for(const topic of topics){
          const mode = rule(topic);
          if(!mode) continue;
          const tiersToTry = mode === 'any' ? shuffled(DUEL_BANK_TIERS) : [mode];
          for(const pts of tiersToTry){ found = fromTier(topic, pts, fresh); if(found) break; }
          if(found) break;
        }
        if(found) break;
      }
      if(found) break;
    }
    if(found){
      usedTopics.add(found.topic);
      pickedIds.add(found.bankId);
      picked.push(found);
    }
  });
  return picked.map(q=>{
    /* ترتيب الخيارات: -1 = الجواب الصح، والباقي رقم الخيار الغلط بالبنك */
    const order = shuffled([-1].concat(shuffled(q.decoys.map((_, n) => n)).slice(0, 2)));
    duel.used.add(q.bankId);
    return duelQFromBank(q, order);
  });
}

/* سؤال المبارزة من سطر البنك + ترتيب الخيارات. أي شي ناقص أو غريب = null */
function duelQFromBank(row, order){
  if(!row || row.mediaType || row.image || !Array.isArray(row.decoys) || typeof row.text !== 'string' || !row.text) return null;
  if(!Array.isArray(order) || order.length !== 3 || new Set(order).size !== 3 || order.indexOf(-1) === -1) return null;
  const o = order.map(k => k === -1 ? row.answer : ((Number.isInteger(k) && k >= 0) ? row.decoys[k] : undefined));
  if(o.some(s => typeof s !== 'string' || !s)) return null;
  /* pts: مستوى السؤال بالبنك — لدورة «طلعت» بالجهاز بس (ما ينبعث: البداية {id, order}) */
  return { id: row.bankId, order: order.slice(), t: row.text, o, c: order.indexOf(-1), topic: row.topic || '',
           pts: DUEL_BANK_TIERS.indexOf(row.pts) !== -1 ? row.pts : 0 };
}

/* السؤال انفتح على الشاشة ← «طلع» بدورة هذا الجهاز (نفس دورة الفئات). مرة وحدة
   لكل سؤال بالجولة، وcarry = true دايماً: إذا مو طالع ينحسب «طلع»، وإذا طالع
   أصلاً (مكمّل عند صاحب الغرفة، أو ضيف شافه قبل) ينحسب على الدورة الجاية —
   نفس منطق المكمّل بالفئات. السؤال الناقص (بلا نص أو مستوى) ما ينحسب */
function duelNoteSeen(q){
  if(!q || q.missing || !q.topic || !q.pts || !Number.isInteger(q.id) || typeof markQuestionSeen !== 'function') return;
  if(duel.seenNoted.has(q.id)) return;
  duel.seenNoted.add(q.id);
  try{ markQuestionSeen(q.topic, q.pts, '#' + q.id, true); }catch(e){ /* الذاكرة ممنوعة — ما يأثر على اللعب */ }
}

/* الضيف: الأسئلة توصل أرقام ({id, order}) ونقراها من بنكنا. السؤال اللي
   مو بالبنك (الكاش أقدم من بنك صاحب الغرفة) يبقى «missing» لحد ما نجيبه */
function duelResolveQs(list){
  const idx = new Map();
  CATEGORY_TOPICS.forEach(t=>{
    const tiers = CATEGORY_DATA[t] || {};
    DUEL_BANK_TIERS.forEach(p => (tiers[p] || []).forEach(q => idx.set(q.bankId, Object.assign({ topic: t, pts: p }, q))));
  });
  return (Array.isArray(list) ? list.slice(0, DUEL_Q_COUNT) : []).map(x=>{
    if(!x || !Number.isInteger(x.id)) return null;
    return duelQFromBank(idx.get(x.id), x.order) || { id: x.id, order: Array.isArray(x.order) ? x.order.slice(0, 3) : [], missing: true };
  });
}

/* الأسئلة الناقصة نجيبها من قاعدة البيانات نفسها (مو من اللاعبين) خلال العد التنازلي */
async function duelFetchMissing(round){
  const miss = duel.qs.filter(q => q && q.missing);
  if(!miss.length || typeof SUPABASE_URL === 'undefined') return;
  try{
    const res = await fetch(SUPABASE_URL + '/rest/v1/category_questions?select=id,topic,points,question,answer,image,media_type,' +
      'category_question_choices(decoys)&id=in.(' + miss.map(q => q.id).join(',') + ')',
      { headers: { 'apikey': SUPABASE_ANON_KEY, 'Authorization': 'Bearer ' + SUPABASE_ANON_KEY } });
    if(!res.ok) return;
    const rows = await res.json();
    if(duel.role !== 'guest' || duel.round !== round || !Array.isArray(rows)) return;
    rows.forEach(r=>{
      const row = { bankId: r.id, topic: r.topic, pts: r.points, text: r.question, answer: r.answer, image: r.image,
                    mediaType: r.media_type, decoys: bankRowDecoys(r) };
      duel.qs.forEach((q, n)=>{
        if(q && q.missing && q.id === r.id){
          const got = duelQFromBank(row, q.order);
          if(!got) return;
          duel.qs[n] = got;
          /* وصل نصّه وهو مفتوح هسه («لحظة» صار سؤال): ينحسب «طلع» */
          if(n === duel.i && duel.phase === 'question') duelNoteSeen(got);
        }
      });
    });
    if(state.screen === 'duel-play' && duel.phase === 'question') render();
  }catch(e){ /* يبقى «لحظة» ووقته يخلص لحاله */ }
}

/* عدد الأسئلة الصالحة بالقسم — حتى ما نفتح غرفة بقسم فاضي */
function duelBuildQuestionsDryRun(section){
  let n = 0;
  duelTopicsFor(section).forEach(t=>{
    const tiers = CATEGORY_DATA[t] || {};
    [100, 200, 400, 600].forEach(p => (tiers[p] || []).forEach(q => { if(duelUsable(q)) n++; }));
  });
  return n;
}

/* ---------------- الاتصال ---------------- */

function duelRandomKey(){
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

function duelSend(event, payload){
  if(duel.bot || !duel.channel) return;            // ضد الكمبيوتر: ولا شي يطلع من الجهاز
  duel.channel.send({ type: 'broadcast', event, payload: Object.assign({ round: duel.round }, payload || {}) })
    .catch(e => console.warn('مبارزة: فشل الإرسال', event, e));
}

function duelOthers(){
  if(!duel.channel) return [];
  const st = duel.channel.presenceState();
  const out = [];
  Object.keys(st).forEach(k=>{
    if(k === duel.myKey || !DUEL_KEY_RE.test(k)) return;
    /* أكثر من نسخة لنفس اللاعب (رجع اتصاله والقديمة بعدها ما انشالت من
       السيرفر): ناخذ الأحدث — أكبر n. العلامات اللي تتبدّل (ad، endr) لازم
       تكون من آخر track. النسخ القديمة بلا n = الأولى مثل قبل */
    const metas = Array.isArray(st[k]) ? st[k] : [];
    const meta = metas.reduce((b, m) => (m && typeof m === 'object' && (Number(m.n) || 0) > (Number(b.n) || 0)) ? m : b,
                              (metas[0] && typeof metas[0] === 'object') ? metas[0] : {});
    out.push({ key: k, role: meta.role, at: meta.at || 0, look: duelSafeLook(meta.look), acct: meta.acct === 1, sh: duelSafeSh(meta.sh),
               ad: meta.ad === 1, adw: meta.adw === 1, endr: Number.isInteger(meta.endr) ? meta.endr : 0,
               sb: meta.sb === DUEL_BONUS,
               /* -1 = نسخة قديمة ما تصوّت (بلا rdy)، ٠ = بعده ما ضغط، غيرها = رقم الجولة اللي صوّت بيها */
               rdy: Number.isInteger(meta.rdy) && meta.rdy >= 0 ? meta.rdy : -1,
               /* يعرف ردود الفعل؟ ١ بالضبط بس (duelSafeLook ما تبقيه — نقراه من وجوده) */
               rx: !!(meta.look && typeof meta.look === 'object' && meta.look.rx === 1) });
  });
  return out;
}

function duelDropChannel(){
  if(duel.channel){
    const ch = duel.channel;
    duel.channel = null;
    try{ ch.untrack(); }catch(e){}
    try{ sb.removeChannel(ch); }catch(e){}
    duelRxPaint();           // ردود الفعل: بلا قناة الزر يختفي والقائمة تنسد
  }
}

function leaveDuel(){
  duelScrollBack();
  duelSearchCancel();        // بحث عن لاعب شغّال: نوقفه ونطلع من الطابور
  duelClearTimers();
  /* طالع بقصد: نخبّر الباقين فوراً بدل ما ينتظرون مهلة الانقطاع */
  if(duel.channel && ['waiting', 'countdown', 'question', 'reveal', 'end'].indexOf(duel.phase) !== -1){
    duelSend('bye', { from: duel.myKey });
  }
  duelDropChannel();
  duel.phase = 'idle';
  duel.role = null;
  duel.players = [];
  duel.gone = {};
  duel.endGone = {};
  duel.missingSince = {};
  duel.accepted = false;
  duel.hostSeen = false;
  duel.hostMissingSince = 0;
  duel.busy = false;
  duel.busyAd = false;
  duel.againWait = false;
  duel.rdyRound = 0;
  duel.voteSig = '';
  duel.noVote = new Set();
  duel.hostOld = false;
  duel.rematchHeld = false;
  duel.fxDue = false;
  duel.adRound = 0;          // أرقام الجولات تبدي من جديد بكل غرفة
  duel.endSentAt = {};
  duel.bonus = DUEL_BONUS_OLD; // كل جولة تقرره من جديد (البداية)
  /* الرمز إله هاي الغرفة بس — الدخلة الجاية رمز جديد. النتيجة اللي تنتظر
     (duel.pending) عندها نسختها من الرمز والخريطة */
  duel.nonce = '';
  duel.sh = '';
  duel.roundMap = {};
  duel.shOfKey = new Map();
  duel.keyOfSh = new Map();
  /* أي جواب يوصل بعدين من السيرفر (حفظ السكور، الأصدقاء) يشوف gid فاضي
     فما يغيّر شي بالشاشة. duel.pending يبقى — إذا سجّل دخول ينحفظ */
  duel.gid = '';
  duelResetRoundEnd();
  /* أسماء لاعبي هاي الغرفة (من السيرفر) — ما تعبر لغرفة ثانية */
  duel.names = {};
  duel.namesUid = '';
  /* العشوائي والكمبيوتر إلهم هاي الغرفة بس — واختيارات شاشة البداية ترجع */
  duel.random = false;
  duel.room = '';
  duel.randomBudget = null;  // duelRandomLost تقراه قبل ما تنادي هاي
  duel.bot = false;
  duel.botP = 0;
  duel.busyRandom = false;
  duelRestoreHomePick();
  /* ردود الفعل: القائمة والفقاعات والعدّادات والتسكيت إلها هاي الغرفة بس */
  duelRxLeave();
  /* ما نرسم من هنا (ممكن انطلبت من داخل render) — بس نسد النوافذ */
  duelCloseEndModals();
}

/* العشوائي والكمبيوتر: أسئلة عامة ولاعبين اثنين — بلا ما نضيّع اللي
   اختاره بشاشة البداية لغرفة الكود */
function duelStashHomePick(){
  if(!duel.homePick) duel.homePick = { section: duel.section, capacity: duel.capacity };
}
function duelRestoreHomePick(){
  if(!duel.homePick) return;
  duel.section = duel.homePick.section;
  duel.capacity = duel.homePick.capacity;
  duel.homePick = null;
}

/* نوافذ انفتحت من بطاقة النهاية: الدخول («سجّل حسابك»)، اسم الأصدقاء، و«🚩 بلّغ».
   جولة جديدة أو طلعة = تنسد، وإلا اللعبة تمشي تحتها. السكور اللي ينتظر
   يبقى (duel.pending) — يكدر يسجّل من فوق بعدين */
function duelCloseEndModals(){
  duelCloseDuelAuth();
  if(typeof friendsCloseGate === 'function') friendsCloseGate('duel');
  if(typeof friendsCloseDuelReport === 'function') friendsCloseDuelReport();
}
function duelCloseDuelAuth(){
  if(state.showAuthModal && state.authFromDuel && typeof closeAuthModal === 'function') closeAuthModal();
}

/* يُنادى من render(): إذا اللاعب طلع من شاشات المبارزة (رجوع، الشعار،
   زر الرجوع بالأندرويد...) نسد الاتصال، فالباقين يعرفون إنه طلع. */
function duelCleanupIfLeft(){
  /* البحث عن لاعب: طلع من شاشته = نوقف ونطلع من الطابور */
  if(duel.search && state.screen !== 'duel-search') duelSearchCancel();
  /* رجع بالتاريخ (زر الرجوع) لشاشة مبارزة انتهت — البحث انلغى أو الغرفة
     انسدت لمن طلع منها: ماكو شي حي وراها، فبدل «ندوّرلك» أو «جاري فتح الغرفة»
     الواكفة للأبد (أو سؤال قديم) نوديه لشاشة البداية، بلا ما تتكرر بالتاريخ */
  if((state.screen === 'duel-search' && !duel.search) ||
     (['duel-wait', 'duel-play', 'duel-end'].indexOf(state.screen) !== -1 && duel.phase === 'idle')){
    if(state.history[state.history.length - 1] === 'duel-home') state.history.pop();
    state.screen = 'duel-home';
  }
  if(['duel-wait', 'duel-play', 'duel-end'].indexOf(state.screen) !== -1) return;
  /* ضد الكمبيوتر ماكو اتصال، بس مؤقتاته لازم توقف — وإلا السؤال الجاي
     يرجّعه للعب. والعشوائي حتى لو انسدت قناته (الثاني طلع): اختيارات شاشة
     البداية ترجع */
  if(duel.channel || duel.bot || duel.random) leaveDuel();
}

/* code: كود الـ٤ أرقام، أو 'r-' + رقم الغرفة العشوائية ('tajammo-duel-r-...') */
function duelSubscribe(code, role){
  /* ردود الفعل: حد الانتظار لكل دخلة للغرفة، وزر الإطفاء (إذا آخر جواب قديم) */
  duel.rx.lobby = 0;
  duelRxRemoteCheck();
  return new Promise((resolve, reject)=>{
    duel.myKey = role + '-' + duelRandomKey();
    const ch = sb.channel('tajammo-duel-' + code, {
      config: { broadcast: { self: false }, presence: { key: duel.myKey } }
    });
    duel.channel = ch;
    ch.on('broadcast', { event: 'roster' }, m => duelOnRoster(m.payload));
    ch.on('broadcast', { event: 'start' },  m => duelOnStart(m.payload));
    ch.on('broadcast', { event: 'q' },      m => duelOnQuestion(m.payload));
    ch.on('broadcast', { event: 'ans' },    m => duelOnAnswer(m.payload));
    ch.on('broadcast', { event: 'reveal' }, m => duelOnReveal(m.payload));
    ch.on('broadcast', { event: 'end' },    m => duelOnEnd(m.payload));
    ch.on('broadcast', { event: 'full' },   m => duelOnFull(m.payload));
    ch.on('broadcast', { event: 'bye' },    m => duelOnBye(m.payload));
    ch.on('broadcast', { event: 'fr' },     m => duelOnFr(m.payload));
    ch.on('broadcast', { event: 'rx' },     m => duelOnRx(m && m.payload));
    ch.on('presence',  { event: 'sync' },   () => duelOnPresence());
    let settled = false;
    ch.subscribe(async status=>{
      if(status === 'SUBSCRIBED' && settled && duel.channel === ch){
        /* رجع الاتصال بعد انقطاع: نرجع نعلن وجودنا حتى الباقين يشوفونا */
        try{ await ch.track(duelPresenceMeta(role)); }catch(e){}
      } else if(status === 'SUBSCRIBED' && !settled){
        settled = true;
        duel.trackAt = Date.now();
        try{ await ch.track(duelPresenceMeta(role)); }catch(e){}
        resolve();
      } else if((status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') && !settled){
        settled = true;
        reject(new Error(status));
      } else if(status === 'CLOSED' && settled && duel.channel === ch){
        /* CHANNEL_ERROR وTIMED_OUT المكتبة تعيد الاتصال بعدهن لحالها؛
           CLOSED يعني انسدت نهائياً */
        duelEndForMe('انقطع الاتصال بالإنترنت');
      }
    });
  });
}

/* شاشة الانتظار لكل الطرفين — قبل ما يبدي الاتصال */
function duelEnterWait(role, code){
  leaveDuel();
  duel.role = role;
  duel.code = code;
  duel.phase = 'connecting';
  duel.round = 0;
  duel.scores = {};
  duel.endReason = '';
  duel.qSeconds = DUEL_DEFAULT_SECONDS;
  if(state.history[state.history.length - 1] !== 'duel-home') state.history.push('duel-home');
  duelScreen('duel-wait');
}

function duelFail(msg){
  /* الغرفة العشوائية ما زبطت بسبب الثاني (طلع، سدّ الغرفة، بدت بلانا...): بدل
     ما نرجعه للبداية برسالة، نكمل ندوّرله على غيره (بنفس وقت البحث — شوف
     duelRandomLost). فشل قناتي أنا ما يمر من هنا */
  if(duel.random){ duelRandomLost(false); return; }
  leaveDuel();
  duel.error = msg;
  duelHome();
}

/* رجوع لشاشة بداية المبارزة بلا ما تتكرر بالتاريخ */
function duelHome(){
  leaveDuel();
  if(state.history[state.history.length - 1] === 'duel-home') state.history.pop();
  duelScreen('duel-home');
  duelPreloadAd();          // للغرفة الجاية
}

/* ---------------- صاحب الغرفة ---------------- */

async function duelHost(){
  if(duel.busy) return;                          // ضغطتين ورا بعض = غرفة وحدة
  if(noInternet()){ duel.error = 'المبارزة تحتاج إنترنت'; render(); return; }
  duel.busy = true; duel.error = ''; render();
  try{
    await ensureCategoryDatabase();
  }catch(e){
    duel.busy = false;
    duel.error = 'تعذّر تحميل الأسئلة — تأكد من الإنترنت';
    render(); return;
  }
  if(duelBuildQuestionsDryRun(duel.section) < DUEL_Q_COUNT){
    duel.busy = false;
    duel.error = 'ما بيه أسئلة كافية بهذا القسم — اختار قسم ثاني';
    render(); return;
  }
  /* طلع من الشاشة وهو ينتظر الأسئلة: لا إعلان ولا غرفة */
  if(state.screen === 'duel-home') await duelEntryAd();
  duel.busy = false;
  if(state.screen !== 'duel-home'){ return; }   // طلع من الشاشة وهو ينتظر
  const capacity = duelClampCapacity(duel.capacity);
  /* ننتقل لشاشة الانتظار قبل الاتصال: أي رسم للشاشة الرئيسية مال المبارزة
     يسد الاتصال (duelCleanupIfLeft)، فلازم نكون برّاها من هسه */
  duelEnterWait('host', '');
  duel.capacity = capacity;
  duel.qSeconds = duelClampSeconds(duel.seconds);
  /* رمز هاي الغرفة وبصمته — قبل ما نعلن وجودنا */
  await duelMakeProof();
  if(state.screen !== 'duel-wait' || duel.role !== 'host') return;     // لغى
  /* كود عشوائي؛ إذا صادف غرفة مفتوحة بنفس الكود نبدّله ونعيد */
  for(let attempt = 0; attempt < 3; attempt++){
    duelDropChannel();
    duel.code = String(1000 + Math.floor(Math.random() * 9000));
    try{
      await duelSubscribe(duel.code, 'host');
    }catch(e){
      duelFail('تعذّر الاتصال — تأكد من الإنترنت وجرّب مرة ثانية');
      return;
    }
    await new Promise(r => setTimeout(r, 700));     // نطي الـpresence وقت توصل
    if(state.screen !== 'duel-wait' || duel.role !== 'host') return;   // اللاعب لغى
    /* أي أحد موجود بالكود = محجوز (حتى ضيف باقي من غرفة قديمة) — نبدّل */
    if(!duelOthers().length) break;
  }
  duel.players = [duelMyEntry(1)];
  duel.phase = 'waiting';
  render();
  duelOnPresence();
}

/* سطري أنا (صاحب الغرفة) بالقائمة: شكلي وحسابي وبصمتي هسه */
function duelMyEntry(slot){
  return duelEntry(duel.myKey, slot, duelMyLook(), !!state.user, duel.sh);
}

function duelHostBroadcastRoster(){
  duelSend('roster', { players: duel.players, capacity: duel.capacity, seconds: duel.qSeconds, gone: Object.keys(duel.gone) });
}

function duelNextSlot(){
  for(let s = 1; s <= DUEL_MAX_PLAYERS; s++) if(!duel.players.some(p => p.slot === s)) return s;
  return DUEL_MAX_PLAYERS;
}

/* صاحب الغرفة: بصمة اللاعب اللي تنكتب بالقائمة. كل بصمة لأول مفتاح أعلنها.
   وبصمة المفتاح تنقرر أول مرة ينضاف للقائمة وتبقى (الجهاز الحقيقي يعلن
   بصمته من أول وجود وما يبدّلها بنفس الغرفة — duelMakeProof قبل
   duelSubscribe). فاللي ينسخ بصمة غيره ويطلع **بعد** صاحبها (بتحديث وجود
   لاحق، أو يبدّل بصمته بعد ما انضاف) ياخذ '' (ما إله بصمة)، وصاحبها يبقى
   بمكانه بالخريطة. (قبل جانت الثنين تنكتب، وduelMapFrom يشيل المكررة من
   الكل — فنسخة وحدة جانت تكفي تشيل إثبات لاعب حقيقي.)
   الحد: إذا الثنين جداد بنفس التحديث، اللي مفتاحه أصغر ياخذها (ترتيب
   duelHostOnPresence)، والمفتاح يختاره الجهاز — فاللي يدز على القناة يكدر
   يسبق صاحبها ويشيل إثباته (NO_PROOF). هو ما يستفاد منها (ما يعرف الرمز،
   فحفظه BAD_PROOF)، وهذا ضمن خطر «اللي يدز على القناة» المقبول (فوق).
   يبقى محفوظ لحد ما تنسد الغرفة (leaveDuel)، فاللي انقطع ورجع بنفس
   المفتاح ياخذ بصمته نفسها */
function duelHostSh(key, sh){
  if(duel.shOfKey.has(key)) return duel.shOfKey.get(key);
  let s = duelSafeSh(sh);
  if(s && duel.keyOfSh.has(s)) s = '';     // أحد ثاني أعلنها قبله
  duel.shOfKey.set(key, s);
  if(s) duel.keyOfSh.set(s, key);
  return s;
}

function duelHostOnPresence(others){
  /* لسه نفحص الكود، أو اللعبة خلصت: ما نقرر شي — وإلا لو الكود صادف غرفة
     شغّالة ندز «full» لضيوفها ونطلّعهم من لعبتهم */
  if(duel.phase === 'connecting' || duel.phase === 'idle' || duel.phase === 'left') return;
  const present = new Map(others.map(o => [o.key, o]));
  /* الضيوف الجداد اللي يطلعون بنفس التحديث (مثلاً رجعت من الواتساب ولكيتهم
     سوا) نرتبهم بالمفتاح: ترتيب ثابت عند كل تحديث، وهو اللي يقرر مكانهم
     ومنو ياخذ البصمة إذا اثنين أعلنوها. مو بـ«at» — ذاك وقت يكتبه الجهاز
     بنفسه، فاللي ينسخ بصمة غيره چان يكتب رقم أصغر وياخذها. (المفتاح هم
     يختاره الجهاز، فهذا مو حماية كاملة — شوف duelHostSh.) واللي انضاف
     بتحديث قبل يبقى بمكانه، وبصمته تبقى إله */
  const guests = others.filter(o => o.role === 'guest').sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));

  if(duel.phase === 'waiting'){
    const before = JSON.stringify(duel.players);
    /* بصمتي أنا أول وحدة — ما أحد ياخذها مني */
    duelHostSh(duel.myKey, duel.sh);
    /* اللي طلعوا من الغرفة قبل البداية ينشالون، وشكل الباقين يتحدّث. البصمة
       من duelHostSh (مو من الوجود مباشرة): اللي بالقائمة قبل، بعدين الجدد */
    duel.players = duel.players
      .filter(p => p.key === duel.myKey || present.has(p.key))
      .map(p => {
        if(p.key === duel.myKey) return duelMyEntry(p.slot);
        const o = present.get(p.key);
        return duelEntry(p.key, p.slot, o.look, o.acct, duelHostSh(p.key, o.sh));
      });
    guests.forEach(g=>{
      if(duelPlayer(g.key)) return;
      if(duel.players.length < duel.capacity){
        duel.players.push(duelEntry(g.key, duelNextSlot(), g.look, g.acct, duelHostSh(g.key, g.sh)));
      } else {
        duelSend('full', { to: g.key, reason: 'full' });
      }
    });
    if(JSON.stringify(duel.players) !== before){
      duelHostBroadcastRoster();
      render();
    }
    if(duel.players.length >= duel.capacity) duelStartRound();
    return;
  }

  /* اللعبة بدت: اللي يدخل هسه ما ينقبل */
  guests.filter(g => !duelPlayer(g.key)).forEach(g => duelSend('full', { to: g.key, reason: 'started' }));
  /* اللي يختفي ننتظره مهلة قبل ما ينعلّم «طلع»، واللي يرجع يكمل */
  let changed = false, resendEnd = false;
  const now = Date.now();
  duel.players.forEach(p=>{
    if(p.key === duel.myKey) return;
    if(present.has(p.key)){
      delete duel.missingSince[p.key];
      if(duel.gone[p.key]){
        delete duel.gone[p.key];
        changed = true;
        if(duel.phase === 'end'){ resendEnd = true; duel.endSentAt[p.key] = now; }   // فاتته النهاية — ندزها مرة ثانية (ومهلة قراره بالإعلان من هسه)
      }
      return;
    }
    if(duel.gone[p.key]) return;
    if(!duel.missingSince[p.key]){
      duel.missingSince[p.key] = now;
      /* نرجع نفحص بعد المهلة (مو duelLater: ذاك ينمسح ويّا كل سؤال) */
      setTimeout(duelOnPresence, DUEL_DROP_GRACE_MS + 50);
      return;
    }
    if(now - duel.missingSince[p.key] >= DUEL_DROP_GRACE_MS){ duel.gone[p.key] = true; changed = true; }
  });
  if(resendEnd) duelSend('end', { scores: duel.scores, gone: Object.keys(duel.endGone) });
  if(changed) duelHostAfterChange();
}

/* بعد ما أحد طلع أو رجع (صاحب الغرفة) */
function duelHostAfterChange(){
  duelHostBroadcastRoster();
  if(duelActivePlayers().length < DUEL_MIN_PLAYERS && duel.phase !== 'end' && duel.phase !== 'left'){
    /* 🔥 الباقين طلعوا بنص الجولة والفوز إله (ما يوصل duelShowEnd): لعب وخلّصها — ينحسب
       لعب اليوم. قبل أول سؤال (الانتظار أو العد التنازلي) ما ينحسب */
    if((duel.phase === 'question' || duel.phase === 'reveal') && typeof streakBump === 'function') streakBump();
    duelEndForMe('كل اللاعبين طلعوا — الفوز إلك 🏆');
    /* نسد الاتصال: اللي يرجع بعدين يعرف إن اللعبة انتهت بدل ما يبقى ينتظر */
    duelDropChannel();
    return;
  }
  /* يمكن اللي طلع جان آخر واحد ما جاوب — نشوف إذا نكشف هسه */
  if(duel.phase === 'question') duelHostTryReveal(duel.i, false);
  render();
  /* بالنهاية: يمكن اللي طلع هو الوحيد اللي بعده ما صوّت لـ«جولة ثانية» */
  duelRematchCheck();
}

/* واحد طلع بقصد (رجوع، طلعة) */
function duelOnBye(p){
  if(!p || typeof p.from !== 'string') return;
  const pl = duelPlayer(p.from);
  if(!pl) return;
  if(duel.role === 'host'){
    /* قبل البداية الـpresence يشيله لحاله */
    if(duel.phase === 'waiting' || duel.phase === 'connecting' || duel.phase === 'left' || duel.gone[p.from]) return;
    delete duel.missingSince[p.from];
    duel.gone[p.from] = true;
    duelHostAfterChange();
  } else if(duel.role === 'guest' && pl.slot === 1){
    duelGuestHostGone('صاحب الغرفة طلع — انتهت المبارزة');
  }
}

/* صاحب الغرفة يبدي قبل ما تتعبى الغرفة */
function duelHostStartNow(){
  if(duel.role !== 'host' || duel.phase !== 'waiting') return;
  if(duel.players.length < DUEL_MIN_PLAYERS) return;
  duelStartRound();
}

/* ---------------- الضيف ---------------- */

async function duelJoin(){
  if(duel.busy) return;                          // ضغطتين ورا بعض = دخلة وحدة
  const code = (duel.joinInput || '').replace(/[^0-9٠-٩]/g, '')
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  /* كود «متفاهمين؟» (٦ أرقام) انكتب هنا بالغلط: نوجّهه لمكانه */
  if(code.length === 6 && /^[1-9]/.test(code)){ duel.error = 'هذا كود متفاهمين؟ — افتحه من 🤝 متفاهمين؟ ← عندي كود'; render(); return; }
  if(code.length !== 4){ duel.error = 'الكود ٤ أرقام'; render(); return; }
  if(noInternet()){ duel.error = 'المبارزة تحتاج إنترنت'; render(); return; }
  duel.error = '';
  /* الأسئلة توصل أرقام وكل جهاز يقراها من بنكه — فلازم بنكنا جاهز قبل الدخول */
  duel.busy = true; render();
  try{
    await ensureCategoryDatabase();
  }catch(e){
    duel.busy = false;
    duel.error = 'تعذّر تحميل الأسئلة — تأكد من الإنترنت';
    render(); return;
  }
  if(state.screen === 'duel-home') await duelEntryAd();
  duel.busy = false;
  if(state.screen !== 'duel-home') return;       // طلع من الشاشة وهو ينتظر
  duelEnterWait('guest', code);
  /* رمز هاي الغرفة وبصمته — قبل ما نعلن وجودنا */
  await duelMakeProof();
  if(state.screen !== 'duel-wait' || duel.role !== 'guest') return;    // لغى
  try{
    await duelSubscribe(code, 'guest');
  }catch(e){
    duelFail('تعذّر الاتصال — تأكد من الإنترنت وجرّب مرة ثانية');
    return;
  }
  if(duel.role !== 'guest') return;              // لغى قبل ما يكمل
  duelOnPresence();
  duelLater(DUEL_JOIN_TIMEOUT_MS, ()=>{
    if(duel.role === 'guest' && duel.phase === 'connecting' && !duelOthers().some(o => o.role === 'host')){
      duelFail('ما لكينا غرفة بهذا الكود — تأكد منه، أو خلّي صاحبك يفتح غرفة جديدة');
    }
  });
}

function duelGuestOnPresence(others){
  if(others.some(o => o.role === 'host')){
    duel.hostSeen = true;
    if(duel.hostMissingSince){ duel.hostMissingSince = 0; if(duel.phase === 'waiting') render(); }
    return;
  }
  /* ممكن رسالة صاحب الغرفة (قائمة اللاعبين) توصل قبل إشارة وجوده — فما
     نكول «طلع» إلا إذا جان شفناه قبل وهسه اختفى */
  if(!duel.hostSeen || duel.phase === 'connecting' || duel.phase === 'left') return;
  /* اختفى بس ما كال «bye»: يمكن طلع للواتساب أو انقطع النت — ننتظره.
     بالعشوائي ماكو كود يدزه، فما ننتظره بالانتظار أكثر من بنص اللعبة */
  const wait = (duel.phase === 'waiting' && !duel.random) ? DUEL_HOST_AWAY_LOBBY_MS : DUEL_HOST_GRACE_MS;
  if(!duel.hostMissingSince){
    duel.hostMissingSince = Date.now();
    setTimeout(duelOnPresence, wait + 50);
    if(duel.phase === 'waiting') render();
    return;
  }
  if(Date.now() - duel.hostMissingSince >= wait) duelGuestHostGone('انقطع الاتصال بصاحب الغرفة — انتهت المبارزة');
}

/* الضيف: صاحب الغرفة راح. قبل البداية نرجع للبداية، وبنص اللعبة تنتهي،
   ونسد الاتصال حتى ما نبقى «موجودين» بغرفة خلصت */
function duelGuestHostGone(reason){
  if(duel.role !== 'guest') return;
  if(duel.phase === 'waiting' || duel.phase === 'connecting'){ duelFail('صاحب الغرفة سدّ الغرفة'); return; }
  duelEndForMe(reason);
  duelDropChannel();
}

/* الضيف: إذا صاحب الغرفة سكت هواية ننهيها (كل رسالة منه تصفّر العداد) */
function duelGuestWatchdog(){
  if(duel.role !== 'guest') return;
  duelLater(duelSilenceMs(), ()=> duelGuestHostGone('انقطع الاتصال بصاحب الغرفة — انتهت المبارزة'));
}

function duelOnRoster(p){
  if(duel.role !== 'guest' || !p) return;
  const players = duelSafePlayers(p.players);
  if(!players.length) return;
  duel.players = players;
  duel.capacity = duelClampCapacity(p.capacity);
  duel.qSeconds = duelClampSeconds(p.seconds);
  duel.gone = duelSafeGone(p.gone);
  /* قبل البداية: مقبولين إذا أسمائنا بالقائمة — ولو انشلنا (انقطعنا لحظة) نرجع ننتظر */
  if(duel.phase === 'connecting' || duel.phase === 'waiting'){
    duel.accepted = !!duelPlayer(duel.myKey);
    if(duel.accepted && duel.phase === 'connecting') duel.phase = 'waiting';
  }
  if(duel.phase !== 'question') render();
}

/* صاحب الغرفة يدز «full» بس للي مو بقائمته — فحتى لو جان مقبول قبل
   وانقطع، هسه مو منهم */
function duelOnFull(p){
  if(duel.role !== 'guest' || !p || p.to !== duel.myKey) return;
  duelFail(p.reason === 'started'
    ? 'اللعبة بهاي الغرفة بدت — خلّي صاحبك يفتح غرفة جديدة'
    : 'الغرفة مليانة — ما بقى مكان');
}

function duelOnPresence(){
  if(!duel.channel) return;
  const others = duelOthers();
  duelNoteVoters(others);    // نسخ قديمة بالغرفة (حتى قبل النهاية — يمكن تغيب لحظتها)
  if(duel.role === 'host') duelHostOnPresence(others);
  else duelGuestOnPresence(others);
  duelVotePresence();        // بالنهاية: عدّ «🔁 جولة ثانية» (وصاحب الغرفة يبدي إذا الكل صوّتوا)
  duelRxPaint();             // زر «😀»: يطلع بس إذا أحد موجود نسخته تعرفه
}

/* اللعبة خلصت لهذا الجهاز (صاحب الغرفة طلع، أو بقى لحاله، أو انقطع النت) */
function duelEndForMe(reason){
  if(duel.phase === 'idle' || duel.phase === 'left') return;
  duelClearTimers();
  duelRxClose();
  if(duel.phase === 'end'){
    /* بطاقة النهاية تبقى، والسكور اللي ينتظر بعده صالح (الحفظ بدالة السيرفر،
       مو بالقناة) — فنافذة الدخول تبقى مفتوحة باللي كتبه. وما نرسم تحتها
       (duelRenderEnd)؛ السبب الجديد يطلع لمن تنسد */
    duel.endReason = reason;
    duelRenderEnd(); return;
  }
  duelCloseDuelAuth();       // الشاشة تتبدّل — نافذة الدخول من بطاقة النهاية ما تبقى فوقها
  duel.phase = 'left';
  duel.endReason = reason;
  if(state.screen !== 'duel-play' && state.screen !== 'duel-end') duelScreen('duel-play');
  else render();
  duelScrollBack();          // «طلع/انقطع» يبين من راسه، مو نازل بنص الكشف
}

/* ---------------- مجرى الجولة ---------------- */

/* رقم الجولة: ٢٠ حرف/رقم عشوائي من crypto (مو Math.random) */
function duelNewGid(){
  const abc = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(DUEL_GID_LEN);
  try{ crypto.getRandomValues(bytes); }
  catch(e){ for(let n = 0; n < bytes.length; n++) bytes[n] = Math.floor(Math.random() * 256); }
  return Array.from(bytes, b => abc[b % abc.length]).join('');
}

function duelStartRound(){
  if(duel.role !== 'host') return;
  /* الجولة الثانية بنفس اللي بقوا. سطري أنا يتحدّث (يمكن سجّلت دخول بين
     الجولتين — فـacct لازم تصير صح، وإلا الباقين ما يدورون عليّ) */
  duel.players = duelActivePlayers().map(p => p.key === duel.myKey ? duelMyEntry(p.slot) : p);
  duel.gone = {};
  duel.missingSince = {};
  duel.round++;
  duel.gid = duelNewGid();                 // كل جولة رقم جديد (حتى الإعادة)
  duel.playersAtStart = duel.players.length;
  duel.roundMap = duelMapFrom(duel.players);
  duel.qs = duelBuildQuestions(duel.section);
  duel.answers = {};
  duel.scores = {};
  duel.players.forEach(p => { duel.scores[p.key] = 0; });
  /* ضد الكمبيوتر: شكد شاطر بهاي الجولة (كل جولة جديدة تنختار من جديد) */
  if(duel.bot) duel.botP = duelBotRollP();
  /* زيادة السرعة لهاي الجولة حسب اللي بيها هسه (شوف «نقاط السرعة» فوق) — تبقى لآخرها */
  duel.bonus = duelHostBonus();
  /* الأسئلة تروح أرقام بس — كل ضيف يقرا النص من بنكه */
  duelSend('start', { qs: duel.qs.map(q => ({ id: q.id, order: q.order })), section: duel.section,
                      players: duel.players, capacity: duel.capacity, seconds: duel.qSeconds, gid: duel.gid,
                      bonus: duel.bonus });
  duelBeginCountdown();
  duelLater(DUEL_COUNTDOWN * 1000, ()=> duelHostAsk(0));
}

function duelBeginCountdown(){
  duelClearTimers();
  /* ردود الفعل: جولة جديدة = حد الجولة من جديد (هنا بس — مو بالنهاية) */
  duelRxClose();
  duel.rx.perRound = 0;
  duel.rx.perQ = 0;
  duel.rx.recv = {};
  duelRxRemoteCheck();       // زر الإطفاء: غرفة تعيد جولات ما تبقى على جواب قديم (مرة كل ١٠ دقايق)
  duelResetRoundEnd();       // حفظ السكور والصداقة مال الجولة اللي فاتت
  duelCloseEndModals();      // «سجّل حسابك» أو اسم الأصدقاء من الجولة اللي فاتت — اللعبة ما تبدي تحتهن
  /* صوت «🔁 جولة ثانية» إله الجولة اللي فاتت بس (وجودي يتحدّث بأول track) */
  duel.rdyRound = 0;
  duel.voteSig = '';
  duel.rematchHeld = false;
  duel.fxDue = false;
  duel.seenNoted = new Set();
  duel.i = 0;
  duel.last = null;
  duel.endReason = '';
  /* العشوائي: اللعبة بدت، فالبحث خلص — أي بحث بعدين يبدي من جديد (نفس الوقت أول شي) */
  duel.randomBudget = null;
  duel.phase = 'countdown';
  duel.countdownLeft = DUEL_COUNTDOWN;
  duelPreloadBreakAd();
  partyAudio();
  if(state.screen !== 'duel-play') duelScreen('duel-play'); else render();
  duel.ticker = setInterval(()=>{
    duel.countdownLeft--;
    if(duel.countdownLeft <= 0){ clearInterval(duel.ticker); duel.ticker = null; }
    const n = document.getElementById('duel-count');
    if(n) n.textContent = duel.countdownLeft > 0 ? duelNum(duel.countdownLeft) : 'يلا!';
    if(duel.countdownLeft > 0) playTick(660);
  }, 1000);
}

function duelOnStart(p){
  if(duel.role !== 'guest' || !p) return;
  const players = duelSafePlayers(p.players);
  if(!players.some(x => x.key === duel.myKey)){
    /* مو منّا: الغرفة بدت بلانا (حتى لو جنا مقبولين وانقطعنا لحظة) */
    duelFail('اللعبة بهاي الغرفة بدت — خلّي صاحبك يفتح غرفة جديدة');
    return;
  }
  if(!Number.isInteger(p.round)) return;
  duel.accepted = true;
  duel.round = p.round;
  /* رقم الجولة بالشكل المعروف بس — غيره = هاي الجولة ما ينحفظ بيها سكور */
  duel.gid = (typeof p.gid === 'string' && DUEL_GID_RE.test(p.gid)) ? p.gid : '';
  duel.playersAtStart = players.length;
  duel.players = players;
  duel.roundMap = duelMapFrom(players);     // البصمات مثل ما دزها صاحب الغرفة — نفسها عند الكل
  duel.capacity = duelClampCapacity(p.capacity);
  duel.qSeconds = duelClampSeconds(p.seconds);
  /* صاحب غرفة قديم ما يدز bonus = ٥٠ (حسابه هو) */
  duel.bonus = duelSafeBonus(p.bonus);
  duel.gone = {};
  duel.scores = {};
  players.forEach(x => { duel.scores[x.key] = 0; });
  duel.qs = duelResolveQs(p.qs);
  duel.section = typeof p.section === 'string' ? p.section : 'general';
  duelBeginCountdown();
  duelGuestWatchdog();
  duelFetchMissing(duel.round);
}

function duelHostAsk(i){
  if(duel.role !== 'host' || duel.phase === 'left') return;
  duelSend('q', { i });
  duelShowQuestion(i);
  /* اللي ما جاوب خلال الوقت + فرصة قصيرة، نكشف بلا جوابه */
  duelLater(duelQMs() + DUEL_GRACE_MS, ()=> duelHostTryReveal(i, true));
  if(duel.bot) duelBotPlan(i);                 // بعد duelShowQuestion (هي تمسح المؤقتات)
}

function duelOnQuestion(p){
  if(duel.role !== 'guest' || !p || duel.phase === 'left') return;
  /* سؤال من جولة أحدث = فاتتنا بدايتها (انقطعنا لحظتها) — ما عندنا أسئلتها */
  if(Number.isInteger(p.round) && p.round > duel.round){
    duelFail('اللعبة بهاي الغرفة بدت — خلّي صاحبك يفتح غرفة جديدة');
    return;
  }
  if(p.round !== duel.round || !Number.isInteger(p.i) || p.i < 0 || p.i >= duel.qs.length) return;
  duelShowQuestion(p.i);
}

function duelShowQuestion(i){
  duelClearTimers();
  duelRxClose();             // سؤال جديد: القائمة تنسد، وحد السؤال من جديد (يشمل كشفه)
  duel.rx.perQ = 0;
  duelRxQuiet();             // وفقاعات الباقين من قبل السؤال تنشال — محد يشتتك وانت تفكر
  duel.i = i;
  duel.phase = 'question';
  duel.myPick = null;
  duel.myPts = 0;
  duel.qStartedAt = Date.now();
  duelNoteSeen(duel.qs[i]);  // انفتح على الشاشة ← «طلع» بدورة هذا الجهاز (حتى لو مو أنا اللي اخترته)
  if(state.screen !== 'duel-play') duelScreen('duel-play'); else render();
  duelScrollBack();          // نزلنا بالكشف: السؤال الجديد يبين من راسه
  duel.ticker = setInterval(duelTick, 100);
  duelLater(duelQMs(), ()=>{ if(duel.phase === 'question' && duel.myPick === null) duelPick(-1); });
  duelGuestWatchdog();
}

function duelTick(){
  const left = Math.max(0, duelQMs() - (Date.now() - duel.qStartedAt));
  const bar = document.getElementById('duel-timebar');
  const secs = document.getElementById('duel-secs');
  if(bar) bar.style.width = (left * 100 / duelQMs()) + '%';
  if(secs) secs.textContent = duelNum(Math.ceil(left / 1000));
  if(left <= 0 && duel.ticker){ clearInterval(duel.ticker); duel.ticker = null; }
}

function duelPick(idx){
  if(duel.phase !== 'question' || duel.myPick !== null) return;
  const q = duel.qs[duel.i];
  /* سؤال ما وصلنا نصّه: ما نكدر نختار، بس لمن يخلص الوقت نكول «ما لحقت» */
  if(!q || (q.missing && idx !== -1)) return;
  /* وقت جوابي ونقاطه من نفس الساعة — فالأسرع دايماً ياخذ أكثر */
  const ms = duelElapsedMs();
  duel.myPick = idx;
  duel.myPts = duelPtsFor(idx === q.c, ms);
  if(idx >= 0) playTick(idx === q.c ? 990 : 330);
  render();
  if(duel.role === 'host'){
    duelHostRecord(duel.i, duel.myKey, idx, duel.myPts, ms);
  } else {
    /* ms بس إذا جاوبت (خلص الوقت = «ما جاوب»، بلا وقت). صاحب غرفة قديم يهمله */
    const ans = { i: duel.i, from: duel.myKey, pick: idx, pts: duel.myPts };
    if(idx >= 0) ans.ms = ms;
    duelSend('ans', ans);
  }
}

/* ms: وقت جواب اللاعب (من جهازه). يتخزن بس إذا جاوب ورقمه صالح — وإلا الكشف
   ما يعرض وقت إله (نسخة قديمة ما تدزه) */
function duelHostRecord(i, key, pick, pts, ms){
  if(!Number.isInteger(i) || i < 0 || i >= duel.qs.length) return;
  if(!duelPlayer(key) || duel.gone[key]) return;
  if(!Object.prototype.hasOwnProperty.call(duel.answers, i)) duel.answers[i] = {};
  if(Object.prototype.hasOwnProperty.call(duel.answers[i], key)) return;
  const p = parseInt(pick, 10);
  const a = {
    pick: (p >= 0 && p <= 2) ? p : -1,
    /* أقصى شي ١٠٠ + زيادة هاي الجولة (٢٠٠، أو ١٥٠ ويّا نسخة قديمة) */
    pts: Math.max(0, Math.min(100 + duel.bonus, (pts | 0)))
  };
  const t = duelSafeMs(ms);
  if(a.pick >= 0 && t !== null) a.ms = t;
  duel.answers[i][key] = a;
  duelHostTryReveal(i, false);
  if(duel.phase === 'question' && duel.i === i){
    const n = document.getElementById('duel-answered');
    if(n) n.textContent = duelAnsweredText();
  }
}

function duelOnAnswer(p){
  if(duel.role !== 'host' || !p || p.round !== duel.round || typeof p.from !== 'string') return;
  /* بس جواب السؤال المطروح هسه — وهيج «i» دايماً رقم (مو '__proto__' مثلاً) */
  if(p.i !== duel.i || duel.phase !== 'question') return;
  duelHostRecord(p.i, p.from, p.pick, p.pts, p.ms);
}

function duelHostTryReveal(i, timedOut){
  if(duel.role !== 'host' || duel.i !== i || duel.phase !== 'question') return;
  const a = duel.answers[i] || {};
  const active = duelActivePlayers();
  if(!timedOut && !active.every(p => a[p.key])) return;
  const picks = {};
  active.forEach(p => { picks[p.key] = a[p.key] || { pick: -1, pts: 0 }; });
  active.forEach(p => { duel.scores[p.key] = (duel.scores[p.key] || 0) + picks[p.key].pts; });
  const payload = { i, picks, scores: duel.scores, gone: Object.keys(duel.gone) };
  duelSend('reveal', payload);
  duelShowReveal(payload);
  duelLater(duelRevealMs(active.length), ()=>{
    if(duel.phase === 'left') return;
    if(i + 1 < duel.qs.length) duelHostAsk(i + 1);
    else {
      duelSend('end', { scores: duel.scores, gone: Object.keys(duel.gone) });
      duelShowEnd();
    }
  });
}

function duelOnReveal(p){
  if(duel.role !== 'guest' || !p || p.round !== duel.round || duel.phase === 'left') return;
  if(!Number.isInteger(p.i) || p.i < 0 || p.i >= duel.qs.length) return;
  duel.scores = duelSafeScores(p.scores);
  duel.gone = duelSafeGone(p.gone);
  duelShowReveal(p);
}

function duelShowReveal(p){
  duelClearTimers();
  duelRxClose();
  /* فاتنا السؤال (انقطعنا لحظة): نروح للسؤال المكشوف، واختيارنا القديم مال سؤال ثاني */
  if(p.i !== duel.i){
    duel.i = p.i;
    duel.myPick = null;
    duel.myPts = 0;
  }
  const picks = {};
  const src = (p && p.picks && typeof p.picks === 'object') ? p.picks : {};
  duel.players.forEach(pl=>{
    const a = src[pl.key];
    if(!a) return;
    const k = parseInt(a.pick, 10);
    /* نقاط السؤال لحد ٢٠٠ (أقصى زيادة)، والوقت بس إذا وصل من صاحب غرفة جديد —
       ماكو = ما نعرض وقت لهذا اللاعب (ما نخمّنه من النقاط) */
    const e = { pick: (k >= 0 && k <= 2) ? k : -1, pts: Math.max(0, Math.min(DUEL_PTS_MAX, a.pts | 0)) };
    const t = duelSafeMs(a.ms);
    if(e.pick >= 0 && t !== null) e.ms = t;
    picks[pl.key] = e;
  });
  duel.last = { i: p.i, picks };
  duel.phase = 'reveal';
  if(state.screen !== 'duel-play') duelScreen('duel-play'); else render();
  duelRevealIntoView();
  duelGuestWatchdog();
}

/* الكشف بموبايل صغير وغرفة كبيرة: قائمة الأوقات ممكن تطلع تحت الشاشة. ننزّل الصفحة
   بقدر ما تبين — بس لحد ما يوصل راس الخيارات لفوق (الجواب الصح يبقى بيّن) — وبالسؤال
   الجاي نرجع لفوق (duelShowQuestion). الغرفة الصغيرة تكفيها الشاشة، فما يتحرك شي */
function duelRevealIntoView(){
  duel.rvScrolled = false;
  if(state.screen !== 'duel-play') return;
  const list = document.querySelector('.duel-rv'), opts = document.querySelector('.duel-opts');
  if(!list || !opts) return;
  /* البانر ماخذ أسفل الشاشة — القائمة لازم تبين فوكه */
  const ad = typeof bannerSpacePx === 'function' ? bannerSpacePx() : 0;
  const vh = (window.innerHeight || document.documentElement.clientHeight) - ad;
  const dy = Math.min(list.getBoundingClientRect().bottom + 12 - vh, opts.getBoundingClientRect().top - 8);
  if(dy > 1){
    duel.rvScrolled = true;
    try{ window.scrollBy({ top: dy, behavior: 'smooth' }); }catch(e){ window.scrollBy(0, dy); }
  }
}

function duelOnEnd(p){
  if(duel.role !== 'guest' || !p || p.round !== duel.round || duel.phase === 'left') return;
  duel.scores = duelSafeScores(p.scores);
  duel.gone = duelSafeGone(p.gone);
  /* انعادت لواحد رجع بعد انقطاع — احنا شايفينها أصلاً، بس نحدّث */
  if(duel.phase === 'end'){ duel.endGone = Object.assign({}, duel.gone); render(); return; }
  duelShowEnd();
}

function duelShowEnd(){
  duelClearTimers();
  duelRxClose();
  duel.rx.end = 0;           // حد شاشة النتيجة (perRound ما ينصفّر هنا)
  duel.phase = 'end';
  duel.endAt = Date.now();
  duel.endSentAt = {};
  duel.againWait = false;
  duel.endGone = Object.assign({}, duel.gone);
  duelResetRoundEnd();
  if(!duel.bot) duelStartRecord();             // ضد الكمبيوتر ما ينحسب بالإحصائيات
  /* كل ٣ لعبات إعلان (شوف «إعلان بين اللعبات») — القرار قبل الرسم، حتى البطاقة
     تنرسم مقفولة إذا أكو إعلان */
  const ad = duelEndAd();
  /* 🔥 أيام اللعب (بالجهاز بس) — قبل الرسم حتى سطرها يطلع بالبطاقة */
  if(typeof streakBump === 'function') streakBump();
  const first = duelPlace(duelPlayer(duel.myKey)) === 1;
  /* احتفال الفوز: بس ضد ناس حقيقيين (التعادل على الأول ينحسب فوز — مثل السيرفر) */
  duel.fxDue = first && !duel.bot;
  duel.voteSig = '';
  duelScreen('duel-end');
  if(first) playTick(1180);
  if(ad) duelBreakAd();
  else {
    if(duel.role === 'guest') duelTrack();     // نخبّر صاحب الغرفة: خلصت وبلا إعلان (endr)
    duelMaybeWinFx();
  }
}

/* ============================ السكور والصداقة بالنهاية ============================
 *
 * كل لاعب يحفظ سكوره هو بس (من جهازه وبحسابه) — صاحب الغرفة ما يحفظ عن
 * أحد. السيرفر يقبله مرة وحدة لكل جولة ولكل حساب، ويحدّه (٠–١٤٠٠ = ٧ × ٢٠٠ —
 * لازم record-duel-cap.sql ينطبق قبل ما يندمج هذا الكود بـmain أو duel، لأن الويب
 * وصفحة الفريق ينشرون بالدمج نفسه ويلعبون بزيادة ١٠٠؛ قبله جان ١٠٥٠، المركز
 * ضمن عدد اللاعبين). إحصائيات بس: عدد الألعاب، المجموع، ومبارزات/فوز/أعلى
 * سكور — بلا كوينز. ويّا السكور يروح رمزي وخريطة البصمات (شوف «إثبات
 * المكان» فوق): رمز ما يطابق بصمة مكاني = BAD_PROOF، ومكاني محفوظ لحساب
 * ثاني بنفس المجموعة = SLOT_TAKEN. والحدود: مبارزة كل ١٥ ثانية (TOO_SOON
 * — نعيد مرة وحدة بعد ١٦)، و٣٠٠ خلال ٢٤ ساعة (TOO_MANY).
 *
 * بعدها نسأل السيرفر عن علاقتي بكل لاعب حفظ نفس الجولة بنفس الخريطة (نفس
 * مجموعتي — tajammo_duel_members):
 * يرجّع رقم اللاعب بالغرفة وحالته، وname («اسم الأصدقاء» حسب علاقتي بيه: صديقي
 * = اسمه الحالي؛ دزّلي طلب أو غريب = بس الاسم اللي وافق عليه المشرف بالضبط؛ حظر
 * بأي اتجاه = null)، وcan_report (ما بلّغت عليه بهاي الجولة)، وblocked_by_me —
 * بلا معرّف حساب أبداً. الاسم والبلاغ بس لجولة عمرها < ٢٤ ساعة (أقدم = null/false).
 * الأسماء تنرسم بشاشة النهاية بس (duelLabelHtml) — أثناء اللعب «لاعب N» دايماً.
 * سيرفر قديم (قبل names.sql) ما يرجّع هالمفاتيح: ولا اسم ولا 🚩 ولا 🚫، والصداقة
 * مثل قبل. واللي يحفظ (حتى لو متأخر) يدز «fr» لـ٠ فالباقين يرجعون يسألون
 * السيرفر ويلكونه.
 * «🚩 بلّغ» يفتح نافذة البلاغ (js/friends.js — openDuelReport) و«🚫 احظر» يحتاج تأكيد —
 * الثنين بالرقم (p_game_id + p_slot): السيرفر يحلّه لحساب داخل مجموعتي بس.
 * أي جواب يرجع متأخر (طلع، جولة ثانية بدت) نفحص gid قبل ما نغيّر الشاشة.
 */

function duelClearFrTimers(){
  duel.frTimers.forEach(t => clearTimeout(t));
  duel.frTimers = [];
  if(duel.frPoke){ clearTimeout(duel.frPoke); duel.frPoke = null; }
}

function duelResetRoundEnd(){
  duelClearFrTimers();
  if(duel.recTimer){ clearTimeout(duel.recTimer); duel.recTimer = null; }
  duel.rec = null;
  duel.members = {};
  duel.frBusy = {};
  duel.modBusy = {};
  duel.blockAsk = 0;
  duel.frMsg = '';
  duel.frTries = 0;
  duel.frPokes = 0;
  duel.frFetching = '';
  duel.frAgain = false;
}

/* نرسم شاشة النهاية بس إذا بعدنا عليها — ومو إذا نافذة الدخول مفتوحة
   (اللي يكتبه بيها صار يبقى بالرسم، بس ليش نرسمها وهو يكتب؛ لمن تنسد ترسم لحالها) */
function duelRenderEnd(){
  if(state.screen === 'duel-end' && !state.showAuthModal) render();
}

/* هاي الجولة بعدها معروضة؟ */
function duelIsCurrent(gid){
  return !!gid && duel.gid === gid && duel.phase === 'end';
}

/* نتيجتي: null إذا طلعت قبل النهاية (ماكو مركز) أو الجولة بلا رقم.
   players = عدد اللي بالخريطة (السيرفر يشترط نفس العدد). proof = عندي
   رمز، وبصمتي بالخريطة بمكاني هي بصمة رمزي، وبيها لاعبين اثنين على الأقل */
function duelMyResult(){
  const me = duelPlayer(duel.myKey);
  const place = duelPlace(me);
  if(!me || !place || !DUEL_GID_RE.test(duel.gid || '')) return null;
  /* خريطة قائمة البداية؛ وإذا ماكو (ما مرّينا بالبداية) من قائمة اللاعبين — نفس الناس */
  const map = Object.assign({}, (duel.roundMap && Object.keys(duel.roundMap).length) ? duel.roundMap : duelMapFrom(duel.players));
  const players = Object.keys(map).length;
  /* أقصى شي ممكن بهاي الجولة (١٤٠٠، أو ١٠٥٠ ويّا نسخة قديمة) */
  const score = Math.max(0, Math.min(duelRoundMax(), Math.round(Number(duel.scores[me.key]) || 0)));
  const proof = !!duel.nonce && !!duel.sh && map[String(me.slot)] === duel.sh
    && players >= DUEL_MIN_PLAYERS && players <= DUEL_MAX_PLAYERS;
  return { gid: duel.gid, slot: me.slot, score, place: Math.max(1, Math.min(place, players)), players,
           nonce: duel.nonce, map, at: Date.now(), proof, device: !!duel.nonce };
}

function duelStartRecord(){
  if(duel.bot) return;                         // احتياط: الكمبيوتر ما ينحفظ أبداً
  const res = duelMyResult();
  if(!res) return;
  if(!res.proof){
    /* الجهاز ما يدعم البصمة (crypto.subtle): ما نحفظ وما نطلّع شي — اللعب عادي.
       وإذا عندي رمز بس مكاني مو بالخريطة (القائمة وصلت ناقصة): رسالة هادئة */
    if(res.device) duel.rec = { gid: res.gid, status: 'error', msg: duelRecErrorText('NO_PROOF'), retry: null };
    return;
  }
  if(state.user && sb){ duelSaveResult(res); return; }
  /* مو مسجّل: نخلي النتيجة تنتظر — إذا سجّل خلال ١٥ دقيقة تنحفظ */
  duel.pending = res;
  duel.rec = { gid: res.gid, status: 'signin' };
}

async function duelSaveResult(res){
  if(!res) return;
  if(!sb || !state.user){
    duel.pending = res;
    if(duelIsCurrent(res.gid)){ duel.rec = { gid: res.gid, status: 'signin' }; duelRenderEnd(); }
    return;
  }
  if(duel.pending && duel.pending.gid === res.gid) duel.pending = null;
  if(!res.proof || !res.nonce || !res.map) return;    // بلا إثبات السيرفر يرفضه — ما نحاول
  const uid = state.user.uid;
  if(duelIsCurrent(res.gid)){ duel.rec = { gid: res.gid, status: 'saving' }; duelRenderEnd(); }
  try{
    const data = await tajammoRpc('tajammo_record_duel', {
      p_game_id: res.gid, p_slot: res.slot, p_score: res.score, p_place: res.place, p_players: res.players,
      p_nonce: res.nonce, p_map: res.map
    });
    const u0 = state.user;
    const before = u0 && u0.uid === uid ? { wins: u0.duelWins || 0, best: u0.duelBest || 0 } : null;
    duelApplyStats(uid, data);                     // حتى لو طلع من الشاشة — الأرقام صحيحة
    if(!duelIsCurrent(res.gid)) return;
    duel.rec = { gid: res.gid, status: 'saved', prog: duelProgress(before, data, res) };
    duelRenderEnd();
    /* انحفظ هسه (مو تكرار): نخبّر الكل «أحد حفظ» — اللي حفظوا قبلي يرجعون
       يسألون السيرفر، فيلكوني حتى لو سجّلت دخول متأخر */
    if(!(data && data.dup === true)) duelSend('fr', { to: 0 });
    duelFetchMembers(res.gid);
  }catch(e){
    const code = e && e.code;
    if(code === 'SIGNIN_REQUIRED'){
      /* الجلسة انتهت: ننتظر تسجيل الدخول من جديد */
      duel.pending = res;
      if(duelIsCurrent(res.gid)){ duel.rec = { gid: res.gid, status: 'signin' }; duelRenderEnd(); }
      return;
    }
    console.warn('مبارزة: تعذّر حفظ السكور', code);
    if(!duelIsCurrent(res.gid)) return;
    if(code === 'TOO_SOON' && !res.retried){
      /* آخر مبارزة انحفظتلي قبل أقل من ١٥ ثانية (جولة سريعة ورا جولة): نعيد
         مرة وحدة بعد ١٦ ثانية — بس إذا بعدني على بطاقة نهاية هاي الجولة */
      duel.rec = { gid: res.gid, status: 'error', msg: duelRecErrorText('TOO_SOON_WAIT'), retry: null };
      duelRenderEnd();
      if(duel.recTimer) clearTimeout(duel.recTimer);
      duel.recTimer = setTimeout(()=>{
        duel.recTimer = null;
        if(duelIsCurrent(res.gid) && state.screen === 'duel-end') duelSaveResult(Object.assign({}, res, { retried: true }));
      }, DUEL_TOO_SOON_RETRY_MS);
      return;
    }
    const canRetry = code === 'NETWORK' || code === 'OFFLINE';
    duel.rec = { gid: res.gid, status: 'error', msg: duelRecErrorText(code), retry: canRetry ? res : null };
    duelRenderEnd();
  }
}

function duelRecErrorText(code){
  switch(code){
    case 'TOO_SOON_WAIT': return '...آخر مبارزة انحفظتلك قبل ثواني — راح نحاول نحفظ هاي بعد شوية';
    case 'TOO_SOON':    return 'ما انحفظت هاي الجولة — آخر مبارزة انحفظتلك قبل ثواني';
    case 'SLOT_TAKEN':  return 'ما انحفظ سكورك — مكانك بهاي الجولة محفوظ لحساب ثاني';
    case 'BAD_INPUT':   return 'ما انحفظ سكورك — نتيجة الجولة مو مقبولة';
    case 'BAD_PROOF':   return 'ما انحفظ سكورك — ما كدرنا نتأكد من مكانك بهاي الجولة';
    case 'TOO_MANY':    return 'ما انحفظ سكورك — وصلت الحد اليومي للمبارزات المحفوظة';
    case 'NO_PROOF':    return 'سكور هاي الجولة ما ينحفظ — تكدر تلعب جولة ثانية عادي';
    default:            return 'تعذّر حفظ سكورك — تأكد من الإنترنت';
  }
}

/* (3.6) تقدّم ظاهر بالبطاقة بعد الحفظ: «فوزك رقم N» إذا فزت (عدد السيرفر زاد)،
   و«رقم قياسي جديد» إذا أحسن نتيجة إلك صارت هاي الجولة. الأرقام من رد السيرفر
   مقارنة باللي جان عندنا قبل الحفظ — بلا XP ولا مستويات ولا كوينات.
   التكرار (dup) أو رد ناقص = ولا سطر. أول نتيجة بحياته (القديمة ٠) مو «رقم قياسي» */
function duelProgress(before, data, res){
  if(!before || !data || typeof data !== 'object' || data.dup === true || !res) return null;
  const out = {};
  const wins = data.duel_wins, best = data.duel_best;
  if(res.place === 1 && typeof wins === 'number' && isFinite(wins) && wins > before.wins) out.wins = wins;
  if(typeof best === 'number' && isFinite(best) && before.best > 0 && best > before.best && res.score === best) out.best = best;
  return (out.wins || out.best) ? out : null;
}

/* أرقام الحساب من رد السيرفر (مو من حسابنا هنا) */
function duelApplyStats(uid, data){
  const u = state.user;
  if(!u || u.uid !== uid || !data || typeof data !== 'object') return;
  [['gamesPlayed', 'games_played'], ['totalPoints', 'total_points'], ['duelGames', 'duel_games'],
   ['duelWins', 'duel_wins'], ['duelBest', 'duel_best']].forEach(([k, s])=>{
    const v = data[s];
    if(typeof v === 'number' && isFinite(v)) u[k] = v;
  });
}

/* سجّل دخول (أو طلع) — من main.js. الـpresence يتحدّث (شارة «عنده حساب»)،
   والسكور اللي ينتظر ينحفظ إذا بعده بالوقت */
function duelOnAuthChanged(){
  duelTrack();
  /* طلع أو بدّل حساب: الأسماء انجابت لحساب ثاني (حسب أصدقاؤه وحظره) — تنمسح */
  if(!state.user || state.user.uid !== duel.namesUid){ duel.names = {}; duel.namesUid = ''; }
  const res = duel.pending;
  if(!res || !state.user || !sb) return;
  if(Date.now() - res.at > DUEL_PENDING_MS){ duel.pending = null; return; }
  duelSaveResult(res);
}

/* «اسم الأصدقاء» من السيرفر: نص بس، بلا رموز تحكم أو اتجاه، ١–٢٠ حرف — وإلا null */
function duelSafeName(v){
  if(typeof v !== 'string') return null;
  const s = v.replace(DUEL_NAME_STRIP_RE, '').trim();
  const n = Array.from(s).length;
  return (n >= 1 && n <= DUEL_NAME_MAX) ? s : null;
}

/* علاقتي بكل لاعب — كل اللي يجي من السيرفر نفحصه: رقم لاعب موجود (مو
   أنا)، حالة معروفة، ورقم طلب بشكل uuid. وname (نظيف أو null)، وcanReport
   (true بس إذا السيرفر كالها)، وblockedByMe: true/false من السيرفر، أو null إذا
   ما رجّعها (سيرفر قديم قبل names.sql — وقتها ولا «🚫» ولا «محظور») */
function duelSafeMembers(list){
  const out = {};
  if(!Array.isArray(list)) return out;
  const me = duelPlayer(duel.myKey);
  list.slice(0, DUEL_MAX_PLAYERS).forEach(m=>{
    if(!m || typeof m !== 'object') return;
    const slot = parseInt(m.slot, 10);
    if(!(slot >= 1 && slot <= DUEL_MAX_PLAYERS) || (me && slot === me.slot)) return;
    if(!duel.players.some(p => p.slot === slot)) return;
    if(DUEL_FR_STATUSES.indexOf(m.status) === -1) return;
    const req = (typeof m.request_id === 'string' && DUEL_UUID_RE.test(m.request_id)) ? m.request_id : null;
    if(m.status === 'incoming' && !req) return;
    out[slot] = {
      status: m.status,
      req: m.status === 'incoming' ? req : null,
      /* حظر بأي اتجاه = ولا اسم (السيرفر أصلاً يرجّع null — احتياط) */
      name: m.status === 'unavailable' ? null : duelSafeName(m.name),
      canReport: m.can_report === true,
      blockedByMe: typeof m.blocked_by_me === 'boolean' ? m.blocked_by_me : null
    };
  });
  return out;
}

/* الأسماء من آخر جواب للسيرفر ← duel.names (مفتاح اللاعب ← الاسم). تستبدل اللي قبلها
   كلها (حتى الاسم اللي انخفى — حظر، إيقاف، كلمة ممنوعة — يختفي) */
function duelSetNames(members){
  const names = {};
  Object.keys(members).forEach(s=>{
    const m = members[s];
    const p = duel.players.find(x => x.slot === parseInt(s, 10));
    if(p && m && m.name && p.key !== duel.myKey && !duelIsBot(p)) names[p.key] = m.name;
  });
  duel.names = names;
  duel.namesUid = state.user ? state.user.uid : '';
}

/* نغيّر علاقتي بلاعب (طلب، قبول، حظر...) بلا ما نضيّع الباقي (canReport، blockedByMe) */
function duelPatchMember(slot, patch){
  duel.members[slot] = Object.assign({ status: 'none', req: null, name: null, canReport: false, blockedByMe: null },
                                     duel.members[slot] || {}, patch);
  duel.memberSeq++;     // سؤال للسيرفر انطلق قبل هالتغيير ما يرجّع الحالة القديمة (duelFetchMembers)
}

/* انحظر منّي بهاي الشاشة؟ (طلب صداقة رجع جوابه بعد الحظر ما يكتب فوقه) */
function duelBlockedByMe(slot){
  const m = duel.members[slot];
  return !!m && m.blockedByMe === true;
}

/* انحظر (من «🚫 احظر» أو «احظره هم» بالبلاغ): ولا اسم بعد، والصف «محظور». الصداقة
   والطلبات انشالت بالسيرفر — شاشة الأصدقاء والعدد يتحدّثون */
function duelMarkBlocked(slot){
  const p = duel.players.find(x => x.slot === slot);
  if(p) delete duel.names[p.key];
  if(p) duelRxMute(p.key, true);   // وردود فعله ما تطلعلي بعد (لحد ما أطلع من الغرفة)
  duelPatchMember(slot, { status: 'unavailable', req: null, name: null, blockedByMe: true });
  if(typeof friendsInvalidate === 'function') friendsInvalidate();
}

async function duelFetchMembers(gid){
  if(!sb || !state.user || !duelIsCurrent(gid)) return;
  if(!duel.rec || duel.rec.gid !== gid || duel.rec.status !== 'saved') return;
  if(duel.frFetching === gid){ duel.frAgain = true; return; }
  duel.frFetching = gid;
  duel.frAgain = false;
  const uid = state.user.uid;
  const seq = duel.memberSeq;
  let list = null, code = '';
  try{ list = await tajammoRpc('tajammo_duel_members', { p_game_id: gid }); }
  catch(e){ code = (e && e.code) || 'NETWORK'; }
  if(duel.frFetching === gid) duel.frFetching = '';
  if(!duelIsCurrent(gid) || !state.user || state.user.uid !== uid) return;
  /* بالطريق حظرت أو دزّيت/قبلت طلب: الجواب يمكن انكتب قبلها (يرجّع الاسم و«🚫» للي توّه
     انحظر) — نهمله ونسأل من جديد */
  if(!code && seq !== duel.memberSeq){ duelFetchMembers(gid); return; }
  if(!code){
    const fresh = duelSafeMembers(list);
    /* «رفضت» نخليها لحد ما السيرفر يكول شي غير «none» — حتى ما يرجع
       زر «➕ صداقة» جنب اللي توّه رفضناه (والباقي — الاسم والبلاغ — من الجواب الجديد) */
    Object.keys(duel.members).forEach(s=>{
      if(duel.members[s].status !== 'declined') return;
      if(!fresh[s]) fresh[s] = duel.members[s];
      else if(fresh[s].status === 'none') fresh[s] = Object.assign({}, fresh[s], { status: 'declined', req: null });
    });
    duel.members = fresh;
    duelSetNames(fresh);
    /* اللي السيرفر يكول «إنت حاظره» ينسكّت لباقي الغرفة */
    Object.keys(fresh).forEach(s=>{
      if(fresh[s].blockedByMe !== true) return;
      const bp = duel.players.find(x => x.slot === parseInt(s, 10));
      if(bp) duelRxMute(bp.key, true);
    });
    duelRenderEnd();
  } else if(code === 'NOT_IN_GAME' || code === 'SIGNIN_REQUIRED'){
    return;                                        // ما نعيد — ما راح يتغير
  }
  if(duel.frAgain){ duel.frAgain = false; duelFetchMembers(gid); return; }
  duelScheduleMembersRetry(gid);
}

/* لاعبين عندهم حساب وبعدهم ما بانوا (يمكن سكورهم بعده دا ينحفظ) — نعيد
   نسأل كم مرة، وبعدها نوقف */
function duelScheduleMembersRetry(gid){
  if(duel.frTries >= DUEL_FR_RETRIES) return;
  const out = duelOut();
  const waiting = duel.players.some(p => p.key !== duel.myKey && !out[p.key] && p.acct && !duel.members[p.slot]);
  if(!waiting) return;
  duel.frTries++;
  duel.frTimers.push(setTimeout(()=>{
    if(state.screen === 'duel-end') duelFetchMembers(gid);
  }, DUEL_FR_RETRY_MS));
}

/* تنبيه (fr، رجعنا للتطبيق): نسأل السيرفر بعد لحظة — كذا تنبيه ورا بعض = سؤال واحد */
function duelPokeMembers(){
  if(duel.frPoke || duel.frPokes >= DUEL_FR_MAX_POKES) return;
  if(!duel.rec || duel.rec.status !== 'saved') return;
  duel.frPokes++;
  const gid = duel.gid;
  duel.frPoke = setTimeout(()=>{ duel.frPoke = null; duelFetchMembers(gid); }, 400);
}

/* لاعب بالغرفة دزّلي طلب (أو قبل طلبي). الرسالة بيها رقمي بس — ما نصدّقها،
   بس تنبّهنا نسأل السيرفر */
function duelOnFr(p){
  if(!p || p.round !== duel.round || duel.phase !== 'end' || !state.user) return;
  /* to = 0: «أحد حفظ سكوره هسه» (يمكن سجّل دخول متأخر) — نسأل السيرفر
     منو صار يبيّن. نفس التأخير والسقف مال باقي التنبيهات */
  if(p.to === 0){ duelPokeMembers(); return; }
  const me = duelPlayer(duel.myKey);
  if(!me || parseInt(p.to, 10) !== me.slot) return;
  if(typeof friendsInvalidate === 'function') friendsInvalidate();
  duelPokeMembers();
}

/* NAME_LOCKED (اسمي موقوف — السيرفر يفحصه قبل NAME_REQUIRED): رسالة
   «اسمك موقوف لأنه خالف الشروط» بس، بلا نافذة الاسم، ونعلّمه موقوف بشاشة
   الأصدقاء هم */
function duelOnNameLocked(uid){
  if(typeof friendsMarkLocked === 'function') friendsMarkLocked(uid);
  duel.frMsg = duelFrErrorText('NAME_LOCKED');
}

async function duelAddFriend(slot){
  const gid = duel.gid;
  const m = duel.members[slot];
  if(!state.user || !duelIsCurrent(gid) || duel.frBusy[slot] || !m || m.status !== 'none') return;
  const uid = state.user.uid;
  duel.frBusy[slot] = true;
  duel.frMsg = '';
  duelRenderEnd();
  try{
    const data = await tajammoRpc('tajammo_send_friend_request', { p_game_id: gid, p_slot: slot });
    if(!duelIsCurrent(gid)) return;
    /* حظرته وطلبي بالطريق: الحظر يمسح الطلبات بالسيرفر — الصف يبقى «محظور» */
    if(duelBlockedByMe(slot)) return;
    const st = data && data.status === 'friends' ? 'friends' : 'outgoing';
    duelPatchMember(slot, { status: st, req: null });
    duelSend('fr', { to: slot });
    if(st === 'friends' && typeof friendsInvalidate === 'function') friendsInvalidate();
  }catch(e){
    if(!duelIsCurrent(gid)) return;
    const code = e && e.code;
    /* اسمي موقوف: رسالة بس — ولا نافذة ولا إعادة */
    if(code === 'NAME_LOCKED'){ duelOnNameLocked(uid); return; }
    /* ما عنده «اسم الأصدقاء» بعد: يختاره، وبعدها نعيد نفس الطلب */
    if(code === 'NAME_REQUIRED'){ duelAskFriendName(gid, ()=> duelAddFriend(slot)); return; }
    if(code === 'UNAVAILABLE') duelPatchMember(slot, { status: 'unavailable', req: null });
    duel.frMsg = duelFrErrorText(code);
  }finally{
    if(duelIsCurrent(gid)){ delete duel.frBusy[slot]; duelRenderEnd(); }
  }
}

/* الطلب والقبول يحتاجون اسم يشوفه الثاني (السيرفر يرجّع NAME_REQUIRED).
   نافذة الاسم (js/friends.js) تنفتح فوق بطاقة النهاية، وبعد ما يحفظ الاسم
   نعيد الطلب — بس إذا بعدنا على نفس الجولة */
function duelAskFriendName(gid, retry){
  if(typeof friendsEnsureName !== 'function'){ duel.frMsg = duelFrErrorText('NAME_REQUIRED'); return; }
  /* صاحب الغرفة ضغط «جولة ثانية» وينتظر: نافذة الاسم (أو الشروط) تنسد لحالها أول ما
     تبدي الجولة وهو دا يكتب — فرسالة بس، ويرجع يضغط «➕ صداقة» بعدين */
  if(duel.againWait){ duel.frMsg = duelFrErrorText('NAME_REQUIRED'); return; }
  friendsEnsureName(()=>{ if(duelIsCurrent(gid) && state.screen === 'duel-end') retry(); }, 'duel');
}

async function duelAnswerFriend(slot, accept){
  const gid = duel.gid;
  const m = duel.members[slot];
  if(!state.user || !duelIsCurrent(gid) || duel.frBusy[slot] || !m || m.status !== 'incoming' || !m.req) return;
  const uid = state.user.uid;
  duel.frBusy[slot] = true;
  duel.frMsg = '';
  duelRenderEnd();
  let refetch = false;
  try{
    const data = await tajammoRpc('tajammo_respond_friend_request', { p_request_id: m.req, p_accept: !!accept });
    if(typeof friendsInvalidate === 'function') friendsInvalidate();
    if(!duelIsCurrent(gid)) return;
    if(duelBlockedByMe(slot)) return;              // حظرته والجواب بالطريق — يبقى «محظور»
    if(data && data.status === 'friends'){
      duelPatchMember(slot, { status: 'friends', req: null });
      duelSend('fr', { to: slot });
    } else {
      duelPatchMember(slot, { status: 'declined', req: null });
    }
  }catch(e){
    if(!duelIsCurrent(gid)) return;
    /* اسمي موقوف (بالقبول بس — الرفض يمشي): رسالة بس، والطلب يبقى ينتظر */
    if((e && e.code) === 'NAME_LOCKED'){ duelOnNameLocked(uid); return; }
    if(accept && (e && e.code) === 'NAME_REQUIRED'){
      duelAskFriendName(gid, ()=> duelAnswerFriend(slot, true));
      return;
    }
    duel.frMsg = duelFrErrorText(e && e.code);
    refetch = (e && e.code) === 'NOT_FOUND';      // انلغى أو انحظر — نشوف شنو صار
  }finally{
    if(duelIsCurrent(gid)){ delete duel.frBusy[slot]; duelRenderEnd(); }
  }
  if(refetch) duelFetchMembers(gid);
}

function duelFrErrorText(code){
  if(typeof friendErrorText === 'function') return friendErrorText(code);
  return 'تعذّر الاتصال — تأكد من الإنترنت وجرّب مرة ثانية.';
}

/* زر الصداقة جنب كل لاعب بالترتيب النهائي — مو جنبي، ومو جنب اللي طلع،
   وبس إذا سكوري انحفظ (السيرفر ما يسمح غير هيج أصلاً) */
function duelFrHtml(p){
  if(!duelEndRowOk(p)) return '';
  const m = duel.members[p.slot];
  const s = p.slot;
  if(duel.frBusy[s]) return `<span class="duel-fr"><span class="duel-fr-note">...</span></span>`;
  switch(m.status){
    case 'none':
      return `<span class="duel-fr"><button type="button" class="btn btn-ghost btn-sm" data-fr-add="${s}">➕ صداقة</button></span>`;
    case 'outgoing':
      return `<span class="duel-fr"><span class="duel-fr-note">⏳ انرسل</span></span>`;
    case 'incoming':
      return `<span class="duel-fr"><span class="duel-fr-note lead">يريد يضيفك لأصدقائه</span>
        <button type="button" class="btn btn-gold btn-sm" data-fr-yes="${s}">قبول</button>
        <button type="button" class="btn btn-ghost btn-sm" data-fr-no="${s}">رفض</button></span>`;
    case 'friends':
      return `<span class="duel-fr"><span class="duel-fr-note ok">✓ صديقك</span></span>`;
    case 'declined':
      return `<span class="duel-fr"><span class="duel-fr-note">رفضت الطلب</span></span>`;
    default:
      return '';                                   // unavailable: ولا شي
  }
}

/* الصف ببطاقة النهاية بيه أزرار (صداقة، بلاغ، حظر)؟ مو أنا، ومو اللي طلع، وبس إذا
   سكوري انحفظ والسيرفر رجّع اللاعب (يعني مسجّل وحفظ بنفس مجموعتي — الضيف بلا حساب
   والكمبيوتر ما يرجعون أبداً) */
function duelEndRowOk(p){
  if(!state.user || !p || p.key === duel.myKey || duelIsBot(p) || duelOut()[p.key]) return false;
  if(!duel.rec || duel.rec.gid !== duel.gid || duel.rec.status !== 'saved') return false;
  return !!duel.members[p.slot];
}

/* «🚩 بلّغ» و«🚫 احظر» جنب كل لاعب مسجّل بالترتيب النهائي (نفس شرط زر الصداقة):
   🚩 إذا السيرفر كال can_report (ما بلّغت عليه بهاي الجولة، والجولة < ٢٤ ساعة)؛
   🚫 إذا مو محظور منّي، وإلا «محظور». سيرفر قديم (blockedByMe = null) = ولا شي.
   «🚫» يطلب تأكيد بنفس الصف (مثل شاشة الأصدقاء — بلا confirm) */
function duelReportHtml(p){
  if(!duelEndRowOk(p)) return '';
  const m = duel.members[p.slot];
  const s = p.slot;
  if(duel.modBusy[s]) return `<span class="duel-mod"><span class="duel-fr-note">...</span></span>`;
  if(duel.blockAsk === s && m.blockedByMe === false){
    return `<span class="duel-mod duel-mod-ask">
      <span class="duel-fr-note lead">تحظر ${escapeHtml(duelLabelText(p))}؟ ما تشوفون أسماء بعض، وما يجمعكم البحث العشوائي (إذا الثنين مسجّلين دخول)، وما يكدر يرسلك طلب. تكدر تلغيه من 👥 أصدقائي.</span>
      <button type="button" class="btn btn-danger btn-sm" data-dm-yes="${s}">إي، احظره</button>
      <button type="button" class="btn btn-ghost btn-sm" data-dm-no="${s}">لا</button></span>`;
  }
  const parts = [];
  if(m.canReport) parts.push(`<button type="button" class="btn btn-ghost btn-sm" data-dm-report="${s}">🚩 بلّغ</button>`);
  if(m.blockedByMe === true) parts.push(`<span class="duel-fr-note duel-blocked">محظور</span>`);
  else if(m.blockedByMe === false) parts.push(`<button type="button" class="btn btn-ghost btn-sm" data-dm-block="${s}">🚫 احظر</button>`);
  return parts.length ? `<span class="duel-mod">${parts.join('')}</span>` : '';
}

/* «🚩 بلّغ»: نافذة البلاغ (js/friends.js) بالرقم — ويّا اسمه إذا چان يبين بالشاشة */
function duelOpenReport(slot){
  const p = duel.players.find(x => x.slot === slot);
  const m = duel.members[slot];
  if(!p || !m || !m.canReport || !duelEndRowOk(p) || typeof openDuelReport !== 'function') return;
  duel.blockAsk = 0;
  openDuelReport(duel.gid, slot, duelLabelText(p), duelShownName(p));
}

/* «🚫 احظر» ← تأكيد ← tajammo_duel_block (بالرقم). نجح = الاسم يختفي فوراً والصف «محظور» */
function duelAskBlock(slot, on){
  duel.blockAsk = on ? slot : 0;
  duelRenderEnd();
}

async function duelBlockPlayer(slot){
  const gid = duel.gid;
  const p = duel.players.find(x => x.slot === slot);
  const m = duel.members[slot];
  duel.blockAsk = 0;
  if(!p || !m || m.blockedByMe !== false || duel.modBusy[slot] || !duelEndRowOk(p) || !duelIsCurrent(gid)){ duelRenderEnd(); return; }
  const uid = state.user.uid;
  duel.modBusy[slot] = true;
  duel.frMsg = '';
  duelRenderEnd();
  try{
    await tajammoRpc('tajammo_duel_block', { p_game_id: gid, p_slot: slot });
    if(!duelIsCurrent(gid) || !state.user || state.user.uid !== uid) return;
    duelMarkBlocked(slot);
  }catch(e){
    if(!duelIsCurrent(gid)) return;
    duel.frMsg = typeof friendDuelModErrorText === 'function' ? friendDuelModErrorText(e && e.code, 'block') : duelFrErrorText(e && e.code);
  }finally{
    if(duelIsCurrent(gid)){ delete duel.modBusy[slot]; duelRenderEnd(); }
  }
}

/* نافذة البلاغ (js/friends.js) خلصت: «🚩» يختفي (بلاغ واحد بالجولة)، و«احظره هم» = محظور */
function duelOnReported(gid, slot, blocked){
  if(!duelIsCurrent(gid) || !duel.members[slot]) return;
  duelPatchMember(slot, { canReport: false });
  if(blocked) duelMarkBlocked(slot);
  duelRenderEnd();
}

/* سطر حفظ السكور تحت الترتيب النهائي */
function duelRecHtml(){
  const r = duel.rec;
  if(!r || r.gid !== duel.gid) return '';
  if(r.status === 'signin'){
    /* فاز وهو بلا حساب: سطر قصير يوضّح شنو يضيع (بلا ضغط زايد) */
    const won = !duel.bot && duelPlace(duelPlayer(duel.myKey)) === 1;
    return `<div class="reward-line muted duel-rec">
      ${won ? '<div class="duel-prog-win">🏆 سجّل حسابك حتى ينحسب فوزك</div>' : ''}
      إذا تريد تسجّل سكورك وتضيف اللاعبين لقائمة أصدقائك، سجّل حسابك
      <div class="btn-row" style="justify-content:center; margin-top:10px;">
        <button type="button" class="btn btn-gold btn-sm" id="duel-signin">سجّل حسابك</button>
      </div></div>`;
  }
  if(r.status === 'saving') return `<div class="reward-line muted duel-rec">...جاري حفظ سكورك</div>`;
  if(r.status === 'saved'){
    const canAdd = Object.keys(duel.members).some(s => duel.members[s].status === 'none');
    const pg = r.prog;
    const prog = pg ? `<div class="duel-prog">${pg.wins ? `<div class="duel-prog-win">🏆 فوزك رقم ${duelNum(pg.wins)}</div>` : ''}${
      pg.best ? `<div class="duel-prog-best">أحسن نتيجة ${duelNum(pg.best)} — رقم قياسي جديد! 🏅</div>` : ''}</div>` : '';
    return `<div class="reward-line duel-rec">✓ انحفظ سكورك</div>${prog}
      ${canAdd ? '<div class="section-sub duel-rec-hint">اضغط «➕ صداقة» جنب اللاعب حتى تضيفه لأصدقائك</div>' : ''}`;
  }
  return `<div class="reward-line muted duel-rec">${escapeAttr(r.msg || '')}
    ${r.retry ? `<div class="btn-row" style="justify-content:center; margin-top:10px;">
      <button type="button" class="btn btn-ghost btn-sm" id="duel-rec-retry">حاول مرة ثانية</button></div>` : ''}</div>`;
}

/* ============================ لاعب عشوائي ============================
 * (الشرح كله فوق بأول الملف.) البحث يعيش بـduel.search، وكل دالة تتأكد إن
 * البحث اللي بيدها هو نفسه الحالي — الأجوبة اللي توصل متأخرة (بعد إلغاء
 * أو بحث جديد) تنهمل. والطلعة من الطابور ما تنبعث وطلب «انطابقت؟» بالطريق:
 * الإلغاء أو خلصة الوقت يأجّلوها لحد ما يرجع (duelSearchPoll يدزها) — حتى
 * السيرفر يوصله الطلب قبل الطلعة، مو بعدها.
 * مراحل البحث (s.phase): ad (ينتظر إعلان الدخول) ← searching (يسأل كل ثانيتين) ←
 * ending (خلص الوقت، دا نطلع من الطابور) ← none («ما لكينا أحد»)؛
 * أو error (بس أخطاء نت ١٠ ثواني، أو اتصالي بالغرفة فشل). أي وحدة منهن
 * «انطابقت» = نروح للغرفة. وجوّا searching (s.stage): strict (نفس الوقت بس) ←
 * offer (بعده نفس الوقت، وخيار «وسّع» على الشاشة) ← wide (كل الأوقات، إذا ضغط).
 * startedAt بداية البحث كله، وwideAt لحظة «وسّع» — البحث التلقائي بعد غرفة ما
 * زبطت ياخذهن من اللي قبله (و lost = كم غرفة ما زبطت).
 */

/* «🎲 العب ويّا لاعب عشوائي» من شاشة البداية: البنك، بعدين إعلان الدخول
   (نفس المهلة والفحص)، بعدين البحث */
async function duelRandom(){
  if(duel.busy) return;                          // ضغطتين ورا بعض = بحث واحد
  if(noInternet()){ duel.error = 'المبارزة تحتاج إنترنت'; render(); return; }
  duel.busy = true; duel.busyRandom = true; duel.error = ''; render();
  try{
    await ensureCategoryDatabase();
  }catch(e){
    duel.busy = false; duel.busyRandom = false;
    duel.error = 'تعذّر تحميل الأسئلة — تأكد من الإنترنت';
    render(); return;
  }
  /* صاحب الغرفة والكمبيوتر ياخذون الأسئلة من بنكي — لازم بيه كفاية */
  if(duelBuildQuestionsDryRun('general') < DUEL_Q_COUNT){
    duel.busy = false; duel.busyRandom = false;
    duel.error = 'ما بيه أسئلة كافية هسه — جرّب بعدين';
    render(); return;
  }
  if(state.screen === 'duel-home') await duelEntryAd();
  duel.busy = false; duel.busyRandom = false;
  if(state.screen !== 'duel-home') return;       // طلع من الشاشة وهو ينتظر
  duelSearchStart('', false);
}

function duelNewTicket(){
  const bytes = new Uint8Array(DUEL_TICKET_BYTES);
  try{ crypto.getRandomValues(bytes); }
  catch(e){ for(let n = 0; n < bytes.length; n++) bytes[n] = Math.floor(Math.random() * 256); }
  return duelHex(bytes);
}

/* شاشة البحث ويّا بحث جديد بمرحلة phase: searching/ad (تذكرة جديدة وندوّر)،
   أو none/error (بلا طابور أصلاً — غرفة ما زبطت). carry: {since, lost, wideAt}
   من البحث اللي قبله (الثاني ما وصل) — نكمل بنفس المرحلة والوقت اللي بقى بدل
   بحث جديد. ترجع البحث، أو null إذا ماكو اتصال */
function duelSearchOpen(phase, note, carry){
  leaveDuel();                                   // غرفة قديمة («bye») أو بحث قديم (نطلع من الطابور)
  /* !sb بس، مو noInternet(): مرحلة 'error' هي شاشة «تعذّر الاتصال» اللي بيها
     «العب ضد الكمبيوتر» — لازم تطلع حتى لو الجهاز طفى النت بنص البحث.
     الدخول للعشوائي نفسه (duelRandom) يفحص noInternet() */
  if(!sb){ duel.error = 'المبارزة تحتاج إنترنت'; duelHome(); return null; }
  const now = Date.now();
  const startedAt = carry ? carry.since : now;
  const wideAt = (carry && carry.wideAt) || 0;
  /* secs: وقت السؤال اللي اختاره للعشوائي — أول شي نطابقه بس ويّا اللي اختار نفسه.
     stage: من وين نكمل (البحث التلقائي ممكن يكون فات الـ٢٠ ثانية أو وسّع قبل) */
  const s = { ticket: duelNewTicket(), startedAt, lost: carry ? carry.lost : 0,
              secs: duelClampSeconds(duel.randomSeconds), wideAt,
              stage: wideAt ? 'wide' : (now - startedAt >= duelStrictMs() ? 'offer' : 'strict'),
              phase, inflight: false, kick: false, errSince: 0, poll: null, deadline: null, strictEnd: null, tick: null };
  duel.search = s;
  duel.searchNote = note || '';
  duel.error = '';
  if(state.history[state.history.length - 1] !== 'duel-home') state.history.push('duel-home');
  duelScreen('duel-search');
  return s;
}

/* بحث جديد بتذكرة جديدة (أول مرة، «كمّل دوّر»، «حاول مرة ثانية»، «🎲 لاعب
   جديد»، أو الثاني ما وصل للغرفة). note: سطر صغير فوق. withAd: إعلان
   الدخول على شاشة البحث (من بطاقة النهاية — بنفس المهلة). carry: شوف فوق */
function duelSearchStart(note, withAd, carry){
  const s = duelSearchOpen(withAd ? 'ad' : 'searching', note, withAd ? null : carry);
  if(!s) return;
  if(withAd) duelSearchAfterAd(s); else duelSearchRun(s);
}

async function duelSearchAfterAd(s){
  await duelEntryAd(() => duel.search === s && state.screen === 'duel-search');
  if(duel.search !== s || s.phase !== 'ad') return;    // لغى وهو ينتظر
  s.phase = 'searching';
  s.startedAt = Date.now();
  render();
  duelSearchRun(s);
}

function duelSearchRun(s){
  duelSearchTimers(s);
  /* العداد: نغيّر الرقم بس، بلا ما نرسم الشاشة كلها */
  s.tick = setInterval(() => {
    const n = document.getElementById('duel-search-secs');
    if(n && duel.search === s) n.textContent = duelNum(duelSearchElapsed(s));
  }, 500);
  duelSearchPoll(s);
}

/* مؤقتات المرحلة: نهاية البحث (wide: ١٠ ثواني من «وسّع»؛ غيرها: البحث كله —
   ٣٠ ثانية)، وstrict ← offer بعد الـ٢٠ ثانية */
function duelSearchTimers(s){
  if(s.deadline){ clearTimeout(s.deadline); s.deadline = null; }
  if(s.strictEnd){ clearTimeout(s.strictEnd); s.strictEnd = null; }
  const now = Date.now();
  if(s.stage === 'wide'){
    s.deadline = setTimeout(() => duelSearchEnd(s), Math.max(0, duelWideMs() - (now - s.wideAt)));
    return;
  }
  s.deadline = setTimeout(() => duelSearchEnd(s), Math.max(0, duelSearchTotalMs() - (now - s.startedAt)));
  if(s.stage === 'strict') s.strictEnd = setTimeout(() => duelSearchOffer(s), Math.max(0, duelStrictMs() - (now - s.startedAt)));
}

/* العداد: ثواني البحث كله، وبعد «وسّع» من لحظة الضغط */
function duelSearchElapsed(s){
  return Math.max(0, Math.floor((Date.now() - (s.stage === 'wide' ? s.wideAt : s.startedAt)) / 1000));
}

/* خلصت الـ٢٠ ثانية وما لكينا أحد بنفس الوقت: نكمل ندوّر بنفس الوقت، ونعرض على
   نفس الشاشة «🔍 وسّع البحث لكل الأوقات» (أو الكمبيوتر) */
function duelSearchOffer(s){
  s.strictEnd = null;
  if(duel.search !== s || s.phase !== 'searching' || s.stage !== 'strict') return;
  s.stage = 'offer';
  render();
}

/* «🔍 وسّع البحث لكل الأوقات»: ١٠ ثواني جديدة بكل الأوقات (p_flex)، والطلب الجاي
   على طول (إذا واحد بالطريق: أول ما يرجع — طلب واحد بالمرة يبقى) */
function duelSearchWiden(s){
  if(duel.search !== s || s.phase !== 'searching' || s.stage === 'wide') return;
  s.stage = 'wide';
  s.wideAt = Date.now();
  duelSearchTimers(s);
  render();
  if(s.inflight){ s.kick = true; return; }
  if(s.poll){ clearTimeout(s.poll); s.poll = null; }
  duelSearchPoll(s);
}

function duelSearchClear(s){
  if(!s) return;
  if(s.poll){ clearTimeout(s.poll); s.poll = null; }
  if(s.deadline){ clearTimeout(s.deadline); s.deadline = null; }
  if(s.strictEnd){ clearTimeout(s.strictEnd); s.strictEnd = null; }
  if(s.tick){ clearInterval(s.tick); s.tick = null; }
}

/* رد السيرفر «انطابقت»: رقم غرفة بالشكل الصحيح ودور معروف — أي شي ثاني = null.
   secs: وقت السؤال اللي قرره السيرفر إذا من الخيارات، وإلا ٠ (ناخذ اختياري) */
function duelMatchOf(data){
  if(!data || typeof data !== 'object' || data.status !== 'matched') return null;
  if(typeof data.room !== 'string' || !DUEL_ROOM_RE.test(data.room)) return null;
  if(data.role !== 'host' && data.role !== 'guest') return null;
  return { room: data.room, role: data.role, secs: duelValidSeconds(data.secs) };
}

/* نطلع من الطابور — أفضل محاولة: الخطأ يرجع null */
function duelUnmatch(s){
  return tajammoRpc('tajammo_duel_unmatch', { p_ticket: s.ticket }).catch(() => null);
}

/* «انطابقت» وبعدنا على هذا البحث (يدوّر، يطلع من الطابور، أو على «ما لكينا
   أحد» أو الخطأ): نروح للغرفة. ترجع true إذا رحنا */
function duelSearchTake(s, data){
  const m = duelMatchOf(data);
  if(!m || duel.search !== s || state.screen !== 'duel-search') return false;
  if(['searching', 'ending', 'none', 'error'].indexOf(s.phase) === -1) return false;
  duelSearchClear(s);
  s.phase = 'matched';
  duel.search = null;                            // قبل ما تتبدّل الشاشة — وإلا duelCleanupIfLeft يطلّعنا من الطابور
  /* وقت البحث (ومرحلته) يمشي ويّانا للغرفة: إذا ما زبطت نكمل بيه (duelRandomLost) */
  const budget = { since: s.startedAt, lost: s.lost || 0, wideAt: s.stage === 'wide' ? s.wideAt : 0 };
  /* وقت السؤال: اللي قرره السيرفر (يمكن غير اللي اخترته إذا واحد منّا وسّع)،
     وإلا اللي اخترته */
  const secs = m.secs || s.secs;
  if(m.role === 'host') duelRandomHost(m.room, budget, secs); else duelRandomJoin(m.room, budget, secs);
  return true;
}

/* طلب «انطابقت؟» — واحد بالمرة، والجاي بعد ما يرجع هذا بثانيتين (أو على طول
   إذا وسّع وهذا بالطريق) */
async function duelSearchPoll(s){
  s.poll = null;
  if(duel.search !== s || s.phase !== 'searching' || s.inflight) return;
  s.inflight = true;
  s.kick = false;
  let data = null, failed = false;
  try{ data = await tajammoRpc('tajammo_duel_match', { p_ticket: s.ticket, p_ver: DUEL_PROTO_VER, p_secs: s.secs, p_flex: s.stage === 'wide' }); }
  catch(e){ failed = true; }
  s.inflight = false;
  if(duelSearchTake(s, data)) return;
  /* خلص الوقت والطلب بالطريق: duelSearchEnd أجّل الطلعة من الطابور لهنا */
  if(duel.search === s && s.phase === 'ending'){ duelSearchFinish(s); return; }
  if(s.phase === 'cancelled'){
    /* لغى والطلب بالطريق: الإلغاء أجّل الطلعة لهنا — هسه السيرفر وصله الطلب،
       فالطلعة توصل بعده ومحد يبقى ينتظرنا. أي رد غير «انطابقت» (حتى busy أو
       خطأ نت — ما ندري وصل لو لا). «انطابقت» بعد الإلغاء ما نكدر نسوي بيه شي:
       الثاني ينتظر ١٢ ثانية ويرجع يدوّر */
    if(!duelMatchOf(data)) duelUnmatch(s);
    return;
  }
  if(duel.search !== s || s.phase !== 'searching') return;
  const status = (!failed && data && typeof data === 'object') ? data.status : '';
  if(status === 'waiting' || status === 'busy'){
    /* السيرفر رد — النت شغّال. busy = الطابور مليان (ما انحطينا بيه): مو خطأ،
       نكمل نسأل بهدوء لحد ما يخلص الوقت وبعدها «ما لكينا أحد» ويّا
       الكمبيوتر — مو «تعذّر الاتصال — تأكد من الإنترنت» والنت زين */
    s.errSince = 0;
  } else {
    /* نت أو رد غريب: نكمل نحاول بهدوء — وإذا بس أخطاء ١٠ ثواني نكول «تعذّر الاتصال» */
    if(status === 'bad_input') s.ticket = duelNewTicket();   // ما يصير — احتياط
    if(!s.errSince) s.errSince = Date.now();
    else if(Date.now() - s.errSince >= duelMsOf('__duelSearchErrMs', DUEL_SEARCH_ERR_MS)){ duelSearchError(s); return; }
  }
  /* وسّع والطلب بالطريق: الجاي (بكل الأوقات) على طول */
  const wait = s.kick ? 0 : duelMsOf('__duelPollMs', DUEL_SEARCH_POLL_MS);
  s.kick = false;
  s.poll = setTimeout(() => duelSearchPoll(s), wait);
}

/* خلص وقت البحث: نطلع من الطابور. إذا طلب «انطابقت؟» بالطريق ننتظره يرجع
   أول (duelSearchPoll ينادي duelSearchFinish). نرسم على طول: خيار «وسّع»
   (والكمبيوتر) يختفي وتطلع «...لحظة» — لا يبقى زر ما يشتغل وعداد واكف لحد
   ما ترجع الطلبات (والنت البطيء ممكن يطوّلها) */
function duelSearchEnd(s){
  if(duel.search !== s || s.phase !== 'searching') return;
  s.phase = 'ending';
  duelSearchClear(s);
  render();
  if(!s.inflight) duelSearchFinish(s);
}

/* الطلعة من الطابور بنهاية الوقت: إذا السيرفر كال «انطابقت» بآخر لحظة نروح
   للغرفة، وإلا «ما لكينا أحد» */
async function duelSearchFinish(s){
  const data = await duelUnmatch(s);
  if(duelSearchTake(s, data)) return;
  if(duel.search !== s || s.phase !== 'ending') return;
  s.phase = 'none';
  /* «ندوّرلك على غيره» ما يصير فوق «ما لكينا أحد» */
  duel.searchNote = s.lost ? 'اللاعب الثاني ما وصل' : '';
  render();
}

function duelSearchError(s){
  s.phase = 'error';
  duelSearchClear(s);
  duelUnmatch(s).then(d => duelSearchTake(s, d));     // يمكن انحطينا بالطابور قبل ما يخرب النت
  render();
}

/* طلعة من البحث بأي طريقة (إلغاء، رجوع، شاشة ثانية، بحث جديد، الكمبيوتر): نوقف،
   وإذا جنا بالطابور نطلع منه. ما نرسم (ممكن انطلبت من داخل render) */
function duelSearchCancel(){
  const s = duel.search;
  if(!s) return;
  duel.search = null;
  duelSearchClear(s);
  const was = s.phase;
  s.phase = 'cancelled';
  /* ending/none/error: طلعنا من الطابور أصلاً (أو الطلعة بالطريق)؛ ad: بعد ما
     دخلناه. وإذا طلب «انطابقت؟» بالطريق: الطلعة بعد ما يرجع (duelSearchPoll) */
  if(was === 'searching' && !s.inflight) duelUnmatch(s);
}

/* الغرفة اللي انطابقنا بيها: ٢ لاعبين، أسئلة عامة، ووقت اللعبة (secs — من
   السيرفر أو اختياري). صاحب الغرفة يدزه برسالة البداية؛ الضيف ياخذه منها بعدين
   (مثل غرف الكود) */
function duelRandomRoom(room, budget, secs){
  duel.random = true;
  duel.room = room;
  duel.randomBudget = budget || null;
  duelStashHomePick();
  duel.section = 'general';
  duel.capacity = DUEL_RANDOM_CAPACITY;
  duel.qSeconds = duelClampSeconds(secs);
}

function duelRandomStill(room, role){
  return duel.random && duel.room === room && duel.role === role;
}

/* الغرفة العشوائية ما زبطت قبل ما تبدي — بلا إعلان:
   - self: اتصالي أنا بالغرفة فشل (القناة ما انفتحت) ← «تعذّر الاتصال» ويّا
     الكمبيوتر، مو «اللاعب الثاني ما وصل» ونرجع ندوّر ونفشل من جديد.
   - غيره (الثاني ما وصل، طلع، الغرفة بدت بلانا): نرجع ندوّر بتذكرة جديدة،
     بس بنفس وقت البحث ومرحلته — وإذا خلص، أو هاي ثاني غرفة ما زبطت، «ما لكينا
     أحد» ويّا الكمبيوتر على طول. وإلا واحد ينطابق ويّا الناس وما يدخل يخليهم
     يدوّرون للأبد بلا ما يطلعلهم الكمبيوتر */
function duelRandomLost(self){
  const b = duel.randomBudget;                   // قبل leaveDuel (duelSearchOpen) — تصفّره
  if(self){ duelSearchOpen('error', '', null); return; }
  if(!b){ duelSearchStart('اللاعب الثاني ما وصل — ندوّرلك على غيره', false); return; }
  const lost = b.lost + 1;
  /* وين جان يخلص البحث: ١٠ ثواني بعد «وسّع»، أو البحث كله إذا ما وسّع */
  const endsAt = b.wideAt ? b.wideAt + duelWideMs() : b.since + duelSearchTotalMs();
  if(lost >= DUEL_RANDOM_MAX_LOST || Date.now() >= endsAt){
    duelSearchOpen('none', 'اللاعب الثاني ما وصل', null);
    return;
  }
  duelSearchStart('اللاعب الثاني ما وصل — ندوّرلك على غيره', false, { since: b.since, lost, wideAt: b.wideAt || 0 });
}

/* انطابقنا وأنا صاحب الغرفة: مثل duelHost، بس بلا كود وبلا فحص «الكود
   محجوز» — الثاني ممكن يكون بالقناة قبلي، وهذا المتوقع */
async function duelRandomHost(room, budget, secs){
  duelEnterWait('host', '');
  duelRandomRoom(room, budget, secs);
  render();                                      // «لكينالك لاعب!» (مو «جاري فتح الغرفة»)
  await duelMakeProof();                         // رمز هاي الغرفة — قبل ما نعلن وجودنا
  if(!duelRandomStill(room, 'host') || state.screen !== 'duel-wait') return;    // لغى
  try{
    await duelSubscribe('r-' + room, 'host');
  }catch(e){
    if(duelRandomStill(room, 'host')) duelRandomLost(true);     // القناة ما انفتحت عندي
    return;
  }
  if(!duelRandomStill(room, 'host') || state.screen !== 'duel-wait') return;
  duel.players = [duelMyEntry(1)];
  duel.phase = 'waiting';
  /* الثاني ما وصل خلال ١٢ ثانية: نرجع ندوّر (البداية تمسح هذا المؤقت) */
  duelLater(duelMsOf('__duelRandomWaitMs', DUEL_RANDOM_WAIT_MS), () => {
    if(duelRandomStill(room, 'host') && duel.phase === 'waiting') duelRandomLost(false);
  });
  render();
  duelOnPresence();                              // إذا موجود هسه: ينضاف والغرفة تتعبى وتبدي
}

/* انطابقنا وأنا ضيف: مثل duelJoin بلا كود، ومهلة لقاء صاحب الغرفة أطول */
async function duelRandomJoin(room, budget, secs){
  duelEnterWait('guest', '');
  duelRandomRoom(room, budget, secs);
  render();
  await duelMakeProof();
  if(!duelRandomStill(room, 'guest') || state.screen !== 'duel-wait') return;
  let joined = false;
  /* خلصت المهلة: إذا قناتي بعدها ما انفتحت فالعلة عندي (نت، Realtime)، مو بالثاني */
  duelLater(duelMsOf('__duelRandomWaitMs', DUEL_RANDOM_WAIT_MS), () => {
    if(duelRandomStill(room, 'guest') && (duel.phase === 'connecting' || duel.phase === 'waiting')) duelRandomLost(!joined);
  });
  try{
    await duelSubscribe('r-' + room, 'guest');
  }catch(e){
    if(duelRandomStill(room, 'guest')) duelRandomLost(true);    // القناة ما انفتحت عندي
    return;
  }
  joined = true;
  if(!duelRandomStill(room, 'guest')) return;
  duelOnPresence();
}

/* ============================ ضد الكمبيوتر ============================
 * لعبة بالجهاز بس (شوف فوق): أنا صاحب الغرفة (١) والكمبيوتر (٢). نفس مجرى
 * الجولة (duelStartRound، duelHostAsk، الكشف، النهاية) — duelSend ما يدز شي،
 * وماكو قناة فماكو وجود ولا «طلع» ولا مهلة صاحب الغرفة.
 */
function duelBotStart(){
  leaveDuel();
  if(duelBuildQuestionsDryRun('general') < DUEL_Q_COUNT){
    duel.error = 'ما بيه أسئلة كافية هسه — جرّب بعدين';
    duelHome(); return;
  }
  duelStashHomePick();
  duel.bot = true;
  duel.role = 'host';
  duel.myKey = 'host-' + duelRandomKey();
  duel.section = 'general';
  duel.capacity = DUEL_RANDOM_CAPACITY;
  duel.qSeconds = duelClampSeconds(duel.randomSeconds);   // نفس الوقت اللي اختاره للعشوائي (و«جولة ثانية» تبقى عليه)
  duel.round = 0;
  duel.scores = {};
  duel.endReason = '';
  duel.error = '';
  duel.players = [duelMyEntry(1), { key: DUEL_BOT_KEY, slot: 2, look: duelSafeLook(null), acct: false }];
  if(state.history[state.history.length - 1] !== 'duel-home') state.history.push('duel-home');
  duelStartRound();                              // بلا إعلان
}

/* شكد شاطر الكمبيوتر بهاي الجولة: احتمال يجاوب صح بين DUEL_BOT_P */
function duelBotRollP(){
  return DUEL_BOT_P[0] + Math.random() * (DUEL_BOT_P[1] - DUEL_BOT_P[0]);
}

/* بعد شكد يجاوب الكمبيوتر (ملي ثانية): r من ٠ لـ١ ← نسبة من وقت السؤال بين
   DUEL_BOT_DELAY (١٥٪–٦٠٪)، بس مو أبكر من DUEL_BOT_MIN_MS، ودايماً قبل ما يخلص
   الوقت بـDUEL_BOT_EDGE_MS على الأقل (حتى بالـ٥ ثواني يلحك) */
function duelBotDelayMs(qMs, r){
  const ms = Math.round(qMs * (DUEL_BOT_DELAY[0] + r * (DUEL_BOT_DELAY[1] - DUEL_BOT_DELAY[0])));
  return Math.min(qMs - DUEL_BOT_EDGE_MS, Math.max(DUEL_BOT_MIN_MS, ms));
}

/* الكمبيوتر يجاوب بعد وقت عشوائي، صح باحتمال هاي الجولة، ونقاطه ووقته بنفس
   حساب اللاعب (١٠٠ + لحد ١٠٠ حسب الوقت اللي بقى — ضد الكمبيوتر الزيادة ١٠٠ دايماً).
   وقته = اللي مضى لمن جاوب (تأخيره المخطط)، فيطلع بالكشف مثل أي لاعب */
function duelBotPlan(i){
  const qMs = duelQMs();
  duelLater(duelMsOf('__duelBotMs', duelBotDelayMs(qMs, Math.random())), () => {
    if(!duel.bot || duel.phase !== 'question' || duel.i !== i) return;
    const q = duel.qs[i];
    if(!q) return;
    const right = Math.random() < duel.botP;
    const wrong = [0, 1, 2].filter(k => k !== q.c);
    const pick = right ? q.c : wrong[Math.floor(Math.random() * wrong.length)];
    const ms = duelElapsedMs();
    duelHostRecord(i, DUEL_BOT_KEY, pick, duelPtsFor(right, ms), ms);
  });
}

/* ============================ الشاشات ============================ */

function renderDuelHome(){
  const ready = bankIsReady();
  const sections = ready ? (CATEGORY_SECTIONS.list || []).filter(s => DUEL_SKIP_SECTIONS.indexOf(s.name) === -1) : [];
  const chips = [{ key: 'general', label: '🎲 عام' }]
    .concat(sections.map(s => ({ key: s.name, label: (s.emoji ? s.emoji + ' ' : '') + s.name })));
  if(chips.every(c => c.key !== duel.section)) duel.section = 'general';
  duel.capacity = duelClampCapacity(duel.capacity);
  duel.seconds = duelClampSeconds(duel.seconds);
  duel.randomSeconds = duelClampSeconds(duel.randomSeconds);
  /* خانات الوقت (٥/١٠/١٥/٢٠) — نفسها للعشوائي ولغرفة الكود، بس كل وحدة على اختيارها */
  const timeChips = cur => DUEL_TIME_CHOICES.map(n =>
    `<button type="button" class="setup-chip ${cur === n ? 'on' : ''}" data-s="${n}" role="radio" aria-checked="${cur === n}">${duelSecsText(n)}</button>`
  ).join('');

  const wrap = el(`<div>
    <div class="panel">
      <div class="section-title">⚔️ مبارزة</div>
      <div class="section-sub">ويّا لاعب عشوائي، أو ويّا أصدقائك بغرفة (لحد ${duelNum(DUEL_MAX_PLAYERS)})، كل واحد بموبايله. نفس ${duelNum(DUEL_Q_COUNT)} أسئلة بـ٣ خيارات، ووقت كل سؤال تختاره (من ${duelNum(DUEL_TIME_CHOICES[0])} لـ${duelSecsText(DUEL_TIME_CHOICES[DUEL_TIME_CHOICES.length - 1])}).
        الجواب الصح ياخذ نقاط، والأسرع ياخذ زيادة. تحتاج إنترنت.</div>
    </div>

    <div class="panel duel-random">
      <button class="btn btn-gold duel-random-btn" id="duel-random" ${duel.busy ? 'disabled' : ''}>${!duel.busyRandom ? '🎲 العب ويّا لاعب عشوائي' : duel.busyAd ? '...لحظة' : '...جاري تحميل الأسئلة'}</button>
      <div class="duel-time duel-random-time">
        <span>⏱️ وقت كل سؤال</span>
        <div class="setup-chips" id="duel-random-times" role="radiogroup" aria-label="وقت كل سؤال ويّا اللاعب العشوائي">${timeChips(duel.randomSeconds)}</div>
      </div>
      <div class="section-sub duel-random-note">ما عندك أحد هسه؟ نلكيلك لاعب أونلاين · أسئلة عامة · ${duelSecsText(duel.randomSeconds)} لكل سؤال · ${duelNum(1)} ضد ${duelNum(1)}</div>
    </div>

    <div class="panel">
      <div class="section-title" style="font-size:16px;">افتح غرفة</div>
      <div class="section-sub" style="margin-bottom:6px;">اختار نوع الأسئلة وعدد اللاعبين ووقت كل سؤال، وراح يطلعلك كود تدزه لأصدقائك</div>
      <div class="setup-chips" id="duel-sections">${chips.map(c =>
        `<button type="button" class="setup-chip ${duel.section === c.key ? 'on' : ''}" data-key="${escapeAttr(c.key)}">${escapeAttr(c.label)}</button>`
      ).join('')}</div>
      <div class="duel-cap">
        <span>عدد اللاعبين (وياك)</span>
        <div class="duel-cap-ctrl">
          <button type="button" class="btn btn-ghost btn-sm" id="duel-cap-minus" aria-label="أقل" ${duel.capacity <= DUEL_MIN_PLAYERS ? 'disabled' : ''}>−</button>
          <b class="display" id="duel-cap-n">${duelNum(duel.capacity)}</b>
          <button type="button" class="btn btn-ghost btn-sm" id="duel-cap-plus" aria-label="أكثر" ${duel.capacity >= DUEL_MAX_PLAYERS ? 'disabled' : ''}>+</button>
        </div>
      </div>
      <div class="duel-time">
        <span>⏱️ وقت كل سؤال (<b id="duel-time-n">${duelSecsText(duel.seconds)}</b>)</span>
        <div class="setup-chips" id="duel-times" role="radiogroup" aria-label="وقت كل سؤال">${timeChips(duel.seconds)}</div>
      </div>
      <div class="btn-row" style="margin-top:12px;">
        <button class="btn btn-gold" id="duel-host" ${duel.busy ? 'disabled' : ''}>${(!duel.busy || duel.busyRandom) ? 'افتح غرفة' : duel.busyAd ? '...لحظة' : '...جاري تحميل الأسئلة'}</button>
      </div>
    </div>

    <div class="panel">
      <div class="section-title" style="font-size:16px;">عندك كود؟</div>
      <div class="duel-join">
        <input type="text" id="duel-code-in" inputmode="numeric" maxlength="6" dir="ltr" placeholder="١٢٣٤" value="${escapeAttr(duel.joinInput)}"/>
        <button class="btn btn-gold" id="duel-join" ${duel.busy ? 'disabled' : ''}>${(duel.busy && !duel.busyRandom) ? '...' : 'ادخل'}</button>
      </div>
    </div>
    ${duel.error ? `<div class="section-sub duel-error">${escapeAttr(duel.error)}</div>` : ''}
  </div>`);

  wrap.querySelectorAll('#duel-sections .setup-chip').forEach(b => b.addEventListener('click', ()=>{
    duel.section = b.getAttribute('data-key'); duel.error = ''; render();
  }));
  wrap.querySelector('#duel-cap-minus').addEventListener('click', ()=>{ duel.capacity = duelClampCapacity(duel.capacity - 1); render(); });
  wrap.querySelector('#duel-cap-plus').addEventListener('click', ()=>{ duel.capacity = duelClampCapacity(duel.capacity + 1); render(); });
  wrap.querySelectorAll('#duel-times .setup-chip').forEach(b => b.addEventListener('click', ()=>{
    duel.seconds = duelClampSeconds(b.getAttribute('data-s')); render();
  }));
  wrap.querySelectorAll('#duel-random-times .setup-chip').forEach(b => b.addEventListener('click', ()=>{
    duel.randomSeconds = duelClampSeconds(b.getAttribute('data-s')); render();
  }));
  wrap.querySelector('#duel-random').addEventListener('click', ()=>{ partyAudio(); duelRandom(); });
  wrap.querySelector('#duel-host').addEventListener('click', ()=>{ partyAudio(); duelHost(); });
  const input = wrap.querySelector('#duel-code-in');
  input.addEventListener('input', e => { duel.joinInput = e.target.value; });
  input.addEventListener('keydown', e => { if(e.key === 'Enter'){ partyAudio(); duelJoin(); } });
  wrap.querySelector('#duel-join').addEventListener('click', ()=>{ partyAudio(); duelJoin(); });
  return wrap;
}

/* شاشة البحث عن لاعب عشوائي: يدوّر بنفس الوقت (ويّا عداد الثواني)، وبعد ٢٠
   ثانية نفس الشاشة ويّا «🔍 وسّع البحث» (أو الكمبيوتر)، يدوّر بكل الأوقات، «ما
   لكينا أحد» (الكمبيوتر أو نكمل)، أو «تعذّر الاتصال» (نعيد، أو الكمبيوتر — ما يحتاج نت) */
function renderDuelSearch(){
  const s = duel.search;
  /* الوقت اللي اختاره (البحث يحمله؛ والكمبيوتر يلعب بيه هم) */
  const mine = s ? s.secs : duelClampSeconds(duel.randomSeconds);
  const vs = `${duelNum(1)} ضد ${duelNum(1)}`;
  const note = duel.searchNote ? `<div class="section-sub duel-search-note">${escapeAttr(duel.searchNote)}</div>` : '';
  let wrap;
  if(s && s.phase === 'none'){
    wrap = el(`<div class="panel duel-search" style="text-align:center;">
      <div class="duel-search-icon" aria-hidden="true">🤷</div>
      <div class="section-title" style="justify-content:center;">ما لكينا أحد يلعب هسه</div>
      ${note}
      <div class="section-sub">تكدر تلعب ضد الكمبيوتر (${duelSecsText(mine)} لكل سؤال — النتيجة ما تنحسب بإحصائياتك)، أو نكمل ندوّر</div>
      <div class="btn-row duel-search-btns" style="justify-content:center;">
        <button class="btn btn-gold" id="duel-bot">🤖 العب ضد الكمبيوتر</button>
        <button class="btn btn-ghost" id="duel-search-more">كمّل دوّر</button>
        <button class="btn btn-ghost" id="duel-search-back">رجوع</button>
      </div>
    </div>`);
    wrap.querySelector('#duel-bot').addEventListener('click', ()=>{ partyAudio(); duelBotStart(); });
    wrap.querySelector('#duel-search-more').addEventListener('click', ()=> duelSearchStart('', false));
  } else if(s && s.phase === 'error'){
    wrap = el(`<div class="panel duel-search" style="text-align:center;">
      <div class="duel-search-icon" aria-hidden="true">📡</div>
      <div class="section-title" style="justify-content:center;">تعذّر الاتصال — تأكد من الإنترنت</div>
      <div class="section-sub">أو العب ضد الكمبيوتر — ما يحتاج إنترنت (النتيجة ما تنحسب بإحصائياتك)</div>
      <div class="btn-row duel-search-btns" style="justify-content:center;">
        <button class="btn btn-gold" id="duel-search-retry">حاول مرة ثانية</button>
        <button class="btn btn-ghost" id="duel-bot">🤖 العب ضد الكمبيوتر</button>
        <button class="btn btn-ghost" id="duel-search-back">رجوع</button>
      </div>
    </div>`);
    wrap.querySelector('#duel-search-retry').addEventListener('click', ()=> duelSearchStart('', false));
    wrap.querySelector('#duel-bot').addEventListener('click', ()=>{ partyAudio(); duelBotStart(); });
  } else if(s && s.phase === 'ad'){
    wrap = el(`<div class="panel duel-search" style="text-align:center;">
      <div class="duel-search-icon" aria-hidden="true">🎲</div>
      <div class="section-title" style="justify-content:center;">...لحظة</div>
      <div class="btn-row" style="justify-content:center;"><button class="btn btn-ghost" id="duel-search-back">إلغاء</button></div>
    </div>`);
  } else {
    /* يدوّر (أو بآخر لحظة يطلع من الطابور). بلا بحث أصلاً ما توصل هنا:
       duelCleanupIfLeft يوديه لشاشة البداية. offer: بعده يدوّر بنفس الوقت،
       والخيارات تحت العداد. ending: خلص الوقت وننتظر الطلعة من الطابور — «...لحظة»
       بلا عداد ولا خيارات (البحث واكف)، و«إلغاء» بس */
    const ending = !!s && s.phase === 'ending';
    const wide = !!s && s.stage === 'wide';
    const offer = !!s && s.stage === 'offer' && s.phase === 'searching';
    wrap = el(`<div class="panel duel-search" style="text-align:center;">
      <div class="duel-search-icon${ending ? '' : ' roll'}" aria-hidden="true">🎲</div>
      <div class="section-title" style="justify-content:center;">${ending ? '...لحظة' : wide ? '...ندوّر بكل الأوقات' : '...ندوّرلك على لاعب'}</div>
      ${ending ? '' : `<div class="duel-search-secs display" id="duel-search-secs">${duelNum(s ? duelSearchElapsed(s) : 0)}</div>`}
      ${note}
      <div class="section-sub duel-search-info">أسئلة عامة · ⏱️ ${wide ? 'الوقت يتحدد لمن نلكى لاعب' : duelSecsText(mine) + ' لكل سؤال'} · ${vs}</div>
      ${offer ? `<div class="duel-widen">
        <div class="duel-widen-title">ما لكينا أحد اختار ${duelSecsText(mine)} هسه</div>
        <div class="section-sub">نكمل ندوّر على ${duelSecsText(mine)}، أو وسّع البحث للي اختاروا وقت ثاني — وقت السؤال ممكن يطلع غيره</div>
        <div class="btn-row duel-search-btns" style="justify-content:center;">
          <button class="btn btn-gold" id="duel-widen">🔍 وسّع البحث لكل الأوقات</button>
          <button class="btn btn-ghost" id="duel-bot">🤖 العب ضد الكمبيوتر</button>
          <button class="btn btn-ghost" id="duel-search-cancel">إلغاء</button>
        </div>
      </div>` : `<div class="btn-row" style="justify-content:center;"><button class="btn btn-ghost" id="duel-search-cancel">إلغاء</button></div>`}
    </div>`);
    wrap.querySelector('#duel-search-cancel').addEventListener('click', duelHome);
    if(offer){
      wrap.querySelector('#duel-widen').addEventListener('click', ()=> duelSearchWiden(s));
      wrap.querySelector('#duel-bot').addEventListener('click', ()=>{ partyAudio(); duelBotStart(); });
    }
  }
  const back = wrap.querySelector('#duel-search-back');
  if(back) back.addEventListener('click', duelHome);
  return wrap;
}

/* ============================ ردود الفعل ============================
 *
 * زر «😀» يفتح قائمة صغيرة: ٦ إيموجي و٣ جمل كتبها فريقنا (DUEL_RX فوق). ضغطة وحدة
 * = ندز للغرفة **رقمها بس** (حدث rx: {round, from, r})، فتطلع فقاعة فوك مربعي عند
 * الكل ٢٫٥ ثانية وتختفي. ماكو كتابة أبداً، وما تنحفظ بأي مكان، وبلا صوت.
 * - ماكو نص يمشي بالشبكة: المستلم يطلّع النص من قائمته هو (textContent)، ورقم ما
 *   يعرفه أو أي شي غريب = يتجاهله. فحتى تطبيق معدّل ما يكدر يطلّع كلمة عند أحد.
 * - النسخ القديمة (3.3–3.6) ما رابطة rx، فما يوصلها شي ولا يخرب عندها شي. وجودي يعلن
 *   look.rx = 1، والزر يطلع بس إذا لاعب ثاني موجود يعلنه (وإلا ما ندز شي).
 *   DUEL_PROTO_VER ما يتغير (البحث العشوائي ما ينقسم بين 3.6 و3.7).
 * - **مفتوحة طول اللعبة، حتى قبل ما أجاوب** (قرارين من صاحب التطبيق 2026-12-19 بعد التجربة
 *   على جهاز): چانت قبل الجواب الزر مقفول وردود الباقين تنرمى، بس بين اثنين الكشف يبدي أول
 *   ما الثاني يجاوب، فكل ردود الفعل چانت تنحصر بالكشف (٢٫٦ ثانية). هسه «اللي يريد يدز
 *   يدز» — والوقت يمشي عليه (نقاط السرعة). الفقاعة فوك مربع صاحبها بالشريط — ما تغطي
 *   الخيارات — واللي تشتته يسكّته بـ«🔇». الرد رقم من قائمتنا، فما يحمل الجواب. الزر يشعل
 *   ذهبي بعد ما أجاوب بس (تلميح، مو قفل).
 * - الحدود: بالمرسل (الزر يعدّ ٣-٢-١) وبالمستلم (الحد الحقيقي — المرسل ممكن معدّل)،
 *   وحد للغرفة كلها: from ممكن ينزوّر باسم لاعب ثاني ويتجاوز 🔇، بس يوكف بهذا.
 * - «🔇 سكّت» لكل لاعب لحد ما أطلع من الغرفة («🚫 احظر» يسكّته هم)، ومفتاح «ردود
 *   الفعل» بالجهاز، وزر إطفاء للكل من لوحة الإدارة (tajammo_app_gate_get ← rx).
 * - ماكو: ضد الكمبيوتر، «لكينالك لاعب!» (العشوائي قبل ما يبدي)، «طلع/انقطع»، ووقت الإعلان.
 * - صفحة الفريق تشوف وتسكّت بس، ما تدز: staff.js يبدّل duelRxCanSend.
 * - الفقاعات برّا #app (render يمسح #app): أثناء اللعب بطبقة تمشي ويّا الصفحة فوك مربع
 *   صاحبها بالشريط (ما تغطي الخيارات أبداً)، وبالانتظار والنتيجة بسطر ثابت تحت الشريط
 *   العلوي. وتاخذ الضغطة: ضغطة عليها تخفيها بس — «رجوع» والشعار يطلّعون من الغرفة.
 * التصميم كامل والأسباب: docs/reactions-design/design.md
 */

/* صفحة الفريق تبدّلها بـ() => false (staff/staff.js) — لازم تبقى function مو const،
   وكل طرق الإرسال تمر منها (duelRxBlocked) */
function duelRxCanSend(){ return true; }

/* ---- زر الإطفاء من لوحة الإدارة ----
   tajammo_app_gate_get يرجّع rx: false = مطفّية للكل. ماكو الحقل (سيرفر قبل
   rx-switch.sql) أو أي شي غير false = شغّالة. بالتطبيق appGateCheck (main.js) يقراه
   ويّا فحص التحديث؛ الويب وصفحة الفريق (بلا main.js) نسأل من هنا لمن تنفتح المبارزة
   أو ندخل غرفة، إذا آخر جواب أقدم من ١٠ دقايق. فشل (نت، مهلة، رد غريب) = نبقى على آخر
   جواب (بالبداية شغّالة) ونعيد نسأل بالمرة الجاية */
const duelRxRemote = { on: true, at: 0, busy: false, failAt: 0 };
const DUEL_RX_REMOTE_RETRY_MS = 60000;   // بعد فشل: نعيد نسأل بعد دقيقة، مو بكل فتحة
function duelRxSetRemote(v){
  duelRxRemote.at = Date.now();
  const on = v !== false;
  if(on === duelRxRemote.on) return;
  duelRxRemote.on = on;
  if(!on) duelRxStop();
  duelRxPaint();
  if(state.screen === 'duel-end') duelRenderEnd();   // أزرار «🔇 سكّت» جنب اللاعبين
}
function duelRxRemoteCheck(){
  if(duelRxRemote.busy) return;
  if(duelRxRemote.at && Date.now() - duelRxRemote.at < DUEL_RX_REMOTE_MS) return;
  if(duelRxRemote.failAt && Date.now() - duelRxRemote.failAt < DUEL_RX_REMOTE_RETRY_MS) return;
  if(typeof sb === 'undefined' || !sb || typeof sb.rpc !== 'function') return;
  duelRxRemote.busy = true;
  let timer = null;
  const late = new Promise(r => { timer = setTimeout(()=> r(null), DUEL_RX_REMOTE_WAIT_MS); });
  Promise.race([Promise.resolve().then(()=> sb.rpc('tajammo_app_gate_get')), late]).then(res=>{
    if(res && !res.error && res.data && typeof res.data === 'object' && !Array.isArray(res.data)){ duelRxRemote.failAt = 0; duelRxSetRemote(res.data.rx); }
    else duelRxRemote.failAt = Date.now();
  }).catch(()=>{ duelRxRemote.failAt = Date.now(); }).then(()=>{ clearTimeout(timer); duelRxRemote.busy = false; });
}

/* ---- مفتاح «ردود الفعل» بالجهاز (يبدي شغّال) ---- */
let duelRxOffMem = false;     // التخزين مقفول (متصفح خاص): نتذكره لحد ما تنسد الصفحة
function duelRxLocalOff(){
  try{ return localStorage.getItem(DUEL_RX_OFF_KEY) === '1'; }catch(e){ return duelRxOffMem; }
}
function duelRxSetLocalOff(off){
  duelRxOffMem = !!off;
  try{ if(off) localStorage.setItem(DUEL_RX_OFF_KEY, '1'); else localStorage.removeItem(DUEL_RX_OFF_KEY); }catch(e){}
  if(off) duelRxClearBubbles();       // اللي طالع هسه يختفي هم
}
function duelRxOn(){ return duelRxRemote.on && !duelRxLocalOff(); }

/* ---- وين ---- */
/* 'lane' = الانتظار بغرفة الكود والنتيجة (سطر ثابت فوك)، 'layer' = العد والسؤال والكشف
   (فوك المربعات)، '' = ماكو: الكمبيوتر، «لكينالك لاعب!»، طلع/انقطع، أو مو منّا */
function duelRxMode(){
  /* endReason: الغرفة خلصت عندي (صاحبها راح، انقطع الاتصال نهائياً...) — ماكو ردود فعل بعد */
  if(duel.bot || !duel.channel || !duel.role || duel.endReason) return '';
  if(!duelPlayer(duel.myKey) || duel.gone[duel.myKey]) return '';
  if(duel.phase === 'waiting')
    return (state.screen === 'duel-wait' && !duel.random && (duel.role === 'host' || duel.accepted)) ? 'lane' : '';
  if(duel.phase === 'end') return state.screen === 'duel-end' ? 'lane' : '';
  if(duel.phase === 'countdown' || duel.phase === 'question' || duel.phase === 'reveal')
    return state.screen === 'duel-play' ? 'layer' : '';
  return '';
}

/* لاعبين بالغرفة موجودين هسه ونسختهم تعرف ردود الفعل (غيري) */
function duelRxPeers(){
  return duelOthers().filter(o => o.rx && duelPlayer(o.key) && !duel.gone[o.key]);
}
/* لاعبين موجودين نسختهم قديمة — سطر «لاعب ٤ نسخته قديمة...» بالقائمة */
function duelRxOldPlayers(){
  return duelOthers().filter(o => !o.rx).map(o => duelPlayer(o.key))
    .filter(p => p && !duel.gone[p.key] && !duelIsBot(p)).sort((a, b) => a.slot - b.slot);
}

/* ---- الإرسال ---- */
/* ساعة الجهاز ممكن ترجع لورا (تصليح وقت): وقت محفوظ «بالمستقبل» نعتبره خلص، مو قفل لساعات */
function duelRxCoolLeft(){
  const since = Date.now() - duel.rx.sentAt;
  return since < 0 ? 0 : Math.max(0, DUEL_RX_GAP_MS - since);
}

/* وصلت حد العدّاد اللي يحسب هسه؟ ترجع الجملة اللي تطلع بالقائمة، أو '' */
function duelRxCap(){
  const x = duel.rx;
  if(duel.phase === 'waiting') return x.lobby >= DUEL_RX_LOBBY ? 'وصلت حد الانتظار (' + duelNum(DUEL_RX_LOBBY) + ')' : '';
  if(duel.phase === 'end') return x.end >= DUEL_RX_END ? 'وصلت حد شاشة النتيجة (' + duelNum(DUEL_RX_END) + ')' : '';
  if(x.perRound >= DUEL_RX_PER_ROUND) return 'وصلت حد هاي الجولة (' + duelNum(DUEL_RX_PER_ROUND) + ')';
  if((duel.phase === 'question' || duel.phase === 'reveal') && x.perQ >= DUEL_RX_PER_Q)
    return 'دزّيت ' + duelNum(DUEL_RX_PER_Q) + ' بهذا السؤال — بالسؤال الجاي تكدر';
  return '';
}

/* ليش ما نكدر ندز هسه؟ '' = نكدر. كل طرق الإرسال تمر من هنا */
function duelRxBlocked(){
  if(!duelRxCanSend()) return 'صفحة الفريق ما تدز ردود فعل';
  if(!duelRxRemote.on) return 'ردود الفعل موقفة هسه';
  if(duelRxLocalOff()) return 'ردود الفعل مطفّية بهذا الموبايل — تكدر تشغّلها من تحت';
  if(!duelRxMode()) return 'ماكو ردود فعل بهاي الشاشة';
  if(duel.inAd || duel.againWait) return 'لحظة، بعد الإعلان';
  if(!duel.channel || duel.channel.state !== 'joined') return 'ماكو اتصال هسه — لحظة وجرّب';
  if(!duelRxPeers().length) return 'ماكو أحد ثاني بالغرفة نسخته تشوف ردود الفعل';
  if(duelRxCoolLeft() > 0) return 'لحظة...';
  return duelRxCap();
}

function duelRxSend(r){
  if(!duelRxValid(r)) return false;
  if(duelRxBlocked()){ duelRxPaint(); return false; }
  const x = duel.rx;
  x.sentAt = Date.now();
  if(duel.phase === 'waiting') x.lobby++;
  else if(duel.phase === 'end') x.end++;
  else { x.perRound++; if(duel.phase !== 'countdown') x.perQ++; }
  duelSend('rx', { from: duel.myKey, r });        // = {round, from, r} — رقم بس
  duelRxClose();
  duelRxShow(duel.myKey, r, true);                 // ردّي يطلعلي هم (بحد ذهبي) — حتى أعرف إنه انرسل
  duelRxPaint();
  /* عدّ الزر (٣-٢-١) */
  for(let s = 1; s <= Math.ceil(DUEL_RX_GAP_MS / 1000); s++) duelRxLater(Math.min(s * 1000, DUEL_RX_GAP_MS) + 20, duelRxPaint);
  return true;
}

/* ---- الاستلام ---- */
/* الحد الحقيقي هنا: أي شي ما يمر من كل الشروط ينرمى بسكوت (ولا نرسم شي من الرسالة
   غير DUEL_RX[r] من قائمتنا) */
function duelOnRx(p){
  if(!duelRxOn()) return;
  if(Date.now() < duel.rx.pausedTill){
    if(duel.rx.pausedTill - Date.now() <= DUEL_RX_ROOM_PAUSE_MS) return;
    duel.rx.pausedTill = 0;                                      // الساعة رجعت لورا
  }
  if(!p || typeof p !== 'object' || p.round !== duel.round) return;
  const r = p.r;
  if(!duelRxValid(r)) return;
  const from = p.from;
  if(typeof from !== 'string' || !DUEL_KEY_RE.test(from) || from === duel.myKey) return;
  const pl = duelPlayer(from);
  if(!pl || duel.gone[from] || duel.rx.muted[from] || duelIsBot(pl)) return;
  if(duel.bot || duel.inAd || duel.endReason) return;
  if(['waiting', 'countdown', 'question', 'reveal', 'end'].indexOf(duel.phase) === -1) return;
  if(duel.phase === 'waiting' && duel.random) return;           // «لكينالك لاعب!»
  /* حتى لو بعدني أفكر بالسؤال: تطلع (شوف راس القسم) */
  /* من نفس اللاعب: وحدة كل ثانيتين و٢٠ بالجولة */
  const now = Date.now();
  const rec = duel.rx.recv[from] || (duel.rx.recv[from] = { at: 0, n: 0 });
  const since = now - rec.at;                                    // سالب = الساعة رجعت لورا
  if((since >= 0 && since < DUEL_RX_RECV_GAP_MS) || rec.n >= DUEL_RX_RECV_PER_ROUND) return;
  rec.at = now;
  rec.n++;
  /* الغرفة كلها: أكثر من max(٦، ٢ × الباقين) خلال ١٠ ثواني = نوقف ٣٠ ثانية ونشيل اللي طالع.
     «الباقين» من قائمة اللاعبين (بحدها)، مو من الوجود: اللي يعرف الكود يكدر يفتح اتصالات
     زايدة بالقناة ويكبّر العدد، فيرفع الحد ويدز باسم الباقين بلا ما يوكف */
  duel.rx.room = duel.rx.room.filter(t => t <= now && now - t < DUEL_RX_ROOM_WIN_MS);
  duel.rx.room.push(now);
  const others = duel.players.filter(o => o.key !== duel.myKey && !duel.gone[o.key]).length;
  if(duel.rx.room.length > Math.max(6, 2 * others)){
    duel.rx.pausedTill = now + DUEL_RX_ROOM_PAUSE_MS;
    duel.rx.room = [];
    duelRxClearBubbles();
    return;
  }
  if(duelOverlayOpen()) return;                                 // نافذة فاتحها — ما نطلّع شي فوكها
  duelRxShow(from, r, false);
}

/* ---- 🔇 سكّت ---- */
function duelRxMute(key, on){
  if(typeof key !== 'string' || !key) return;
  if(on === false){ delete duel.rx.muted[key]; return; }
  duel.rx.muted[key] = true;
  duel.rx.shown.filter(b => b.key === key).forEach(duelRxDropItem);
  delete duel.rx.glow[key];
  duelRxGlowPaint();
}
function duelRxToggleMute(key){
  if(!duelPlayer(key) || key === duel.myKey) return;
  duelRxMute(key, !duel.rx.muted[key]);
  if(duel.rx.open) duelRxDrawSheet();
  if(state.screen === 'duel-end') duelRenderEnd();
}

/* ---- المؤقتات (منفصلة عن duel.timers) ---- */
function duelRxLater(ms, fn){
  const t = setTimeout(()=>{ duel.rx.timers = duel.rx.timers.filter(x => x !== t); fn(); }, ms);
  duel.rx.timers.push(t);
}

/* القائمة تنسد والفقاعات والتوهج تختفي (زر الإطفاء، المفتاح، طلعة) */
function duelRxStop(){
  duelRxClose();
  duelRxClearBubbles();
}
/* طلعنا من الغرفة: كل شي يبدي من جديد بالغرفة الجاية */
function duelRxLeave(){
  duelRxStop();
  duel.rx.timers.forEach(t => clearTimeout(t));
  Object.assign(duel.rx, { muted: {}, sentAt: 0, perQ: 0, perRound: 0, lobby: 0, end: 0, recv: {}, room: [],
                           pausedTill: 0, glow: {}, shown: [], timers: [], open: false });
  const live = document.getElementById('duel-rx-live');
  if(live) live.textContent = '';
}

/* ---- الفقاعات ---- */
function duelRxBox(id, cls){
  let n = document.getElementById(id);
  if(!n){
    n = document.createElement('div');
    n.id = id;
    n.className = cls;
    n.setAttribute('aria-hidden', 'true');   // قارئ الشاشة يسمع من duel-rx-live (بهدوء، وبس برّا السؤال)
    document.body.appendChild(n);
  }
  return n;
}

function duelRxShow(key, r, mine){
  const p = duelPlayer(key);
  const mode = duelRxMode();
  if(!p || !mode) return;
  /* نفس اللاعب يبدّل فقاعته، وبالأكثر ٣ سوا (الأقدم تروح) */
  duel.rx.shown.filter(b => b.key === key).forEach(duelRxDropItem);
  while(duel.rx.shown.length >= DUEL_RX_MAX_ON_SCREEN) duelRxDropItem(duel.rx.shown[0]);
  const b = document.createElement('div');
  b.className = 'rx-bub' + (mine ? ' mine' : '') + (mode === 'lane' ? ' in-lane' : '');
  const face = document.createElement('span');
  face.className = 'rx-face';
  face.innerHTML = duelPFace(p, 24);                // الوجه من أرقام الأشكال اللي نعرفها بس (مثل الشريط)
  const who = document.createElement('span');
  who.className = 'who';
  who.textContent = duelLabelText(p);               // «لاعب ٢» / «أنت» — رقم بس، ماكو اسم
  const what = document.createElement('span');
  what.className = 'what' + (DUEL_RX_EMOJIS.indexOf(r) !== -1 ? ' emo' : '');
  what.textContent = DUEL_RX[r];                    // من قائمتنا بس
  const life = document.createElement('span');
  life.className = 'life';
  life.appendChild(document.createElement('i'));
  b.append(face, who, what, life);
  if(mode === 'layer'){
    const tail = document.createElement('span');
    tail.className = 'tail';
    b.appendChild(tail);
  }
  /* تاخذ الضغطة وتختفي بس — ما توصل للي تحتها */
  const item = { key, el: b, mode, timer: 0, mine: !!mine };
  const hide = e => { e.preventDefault(); e.stopPropagation(); duelRxDropItem(item); };
  b.addEventListener('click', hide);
  b.addEventListener('pointerdown', e => e.stopPropagation());
  (mode === 'lane' ? duelRxBox('duel-rx-lane', 'rx-lane') : duelRxBox('duel-rx-layer', 'rx-layer')).appendChild(b);
  item.timer = setTimeout(()=> duelRxDropItem(item), DUEL_RX_SHOW_MS);
  duel.rx.shown.push(item);
  if(mode === 'lane') duelRxPlaceLane(); else duelRxPlace(item);
  /* مربع اللي دزها يلمع وياها */
  if(!mine){
    duel.rx.glow[key] = Date.now() + DUEL_RX_SHOW_MS;
    duelRxGlowPaint();
    duelRxLater(DUEL_RX_SHOW_MS + 30, ()=> duelRxGlowPaint());
  }
  /* قارئ الشاشة: بهدوء، وأبداً وقت السؤال */
  if(duel.phase !== 'question'){
    const live = document.getElementById('duel-rx-live') || (()=>{
      const n = document.createElement('div');
      n.id = 'duel-rx-live';
      n.className = 'rx-live';
      n.setAttribute('aria-live', 'polite');
      document.body.appendChild(n);
      return n;
    })();
    live.textContent = duelLabelText(p) + ': ' + DUEL_RX[r];
  }
}

function duelRxDropItem(item){
  if(!item) return;
  clearTimeout(item.timer);
  if(item.el && item.el.parentNode) item.el.remove();
  duel.rx.shown = duel.rx.shown.filter(b => b !== item);
}
/* فقاعات الباقين والتوهج بس (فقاعتي تبقى لحد ما تخلص) */
function duelRxQuiet(){
  duel.rx.shown.filter(b => !b.mine).forEach(duelRxDropItem);
  duel.rx.glow = {};
  duelRxGlowPaint();
}
function duelRxClearBubbles(){
  duel.rx.shown.slice().forEach(duelRxDropItem);
  duel.rx.shown = [];
  duel.rx.glow = {};
  duelRxGlowPaint();
}

/* التوهج: حلقة فاتحة تنبض داخل المربع. ينرسم من الحالة (وكت ما يخلص) بتأخير سالب،
   فيكمل من نفس النقطة حتى لو الشاشة انرسمت من جديد */
function duelRxGlowPaint(root){
  const now = Date.now();
  (root || document).querySelectorAll('[data-pk]').forEach(n=>{
    const until = duel.rx.glow[n.getAttribute('data-pk')] || 0;
    if(until > now){
      n.style.setProperty('--rx-d', -(DUEL_RX_SHOW_MS - (until - now)) + 'ms');
      n.classList.add('rx-glow');
    } else if(n.classList.contains('rx-glow')){
      n.classList.remove('rx-glow');
      n.style.removeProperty('--rx-d');
    }
  });
}

/* أثناء اللعب: الفقاعة فوك مربع صاحبها (إحداثيات الصفحة — تمشي وياها). مربعه مخفي (الشريط
   يتمرر، أو تحت مربعي الثابت) = فوك طرف الشريط من جهته. وما تطلع فوك الشريط العلوي */
function duelRxPlace(item){
  if(!item || item.mode !== 'layer' || !item.el.isConnected) return;
  const strip = document.querySelector('#app .duel-rank');
  if(!strip){ item.el.style.visibility = 'hidden'; return; }
  item.el.style.visibility = '';
  const sr = strip.getBoundingClientRect();
  let chip = null;
  strip.querySelectorAll('.duel-chip[data-pk]').forEach(c => { if(c.getAttribute('data-pk') === item.key) chip = c; });
  let ax = sr.left + sr.width / 2, ay = sr.top;
  if(chip){
    const cr = chip.getBoundingClientRect();
    const cx = cr.left + cr.width / 2;
    const meChip = strip.querySelector('.duel-chip.me');
    const mr = (meChip && meChip !== chip) ? meChip.getBoundingClientRect() : null;
    const hidden = cx < sr.left || cx > sr.right || (mr && cx >= mr.left && cx <= mr.right);
    if(!hidden){ ax = cx; ay = cr.top; }
    else ax = cx < sr.left + sr.width / 2 ? sr.left + 22 : sr.right - 22;
  }
  const w = item.el.offsetWidth, h = item.el.offsetHeight;
  const vw = document.documentElement.clientWidth || window.innerWidth;
  const left = Math.max(6, Math.min(vw - w - 6, ax - w / 2));
  const tb = document.querySelector('#app .topbar');
  const floor = (tb && tb.getClientRects().length) ? tb.getBoundingClientRect().bottom + window.scrollY + 4 : 4;
  item.el.style.left = Math.round(left + window.scrollX) + 'px';
  item.el.style.top = Math.round(Math.max(floor, ay + window.scrollY - h - 6)) + 'px';
  const tail = item.el.querySelector('.tail');
  if(tail) tail.style.left = Math.round(Math.max(16, Math.min(w - 16, ax - left))) + 'px';
}

/* الانتظار والنتيجة: سطر ثابت بالنص، تحت الشريط العلوي (ويبقى ظاهر حتى لو نزل) */
function duelRxPlaceLane(){
  const lane = document.getElementById('duel-rx-lane');
  if(!lane) return;
  const tb = document.querySelector('#app .topbar');
  const b = (tb && tb.getClientRects().length) ? tb.getBoundingClientRect().bottom : 0;
  lane.style.top = 'max(calc(env(safe-area-inset-top) + 8px), ' + Math.round(b + 6) + 'px)';
}

/* بعد كل رسمة للمبارزة (المربعات تترتّب بالكشف)، وتمرير الشريط، وتغيير حجم الشاشة */
let duelRxRaf = 0;
function duelRxAfterRender(){
  if(duelRxRaf) return;
  const go = ()=>{ duelRxRaf = 0; duelRxReanchor(); };
  duelRxRaf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(go) : setTimeout(go, 16);
}
function duelRxReanchor(){
  const mode = duelRxMode();
  /* الشاشة تبدّلت (اللعب ← النتيجة، طلع...): اللي طالع من الشاشة القديمة يروح */
  duel.rx.shown.slice().forEach(b => { if(b.mode !== mode) duelRxDropItem(b); });
  if(duel.rx.open){
    const st = duelRxBtnState();
    /* نافذة انفتحت (دخول، بلاغ، اسم) أو إعلان أو الزر راح = تنسد */
    if(!st.show || st.locked || duelOverlayOpen() || !document.querySelector('#app .duel-rx-btn:not([hidden])')) duelRxClose();
    else duelRxDrawSheet();
  }
  duel.rx.shown.forEach(duelRxPlace);
  if(mode === 'lane') duelRxPlaceLane();
  const strip = document.querySelector('#app .duel-rank');
  if(strip && !strip.__rxScroll){
    strip.__rxScroll = true;
    strip.addEventListener('scroll', duelRxAfterRender, { passive: true });
  }
}
window.addEventListener('resize', ()=>{ if(duel.rx.shown.length || duel.rx.open) duelRxAfterRender(); });
window.addEventListener('scroll', ()=>{ if(duel.rx.open) duelRxPlaceSheet(); }, { passive: true });
document.addEventListener('keydown', e => { if(e.key === 'Escape' && duel.rx.open) duelRxClose(); });

/* ---- الزر ---- */
/* يطلع بس بالشاشات اللي بيها ردود فعل؛ مخفي (hidden) لحد ما أحد موجود نسخته تعرفه —
   duelRxPaint تبدّله بلا ما نرسم الشاشة. corner: بزاوية اللوحة (الانتظار والنتيجة) */
function duelRxBtnHtml(corner){
  if(!duelRxMode()) return '';
  return `<button type="button" class="duel-rx-btn${corner ? ' rx-corner' : ''}" aria-label="ردّ فعل" aria-haspopup="dialog" aria-expanded="false" hidden><span>😀</span></button>`;
}
/* اللوحة اللي بزاويتها الزر: مكان إله (العنوان ما يندس تحته) — بس إذا الزر ينرسم */
function duelRxHostCls(){ return duelRxMode() ? ' duel-rx-host' : ''; }
function duelRxBtnState(){
  const show = duelRxRemote.on && !!duelRxMode() && duelRxPeers().length > 0;
  /* مقفول بس وقت الإعلان. againWait: صاحب الغرفة ضغط «جولة ثانية» وينتظر إعلان لاعب ثاني —
     كلشي مقفول إلا «طلعة». (قبل الجواب مو مقفول — شوف راس القسم) */
  const locked = !!duel.inAd || !!duel.againWait;
  const cool = duelRxCanSend() ? duelRxCoolLeft() : 0;
  /* يشعل ذهبي بعد ما أجاوب (تلميح: هسه وكته) */
  const on = !locked && !cool && duel.phase === 'question' && duel.myPick !== null && duelRxCanSend() && duelRxOn();
  return { show, locked, cool, on };
}
function duelRxPaint(root){
  const st = duelRxBtnState();
  (root || document.getElementById('app') || document).querySelectorAll('.duel-rx-btn').forEach(b=>{
    const cool = !st.locked && st.cool > 0;
    b.hidden = !st.show;
    b.disabled = !st.show || st.locked || cool;     // المخفي مقفول هم (ما ينضغط بأي طريق)
    b.classList.toggle('locked', st.locked);
    b.classList.toggle('on', st.on);
    b.classList.toggle('cool', cool);
    if(cool) b.style.setProperty('--rx-c', -(DUEL_RX_GAP_MS - st.cool) + 'ms');
    const span = b.querySelector('span');
    if(span) span.textContent = cool ? duelNum(Math.ceil(st.cool / 1000)) : '😀';
    b.setAttribute('aria-label', st.locked ? 'ردّ فعل — بعد الإعلان'
      : cool ? 'ردّ فعل — انتظر' : 'ردّ فعل');
    b.setAttribute('aria-expanded', duel.rx.open ? 'true' : 'false');
  });
  /* القائمة تنسد بأي رسم (حتى لو الشاشة انرسمت من جديد)، وترتسم من جديد بالتلوين العام بس */
  if(duel.rx.open){
    if(!st.show || st.locked) duelRxClose();
    else if(!root) duelRxDrawSheet();
  }
}
/* الشاشة انرسمت: نربط الزر ونلوّنه، والتوهج، وبعد ما تنحط بالصفحة نرتّب الفقاعات */
function duelRxDecorate(root){
  if(!root) return root;
  root.querySelectorAll('.duel-rx-btn').forEach(b => b.addEventListener('click', e=>{
    e.preventDefault(); e.stopPropagation();
    if(duel.rx.open) duelRxClose(); else duelRxOpen();
  }));
  root.querySelectorAll('[data-rx-mute]').forEach(b => b.addEventListener('click', ()=> duelRxToggleMute(b.getAttribute('data-rx-mute'))));
  duelRxPaint(root);
  duelRxGlowPaint(root);
  duelRxAfterRender();
  return root;
}

/* ---- القائمة ---- */
function duelRxOpen(){
  const st = duelRxBtnState();
  if(!st.show || st.locked || (duelRxCanSend() && st.cool > 0) || duelOverlayOpen()) return;
  duel.rx.open = true;
  duelRxDrawSheet();
  duelRxPaint();
}
function duelRxClose(){
  duel.rx.open = false;
  ['duel-rx-sheet', 'duel-rx-scrim'].forEach(id=>{ const n = document.getElementById(id); if(n) n.remove(); });
  document.querySelectorAll('.duel-rx-btn').forEach(b => b.setAttribute('aria-expanded', 'false'));
}
function duelRxIsOpen(){ return !!duel.rx.open; }

/* «ما اخليك تفوز 😏» ← النص والإيموجي بالآخر (للقائمة بس) */
function duelRxSplit(t){
  const m = /^(.*\S)\s+(\S+)$/u.exec(t);
  return m ? [m[1], m[2]] : [t, ''];
}

function duelRxDrawSheet(){
  if(!duel.rx.open) return;
  if(!document.getElementById('duel-rx-scrim')){
    const scrim = document.createElement('div');
    scrim.id = 'duel-rx-scrim';
    scrim.className = 'rx-scrim';
    /* ضغطة برّا القائمة تسدها بس — ما توصل لـ«رجوع» أو الشعار */
    scrim.addEventListener('click', e=>{ e.preventDefault(); e.stopPropagation(); duelRxClose(); });
    document.body.appendChild(scrim);
  }
  const block = duelRxBlocked();
  const dis = block ? ' disabled' : '';
  const off = duelRxLocalOff();
  const emo = DUEL_RX_EMOJIS.filter(duelRxValid).map(i =>
    `<button type="button" class="rx-e" data-rx="${i}" aria-label="${escapeAttr(DUEL_RX[i])}"${dis}>${escapeHtml(DUEL_RX[i])}</button>`).join('');
  const phr = DUEL_RX_PHRASES.filter(duelRxValid).map(i=>{
    const [t, e] = duelRxSplit(DUEL_RX[i]);
    return `<button type="button" class="rx-p" data-rx="${i}"${dis}><span>${escapeHtml(t)}</span>${e ? `<span class="e">${escapeHtml(e)}</span>` : ''}</button>`;
  }).join('');
  /* note: ليش مقفولة (الحد، الاتصال...) — «لحظة» ما نكتبها (الزر يعدّ) */
  const note = block && block !== 'لحظة...' ? `<div class="rx-note">${escapeHtml(block)}</div>` : '';
  const mates = duel.players.filter(p => p.key !== duel.myKey && !duelIsBot(p) && !duel.gone[p.key]).sort((a, b) => a.slot - b.slot);
  const mute = mates.length ? `<div class="rx-mute"><span>🔇 سكّت:</span>${mates.map(p=>{
    const m = !!duel.rx.muted[p.key];
    return `<button type="button" class="rx-mchip${m ? ' on' : ''}" data-rx-mute="${escapeAttr(p.key)}" aria-pressed="${m}">${m ? '🔇 ' : ''}${escapeHtml(duelLabelText(p))}</button>`;
  }).join('')}</div>` : '';
  const olds = duelRxOldPlayers();
  const oldLine = olds.length ? `<div class="rx-old">${escapeHtml(olds.map(duelLabelText).join(' و'))} ${olds.length === 1
    ? 'نسخته قديمة، ما يشوف' : 'نسختهم قديمة، ما يشوفون'} ردود الفعل</div>` : '';
  const inner = `<span class="arrow" aria-hidden="true"></span>
    <div class="rx-body">
    <div class="rx-head"><b>ردّ فعل</b><span class="rx-hint">يطلع لكل اللي بالغرفة</span><button type="button" class="rx-x" id="duel-rx-x" aria-label="سد">✕</button></div>
    <div class="rx-emojis">${emo}</div>
    <div class="rx-phrases">${phr}</div>
    ${note}
    <div class="rx-sep"></div>
    ${mute}
    <div class="rx-off"><span>${off ? '🔕' : '🔔'} ردود الفعل <small>(${off ? 'مطفّية بهذا الموبايل' : 'شغّالة، وتنحفظ بهذا الموبايل'})</small></span>
      <button type="button" class="switch${off ? '' : ' on'}" id="duel-rx-switch" role="switch" aria-checked="${!off}" aria-label="ردود الفعل"><span class="knob"></span></button></div>
    ${oldLine}
    </div>`;
  /* نفس المحتوى (الوجود يتحدّث هواية، خصوصاً بالنتيجة) = نرتّب المكان بس — لو نبدّلها
     الضغطة اللي بلّشت على القديمة تضيع، والتركيز (الكيبورد/قارئ الشاشة) يطير */
  const old = document.getElementById('duel-rx-sheet');
  if(old && old.__rxSig === inner){ duelRxPlaceSheet(); return; }
  const oldBody = old && old.querySelector('.rx-body');
  const scrollTop = oldBody ? oldBody.scrollTop : 0;
  if(old) old.remove();
  const sheet = el(`<div class="rx-sheet" id="duel-rx-sheet" role="dialog" aria-label="ردّ فعل">${inner}</div>`);
  sheet.__rxSig = inner;
  sheet.addEventListener('click', e => e.stopPropagation());
  sheet.querySelector('#duel-rx-x').addEventListener('click', duelRxClose);
  sheet.querySelectorAll('[data-rx]').forEach(b => b.addEventListener('click', ()=> duelRxSend(parseInt(b.getAttribute('data-rx'), 10))));
  sheet.querySelectorAll('[data-rx-mute]').forEach(b => b.addEventListener('click', ()=> duelRxToggleMute(b.getAttribute('data-rx-mute'))));
  sheet.querySelector('#duel-rx-switch').addEventListener('click', ()=>{
    duelRxSetLocalOff(!duelRxLocalOff());
    duelRxDrawSheet();
    duelRxPaint();
  });
  document.body.appendChild(sheet);
  duelRxPlaceSheet();
  sheet.querySelector('.rx-body').scrollTop = scrollTop;
}

/* تنفتح تحت الزر، وتبقى فوك مكان الإعلان (٩٠ + ١٦)؛ إذا ما كفت تتمرر من داخلها.
   الزر نازل لتحت والمكان فوكه أكثر = تنفتح فوكه */
function duelRxPlaceSheet(){
  const sheet = document.getElementById('duel-rx-sheet');
  if(!sheet) return;
  const btn = document.querySelector('#app .duel-rx-btn:not([hidden])');
  if(!btn){ duelRxClose(); return; }
  const br = btn.getBoundingClientRect();
  const vh = window.innerHeight || document.documentElement.clientHeight;
  const below = vh - br.bottom - 8 - DUEL_RX_AD_PX - DUEL_RX_AD_GAP_PX;
  const above = br.top - 8 - 8;
  const up = below < 220 && above > below;
  const body = sheet.querySelector('.rx-body');
  sheet.classList.toggle('up', up);
  /* الطول على اللي يتمرر من داخل (.rx-body) — السهم برّاه وما ينكص */
  if(up){
    sheet.style.top = 'auto';
    sheet.style.bottom = Math.round(vh - br.top + 8) + 'px';
    if(body) body.style.maxHeight = 'calc(' + Math.round(above - 26) + 'px - env(safe-area-inset-top))';
  } else {
    sheet.style.bottom = 'auto';
    sheet.style.top = Math.round(br.bottom + 8) + 'px';
    if(body) body.style.maxHeight = 'calc(' + Math.round(Math.max(140, below) - 26) + 'px - env(safe-area-inset-bottom))';
  }
  const sr = sheet.getBoundingClientRect();
  const arrow = sheet.querySelector('.arrow');
  if(arrow) arrow.style.left = Math.round(Math.max(18, Math.min(sr.width - 18, br.left + br.width / 2 - sr.left))) + 'px';
}

/* «🔇 سكّت» جنب كل لاعب بالنتيجة (حتى الضيف — بلا حساب): بس إذا نسخته تعرف ردود الفعل
   وموجود، أو إذا مسكّت أصلاً (حتى يكدر يرجّعه) */
function duelRxMuteRowHtml(p){
  if(!duelRxRemote.on || duel.bot || duel.endReason || !p || p.key === duel.myKey || duelIsBot(p)) return '';
  const muted = !!duel.rx.muted[p.key];
  if(!muted && !duelRxPeers().some(o => o.key === p.key)) return '';
  return `<span class="duel-rxmod"><button type="button" class="btn btn-ghost btn-sm btn-mute${muted ? ' on' : ''}" data-rx-mute="${escapeAttr(p.key)}" aria-pressed="${muted}"${duel.againWait ? ' disabled' : ''}>${muted ? '🔇 مسكّت' : '🔇 سكّت'}</button>${muted ? '<span class="mute-note">ما تطلعلك ردوده</span>' : ''}</span>`;
}

/* مقاعد الغرفة: اللي دخلوا بأشكالهم، والفاضية «؟» لحد العدد */
function duelLobbyHtml(){
  const seats = [];
  duel.players.slice().sort((a, b) => a.slot - b.slot).forEach(p=>{
    seats.push(`<div class="duel-seat${p.key === duel.myKey ? ' me' : ''}" data-pk="${escapeAttr(p.key)}">
      ${duelPFace(p, 48)}
      <span class="duel-name">${duelLabelHtml(p)}</span>
      ${p.slot === 1 ? '<small class="duel-hosttag">صاحب الغرفة</small>' : duelTitleHtml(p.look)}
    </div>`);
  });
  for(let n = duel.players.length; n < duel.capacity; n++){
    seats.push(`<div class="duel-seat empty"><span class="avatar" style="--s:48px" aria-hidden="true">؟</span><span class="duel-name">ننتظر</span></div>`);
  }
  return `<div class="duel-lobby">${seats.join('')}</div>
    <div class="section-sub">${duelNum(duel.players.length)} من ${duelNum(duel.capacity)} لاعبين · ⏱️ ${duelSecsText(duelClampSeconds(duel.qSeconds))} لكل سؤال</div>`;
}

function renderDuelWait(){
  duelRxAfterRender();       // ردود الفعل: «لكينالك لاعب!» و«جاري فتح الغرفة» بلاها — اللي طالع يروح
  /* غرفة عشوائية: ماكو كود ولا «ابدأ هسه» — تبدي لحالها أول ما يوصل الثاني.
     الوقت الحقيقي مال اللعبة (من السيرفر) — إذا غير اللي اختاره (وسّع البحث)
     فهو وقت الثاني، ونكولها حتى ما يتفاجأ */
  if(duel.random){
    const secs = duelClampSeconds(duel.qSeconds);
    const theirs = secs !== duelClampSeconds(duel.randomSeconds);
    const w = el(`<div class="panel duel-search" style="text-align:center;">
      <div class="duel-search-icon" aria-hidden="true">🎲</div>
      <div class="section-title" style="justify-content:center;">لكينالك لاعب! 🎉</div>
      <div class="duel-random-secs" id="duel-random-secs">⏱️ ${duelSecsText(secs)} لكل سؤال${theirs ? ' <small>(وقت اللاعب الثاني)</small>' : ''}</div>
      <div class="section-sub">نجهّز المبارزة <span class="duel-dots"></span></div>
      <div class="btn-row" style="justify-content:center;"><button class="btn btn-ghost" id="duel-cancel">إلغاء</button></div>
    </div>`);
    w.querySelector('#duel-cancel').addEventListener('click', duelHome);
    return w;
  }
  if(duel.role === 'guest'){
    const w = el(`<div class="panel${duelRxHostCls()}" style="text-align:center;">
      ${duelRxBtnHtml(true)}
      <div class="section-title" style="justify-content:center;">${duel.accepted ? 'دخلت الغرفة ✓' : '...جاري الدخول للغرفة'}</div>
      <div class="duel-code" dir="ltr">${escapeAttr(duel.code)}</div>
      ${duel.accepted ? duelLobbyHtml() : ''}
      <div class="section-sub">${!duel.accepted ? 'لحظة...'
        : duel.hostMissingSince ? 'صاحب الغرفة طلع من التطبيق شوية — ننتظره يرجع <span class="duel-dots"></span>'
        : 'ننتظر صاحب الغرفة يبدي <span class="duel-dots"></span>'}</div>
      <div class="btn-row" style="justify-content:center;"><button class="btn btn-ghost" id="duel-cancel">إلغاء</button></div>
    </div>`);
    w.querySelector('#duel-cancel').addEventListener('click', duelHome);
    return duelRxDecorate(w);
  }
  if(duel.phase === 'connecting' || !duel.code){
    const w = el(`<div class="panel" style="text-align:center;">
      <div class="section-title" style="justify-content:center;">...جاري فتح الغرفة</div>
      <div class="btn-row" style="justify-content:center;"><button class="btn btn-ghost" id="duel-cancel">إلغاء</button></div>
    </div>`);
    w.querySelector('#duel-cancel').addEventListener('click', duelHome);
    return w;
  }
  const share = 'تعال نتبارز بتجمّع ⚔️ افتح «مبارزة» واكتب الكود: ' + duel.code;
  const canStart = duel.players.length >= DUEL_MIN_PLAYERS;
  const wrap = el(`<div class="panel${duelRxHostCls()}" style="text-align:center;">
    ${duelRxBtnHtml(true)}
    <div class="section-title" style="justify-content:center;">دزّ الكود لأصدقائك</div>
    <div class="duel-code" dir="ltr">${escapeAttr(duel.code)}</div>
    ${duelLobbyHtml()}
    <div class="section-sub">${canStart ? 'تكدر تبدي هسه، أو تنتظر تتعبى الغرفة' : 'ننتظر أصدقائك يدخلون الكود <span class="duel-dots"></span>'}</div>
    <div class="btn-row" style="justify-content:center; margin-top:8px;">
      <button class="btn btn-gold" id="duel-start" ${canStart ? '' : 'disabled'}>ابدأ هسه</button>
      <button class="btn btn-ghost" id="duel-copy">انسخ الكود</button>
      <a class="btn btn-ghost" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(share)}">شارك بالواتساب</a>
      <button class="btn btn-ghost" id="duel-cancel">إلغاء</button>
    </div>
  </div>`);
  wrap.querySelector('#duel-start').addEventListener('click', duelHostStartNow);
  wrap.querySelector('#duel-copy').addEventListener('click', e => copyTextToClipboard(duel.code, e.currentTarget));
  wrap.querySelector('#duel-cancel').addEventListener('click', duelHome);
  return duelRxDecorate(wrap);
}

/* شريط الترتيب فوق السؤال: كل لاعب بوجهه ونقاطه، الأعلى أول */
function duelRankStrip(){
  const out = duelOut();
  /* data-pk: مفتاح اللاعب — ردود الفعل تلكه مربعه (الفقاعة والتوهج). مو data-k: ذاك رقم الخيار */
  const strip = `<div class="duel-rank" role="list">${duelRanking().map(p => { const pl = duelPlace(p); return `
    <div class="duel-chip${p.key === duel.myKey ? ' me' : ''}${out[p.key] ? ' gone' : ''}" role="listitem" data-pk="${escapeAttr(p.key)}">
      <span class="duel-chip-pos">${pl ? duelNum(pl) : '–'}</span>
      ${duelPFace(p, 30)}
      <span class="duel-chip-txt"><span class="duel-name">${duelLabelHtml(p)}${out[p.key] ? ' · طلع' : ''}</span>
        <b class="display">${duelNum(duel.scores[p.key] || 0)}</b></span>
    </div>`; }).join('')}</div>`;
  /* زر «😀» بآخر الشريط (يسار) — بس إذا هاي الشاشة بيها ردود فعل */
  const btn = duelRxBtnHtml(false);
  return btn ? `<div class="duel-rank-row">${strip}${btn}</div>` : strip;
}

/* بالكشف: نقاط ووقت كل لاعب بهذا السؤال — اللي جاوب صح أول (الأسرع قبل)، بعدها
   الغلط، وآخر شي اللي ما جاوب. الوقت بس إذا وصل (ms) — لاعب أو صاحب غرفة بنسخة
   قديمة ما يدزه، فما يطلع إله وقت (ما نخمّنه من النقاط). حبوب صغيرة تلف لسطر
   ثاني، فحتى ١٠ لاعبين يبينون بشاشة موبايل صغير بلا تمرير بالعرض.
   ترتيب الصح بالنقاط (الأكثر أول): بنفس الجولة الكل بنفس الزيادة والنقاط من نفس
   ساعة الوقت، فالنقاط الأكثر = الأسرع — حتى للي ماكو عنده ms (نسخة قديمة). وبعدها
   بالوقت، وبعدها برقم اللاعب */
function duelRevealListHtml(picks){
  const rank = a => a.pick < 0 ? 2 : a.pts > 0 ? 0 : 1;
  const msOf = a => typeof a.ms === 'number' ? a.ms : Infinity;
  const rows = duel.players.filter(p => picks[p.key]).map(p => ({ p, a: picks[p.key] }));
  rows.sort((x, y) => (rank(x.a) - rank(y.a)) ||
    (rank(x.a) === 0 ? y.a.pts - x.a.pts : 0) ||
    (msOf(x.a) - msOf(y.a)) || (x.p.slot - y.p.slot));
  if(!rows.length) return '';
  return `<div class="duel-rv" role="list">${rows.map(({ p, a }) => {
    const me = p.key === duel.myKey;
    /* الوقت بين قوسين وبلون أهدأ: «+١٤٢ (١٫٥ ث)». مو «·» — بخط Tajawal الصفر «٠»
       نقطة، فـ«+٢٠٠ · ٠٫٥» چانت تنقرا صف نقاط */
    const secs = typeof a.ms === 'number'
      ? `<span class="duel-rv-t"> (${duelSecsTenths(a.ms)})</span>` : '';
    const res = a.pick < 0 ? (me ? 'ما لحقت' : 'ما جاوب')
      : a.pts > 0 ? '+' + duelNum(a.pts) + secs
      : '✗' + secs;
    const cls = a.pick < 0 ? 'none' : a.pts > 0 ? 'ok' : 'bad';
    return `<span class="duel-rv-item ${cls}${me ? ' me' : ''}" role="listitem">${duelPFace(p, 20)}
      <span class="duel-rv-name">${duelLabelHtml(p)}</span><b class="duel-rv-res">${res}</b></span>`;
  }).join('')}</div>`;
}

/* صاحب الغرفة: كم واحد من الموجودين جاوب على السؤال الحالي */
function duelAnsweredText(){
  const a = duel.answers[duel.i] || {};
  const act = duelActivePlayers();
  return 'جاوبوا ' + duelNum(act.filter(p => a[p.key]).length) + ' من ' + duelNum(act.length);
}

/* الترتيب النهائي: ميداليات حسب المركز (المتعادلين نفس الميدالية) وتاج
   للأول؛ اللي طلع آخر القائمة بلا مركز. withFr: أزرار الصداقة (شاشة النهاية بس) */
function duelRankListHtml(withFr){
  const medals = ['🥇', '🥈', '🥉'];
  const out = duelOut();
  return `<div class="duel-ranklist">${duelRanking().map(p => { const pl = duelPlace(p); return `
    <div class="duel-rankrow${p.key === duel.myKey ? ' me' : ''}${out[p.key] ? ' gone' : ''}" data-pk="${escapeAttr(p.key)}">
      <span class="duel-rankpos">${pl ? (medals[pl - 1] || duelNum(pl)) : '–'}</span>
      <span class="duel-face">${duelPFace(p, 40)}${pl === 1 ? '<i class="duel-crown" aria-hidden="true">👑</i>' : ''}</span>
      <span class="duel-rankname"><span>${duelLabelHtml(p)}${out[p.key] ? ' · طلع' : ''}</span>${duelTitleHtml(p.look)}${withFr ? duelFrHtml(p) + duelReportHtml(p) + duelRxMuteRowHtml(p) : ''}</span>
      <b class="display">${duelNum(duel.scores[p.key] || 0)}</b>
    </div>`; }).join('')}</div>`;
}

function renderDuelPlay(){
  duelRxAfterRender();       // ردود الفعل: الفقاعات تلحك مربعاتها (أو تروح إذا الشاشة ما بيها)
  if(duel.phase === 'left'){
    const wrap = el(`<div class="panel" style="text-align:center;">
      <div class="section-title" style="justify-content:center;">${escapeAttr(duel.endReason || 'انتهت المبارزة')}</div>
      ${duel.players.length ? duelRankListHtml() : ''}
      <div class="btn-row" style="justify-content:center;">
        ${duel.random ? '<button class="btn btn-gold" id="duel-next">🎲 لاعب جديد</button>' : ''}
        <button class="btn ${duel.random ? 'btn-ghost' : 'btn-gold'}" id="duel-new">مبارزة جديدة</button>
        <button class="btn btn-ghost" id="duel-hub">الرئيسية</button>
      </div>
    </div>`);
    const next = wrap.querySelector('#duel-next');
    if(next) next.addEventListener('click', ()=>{ partyAudio(); duelSearchStart('', true); });
    wrap.querySelector('#duel-new').addEventListener('click', duelHome);
    wrap.querySelector('#duel-hub').addEventListener('click', ()=>{ leaveDuel(); state.history = []; duelScreen('hub'); });
    return wrap;
  }

  if(duel.phase === 'countdown'){
    return duelRxDecorate(el(`<div>
      ${duelRankStrip()}
      <div class="panel" style="text-align:center;">
        <div class="section-sub">${duelNum(DUEL_Q_COUNT)} أسئلة · ${duelSecsText(duelClampSeconds(duel.qSeconds))} لكل سؤال · ${duel.bot ? 'ضد الكمبيوتر 🤖' : duelNum(duel.players.length) + ' لاعبين'}</div>
        <div class="duel-count display" id="duel-count">${duel.countdownLeft > 0 ? duelNum(duel.countdownLeft) : 'يلا!'}</div>
        <div class="section-sub">جهّز نفسك...</div>
      </div>
    </div>`));
  }

  const q = duel.qs[duel.i];
  if(!q || q.missing) return duelRxDecorate(el(`<div>${duelRankStrip()}<div class="panel"><div class="section-sub">...لحظة</div></div></div>`));
  const revealing = duel.phase === 'reveal' && duel.last && duel.last.i === duel.i;
  const picks = revealing ? duel.last.picks : {};
  const myPick = revealing ? (picks[duel.myKey] ? picks[duel.myKey].pick : duel.myPick) : duel.myPick;

  const optsHtml = q.o.map((txt, k)=>{
    let cls = 'duel-opt';
    if(revealing){
      if(k === q.c) cls += ' correct';
      else if(k === myPick) cls += ' wrong';
    } else if(k === myPick){
      cls += ' picked';
    }
    /* بالكشف: وجوه اللي اختاروا هذا الخيار */
    const who = revealing
      ? duel.players.filter(p => picks[p.key] && picks[p.key].pick === k)
          .map(p => `<span class="duel-picker${p.key === duel.myKey ? ' me' : ''}" title="${escapeAttr(duelLabelText(p))}">${duelPFace(p, 22)}</span>`).join('')
      : '';
    return `<button type="button" class="${cls}" data-k="${k}" ${myPick !== null || revealing ? 'disabled' : ''}>
      <span>${escapeAttr(txt)}</span>${who ? `<span class="duel-pickers">${who}</span>` : ''}</button>`;
  }).join('');

  let status = '';
  if(revealing){
    const m = picks[duel.myKey] || { pick: -1, pts: 0 };
    const correct = duel.players.filter(p => picks[p.key] && picks[p.key].pts > 0).length;
    const mine = m.pick === -1 ? 'ما لحقت ⏱️' : m.pts > 0 ? `صح ✓ +${duelNum(m.pts)}` : 'غلط ✗';
    /* « — » مو « · »: «+٢٠٠ · » چانت تنقرا «+٢٠٠٠» (الصفر نقطة بالخط) */
    status = `<div class="duel-status">${mine} — جاوبوا صح ${duelNum(correct)} من ${duelNum(Object.keys(picks).length)}</div>
      ${duelRevealListHtml(picks)}`;
  } else if(myPick !== null){
    status = `<div class="duel-status">${myPick === -1 ? 'خلص الوقت ⏱️' : 'تم ✓'} — ${duel.bot ? 'ننتظر الكمبيوتر' : 'ننتظر الباقين'}...
      ${duel.role === 'host' && !duel.bot ? `<br><small id="duel-answered">${duelAnsweredText()}</small>` : ''}</div>`;
  }

  const wrap = el(`<div>
    ${duelRankStrip()}
    <div class="panel duel-q">
      <div class="duel-meta">
        <span>سؤال ${duelNum(duel.i + 1)} من ${duelNum(duel.qs.length)}</span>
        <span class="duel-topic">${escapeAttr(q.topic || '')}</span>
        <span class="display" id="duel-secs">${revealing ? '' : duelNum(Math.ceil(Math.max(0, duelQMs() - (Date.now() - duel.qStartedAt)) / 1000))}</span>
      </div>
      <div class="duel-timetrack"><div class="duel-timebar" id="duel-timebar" style="width:${revealing ? 0 : Math.max(0, 100 - (Date.now() - duel.qStartedAt) * 100 / duelQMs())}%"></div></div>
      <div class="duel-text">${escapeAttr(q.t)}</div>
      <div class="duel-opts">${optsHtml}</div>
      ${status}
    </div>
  </div>`);
  wrap.querySelectorAll('.duel-opt').forEach(b => b.addEventListener('click', ()=> duelPick(parseInt(b.getAttribute('data-k'), 10))));
  return duelRxDecorate(wrap);
}

function renderDuelEnd(){
  const myPlace = duelPlace(duelPlayer(duel.myKey));
  const tiedTop = duel.players.filter(p => duelPlace(p) === 1).length > 1;
  const title = !myPlace ? 'انتهت المبارزة'
    : myPlace === 1 ? (tiedTop ? 'تعادل على المركز الأول! 🤝' : 'فزت! 🏆')
    : `طلعت بالمركز ${duelNum(myPlace)} 😅`;
  const canAgain = duelActivePlayers().length >= DUEL_MIN_PLAYERS;
  const oldText = () => `<div class="section-sub" style="width:100%;">${duel.endReason ? escapeAttr(duel.endReason)
        : (duel.random ? 'اللاعب الثاني يكدر يبدي جولة ثانية' : 'صاحب الغرفة يكدر يبدي جولة ثانية') + ' <span class="duel-dots"></span>'}</div>`;
  let againHtml = '', voteHint = '';
  if(duel.bot){
    /* ضد الكمبيوتر: مثل قبل بالضبط — تبدي فوراً */
    againHtml = `<button class="btn btn-gold" id="duel-again" ${canAgain && !duel.againWait ? '' : 'disabled'}>${duel.againWait ? '...لحظة' : canAgain ? 'جولة ثانية' : 'ما بقى لاعبين'}</button>`;
  } else if(duel.endReason){
    againHtml = oldText();                       // صاحب الغرفة طلع أو انقطع النت — ماكو جولة ثانية
  } else {
    /* «🔁 جولة ثانية» = صوت (شوف «الكل يصوّت» فوق) */
    const v = duelVoteState();
    duel.voteSig = [v.round, v.total, v.ready, v.waiting, v.mine ? 1 : 0, v.oldHost ? 1 : 0].join(',');
    if(v.oldHost){
      againHtml = oldText();                     // صاحب غرفة قديم: هو بس يبدي (مثل قبل)
    } else {
      const label = duel.againWait ? '...لحظة' : !canAgain ? 'ما بقى لاعبين'
        : !v.mine ? '🔁 جولة ثانية'
        : v.waiting > 0 ? `⏳ ينتظر ${duelNum(v.waiting)} من ${duelNum(v.total)}` : '...لحظة';
      againHtml = `<button class="btn btn-gold" id="duel-again" ${canAgain && !duel.againWait && !v.mine ? '' : 'disabled'}>${label}</button>`;
      /* صاحب الغرفة صوّت وأحد بعده ما ضغط: يكدر يبدي بلاه (لاعب ساكت ما يوكّف الغرفة) */
      if(duel.role === 'host' && v.mine && v.waiting > 0 && canAgain && !duel.againWait)
        againHtml += '<button class="btn btn-ghost btn-sm" id="duel-again-now">ابدأ هسه</button>';
      if(!v.mine && v.readyOthers > 0 && canAgain)
        voteHint = `<div class="section-sub duel-vote-hint">🔁 ${v.total === 2 ? 'اللاعب الثاني يريد'
          : duelNum(v.readyOthers) + ' من ' + duelNum(v.total) + ' يريدون'} جولة ثانية</div>`;
      /* الكل صوّتوا بس البداية وكفت على نافذة چان فاتحها صاحب الغرفة (duelRematchCheck):
         هذا الرسم جا من سدّها — نفحص بعده، مو بنصه */
      if(duel.rematchHeld && !duelOverlayOpen()){ duel.rematchHeld = false; setTimeout(duelRematchCheck, 0); }
    }
  }
  /* ضد الكمبيوتر: بلا حفظ ولا صداقة ولا «سجّل حسابك» — سطر يوضّح ليش.
     عشوائي: «🎲 لاعب جديد» (يطلع من الغرفة ويدوّر من جديد) */
  const nextHtml = duel.bot ? '<button class="btn btn-ghost" id="duel-bot-search">🎲 دوّر على لاعب</button>'
    : duel.random ? '<button class="btn btn-ghost" id="duel-next">🎲 لاعب جديد</button>' : '';
  const wrap = el(`<div class="panel${duelRxHostCls()}" style="text-align:center;">
    ${duelRxBtnHtml(true)}
    <div class="section-title" style="justify-content:center; font-size:24px;">${title}</div>
    ${duelRankListHtml(!duel.bot)}
    ${duel.bot ? '<div class="reward-line muted duel-bot-note">لعبت ضد الكمبيوتر — النتيجة ما تنحسب بإحصائياتك</div>' : duelRecHtml()}
    ${duel.frMsg && !duel.bot ? `<div class="section-sub duel-error">${escapeAttr(duel.frMsg)}</div>` : ''}
    ${typeof streakEndLine === 'function' ? streakEndLine() : ''}
    ${voteHint}
    <div class="btn-row" style="justify-content:center;">
      ${againHtml}
      ${nextHtml}
      <button class="btn btn-ghost" id="duel-quit">طلعة</button>
    </div>
  </div>`);
  /* إعلان بين اللعبات دا يطلع: البطاقة كلها مقفولة لحد ما يخلص — ولا ضغطة
     تروح للإعلان بالغلط، ولا «جولة ثانية» تبدي تحته */
  if(duel.inAd){
    wrap.classList.add('duel-adwait');
    wrap.querySelectorAll('button').forEach(b => { b.disabled = true; });
  } else if(duel.againWait){
    /* صاحب الغرفة ضغط «جولة ثانية» وينتظر: ولا نافذة تنفتح (دخول، اسم الأصدقاء)
       — الجولة تبدي وتسدها وهو دا يكتب. بس «طلعة» تبقى */
    wrap.querySelectorAll('button:not(#duel-quit)').forEach(b => { b.disabled = true; });
  }
  const again = wrap.querySelector('#duel-again');
  /* ضد الكمبيوتر: لعبة جديدة بلا إعلان دخول (بس تنحسب بـ«كل ٣ لعبات»). ويّا ناس: صوت */
  if(again) again.addEventListener('click', ()=>{ if(!canAgain) return; if(duel.bot) duelAgain(); else duelVoteAgain(); });
  const now = wrap.querySelector('#duel-again-now');
  if(now) now.addEventListener('click', ()=>{ if(duel.role === 'host' && canAgain) duelAgain(); });
  const next = wrap.querySelector('#duel-next') || wrap.querySelector('#duel-bot-search');
  if(next) next.addEventListener('click', ()=>{ partyAudio(); duelSearchStart('', true); });
  wrap.querySelector('#duel-quit').addEventListener('click', duelHome);
  const num = (b, attr) => parseInt(b.getAttribute(attr), 10);
  wrap.querySelectorAll('[data-fr-add]').forEach(b => b.addEventListener('click', ()=> duelAddFriend(num(b, 'data-fr-add'))));
  wrap.querySelectorAll('[data-fr-yes]').forEach(b => b.addEventListener('click', ()=> duelAnswerFriend(num(b, 'data-fr-yes'), true)));
  wrap.querySelectorAll('[data-fr-no]').forEach(b => b.addEventListener('click', ()=> duelAnswerFriend(num(b, 'data-fr-no'), false)));
  /* «🚩 بلّغ» / «🚫 احظر» (ويّا التأكيد) — نفس القفل وقت الإعلان أو انتظار الجولة الثانية فوق */
  wrap.querySelectorAll('[data-dm-report]').forEach(b => b.addEventListener('click', ()=> duelOpenReport(num(b, 'data-dm-report'))));
  wrap.querySelectorAll('[data-dm-block]').forEach(b => b.addEventListener('click', ()=> duelAskBlock(num(b, 'data-dm-block'), true)));
  wrap.querySelectorAll('[data-dm-yes]').forEach(b => b.addEventListener('click', ()=> duelBlockPlayer(num(b, 'data-dm-yes'))));
  wrap.querySelectorAll('[data-dm-no]').forEach(b => b.addEventListener('click', ()=> duelAskBlock(0, false)));
  const signin = wrap.querySelector('#duel-signin');
  if(signin) signin.addEventListener('click', ()=>{
    /* authFromDuel: تنسد لحالها إذا بدت جولة ثانية أو طلعنا (duelCloseEndModals) */
    state.showAuthModal = true; state.authMode = 'signin'; state.authError = ''; state.authFromDuel = true; render();
  });
  const retry = wrap.querySelector('#duel-rec-retry');
  if(retry) retry.addEventListener('click', ()=>{
    const res = duel.rec && duel.rec.retry;
    if(res && res.gid === duel.gid) duelSaveResult(res);
  });
  /* زر «😀» (مقفول وقت الإعلان — duelRxBtnState) و«🔇 سكّت» */
  return duelRxDecorate(wrap);
}
