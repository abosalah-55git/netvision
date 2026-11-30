# دليل تشغيل NetVision

## المتطلبات

- جهاز عليه **Docker Desktop** (Windows / Linux / Mac)
- متصفح
- اختياري: GNS3 أو Packet Tracer أو سويتش حقيقي للـ lab

## التشغيل في دقيقتين (Demo mode)

الـ Demo mode فيه سويتش وهمي بيطلع نفس أرقام السويتش الحقيقي، عشان تشوف النظام شغال من غير أي أجهزة:

1. فك ضغط ملف المشروع وافتح terminal جوا الفولدر
2. شغل: docker compose up -d
3. افتح Grafana على http://localhost:3000 وسجل دخول بـ admin / netvision
4. هتلاقي Dashboard جاهزة اسمها NetVision فيها الترافيك لايف
5. خدمة الـ ML شغالة على http://localhost:8000/metrics

## التوصيل بأجهزة حقيقية

1. فعل SNMP على السويتش. على Cisco:

```
enable
configure terminal
snmp-server community public RO
snmp-server host 192.168.1.10 version 2c public
end
write memory
```

(استبدل 192.168.1.10 بـ IP الجهاز اللي عليه NetVision)

2. في ملف prometheus/prometheus.yml غير السطر 192.168.1.1 لـ IP السويتش بتاعك
3. شغل من جديد: docker compose up -d
4. افتح http://localhost:9090/targets وتأكد إن حالة job اسمه snmp هي UP

ملحوظة: community اسمها public هنا عشان دي بيئة lab تعليمية. في أي شبكة حقيقية لازم community قوية وSNMPv3.

## في GNS3 / Packet Tracer

- GNS3: شغل راوتر أو سويتش IOU/IOSv، ووصله بشبكة NAT عشان الـ Docker host يقدر يوصله.
- Packet Tracer: مفيهوش SNMP كامل، فالأفضل GNS3. لو Packet Tracer بس، استخدم الـ simulator.

## التنبيهات على Telegram

1. كلم @BotFather على Telegram واعمل bot جديد، هيديك token
2. كلم الـ bot من حسابك، وبعدين هات الـ chat id من:
   https://api.telegram.org/bot<التوكن>/getUpdates
3. حطهم في ملف .env جنب docker-compose.yml:

```
TELEGRAM_BOT_TOKEN=التوكن
TELEGRAM_CHAT_ID=الشات اي دي
```

4. شغل من جديد. أول أنومالي هيوصلك على Telegram.

## لو حاجة وقفت

- docker compose logs prometheus أو grafana أو ml عشان تشوف المشكلة
- لو targets حالتها DOWN: تأكد إن SNMP متفعل والـ IP صح
- لو الـ ML بيطبع loop error: استنى دقيقتين، Prometheus بيكون لسه بيجمع داتا
