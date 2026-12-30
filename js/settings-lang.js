// Textes de l'écran Réglages : une ligne par texte, « français | darija | arabe ». Ajoutés à DICT (js/lang.js).
const TEXT = `
Règles zombies | قواعد الزومبي | قواعد الزومبي
Visée | التصويب | التصويب
Affichage | الشاشة | العرض
Graphismes | الغرافيك | الرسوميات
Son et vibrations | الصوت والاهتزاز | الصوت والاهتزاز
Accessibilité | تسهيل الاستعمال | إمكانية الوصول
Caméra AR | كاميرا AR | كاميرا AR
Jeu | اللعبة | اللعبة
Profils | البروفيلات | الملفات الجاهزة
Vitesse horizontale | السرعة يمين ويسار | السرعة الأفقية
Vitesse verticale | السرعة الفوق والتحت | السرعة العمودية
Vitesse en visant | السرعة ملي كتصوب | السرعة أثناء التصويب
Inverser haut et bas | قلب الفوق والتحت | عكس الأعلى والأسفل
Inverser gauche et droite | قلب ليمن وليسر | عكس اليمين واليسار
Accélération du regard | تسريع النظرة | تسارع النظر
Lent pour viser, rapide pour se retourner. | بطيء باش تصوب، وسريع باش تدور. | بطيء للتصويب وسريع للالتفات.
Le doigt qui tire tourne aussi la vue | الصبع اللي كيضرب كيدور النظرة حتى هو | إصبع الإطلاق يدير الرؤية أيضًا
Toucher l'écran pour tirer | قيس الشاشة باش تضرب | المس الشاشة للإطلاق
Durée d'un toucher bref | المدة ديال اللمسة القصيرة | مدة اللمسة القصيرة
Tir automatique sur la cible | الضرب بوحدو على الهدف | إطلاق تلقائي على الهدف
Tire dès qu'un zombie est dans le viseur. | كيضرب غير يكون زومبي فالمصوب. | يطلق فور ظهور زومبي في المصوّب.
Bouton Viser | بوطون التصويب | زر التصويب
Un appui | وركة وحدة | ضغطة واحدة
Maintenir | بقا وارك | الضغط المستمر
Joystick | جويستيك | عصا التحكم
Sous le pouce | تحت البهام | تحت الإبهام
Fixe | ثابت | ثابتة
Taille du joystick | كبر الجويستيك | حجم عصا التحكم
Zone morte du joystick | البلاصة الميتة فالجويستيك | المنطقة الميتة لعصا التحكم
Visibilité du joystick | شحال كيبان الجويستيك | وضوح عصا التحكم
Taille du bouton FEU | كبر بوطون الضرب | حجم زر الإطلاق
Taille des autres boutons | كبر البوطونات لخرين | حجم الأزرار الأخرى
Visibilité des boutons | شحال كيبانو البوطونات | وضوح الأزرار
Mode gaucher | لليسري | وضع الأعسر
Tir à gauche, joystick à droite. | الضرب ليسر، والجويستيك ليمن. | الإطلاق يسارًا وعصا التحكم يمينًا.
Recharger tout seul | يعمر بوحدو | إعادة التلقيم تلقائيًا
Changer d'arme si elle est vide | بدل السلاح إلا خوا | تبديل السلاح إذا فرغ
Se soigner tout seul | يداوي راسو بوحدو | العلاج تلقائيًا
Utilise un kit de soin sous 35 % de vie, quand tu ne tires pas. | كيستعمل الدوا تحت 35 % ديال الحياة، ملي ما كتضربش. | يستعمل عدة علاج تحت 35 % من الحياة عندما لا تطلق.
Ramasser en visant, sans bouton | هز الحوايج غير بالتصويب، بلا بوطون | الالتقاط بالتصويب دون زر
Force du recentrage | قوة الرجوع للهدف | قوة جذب التصويب
Regard ralenti sur la cible | النظرة كتثقال على الهدف | إبطاء النظر على الهدف
Un tir qui frôle touche | الضربة القريبة كتحسب | الطلقة القريبة تصيب
Viser se tourne vers le zombie | التصويب كيدور جهة الزومبي | التصويب يتجه نحو الزومبي
Angle de recherche de la cible | زاوية التقلاب على الهدف | زاوية البحث عن الهدف
Zoom de visée | زوم التصويب | تكبير التصويب
Forme du viseur | شكل المصوب | شكل المصوّب
Croix et point | صليب ونقطة | تقاطع ونقطة
Croix | صليب | تقاطع
Point | نقطة | نقطة
Cercle | دائرة | دائرة
Aucun | والو | بدون
Couleur du viseur | لون المصوب | لون المصوّب
Blanc | بيض | أبيض
Vert | خضر | أخضر
Cyan | سماوي | سماوي
Jaune | صفر | أصفر
Rose | وردي | وردي
Taille du viseur | كبر المصوب | حجم المصوّب
Épaisseur du viseur | غلظ المصوب | سماكة المصوّب
Écart au centre | البعد على الوسط | البعد عن المركز
Visibilité du viseur | شحال كيبان المصوب | وضوح المصوّب
Contour noir du viseur | دوران كحل على المصوب | حد أسود للمصوّب
Le viseur s'ouvre au tir | المصوب كيتحل ملي كتضرب | المصوّب يتسع عند الإطلاق
Viseur rouge sur un ennemi | المصوب حمر على العدو | مصوّب أحمر على العدو
Marque quand tu touches | علامة ملي كتقيس | علامة عند الإصابة
Taille de la marque | كبر العلامة | حجم العلامة
Nom de la cible | سمية الهدف | اسم الهدف
Couleur de la lunette | لون المنظار | لون المنظار
Noir | كحل | أسود
Rouge | حمر | أحمر
Noir autour de la lunette | الكحل على جناب المنظار | السواد حول المنظار
Couleur du jeu | لون اللعبة | لون اللعبة
Virus | فيروس | فيروس
Sang | الدم | الدم
Sable | رملي | رملي
Majorelle | ماجوريل | ماجوريل
Violet | موف | بنفسجي
Taille de l'affichage | كبر المعلومات فالشاشة | حجم المعلومات على الشاشة
Visibilité de l'affichage | شحال كتبان المعلومات | وضوح المعلومات
Fond flou des panneaux | خلفية مضببة | خلفية ضبابية للوحات
Radar | الرادار | الرادار
Taille du radar | كبر الرادار | حجم الرادار
Visibilité du radar | شحال كيبان الرادار | وضوح الرادار
Zoom du radar | زوم الرادار | تكبير الرادار
Le radar tourne avec toi | الرادار كيدور معاك | الرادار يدور معك
Murs sur le radar | الحيوط فالرادار | الجدران على الرادار
Objets sur le radar | الحوايج فالرادار | الأغراض على الرادار
Zombies sur le radar | الزومبي فالرادار | الزومبي على الرادار
Points de vie en chiffres | الحياة بالأرقام | نقاط الحياة بالأرقام
Barre d'expérience | شريط الخبرة | شريط الخبرة
Mon pseudo à l'écran | سميتي فالشاشة | اسمي على الشاشة
Mission en cours | المهمة دابا | المهمة الحالية
Vague, temps et score | الموجة والوقت والنقط | الموجة والوقت والنقاط
Liste des éliminations | لائحة اللي ماتو | قائمة القتلى
Dégâts en chiffres | الضرر بالأرقام | الضرر بالأرقام
Taille des dégâts | كبر أرقام الضرر | حجم أرقام الضرر
Barres de vie des zombies | شريط حياة الزومبي | أشرطة حياة الزومبي
Jamais | عمرها | أبدًا
Blessés | المجروحين | الجرحى
Toujours | ديما | دائمًا
Flèches vers les zombies, par côté | السهام جهة الزومبي، فكل جنب | الأسهم نحو الزومبي في كل جانب
Distance des flèches | مسافة السهام | مسافة الأسهم
Barre de vie du Colosse | شريط حياة العملاق | شريط حياة العملاق
Vie des équipiers | حياة صحابك فالفرقة | حياة أعضاء الفريق
Taille des munitions | كبر عداد القرطاس | حجم عداد الذخيرة
Durée des messages | مدة الميساجات | مدة الرسائل
Conseils pendant la partie | نصائح وسط اللعب | نصائح أثناء اللعب
Images par seconde (FPS) | التصاور فالثانية (FPS) | الإطارات في الثانية (FPS)
Automatique : l'image s'allège si le téléphone rame. | أوتوماتيك: التصويرة كتخفاف إلا تقال التيليفون. | تلقائي: تُخفَّف الصورة إذا بطؤ الهاتف.
Basse | ضعيفة | منخفضة
Netteté | الوضوح | الحدة
Plus bas : plus fluide. Plus haut : plus net, mais plus lourd. | قل: خفيف كتر. كتر: واضح ولكن تقيل. | أقل: أكثر سلاسة. أعلى: أوضح لكن أثقل.
Limite d'images par seconde | حد التصاور فالثانية | حد الإطارات في الثانية
Aucune | والو | بدون
30 : la batterie dure plus longtemps. | 30: الباتري كتبقى مدة طويلة. | 30: تدوم البطارية أكثر.
Champ de vision | مجال الشوف | مجال الرؤية
Luminosité | الضو | السطوع
Contraste | التباين | التباين
Couleurs | الألوان | الألوان
Ambiance | الجو | الأجواء
Normale | عادي | عادية
Noir et blanc | بيض وكحل | أبيض وأسود
Vieux film | فيلم قديم | فيلم قديم
Nuit froide | ليلة باردة | ليلة باردة
Brume | الضبابة | الضباب
Distance d'affichage | مسافة الشوف | مسافة العرض
Lampe torche | البيل | المصباح اليدوي
Les lanternes éclairent les zombies | الفنارات كيضويو على الزومبي | الفوانيس تضيء الزومبي
Ombres réelles | ظل حقيقي | ظلال حقيقية
L'ombre suit les gestes du zombie, aussi sur le vrai sol. Plus lourd. | الظل كيتبع حركات الزومبي، حتى فالأرض الحقيقية. تقيل شوية. | يتبع الظل حركات الزومبي، حتى على الأرض الحقيقية. أثقل.
Relief des murs et du sol | بروز الحيوط والأرض | بروز الجدران والأرض
Pierres mouillées | الحجر المبلل | الحجارة المبللة
Contour lumineux des zombies | ضو على جناب الزومبي | حدود مضيئة للزومبي
Explosions et poussière | الانفجارات والغبرة | الانفجارات والغبار
Munitions affichées | فين يبان القرطاس | مكان عرض الذخيرة
En bas de l'écran | لتحت فالشاشة | أسفل الشاشة
Sur l'arme | فوق السلاح | على السلاح
Les deux | بجوج | الاثنان
Part de Drones | نسبة الدرونات | نسبة الطائرات المسيّرة
Point rouge sur l'arme | نقطة حمرا فوق السلاح | نقطة حمراء على السلاح
Un vrai viseur à point rouge quand tu vises. | مصوب حقيقي بنقطة حمرا ملي كتصوب. | مصوّب حقيقي بنقطة حمراء عند التصويب.
Bruit des drones | صوت الدرونات | صوت الطائرات المسيّرة
Niveau d'image | مستوى التصويرة | مستوى الصورة
Bas | خفيف | منخفض
Moyen | متوسط | متوسط
Haut | عالي | عالٍ
Ultra | ألترا | فائق
Drone | درون | طائرة مسيّرة
Un drone approche | درون كيقرب | طائرة مسيّرة تقترب
Un drone te vise | درون كيصوب عليك | طائرة مسيّرة تصوّب عليك
Explosion | انفجار | انفجار
Un drone te vise : tire dessus ou cache-toi ! | درون كيصوب عليك: ضربو ولا تخبا! | طائرة مسيّرة تصوّب عليك: أطلق عليها أو اختبئ!
Ombres au sol | الظل فالأرض | الظلال على الأرض
Yeux brillants des zombies | عينين الزومبي كيلمعو | عيون الزومبي اللامعة
Poussière dans l'air | الغبرة فالهوا | الغبار في الهواء
Quantité de sang | كمية الدم | كمية الدم
Grain de l'image | حبوب التصويرة | حبيبات الصورة
Bords sombres | الجناب مظلمين | حواف داكنة
Arme à l'écran | السلاح فالشاشة | السلاح على الشاشة
Position de l'arme | بلاصة السلاح | موضع السلاح
Droite | ليمن | يمين
Centre | الوسط | الوسط
Gauche | ليسر | يسار
Finition des armes | لون الأسلحة | طلاء الأسلحة
Acier | حديد | فولاذ
Or | دهب | ذهب
Respiration de l'arme | حركة السلاح مع النفس | حركة السلاح مع التنفس
Balancement en marchant | التمايل ملي كتمشى | التمايل أثناء المشي
Secousses | الرجات | الاهتزازات
Flamme du tir | عافية الضربة | وهج الإطلاق
Le tir éclaire le décor | الضربة كتضوي البلاصة | الإطلاق يضيء المكان
Douilles éjectées | القرطاس الخاوي كيطيح | الظروف الفارغة
Fumée du canon | دخان السلاح | دخان الفوهة
Étincelles sur les murs | الشرار على الحيوط | شرر على الجدران
Volume général | الصوت كامل | مستوى الصوت العام
Mon personnage | الشخصية ديالي | شخصيتي
Messages et objets | الميساجات والحوايج | الرسائل والأغراض
Ambiance du lieu | جو البلاصة | أصوات المكان
Bruits de pas | صوت المشي | صوت الخطوات
Histoire et cinématique | القصة والفيلم | القصة والمشهد
Voix des amis | صوت صحابك | أصوات الأصدقاء
Écho | الصدى | الصدى
Son 3D au casque | صوت 3D فالكاسك | صوت ثلاثي الأبعاد بالسماعة
On entend d'où viennent les zombies. | كتسمع الزومبي منين جايين. | تسمع من أين يأتي الزومبي.
Sons étouffés derrière toi | الصوت مكتوم من وراك | أصوات مكتومة خلفك
Fréquence des grognements | شحال كيزمجرو | تكرار الزمجرة
Son quand tu touches | صوت ملي كتقيس | صوت عند الإصابة
Son du tir à la tête | صوت ضربة الراس | صوت إصابة الرأس
Battements de cœur, vie basse | دقات القلب ملي الحياة قليلة | دقات القلب عند انخفاض الحياة
Son des messages | صوت الميساجات | صوت الرسائل
Bips du compte à rebours | صوت العد العكسي | صوت العد التنازلي
Vibrations | الاهتزاز | الاهتزاز
L'iPhone ne permet pas les vibrations. | الآيفون ما كيخليش الاهتزاز. | الآيفون لا يسمح بالاهتزاز.
Longueur des vibrations | طول الاهتزاز | طول الاهتزاز
Vibrer au tir | يهتز ملي كتضرب | اهتزاز عند الإطلاق
Vibrer quand tu es touché | يهتز ملي كيقيسوك | اهتزاز عند إصابتك
Vibrer pour les messages | يهتز مع الميساجات | اهتزاز مع الرسائل
Taille des textes | كبر الكتابة | حجم النصوص
Textes en gras | كتابة غليظة | نصوص عريضة
Fort contraste | تباين قوي | تباين قوي
Réduire les animations | نقص الحركات | تقليل الحركة
Force des flashs | قوة الفلاش | قوة الوميض
Écran rouge et flamme du tir. | الشاشة الحمرا وعافية الضربة. | الشاشة الحمراء ووهج الإطلاق.
Couleurs adaptées | ألوان مناسبة | ألوان ملائمة
Pour les daltoniens. | للي ما كيفرقوش الألوان. | لعمى الألوان.
Normales | عادية | عادية
Rouge et vert | حمر وخضر | أحمر وأخضر
Bleu et jaune | زرق وصفر | أزرق وأصفر
Zombies surlignés | الزومبي مضويين | زومبي مميزون
Sous-titres des sons | كتابة الأصوات | ترجمة الأصوات نصيًا
Écrit les bruits importants et leur direction. | كيكتب الأصوات المهمة والجهة ديالها. | يكتب الأصوات المهمة واتجاهها.
Alerte rouge quand la vie est basse | تنبيه حمر ملي الحياة قليلة | تنبيه أحمر عند انخفاض الحياة
Seuil de vie basse | حد الحياة القليلة | حد الحياة المنخفضة
Définition de la caméra | وضوح الكاميرا | دقة الكاميرا
Images par seconde de la caméra | تصاور الكاميرا فالثانية | إطارات الكاميرا في الثانية
Angle de la caméra | زاوية الكاميرا | زاوية الكاميرا
À régler si les zombies glissent quand tu tournes. | قادها إلا الزومبي كيزلقو ملي كتدور. | اضبطها إذا انزلق الزومبي عند الالتفات.
Luminosité de la caméra | ضو الكاميرا | سطوع الكاميرا
Couleurs de la caméra | ألوان الكاميرا | ألوان الكاميرا
Teinte de la caméra | صبغة الكاميرا | صبغة الكاميرا
Film | فيلم | فيلم
Naturelle | طبيعية | طبيعية
Nuit | الليل | ليل
Vision nocturne | الشوف بالليل | رؤية ليلية
Allumer la lampe du téléphone | شعل ضو التيليفون | تشغيل مصباح الهاتف
Android seulement, si le téléphone le permet. | غير أندرويد، إلا التيليفون كيقبل. | أندرويد فقط إذا سمح الهاتف.
Hauteur du téléphone | علو التيليفون | ارتفاع الهاتف
Stabilisation de la boussole | ثبات البوصلة | تثبيت البوصلة
Petits sauts GPS ignorés | نقزات GPS الصغيرة ما كتحسبش | تجاهل قفزات GPS الصغيرة
Précision GPS exigée | دقة GPS المطلوبة | دقة GPS المطلوبة
Détection des joueurs | التعرف على اللاعبين | كشف اللاعبين
Pris en compte au prochain lancement du jeu. | كيتبدل ملي تعاود تحل اللعبة. | يُطبَّق عند تشغيل اللعبة المرة القادمة.
Précise | دقيقة | دقيق
Rapide | سريعة | سريع
Cadres autour des joueurs | مربعات على اللاعبين | إطارات حول اللاعبين
Plein écran | الشاشة كاملة | ملء الشاشة
Garder l'écran allumé | خلي الشاشة شاعلة | إبقاء الشاشة مضاءة
Passer l'intro et le tutoriel | نقز المقدمة والشرح | تخطي المقدمة والشرح
Confirmer avant de quitter | سولني قبل ما نخرج | التأكيد قبل الخروج
Pause solo dans les réglages | وقف اللعب بوحدي ملي نكون فالإعدادات | إيقاف اللعب الفردي أثناء الإعدادات
Annonces de série | إعلان السلسلة | إعلانات السلسلة
Doublé, triplé, carnage. | جوج، تلاتة، مجزرة. | ثنائية، ثلاثية، مجزرة.
Messages à l'écran | الميساجات فالشاشة | الرسائل على الشاشة
Durée des messages du chat | مدة ميساجات الدردشة | مدة رسائل الدردشة
Cacher le code du salon | خبي كود الصالون | إخفاء رمز الغرفة
Pour filmer ou diffuser ta partie. | باش تصور ولا تبث الطرح ديالك. | لتصوير لعبتك أو بثها.
Accueil animé | البداية متحركة | شاشة رئيسية متحركة
Durée de la partie | مدة الطرح | مدة اللعبة
Temps avant le départ | الوقت قبل البداية | الوقت قبل البداية
Bouclier au départ | الدرع فالبداية | الدرع عند البداية
Kits de soin au départ | الدوا فالبداية | عدد العلاج عند البداية
Vie qui remonte | الحياة كترجع بوحدها | استرجاع الحياة
Temps avant de revenir | الوقت قبل ما ترجع | الوقت قبل العودة
Une seule vie | حياة وحدة | حياة واحدة
Vitesse de marche | سرعة المشي | سرعة المشي
Dégâts des armes | ضرر الأسلحة | ضرر الأسلحة
Dégâts à la tête | ضرر الراس | ضرر الرأس
Seule la tête compte | غير الراس اللي كيحسب | الرأس فقط يُحتسب
Munitions | القرطاس | الذخيرة
Rares | قليل | نادرة
Normales | عادية | عادية
Doubles | دوبل | مضاعفة
Infinies | بلا حد | غير محدودة
Temps de rechargement | وقت التعمار | وقت إعادة التلقيم
Toutes les armes tout de suite | كاع الأسلحة من دابا | كل الأسلحة فورًا
Vie des zombies | حياة الزومبي | حياة الزومبي
Vitesse des zombies | سرعة الزومبي | سرعة الزومبي
Dégâts des zombies | ضرر الزومبي | ضرر الزومبي
Nombre de zombies | شحال من زومبي | عدد الزومبي
Zombies en même temps | الزومبي فمرة وحدة | الزومبي في وقت واحد
Vague de départ | موجة البداية | موجة البداية
Temps entre deux zombies | الوقت بين جوج زومبي | الوقت بين زومبيين
Pause entre deux vagues | الراحة بين جوج موجات | الاستراحة بين موجتين
Chaque vague | كل موجة | كل موجة
Toutes les 3 | كل 3 | كل 3
Toutes les 5 | كل 5 | كل 5
Toutes les 10 | كل 10 | كل 10
Vie du Colosse | حياة العملاق | حياة العملاق
Part de Coureurs | نسبة الجرايين | نسبة العدّائين
Part de Brutes | نسبة القاصحين | نسبة الضخام
Objets laissés par les zombies | الحوايج اللي كيخليو الزومبي | الأغراض التي يتركها الزومبي
Temps entre deux objets | الوقت بين جوج حوايج | الوقت بين غرضين
Durée de vie des objets | شحال كيبقاو الحوايج | مدة بقاء الأغراض
Fluide | خفيف | سلس
Téléphone modeste, batterie | تيليفون عادي، الباتري | هاتف متواضع، البطارية
Beau | زوين | جميل
Téléphone puissant | تيليفون قوي | هاتف قوي
Débutant | مبتدئ | مبتدئ
Le jeu t'aide | اللعبة كتعاونك | اللعبة تساعدك
Expert | خبير | خبير
Sans aide, écran épuré | بلا مساعدة، شاشة خفيفة | دون مساعدة، شاشة بسيطة
Confort | راحة | راحة
Grands textes, moins d'effets | كتابة كبيرة، تأثيرات قليلة | نصوص كبيرة ومؤثرات أقل
Chercher un réglage | قلب على إعداد | ابحث عن إعداد
Catégories | الأقسام | الأقسام
Moins | نقص | أقل
Plus | زيد | أكثر
Valeur d'origine | القيمة الأصلية | القيمة الأصلية
Un profil change plusieurs réglages d'un coup. Tu peux ensuite tout ajuster. | البروفيل كيبدل بزاف ديال الإعدادات فمرة. من بعد تقدر تقاد كلشي. | الملف الجاهز يغيّر عدة إعدادات دفعة واحدة، ويمكنك بعدها ضبط كل شيء.
Mes réglages | الإعدادات ديالي | إعداداتي
{} réglages modifiés sur {}. | {} إعدادات تبدلو من أصل {}. | تم تغيير {} من أصل {}.
Copier mes réglages | نسخ الإعدادات ديالي | نسخ إعداداتي
Coller des réglages | لصق إعدادات | لصق إعدادات
Tout remettre à zéro | رجع كلشي كيف كان | إعادة كل شيء إلى الأصل
Remettre cette page à zéro | رجع هاد الصفحة كيف كانت | إعادة هذه الصفحة إلى الأصل
Aucun réglage trouvé. | ما كاين حتى إعداد. | لم يُعثر على أي إعداد.
Profil « {} » appliqué. | تطبق البروفيل « {} ». | تم تطبيق الملف « {} ».
Appuie encore une fois pour tout remettre à zéro. | ورك مرة خرى باش ترجع كلشي كيف كان. | اضغط مرة أخرى لإعادة كل شيء إلى الأصل.
Tous les réglages sont à leur valeur d'origine. | كاع الإعدادات رجعو كيف كانو. | عادت كل الإعدادات إلى قيمها الأصلية.
Réglages copiés : colle-les dans un message. | تنسخو الإعدادات: لصقهم فميساج. | نُسخت الإعدادات: الصقها في رسالة.
Copie impossible sur ce navigateur. | ما يمكنش النسخ فهاد المتصفح. | النسخ غير ممكن في هذا المتصفح.
Aucun code de réglages dans ce que tu as copié. | ما كاين حتى كود ديال الإعدادات فاللي نسختي. | لا يوجد رمز إعدادات فيما نسخته.
Réglages collés. | تلصقو الإعدادات. | تم لصق الإعدادات.
Colle le code ici | لصق الكود هنا | الصق الرمز هنا
Reprendre | كمل اللعب | متابعة
Changer les règles | بدل القواعد | تغيير القواعد
Changer les règles zombies | بدل قواعد الزومبي | تغيير قواعد الزومبي
Règles zombies : {} modifiées | قواعد الزومبي: {} تبدلو | قواعد الزومبي: تم تغيير {}
Règles modifiées | القواعد مبدلة | قواعد معدّلة
Pour les parties contre les zombies que tu crées. Une partie aux règles modifiées ne compte pas dans le classement. | للطروحة ضد الزومبي اللي كتصاوب نتا. الطرح اللي مبدلين فيه القواعد ما كيتحسبش فالترتيب. | للألعاب ضد الزومبي التي تنشئها. اللعبة ذات القواعد المعدّلة لا تُحتسب في الترتيب.
règles modifiées, hors classement | القواعد مبدلة، برا الترتيب | قواعد معدّلة، خارج الترتيب
La partie était en pause. | الطرح كان واقف. | كانت اللعبة متوقفة.
Chargeur vide : appuie sur recharger. | الشارجور خاوي: ورك على التعمار. | المخزن فارغ: اضغط على إعادة التلقيم.
Grognement | زمجرة | زمجرة
Un zombie frappe | زومبي كيضرب | زومبي يضرب
Un zombie tombe | زومبي طاح | زومبي يسقط
devant toi | قدامك | أمامك
derrière toi | من وراك | خلفك
à droite | على ليمن | على اليمين
à gauche | على ليسر | على اليسار
Doublé | جوج | ثنائية
Triplé | تلاتة | ثلاثية
Quadruplé | ربعة | رباعية
Carnage | مجزرة | مجزرة
Oui | إيه | نعم
Non | لا | لا
`;
export const SETTINGS_LANG = Object.fromEntries(TEXT.trim().split('\n').map((l) => { const [fr, ...tr] = l.split(' | '); return [fr, tr]; }));
