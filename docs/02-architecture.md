# معمارية NetVision

## شكل النظام

النظام مبني على 3 مستويات، كل مستوى بيغذي اللي بعده:

**Level 1 - Monitoring (المراقبة والتجميع)**

- الأجهزة (سويتش / راوتر / سيرفر) عليها SNMP شغال.
- snmp_exporter بيسأل الأجهزة كل 15 ثانية: استهلاك كل بورت، حالة اللينكات، uptime.
- Prometheus بيخزن كل القراءات كـ time-series.
- Grafana بترسم Dashboard لايف: ترافيك كل interface، حالة الأجهزة.

**Level 2 - Detection (اكتشاف الأنومالي)**

- خدمة Python بتسحب آخر 24 ساعة داتا من Prometheus API.
- Isolation Forest بيتدرب على الشكل الطبيعي للشبكة (مش محتاج داتا متعلمة "دي مشكلة ودي لأ").
- كل 30 ثانية بيقيم آخر نقطة: طبيعي ولا شاذ؟
- لو شاذ: تنبيه فوري على Telegram وإيميل + النتيجة بتترسم في Grafana.

**Level 3 - Prediction (التوقع)**

- كل 10 دقايق، موديل Prophet بياخد تاريخ الترافيك ويتوقع نص ساعة قدام.
- لو التوقع هيعدي حد معين (زي 80% من سعة اللينك): تنبيه استباقي + اقتراحات حل (Remedi­ation playbook).

## رسمة الـ Data Flow

الأجهزة ← SNMP ← snmp_exporter ← Prometheus ← Grafana (عرض)
وPrometheus ← ML Service (Isolation Forest + Prophet) ← تنبيهات Telegram/Email

## إزاي المستويات مربوطة ببعض؟

- من غير Level 1 مفيش داتا، فمفيش ML.
- Level 2 بيستخدم نفس الداتا اللي Prometheus خزنها، مش محتاج collection تاني.
- Level 3 نفس الكلام، بس بياخد تاريخ أطول (أيام) عشان يمسك الـ daily pattern.
- كل مستوى شغال لوحده: لو الـ ML وقف، المراقبة تفضل شغالة عادي.

## ليه اخترنا الأدوات دي؟

- **Prometheus + Grafana:** الـ standard في الصناعة للـ monitoring، مجانيين ومعروفين.
- **Isolation Forest:** مش محتاج labelled data، سريع، وبيشتغل كويس على numeric metrics. شرحه في المناقشة سهل: النقطة الغريبة بتتعزل أسرع في الشجر.
- **Prophet:** معمول للـ time-series اللي فيها seasonality يومية وأسبوعية، زي ترافيك الشبكات بالظبط. لو مش متسطب، فيه fallback بسيط بنفس المنطق.
- **Docker Compose:** المشروع كله بيشتغل بأمر واحد docker compose up، وده يفرق جداً في العرض.
