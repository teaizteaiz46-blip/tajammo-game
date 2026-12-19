# ردود الفعل بالمبارزة: النصوص الحرفية للمتاجر والصفحات (مسودة، 2026-12-19)

> هذا الملف يكمّل `design.md` §٦. **ما انلصق شي بعد** ولا انلمس `tajammo-match`.
> - الصفحات تتعدّل **بنفس يوم** دمج 3.7 (مو قبل، حتى ما تذكر شي مو منشور).
> - كل تعديل: «ابحث عن» نص موجود (انفحص إنه يطلع **مرة وحدة بس** بملفه، فرع `duel-names`) ← «بدّله بـ».
> - عدد الحروف بـnode (`.length`، نفس طريقة السجل).
> - الأرقام بين قوسين (L…) أرقام الأسطر بفرع `duel-names` اليوم.
> - يعتمد على القرارات ١ و٢ و٧ و٩ و١٠ بـ`design.md` §٧. إذا تغيّر قرار، تتغير النصوص اللي تخصه.

---

## ١. `privacy.html` (٦ تعديلات + التاريخ)

**(أ) التاريخ (L25)**
- ابحث عن: `آخر تحديث: ١٨ ديسمبر ٢٠٢٦</div>`
- بدّله بـ: `آخر تحديث: <يوم النشر></div>`

**(ب) نتائج المبارزة (L35)**
- ابحث عن: `ما نحفظ أسئلة المبارزة ولا اختياراتك بيها (هذا للمبارزة بس`
- بدّله بـ: `ما نحفظ أسئلة المبارزة ولا اختياراتك بيها ولا ردود الفعل اللي تدزها (هذا للمبارزة بس`

**(ج) فحص التحديث (L51)** — زر الإطفاء (قرار ١٠)
- ابحث عن: `ويّا زر يفتح صفحة التطبيق بالمتجر.</p>`
- بدّله بـ: `ويّا زر يفتح صفحة التطبيق بالمتجر. ونفس الطلب يجيب إعداد عام ثاني: هل ردود الفعل بالمبارزة شغّالة (نكدر نطفّيها للكل إذا صار سوء استخدام). وصفحة الويب تقرا نفس الإعداد لمن تفتح المبارزة، وما ينرسل وياه شي من جهازك.</p>`

**(د) الأصدقاء (L93)** — هاي الجملة تصير **مو صحيحة** بلا تعديل
- ابحث عن: `<li>ماكو دردشة ولا رسائل بين اللاعبين.</li>`
- بدّله بـ: `<li>ماكو دردشة ولا كتابة بين اللاعبين — بالمبارزة بس ردود فعل جاهزة كتبناها إحنا، تمر لحظياً وما تنحفظ.</li>`

**(هـ) المبارزة (L116)**
- ابحث عن: `بلا اسم ولا إيميل. وإذا لابس`
- بدّله بـ: `بلا اسم ولا إيميل. و<b>ردود الفعل</b>: إذا ضغطت «😀» واخترت إيموجي أو جملة من قائمة جاهزة كتبناها إحنا (مثل «عاشت ايدك 👏»)، جهازك يدز للغرفة <b>رقمها بس</b>، فتطلع فوك رقمك عند الباقين ثانيتين ونص وتختفي. ما تنكتب، وما تنحفظ بأي مكان، وما تنربط بحسابك. وتكدر تسكّت أي لاعب («🔇 سكّت») أو تطفّيها كلها، وهذا الاختيار يبقى بجهازك بس. وإذا لابس`

**(و) اللعب العشوائي (L117)** — موضعين بنفس السطر
- ابحث عن: `<b>بلا اسم أثناء اللعب، وماكو دردشة ولا كتابة</b> بينكم.`
- بدّله بـ: `<b>بلا اسم أثناء اللعب، وماكو دردشة ولا كتابة</b> بينكم — بس ردود الفعل الجاهزة (شوف «المبارزة» فوق).`
- ابحث عن: `وما يضيفك ولا يتواصل وياك.`
- بدّله بـ: `وما يضيفك ولا يتواصل وياك ولا يدزلك ردود فعل.`

**(ز) الأطفال (L143)**
- ابحث عن: `(بلا دردشة، والأسماء بس بنهاية الجولة بعد مراجعة فريقنا)`
- بدّله بـ: `(بلا دردشة ولا كتابة — بس ردود فعل جاهزة من قائمتنا — والأسماء بس بنهاية الجولة بعد مراجعة فريقنا)`

---

## ٢. `terms.html` (بند جديد + ٣ تعديلات + التاريخ، النسخة تبقى ١٫١)

**(أ) التاريخ (L27)**
- ابحث عن: `آخر تحديث: ١٨ ديسمبر ٢٠٢٦ · النسخة ١٫١`
- بدّله بـ: `آخر تحديث: <يوم النشر> · النسخة ١٫١`

**(ب) اللعب ويّا لاعب عشوائي (L71)**
- ابحث عن: `أثناء اللعب ماكو أسماء ولا دردشة، وبنهايتها`
- بدّله بـ: `أثناء اللعب ماكو أسماء ولا دردشة (بس ردود الفعل الجاهزة — البند الجاي)، وبنهايتها`

**(ج) بند جديد** — ينحط بعد سطر L71 (`<li><b>اللعب ويّا لاعب عشوائي:</b> …</li>`) مباشرة:
```html
<li><b>ردود الفعل بالمبارزة:</b> تكدر تدز للغرفة إيموجي أو جملة من قائمة جاهزة كتبناها إحنا (ماكو كتابة)، وتطلع فوك رقمك ثواني وتختفي. هي للونسة: لا تستعملها للإزعاج أو الإساءة أو حتى تلمّح لأحد بالجواب، ولا تحاول تدز غير اللي بالقائمة أو باسم لاعب ثاني. تكدر تسكّت أي لاعب أو تطفّيها كلها، ونكدر نطفّيها للكل بأي وقت.</li>
```

**(د) فريق تجمّع (L73)**
- ابحث عن: `ولا يتواصلون وياك.`
- بدّله بـ: `ولا يتواصلون وياك، ولا يدزون ردود فعل.`

**(هـ) ممنوع التلاعب (L74)**
- ابحث عن: `ولا تدز رسائل مزوّرة للغرفة،`
- بدّله بـ: `ولا تدز رسائل مزوّرة للغرفة (ومنها ردود فعل باسم لاعب ثاني، أو بكثرة حتى تخرّب اللعبة)،`

---

## ٣. `support.html` (٤ تعديلات + سؤال جديد + التاريخ)

**(أ) التاريخ (L29)**
- ابحث عن: `آخر تحديث: ١٨ ديسمبر ٢٠٢٦</div>`
- بدّله بـ: `آخر تحديث: <يوم النشر></div>`

**(ب) شلون ألعب مبارزة؟ (L58)**
- ابحث عن: `وشكله بس، وماكو دردشة.`
- بدّله بـ: `وشكله بس، وماكو دردشة ولا كتابة — بس ردود فعل جاهزة (شوف «شنو ردود الفعل بالمبارزة؟» تحت).`

**(ج) سؤال جديد** — بعد فقرة L58 مباشرة (قبل `<h3>منو يكدر يبدي «جولة ثانية»؟</h3>`):
```html
<h3>شنو ردود الفعل بالمبارزة؟ وشلون أسكّتها؟</h3>
<p>بالمبارزة أكو زر <b>«😀»</b> فوك يم اللاعبين. يفتح قائمة بيها ٦ إيموجي و٣ جمل جاهزة كتبناها إحنا (مثل «ما اخليك تفوز 😏»)، وضغطة وحدة تطلّعها فوك رقمك عند الكل ثانيتين ونص. ماكو كتابة، وما تنحفظ بأي مكان. الزر يشتغل طول اللعبة (حتى قبل ما تجاوب — بس الوقت يمشي عليك)، وردود الباقين تطلعلك فوك أرقامهم (ما تغطي الخيارات) — وإذا تشتتك سكّتهم بـ«🔇». واكو حد: وحدة كل ٣ ثواني، و٢ بالسؤال.</p>
<p>ما تريد تشوف ردود لاعب؟ افتح «😀» واضغط رقمه يم <b>«🔇 سكّت»</b> (أو من شاشة النتيجة جنب رقمه). يبقى مسكّت لحد ما تطلع من الغرفة، و«🚫 احظر» يسكّته هم. وتكدر تطفّي <b>«ردود الفعل»</b> كلها من نفس القائمة، وتبقى مطفّية بهذا الجهاز. ضد الكمبيوتر ماكو ردود فعل، واللي نسخته قديمة ما يشوفها.</p>
```

**(د) فريق تجمّع (L78)**
- ابحث عن: `وما يشوف اسمك (حتى بنهاية اللعبة — لأنه بلا حساب).`
- بدّله بـ: `وما يشوف اسمك (حتى بنهاية اللعبة — لأنه بلا حساب)، وما يدزلك ردود فعل.`

**(هـ) اللاعب العشوائي يشوف اسمي؟ (L81)**
- ابحث عن: `وماكو دردشة بينكم.`
- بدّله بـ: `وماكو دردشة ولا كتابة بينكم (بس ردود الفعل الجاهزة).`

**(و) شلون أحظر أو أبلّغ عن لاعب عشوائي؟ (L85)**
- ابحث عن: `داخل اللعبة الغريب ما يكدر يكتبلك شي.`
- بدّله بـ: `داخل اللعبة الغريب ما يكدر يكتبلك شي، بس يكدر يدز ردود فعل من قائمتنا الجاهزة، وتكدر تسكّته بـ«🔇 سكّت».`

---

## ٤. آبل (App Store Connect)

> ✅ **انرسل 2026-12-19** بهالنصوص. قبل الإرسال، فحص ضد الكود (main) صلّح ٦ تفاصيل بالمرفق (الحدود: ١٥ لكل جولة أسئلة + ١٠ باللوبي + ٥ بالنهاية؛ وين تطلع الفقاعة؛ شنو ينرسل بالشبكة؛ السكتة لحد ما تطلع من الغرفة؛ «😀» يطلع بس إذا لاعب ثاني عنده 3.7؛ «above» بدل «below»)، وانضافت جملة لأول سطر بالـNotes («The «😀» button shows only when another player in the room has 3.7.»)، ونص App access حساب A صار أوضح («opens a list…»، «🔇 سكّت»).

**(أ) Age Rating (قرار ١):** **Messaging and Chat: No ← Yes.** الباقي مثل 3.6 (User-Generated Content Yes، Advertising Yes، الباقي No). المتوقع يبقى 13+؛ إذا تغيّر لا تحفظ، وارجعلي.

**(ب) App Privacy:** **ولا تغيير.** ردود الفعل تمر لحظياً بين أجهزة الغرفة وما تنحفظ، وتعريف آبل لـ«Collect» (نقل يخلّيها توصلنا أطول من اللازم لخدمة الطلب لحظتها) ما يشملها.

**(ج) Notes:** الملف كله `apple-notes-3.7.draft.txt` = **٣٨١٦** حرف (بعد «During a duel»). وويّا سطر الحساب B (+٢٠ تقريباً، مثل 3.6) ≈ **٣٨٣٦ / ٤٠٠٠**. عدّه بـnode بعد ما تحط B.

**(د) What's New** (بلا إيموجي — آبل رفضتها بـ3.6)، **١٠٥** حرف، ينضاف لسطور 3.7 الباقية:
```
• ردود فعل بالمبارزة: إيموجي وجمل جاهزة كتبناها إحنا، بلا كتابة، وتكدر تسكّت أي لاعب.
• تحسينات وإصلاحات.
```

**(هـ) المرفق** (`app-review-notes-3.7.txt/.pdf` = نسخة من 3.6 ويّا هالتعديلات):

1. أول الملف، قبل قسم «متفاهمين؟»، قسم جديد:
```
DUEL REACTIONS (NEW IN 3.7, Guideline 1.2)
- In a duel (lobby, countdown, every question, reveal and end screen), «😀»
  opens a fixed list: 6 emoji (😂 🔥 👏 😮 😅 😎) and 3 short
  Arabic phrases written by our team: «ما اخليك تفوز 😏» ("I won't let you win",
  playful), «عاشت ايدك 👏» ("well done") and «هاي جانت صعبة 😅» ("that one was
  hard"). One tap sends it; for 2.5 seconds every device in the room shows it
  with the sender's number («لاعب ٢»): above that player's tile during play, and
  in a line under the top bar in the lobby and on the end screen.
- There is no keyboard and no free text. Only the item's number travels over the
  network (with the round number and the sender's random in-room key; no text,
  no account ID); each device shows the text from its own built-in list and
  ignores anything else, so even a modified client cannot show other text.
  Reactions are not stored anywhere and are not linked to accounts.
- During play, reactions appear above the sender's tile in the player strip,
  never over the answer options; sending one before answering only costs the
  sender time (speed points). Anyone who finds them distracting mutes them (below).
- Limits per player: one every 3 seconds, 2 per question and 15 per round of
  questions (plus 10 in the lobby and 5 on the end screen). Receiving devices
  enforce their own limits (at most one every 2 seconds from each player) and,
  if the whole room floods, stop showing reactions on that device for 30 seconds.
- «🔇 سكّت» (in the «😀» list: tap a player; and next to every player on the end
  screen, guests included) hides that player's reactions while you are both in
  the room; the «ردود الفعل» switch in the same list turns all reactions off on
  the device. «🚫 احظر» (block) also mutes, and signed-in players can be reported
  with «🚩 بلّغ» on the end screen.
- The computer opponent and team members never send reactions. We can turn
  reactions off for everyone from our server without an app update.
- To see it: play a duel between demo accounts A and B (or any two devices
  running 3.7), tap «😀» on one device (lobby or during a question) and pick an
  item; it appears on the other device. The «😀» button appears only when another
  player in the room has 3.7.
```
2. ابحث عن: `«متفاهمين؟» (NEW IN 3.6 - second card` ← بدّله بـ: `«متفاهمين؟» (since 3.6 - second card`
3. ابحث عن: `next to every signed-in player, and «🔁 جولة ثانية» for every player)` ← بدّله بـ: `next to every signed-in player, and «🔁 جولة ثانية» for every player; new in 3.7: preset reactions, see DUEL REACTIONS)`
4. ابحث عن (L39-40): `There are no names during play, no chat and no free text (see NAMES IN` + `DUEL below).` ← بدّله بـ: `There are no names during play and no free text; players can only send the preset reactions written by us (see DUEL REACTIONS above and NAMES IN DUEL below).`
5. ابحث عن (L53): `no names during play, no chat and no free text between strangers.` ← بدّله بـ: `no names during play and no free text between strangers (only the preset reactions in DUEL REACTIONS).`
6. ابحث عن (L145-146): `and no chat or messaging anywhere in the app.` ← بدّله بـ: `and no free-text chat anywhere in the app; the only player-to-player messages are the preset duel reactions (see DUEL REACTIONS).`
7. ابحث عن (L153): `There is no chat and no free text.` ← بدّله بـ: `There is no free text; the only thing players can send is a preset reaction (see DUEL REACTIONS).`

(البند ١ قسم جديد، والبنود ٢–٧ = ٦ جمل تتعدّل.)

---

## ٥. كوكل (Play Console)

**(أ) Data safety (قرار ٢):** ضيف **Messages ← Other in-app messages**:
- Collected: **Yes** · Shared: **No** (المستلم هو اللي اختاره المرسل بنفسه، وSupabase مزوّد خدمة)
- Processed ephemerally: **Yes** (تمر لحظياً وما تنحفظ)
- Required or optional: **Optional** (اللاعب يختار يدز)
- Purpose: **App functionality** بس
- الباقي ما يتغير. ← Save ← Send for review ويّا البناء.

**(ب) Content rating (IARC):** ماكو شهادة جديدة («Users Interact» أصلاً Yes). إذا طلع سؤال «online interaction with strangers»: **Yes**، والوصف:
`moderated display names on the end screen only; in play, preset reactions only (team-written emoji and 3 phrases), no free text; mute on every player; report and block on signed-in players`

**(ج) App access، حساب A** — **٤٨٢ / ٥٠٠** (حساب B ما يتغير):
- قبل (٤٧٦): `Playing needs no account. Duel («مبارزة», first card, internet): device 1 sets players to 2 with «−», taps «افتح غرفة»; device 2 types the code, taps «ادخل». During play: no names, no chat, no free text. End screen only: signed-in players see each other's moderator-approved friend name, with «🚩 بلّغ» (report) and «🚫 احظر» (block). A and B have approved names; A already has a friend («👥» next to your name). New names and reports are reviewed daily, acted on within 24 h.`
- بعد (**٤٩٧** — هذا اللي انرسل): `Playing needs no account. Duel («مبارزة», first card): device 1 sets players to 2 with «−», taps «افتح غرفة»; device 2 types the code, taps «ادخل». In play: no names, no free text; «😀» opens a list of preset emoji and phrases we wrote, «🔇 سكّت» mutes. End screen only: signed-in players see moderator-approved friend names, with «🚩 بلّغ» (report) and «🚫 احظر» (block). A and B have approved names; A has a friend («👥» by your name). Names and reports are reviewed daily, acted on within 24 h.`

**(د) What's New** (`<ar>`)، **١٣٥** حرف، ينضاف لسطور 3.7 الباقية:
```
• 😀 ردود فعل بالمبارزة: إيموجي وجمل جاهزة كتبناها إحنا (مثل «ما اخليك تفوز 😏»)، بلا كتابة، وتكدر تسكّت أي لاعب 🔇
• تحسينات وإصلاحات.
```

---

## ٦. وصف المتجرين

**ما يتغير.** إذا بعدين ردت تذكرها، الصيغة: «ردود فعل جاهزة بالمبارزة (بلا كتابة)». ممنوع: «دردشة / رسائل / مسجات / شات / تكلّم ويّا اللاعبين / اكتب / تعرّف على ناس».

---

## ٧. سجل الامتثال (`docs/store-compliance.md`) — يتحدّث بنفس يوم الدمج

**✅ انسوّى 2026-12-19 ويّا الدمج.**

- **§2:** سطر «ردود الفعل بالمبارزة: رقم من قائمة ثابتة يمر لحظياً بالقناة، ما ينحفظ». وبفقرة «بالجهاز بس»: `tajammo.duelRxOff.v1` (مفتاح «ردود الفعل»).
- **§3:** سطر Supabase: «(3.7) `rx` بالقناة: `{round, from, r}` بس — رقم، بلا نص»، و`tajammo_app_gate_get` **صار الويب وصفحة الفريق يقرونه هم** (لمن تنفتح المبارزة)، ويرجّع حقل `rx`.
- **§4:** آبل: ولا نوع جديد (لحظي) + Age rating «Messaging and Chat: Yes».
- **§5:** سطر جديد «Messages ← Other in-app messages» (Collected، ephemeral، مو Shared، Optional، App functionality).
- **§6:** الصفحات الثلاث (فوق) والتاريخ.
- **§7:** القرارات العشرة بأجوبتك، والقائمة حرفياً بأرقامها؛ وجواب قرار ٧ تحت قاعدتك (L800-803)؛ وقرار ٩ كسطر تحت «اللي يدز على القناة» (L700).
- **§8:** بند جديد: «أي تغيير بقائمة ردود الفعل = تحديث + مراجعة + سطر بالسجل؛ الأرقام ما تتغير ولا تنعاد».
- **§9:** صف الحدث.
- **§10-ب:** Messages. **§10-ج:** Messaging and Chat = Yes + وصف IARC. **§10-د:** What's New + قاعدة الوصف. **§10-هـ:** Notes + المرفق + App access A. **§10-و:** فحص قبل الإرسال: «زر ردود الفعل بلوحة الإدارة شغّال، و`tajammo_app_gate_get` يرجّع `rx: true`».

---

## ٨. السيرفر (قرار ١٠) — مواصفة، الـSQL ينكتب وقت البناء

- `tajammo_app_gate_get()` يرجّع مفتاح جديد بأعلى الـJSON: `"rx": true|false` يم `android`/`ios`. النسخ القديمة تقرا `res.data[platform]` بس، فما تتأثر.
- دالة للمشرف `tajammo_app_gate_set_rx(boolean)`: authenticated + `is_app_admin()`، نفس نمط `tajammo_app_gate_set`.
- الإعداد ينحفظ بنفس جدول `tajammo_app_gate` (عمود أو سطر)، ويبدي **شغّال**.
- **ولا بيانات لاعب:** الطلب بلا معاملات، والإعداد عام.
- الترتيب: ملف فحص (يرجع) ← موافقتك ← التطبيق (apply_migration) ← بعدين البناء.
- **✅ انسوّى 2026-12-19:** الفحص نجح على القاعدة الحية، وصاحب التطبيق وافق، و`rx-switch.sql` انطبق (migration `tajammo_rx_switch`)؛ `tajammo_app_gate_get` هسه يرجّع `rx: true`. **فرق واحد عن المواصفة:** الإعداد بجدول منفصل `tajammo_rx_switch` (سطر واحد) مو بـ`tajammo_app_gate` — ذاك سطر لكل منصة وفحوصاته عن إجبار التحديث (السبب براس `rx-switch.sql`).
