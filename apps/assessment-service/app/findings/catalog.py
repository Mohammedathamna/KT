"""The findings catalog (decision 0012, item 4).

Every rule has a stable code, a category, a default severity and its texts in English and
Arabic. A code never changes meaning: a new meaning gets a new code. The texts describe the
problem and why it matters to the business; the evidence carries the measured values.
"""

from dataclasses import dataclass
from typing import Any

from app.findings.model import Category, Finding, Severity, Text


@dataclass(frozen=True)
class Rule:
    code: str
    category: Category
    severity: Severity
    title: Text
    description: Text

    def finding(
        self, source: str, evidence: dict[str, Any] | None = None, severity: Severity | None = None
    ) -> Finding:
        return Finding(
            code=self.code,
            category=self.category,
            severity=severity or self.severity,
            title=self.title,
            description=self.description,
            source=source,
            evidence=evidence or {},
        )


def _rule(
    code: str, category: Category, severity: Severity, title: tuple[str, str], description: tuple[str, str]
) -> Rule:
    return Rule(
        code, category, severity, Text(en=title[0], ar=title[1]), Text(en=description[0], ar=description[1])
    )


P, S, A, M, T = (
    Category.PERFORMANCE,
    Category.SEO,
    Category.ACCESSIBILITY,
    Category.MOBILE,
    Category.TECHNICAL_QUALITY,
)
SEC, TECH = Category.SECURITY, Category.TECHNOLOGY
CRITICAL, HIGH, MEDIUM, LOW, INFO = (
    Severity.CRITICAL,
    Severity.HIGH,
    Severity.MEDIUM,
    Severity.LOW,
    Severity.INFO,
)

RULES: tuple[Rule, ...] = (
    # Performance (PageSpeed Insights, mobile).
    _rule(
        "performance.slow_lcp",
        P,
        HIGH,
        ("The main content loads slowly", "يظهر المحتوى الرئيسي ببطء"),
        (
            "The largest element on the page takes a long time to appear on a mobile connection. Visitors wait before they see what the page offers, and many leave.",
            "يستغرق أكبر عنصر في الصفحة وقتاً طويلاً ليظهر على اتصال الجوال. ينتظر الزوار قبل أن يروا ما تقدمه الصفحة، ويغادر كثير منهم.",
        ),
    ),
    _rule(
        "performance.slow_interaction",
        P,
        MEDIUM,
        ("The page is slow to respond while loading", "الصفحة بطيئة الاستجابة أثناء التحميل"),
        (
            "Scripts keep the browser busy while the page loads, so taps and clicks respond late.",
            "تُبقي البرامج النصية المتصفح مشغولاً أثناء تحميل الصفحة، فتتأخر الاستجابة للمس والنقر.",
        ),
    ),
    _rule(
        "performance.layout_shift",
        P,
        MEDIUM,
        ("Content moves while the page loads", "يتحرك المحتوى أثناء تحميل الصفحة"),
        (
            "Parts of the page shift after they appear. Visitors lose their place or tap the wrong thing.",
            "تتحرك أجزاء من الصفحة بعد ظهورها، فيفقد الزوار موضعهم أو يضغطون على العنصر الخطأ.",
        ),
    ),
    _rule(
        "performance.slow_server_response",
        P,
        MEDIUM,
        ("The server is slow to answer", "الخادم بطيء في الرد"),
        (
            "The first response from the server takes long, which delays everything that follows.",
            "يستغرق أول رد من الخادم وقتاً طويلاً، وهذا يؤخر كل ما يأتي بعده.",
        ),
    ),
    _rule(
        "performance.heavy_page",
        P,
        MEDIUM,
        ("The page is heavy to download", "حجم الصفحة كبير"),
        (
            "The page downloads a large amount of data, which is slow and costly on mobile data plans.",
            "تُنزّل الصفحة كمية كبيرة من البيانات، وهذا بطيء ومكلف على باقات بيانات الجوال.",
        ),
    ),
    _rule(
        "performance.unoptimized_images",
        P,
        MEDIUM,
        ("Images can be made much smaller", "يمكن تصغير حجم الصور كثيراً"),
        (
            "Images are larger than needed or use older formats. Smaller images load faster without visible loss.",
            "الصور أكبر من اللازم أو بصيغ قديمة. الصور الأصغر تُحمَّل أسرع دون فرق ملحوظ في الجودة.",
        ),
    ),
    _rule(
        "performance.render_blocking",
        P,
        MEDIUM,
        ("Files block the first display of the page", "ملفات تؤخر أول ظهور للصفحة"),
        (
            "Style sheets or scripts must load before anything is shown, which delays the first view.",
            "يجب تحميل ملفات التنسيق أو البرامج النصية قبل عرض أي شيء، وهذا يؤخر أول ظهور للصفحة.",
        ),
    ),
    _rule(
        "performance.unused_javascript",
        P,
        LOW,
        ("The page loads code it does not use", "تُحمّل الصفحة برمجيات لا تستخدمها"),
        (
            "A large part of the JavaScript is not used on this page but is still downloaded and processed.",
            "جزء كبير من برمجيات JavaScript لا يُستخدم في هذه الصفحة، ومع ذلك يُنزَّل ويُعالَج.",
        ),
    ),
    # Accessibility (PageSpeed Insights, mobile).
    _rule(
        "accessibility.low_contrast",
        A,
        MEDIUM,
        ("Some text is hard to read", "بعض النصوص صعبة القراءة"),
        (
            "Text and its background do not have enough contrast for many readers, especially outdoors or with weaker eyesight.",
            "لا يوجد تباين كافٍ بين النص وخلفيته لكثير من القراء، خاصة في الأماكن المفتوحة أو مع ضعف النظر.",
        ),
    ),
    _rule(
        "accessibility.images_missing_alt",
        A,
        MEDIUM,
        ("Images have no text description", "صور بلا وصف نصي"),
        (
            "Screen readers cannot describe these images, and search engines understand them less well.",
            "لا تستطيع قارئات الشاشة وصف هذه الصور، وتفهمها محركات البحث بشكل أقل.",
        ),
    ),
    _rule(
        "accessibility.unlabeled_fields",
        A,
        HIGH,
        ("Form fields have no labels", "حقول نماذج بلا عناوين"),
        (
            "Some form fields have no label that assistive technology can read, so some visitors cannot fill them in.",
            "بعض حقول النماذج ليس لها عنوان تقرؤه التقنيات المساعدة، فلا يستطيع بعض الزوار تعبئتها.",
        ),
    ),
    _rule(
        "accessibility.unnamed_controls",
        A,
        MEDIUM,
        ("Links or buttons have no name", "روابط أو أزرار بلا اسم"),
        (
            "Some links or buttons have no readable name, so screen reader users do not know what they do.",
            "بعض الروابط أو الأزرار ليس لها اسم مقروء، فلا يعرف مستخدمو قارئات الشاشة وظيفتها.",
        ),
    ),
    _rule(
        "accessibility.missing_language",
        A,
        LOW,
        ("The page language is not declared", "لغة الصفحة غير محددة"),
        (
            "Without a declared language, screen readers may read Arabic or English with the wrong pronunciation.",
            "بدون تحديد اللغة قد تقرأ قارئات الشاشة النص العربي أو الإنجليزي بنطق خاطئ.",
        ),
    ),
    # Mobile experience.
    _rule(
        "mobile.no_viewport",
        M,
        CRITICAL,
        ("The page is not set up for mobile screens", "الصفحة غير مهيأة لشاشات الجوال"),
        (
            "The page has no mobile viewport setting, so phones show a shrunken desktop page.",
            "لا تحتوي الصفحة على إعداد العرض للجوال، فتعرض الهواتف نسخة مصغّرة من صفحة الحاسوب.",
        ),
    ),
    _rule(
        "mobile.small_tap_targets",
        M,
        MEDIUM,
        ("Buttons and links are hard to tap", "الأزرار والروابط صعبة اللمس"),
        (
            "Some tap targets are too small or too close together for fingers.",
            "بعض العناصر القابلة للمس صغيرة جداً أو متقاربة جداً بالنسبة للأصابع.",
        ),
    ),
    _rule(
        "mobile.slow_on_mobile",
        M,
        HIGH,
        ("The website is slow on phones", "الموقع بطيء على الهواتف"),
        (
            "The overall mobile performance score is low. Most visitors in the region browse on phones.",
            "درجة الأداء العامة على الجوال منخفضة، ومعظم الزوار في المنطقة يتصفحون من الهواتف.",
        ),
    ),
    # SEO (homepage HTML).
    _rule(
        "seo.missing_title",
        S,
        HIGH,
        ("The page has no title", "الصفحة بلا عنوان"),
        (
            "The title is what search results and browser tabs show. Without it the page is hard to find and recognize.",
            "العنوان هو ما تعرضه نتائج البحث وتبويبات المتصفح. بدونه يصعب العثور على الصفحة وتمييزها.",
        ),
    ),
    _rule(
        "seo.title_length",
        S,
        LOW,
        ("The page title is too short or too long", "عنوان الصفحة قصير جداً أو طويل جداً"),
        (
            "Search results cut long titles, and very short ones say little about the business.",
            "تقطع نتائج البحث العناوين الطويلة، والعناوين القصيرة جداً لا تقول الكثير عن النشاط.",
        ),
    ),
    _rule(
        "seo.missing_meta_description",
        S,
        MEDIUM,
        ("The page has no description for search results", "لا يوجد وصف للصفحة في نتائج البحث"),
        (
            "Without a meta description, search engines pick a random part of the page to show under the title.",
            "بدون وصف للصفحة تختار محركات البحث جزءاً عشوائياً منها لعرضه تحت العنوان.",
        ),
    ),
    _rule(
        "seo.meta_description_length",
        S,
        LOW,
        ("The search description is too short or too long", "وصف البحث قصير جداً أو طويل جداً"),
        (
            "A description of about 70 to 160 characters is shown in full and explains the page best.",
            "الوصف الذي يتراوح بين 70 و160 حرفاً تقريباً يظهر كاملاً ويشرح الصفحة بشكل أفضل.",
        ),
    ),
    _rule(
        "seo.missing_h1",
        S,
        MEDIUM,
        ("The page has no main heading", "الصفحة بلا عنوان رئيسي"),
        (
            "A main heading (h1) tells visitors and search engines what the page is about.",
            "العنوان الرئيسي (h1) يخبر الزوار ومحركات البحث بموضوع الصفحة.",
        ),
    ),
    _rule(
        "seo.multiple_h1",
        S,
        LOW,
        ("The page has several main headings", "الصفحة فيها أكثر من عنوان رئيسي"),
        (
            "Several main headings make the topic of the page less clear.",
            "تعدد العناوين الرئيسية يجعل موضوع الصفحة أقل وضوحاً.",
        ),
    ),
    _rule(
        "seo.noindex",
        S,
        CRITICAL,
        ("Search engines are told not to list the page", "الصفحة تطلب من محركات البحث عدم إدراجها"),
        (
            "The homepage asks search engines not to index it, so it cannot appear in search results.",
            "تطلب الصفحة الرئيسية من محركات البحث عدم فهرستها، فلا يمكن أن تظهر في نتائج البحث.",
        ),
    ),
    _rule(
        "seo.missing_canonical",
        S,
        LOW,
        ("The preferred address of the page is not declared", "العنوان المفضّل للصفحة غير محدد"),
        (
            "A canonical link tells search engines which address to list when the same page is reachable in several ways.",
            "يخبر الرابط المرجعي (canonical) محركات البحث بالعنوان الذي يجب إدراجه عندما يمكن الوصول إلى الصفحة نفسها بعدة طرق.",
        ),
    ),
    _rule(
        "seo.missing_social_preview",
        S,
        LOW,
        ("Shared links have no preview", "الروابط المشتركة بلا معاينة"),
        (
            "Without Open Graph tags, links shared on WhatsApp or social media show no proper title or image.",
            "بدون وسوم Open Graph لا تظهر الروابط المشتركة على واتساب أو وسائل التواصل بعنوان أو صورة مناسبة.",
        ),
    ),
    _rule(
        "seo.missing_structured_data",
        S,
        LOW,
        ("No structured data for search engines", "لا توجد بيانات منظمة لمحركات البحث"),
        (
            "Structured data (schema.org) helps search engines show the business name, logo, products or reviews.",
            "تساعد البيانات المنظمة (schema.org) محركات البحث على عرض اسم النشاط وشعاره أو منتجاته أو تقييماته.",
        ),
    ),
    # Technical quality.
    _rule(
        "technical.error_status",
        T,
        CRITICAL,
        ("The homepage returns an error", "الصفحة الرئيسية تُرجع خطأ"),
        (
            "The server answered the homepage with an error code instead of the page.",
            "أجاب الخادم على طلب الصفحة الرئيسية برمز خطأ بدلاً من الصفحة.",
        ),
    ),
    _rule(
        "technical.no_https",
        T,
        CRITICAL,
        ("The website is not served securely", "الموقع لا يُقدَّم عبر اتصال آمن"),
        (
            "The website opens without HTTPS. Browsers mark it as not secure, and visitors' data is not protected in transit.",
            "يفتح الموقع بدون HTTPS. تصفه المتصفحات بأنه غير آمن، ولا تكون بيانات الزوار محمية أثناء نقلها.",
        ),
    ),
    _rule(
        "technical.no_https_redirect",
        T,
        HIGH,
        (
            "The insecure address does not move to the secure one",
            "العنوان غير الآمن لا ينتقل إلى العنوان الآمن",
        ),
        (
            "Opening the website with http:// does not redirect to https://, so some visitors use the insecure version.",
            "فتح الموقع عبر http://‎ لا يحوّل إلى https://‎، فيستخدم بعض الزوار النسخة غير الآمنة.",
        ),
    ),
    _rule(
        "technical.redirect_chain",
        T,
        MEDIUM,
        ("The homepage goes through several redirects", "الصفحة الرئيسية تمر بعدة تحويلات"),
        (
            "Each redirect adds a round trip before the page starts loading.",
            "كل تحويل يضيف رحلة ذهاب وإياب قبل أن تبدأ الصفحة بالتحميل.",
        ),
    ),
    _rule(
        "technical.broken_links",
        T,
        MEDIUM,
        ("Some links lead to missing pages", "بعض الروابط تؤدي إلى صفحات غير موجودة"),
        (
            "Links on the homepage lead to pages that return an error. Visitors hit dead ends and trust drops.",
            "روابط في الصفحة الرئيسية تؤدي إلى صفحات تُرجع خطأ. يصل الزوار إلى طريق مسدود وتقل ثقتهم.",
        ),
    ),
    _rule(
        "technical.mixed_content",
        T,
        MEDIUM,
        ("The secure page loads insecure files", "الصفحة الآمنة تُحمّل ملفات غير آمنة"),
        (
            "The page uses https:// but loads some images or scripts over http://. Browsers may block them.",
            "تستخدم الصفحة https://‎ لكنها تُحمّل بعض الصور أو البرامج النصية عبر http://‎، وقد تحظرها المتصفحات.",
        ),
    ),
    _rule(
        "technical.large_html",
        T,
        LOW,
        ("The page's HTML is very large", "حجم شيفرة HTML للصفحة كبير جداً"),
        (
            "The HTML document alone is very large, which slows down the first display.",
            "مستند HTML وحده كبير جداً، وهذا يبطئ أول ظهور للصفحة.",
        ),
    ),
    # Security headers (reported, not scored).
    _rule(
        "security.missing_hsts",
        SEC,
        MEDIUM,
        ("Browsers are not told to always use HTTPS", "لا يُطلب من المتصفحات استخدام HTTPS دائماً"),
        (
            "The Strict-Transport-Security header is missing, so a first visit can still be redirected to an insecure version.",
            "ترويسة Strict-Transport-Security غير موجودة، فقد تُحوَّل الزيارة الأولى إلى نسخة غير آمنة.",
        ),
    ),
    _rule(
        "security.missing_csp",
        SEC,
        LOW,
        ("No content security policy", "لا توجد سياسة لأمان المحتوى"),
        (
            "A Content-Security-Policy limits where scripts can come from and reduces the damage of injected code.",
            "تحدد سياسة أمان المحتوى (Content-Security-Policy) مصادر البرامج النصية المسموح بها، وتقلل ضرر الشيفرات المحقونة.",
        ),
    ),
    _rule(
        "security.missing_content_type_options",
        SEC,
        LOW,
        ("Browsers may guess file types", "قد تخمّن المتصفحات أنواع الملفات"),
        (
            "The X-Content-Type-Options header is missing, so browsers may treat files as a different type than intended.",
            "ترويسة X-Content-Type-Options غير موجودة، فقد تتعامل المتصفحات مع الملفات كنوع غير المقصود.",
        ),
    ),
    _rule(
        "security.missing_frame_protection",
        SEC,
        LOW,
        ("Other websites can embed this page", "يمكن لمواقع أخرى تضمين هذه الصفحة"),
        (
            "Without X-Frame-Options or a frame-ancestors policy, the page can be shown inside another site to trick visitors.",
            "بدون X-Frame-Options أو سياسة frame-ancestors يمكن عرض الصفحة داخل موقع آخر لخداع الزوار.",
        ),
    ),
    _rule(
        "security.missing_referrer_policy",
        SEC,
        LOW,
        ("Full addresses may be shared with other sites", "قد تُرسَل العناوين الكاملة إلى مواقع أخرى"),
        (
            "Without a Referrer-Policy, the full address of a page can be sent to other websites when visitors follow a link.",
            "بدون Referrer-Policy قد يُرسَل العنوان الكامل للصفحة إلى مواقع أخرى عندما يتبع الزوار رابطاً.",
        ),
    ),
    _rule(
        "security.server_version_exposed",
        SEC,
        LOW,
        ("The server reveals its software version", "الخادم يكشف إصدار برامجه"),
        (
            "Response headers show the exact server or framework version, which helps attackers look for known weaknesses.",
            "تُظهر ترويسات الرد إصدار الخادم أو إطار العمل بالضبط، وهذا يساعد المهاجمين في البحث عن ثغرات معروفة.",
        ),
    ),
    # Technology (informational).
    _rule(
        "technology.identified",
        TECH,
        INFO,
        ("Technology identified", "التقنيات المستخدمة"),
        (
            "Platforms, frameworks and services recognized from public headers and page code.",
            "المنصات وأطر العمل والخدمات التي تم التعرف عليها من الترويسات العامة وشيفرة الصفحة.",
        ),
    ),
)

CATALOG: dict[str, Rule] = {rule.code: rule for rule in RULES}


def rule(code: str) -> Rule:
    """The rule for a code. Raises KeyError for an unknown code (a programming error)."""
    return CATALOG[code]
