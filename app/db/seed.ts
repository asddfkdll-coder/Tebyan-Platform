import { eq } from "drizzle-orm";
import { getDb } from "../api/queries/connection";
import {
  adminUsers,
  ayahs,
  paymentMethods,
  surahs,
  teacherApplications,
  teacherProfiles,
  users,
  walletCredits,
  notifications,
} from "./schema";
import { hashPassword, newId } from "../api/lib/auth-utils";

// ─── نصوص السور (عينة جزء عمّ + الفاتحة + أول البقرة) ──────────────────────
const SURAHS: {
  number: number;
  nameAr: string;
  nameEn: string;
  ayahCount: number;
  revelationType: "meccan" | "medinan";
  ayahs: string[];
}[] = [
  {
    number: 1,
    nameAr: "الفاتحة",
    nameEn: "Al-Fatiha",
    ayahCount: 7,
    revelationType: "meccan",
    ayahs: [
      "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ",
      "الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ",
      "الرَّحْمَٰنِ الرَّحِيمِ",
      "مَالِكِ يَوْمِ الدِّينِ",
      "إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ",
      "اهْدِنَا الصِّرَاطَ الْمُسْتَقِيمَ",
      "صِرَاطَ الَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ الْمَغْضُوبِ عَلَيْهِمْ وَلَا الضَّالِّينَ",
    ],
  },
  {
    number: 2,
    nameAr: "البقرة",
    nameEn: "Al-Baqarah",
    ayahCount: 286,
    revelationType: "medinan",
    ayahs: [
      "الم",
      "ذَٰلِكَ الْكِتَابُ لَا رَيْبَ فِيهِ هُدًى لِّلْمُتَّقِينَ",
      "الَّذِينَ يُؤْمِنُونَ بِالْغَيْبِ وَيُقِيمُونَ الصَّلَاةَ وَمِمَّا رَزَقْنَاهُمْ يُنفِقُونَ",
      "وَالَّذِينَ يُؤْمِنُونَ بِمَا أُنزِلَ إِلَيْكَ وَمَا أُنزِلَ مِن قَبْلِكَ وَبِالْآخِرَةِ هُمْ يُوقِنُونَ",
      "أُولَٰئِكَ عَلَىٰ هُدًى مِّن رَّبِّهِمْ وَأُولَٰئِكَ هُمُ الْمُفْلِحُونَ",
    ],
  },
  {
    number: 97,
    nameAr: "القدر",
    nameEn: "Al-Qadr",
    ayahCount: 5,
    revelationType: "meccan",
    ayahs: [
      "إِنَّا أَنزَلْنَاهُ فِي لَيْلَةِ الْقَدْرِ",
      "وَمَا أَدْرَاكَ مَا لَيْلَةُ الْقَدْرِ",
      "لَيْلَةُ الْقَدْرِ خَيْرٌ مِّنْ أَلْفِ شَهْرٍ",
      "تَنَزَّلُ الْمَلَائِكَةُ وَالرُّوحُ فِيهَا بِإِذْنِ رَبِّهِم مِّن كُلِّ أَمْرٍ",
      "سَلَامٌ هِيَ حَتَّىٰ مَطْلَعِ الْفَجْرِ",
    ],
  },
  {
    number: 103,
    nameAr: "العصر",
    nameEn: "Al-Asr",
    ayahCount: 3,
    revelationType: "meccan",
    ayahs: [
      "وَالْعَصْرِ",
      "إِنَّ الْإِنسَانَ لَفِي خُسْرٍ",
      "إِلَّا الَّذِينَ آمَنُوا وَعَمِلُوا الصَّالِحَاتِ وَتَوَاصَوْا بِالْحَقِّ وَتَوَاصَوْا بِالصَّبْرِ",
    ],
  },
  {
    number: 105,
    nameAr: "الفيل",
    nameEn: "Al-Fil",
    ayahCount: 5,
    revelationType: "meccan",
    ayahs: [
      "أَلَمْ تَرَ كَيْفَ فَعَلَ رَبُّكَ بِأَصْحَابِ الْفِيلِ",
      "أَلَمْ يَجْعَلْ كَيْدَهُمْ فِي تَضْلِيلٍ",
      "وَأَرْسَلَ عَلَيْهِمْ طَيْرًا أَبَابِيلَ",
      "تَرْمِيهِم بِحِجَارَةٍ مِّن سِجِّيلٍ",
      "فَجَعَلَهُمْ كَعَصْفٍ مَّأْكُولٍ",
    ],
  },
  {
    number: 106,
    nameAr: "قريش",
    nameEn: "Quraysh",
    ayahCount: 4,
    revelationType: "meccan",
    ayahs: [
      "لِإِيلَافِ قُرَيْشٍ",
      "إِيلَافِهِمْ رِحْلَةَ الشِّتَاءِ وَالصَّيْفِ",
      "فَلْيَعْبُدُوا رَبَّ هَٰذَا الْبَيْتِ",
      "الَّذِي أَطْعَمَهُم مِّن جُوعٍ وَآمَنَهُم مِّنْ خَوْفٍ",
    ],
  },
  {
    number: 107,
    nameAr: "الماعون",
    nameEn: "Al-Ma'un",
    ayahCount: 7,
    revelationType: "meccan",
    ayahs: [
      "أَرَأَيْتَ الَّذِي يُكَذِّبُ بِالدِّينِ",
      "فَذَٰلِكَ الَّذِي يَدُعُّ الْيَتِيمَ",
      "وَلَا يَحُضُّ عَلَىٰ طَعَامِ الْمِسْكِينِ",
      "فَوَيْلٌ لِّلْمُصَلِّينَ",
      "الَّذِينَ هُمْ عَن صَلَاتِهِمْ سَاهُونَ",
      "الَّذِينَ هُمْ يُرَاءُونَ",
      "وَيَمْنَعُونَ الْمَاعُونَ",
    ],
  },
  {
    number: 108,
    nameAr: "الكوثر",
    nameEn: "Al-Kawthar",
    ayahCount: 3,
    revelationType: "meccan",
    ayahs: [
      "إِنَّا أَعْطَيْنَاكَ الْكَوْثَرَ",
      "فَصَلِّ لِرَبِّكَ وَانْحَرْ",
      "إِنَّ شَانِئَكَ هُوَ الْأَبْتَرُ",
    ],
  },
  {
    number: 109,
    nameAr: "الكافرون",
    nameEn: "Al-Kafirun",
    ayahCount: 6,
    revelationType: "meccan",
    ayahs: [
      "قُلْ يَا أَيُّهَا الْكَافِرُونَ",
      "لَا أَعْبُدُ مَا تَعْبُدُونَ",
      "وَلَا أَنتُمْ عَابِدُونَ مَا أَعْبُدُ",
      "وَلَا أَنَا عَابِدٌ مَّا عَبَدتُّمْ",
      "وَلَا أَنتُمْ عَابِدُونَ مَا أَعْبُدُ",
      "لَكُمْ دِينُكُمْ وَلِيَ دِينِ",
    ],
  },
  {
    number: 110,
    nameAr: "النصر",
    nameEn: "An-Nasr",
    ayahCount: 3,
    revelationType: "medinan",
    ayahs: [
      "إِذَا جَاءَ نَصْرُ اللَّهِ وَالْفَتْحُ",
      "وَرَأَيْتَ النَّاسَ يَدْخُلُونَ فِي دِينِ اللَّهِ أَفْوَاجًا",
      "فَسَبِّحْ بِحَمْدِ رَبِّكَ وَاسْتَغْفِرْهُ إِنَّهُ كَانَ تَوَّابًا",
    ],
  },
  {
    number: 111,
    nameAr: "المسد",
    nameEn: "Al-Masad",
    ayahCount: 5,
    revelationType: "meccan",
    ayahs: [
      "تَبَّتْ يَدَا أَبِي لَهَبٍ وَتَبَّ",
      "مَا أَغْنَىٰ عَنْهُ مَالُهُ وَمَا كَسَبَ",
      "سَيَصْلَىٰ نَارًا ذَاتَ لَهَبٍ",
      "وَامْرَأَتُهُ حَمَّالَةَ الْحَطَبِ",
      "فِي جِيدِهَا حَبْلٌ مِّن مَّسَدٍ",
    ],
  },
  {
    number: 112,
    nameAr: "الإخلاص",
    nameEn: "Al-Ikhlas",
    ayahCount: 4,
    revelationType: "meccan",
    ayahs: [
      "قُلْ هُوَ اللَّهُ أَحَدٌ",
      "اللَّهُ الصَّمَدُ",
      "لَمْ يَلِدْ وَلَمْ يُولَدْ",
      "وَلَمْ يَكُن لَّهُ كُفُوًا أَحَدٌ",
    ],
  },
  {
    number: 113,
    nameAr: "الفلق",
    nameEn: "Al-Falaq",
    ayahCount: 5,
    revelationType: "meccan",
    ayahs: [
      "قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ",
      "مِن شَرِّ مَا خَلَقَ",
      "وَمِن شَرِّ غَاسِقٍ إِذَا وَقَبَ",
      "وَمِن شَرِّ النَّفَّاثَاتِ فِي الْعُقَدِ",
      "وَمِن شَرِّ حَاسِدٍ إِذَا حَسَدَ",
    ],
  },
  {
    number: 114,
    nameAr: "الناس",
    nameEn: "An-Nas",
    ayahCount: 6,
    revelationType: "meccan",
    ayahs: [
      "قُلْ أَعُوذُ بِرَبِّ النَّاسِ",
      "مَلِكِ النَّاسِ",
      "إِلَٰهِ النَّاسِ",
      "مِن شَرِّ الْوَسْوَاسِ الْخَنَّاسِ",
      "الَّذِي يُوَسْوِسُ فِي صُدُورِ النَّاسِ",
      "مِنَ الْجِنَّةِ وَالنَّاسِ",
    ],
  },
];

const TEACHERS = [
  {
    fullName: "الشيخ عبدالرحمن الحميري",
    email: "teacher.yemen@tibyan.app",
    country: "اليمن",
    bio: "مجاز في القراءة والتجويد بالسند المتصل منذ 15 عاماً. أدرّس طلاباً من أوروبا وأمريكا وأحرص على التدرج من التأسيس حتى الإتقان.",
    hourlyRate: 8,
    specialties: ["تجويد", "إجازة بالسند", "حفظ"],
    rating: 4.9,
    totalSessions: 320,
    certificates: [{ name: "إجازة حفص عن عاصم", url: "https://example.com/cert/hafs.pdf" }],
  },
  {
    fullName: "الشيخ أبو بكر الشامي",
    email: "teacher.syria@tibyan.app",
    country: "سوريا",
    bio: "معلم قرآن في الجمعيات الشرعية بدمشق سابقاً. متخصص في الحفظ الموجّه وبرامج المراجعة للحفاظ، وخبرة 12 سنة في التعليم عن بُعد.",
    hourlyRate: 10,
    specialties: ["حفظ", "قراءات", "تجويد"],
    rating: 4.8,
    totalSessions: 275,
    certificates: [{ name: "إجازة القراءات العشر الصغرى", url: "https://example.com/cert/qiraat.pdf" }],
  },
  {
    fullName: "الأستاذة مريم القدسية",
    email: "teacher.palestine@tibyan.app",
    country: "فلسطين",
    bio: "معلمة قرآن ومتخصصة في تأسيس النطق للأطفال والناطقين بغير العربية. أسلوب صبور ومحبب يناسب المبتدئين والصغار.",
    hourlyRate: 7,
    specialties: ["تأسيس نطق", "أطفال", "تجويد"],
    rating: 5.0,
    totalSessions: 410,
    certificates: [{ name: "إجازة التجويد للمعلمات", url: "https://example.com/cert/tajweed.pdf" }],
  },
];

async function seed() {
  const db = getDb();
  console.log("🌱 Seeding Tibyan database...");

  // ─── 1. المشرف الافتراضي (admin / admin — يُجبر على التغيير) ─────────────
  const [existingAdmin] = await db
    .select()
    .from(adminUsers)
    .where(eq(adminUsers.username, "admin"))
    .limit(1);
  if (!existingAdmin) {
    await db.insert(adminUsers).values({
      id: newId(),
      username: "admin",
      passwordHash: await hashPassword("admin"),
      role: "super_admin",
      mustChangePassword: true,
    });
    console.log("✔ admin user created (admin/admin, forced change on first login)");
  }

  // ─── 2. طرق الدفع الافتراضية ─────────────────────────────────────────────
  const existingMethods = await db.select().from(paymentMethods).limit(1);
  if (!existingMethods.length) {
    await db.insert(paymentMethods).values([
      {
        id: newId(),
        name: "Stripe — بطاقات دولية",
        type: "stripe",
        isActive: true,
        instructions: "ادفع بأمان ببطاقتك الائتمانية أو Apple Pay / Google Pay",
        config: { note: "Credit/Debit cards, Apple Pay, Google Pay" },
        platformFeePercent: "2.90",
        minAmount: "5.00",
        maxAmount: "1000.00",
        sortOrder: 1,
      },
      {
        id: newId(),
        name: "بنك الكريمي — اليمن",
        type: "krem",
        isActive: true,
        instructions:
          "حوّل المبلغ إلى حساب الكريمي: 3001234567 باسم «منصة تبيان»، ثم ارفع صورة الإيصال هنا وسنضيف الرصيد بعد التحقق.",
        config: { accountNumber: "3001234567", beneficiary: "منصة تبيان", branch: "صنعاء" },
        platformFeePercent: "0.00",
        minAmount: "5.00",
        maxAmount: "500.00",
        sortOrder: 2,
      },
      {
        id: newId(),
        name: "محفظة جوالي — اليمن",
        type: "jawali",
        isActive: true,
        instructions:
          "أرسل المبلغ إلى محفظة جوالي رقم 777123456 باسم «Tibyan»، ثم ارفع لقطة شاشة للتحويل وسيُضاف الرصيد بعد التحقق.",
        config: { walletNumber: "777123456", beneficiary: "Tibyan" },
        platformFeePercent: "0.00",
        minAmount: "3.00",
        maxAmount: "300.00",
        sortOrder: 3,
      },
    ]);
    console.log("✔ payment methods seeded (Stripe, Krem, Jawali)");
  }

  // ─── 3. السور والآيات ─────────────────────────────────────────────────────
  const existingSurahs = await db.select().from(surahs).limit(1);
  if (!existingSurahs.length) {
    for (const s of SURAHS) {
      await db.insert(surahs).values({
        number: s.number,
        nameAr: s.nameAr,
        nameEn: s.nameEn,
        ayahCount: s.ayahCount,
        availableCount: s.ayahs.length,
        revelationType: s.revelationType,
        isActive: true,
      });
      await db.insert(ayahs).values(
        s.ayahs.map((text, i) => ({
          id: newId(),
          surahNumber: s.number,
          ayahNumber: i + 1,
          textUthmani: text,
        })),
      );
    }
    console.log(`✔ ${SURAHS.length} surahs seeded with ${SURAHS.reduce((a, s) => a + s.ayahs.length, 0)} ayahs`);
  }

  // ─── 4. معلمون تجريبيون معتمدون ──────────────────────────────────────────
  for (const t of TEACHERS) {
    const [exists] = await db.select().from(users).where(eq(users.email, t.email)).limit(1);
    if (exists) continue;
    const uid = newId();
    await db.insert(users).values({
      id: uid,
      fullName: t.fullName,
      email: t.email,
      passwordHash: await hashPassword("Teacher@123"),
      userType: "teacher",
      authProvider: "email",
      emailVerified: true,
      level: "advanced",
      goal: "تعليم القرآن الكريم",
      country: t.country,
    });
    await db.insert(walletCredits).values({
      id: newId(),
      userId: uid,
      freeBalance: "1000.00",
      paidBalance: "0.00",
    });
    await db.insert(teacherProfiles).values({
      id: newId(),
      userId: uid,
      country: t.country,
      bio: t.bio,
      specialties: t.specialties,
      hourlyRate: t.hourlyRate.toFixed(2),
      rating: t.rating.toFixed(2),
      totalSessions: t.totalSessions,
      isApproved: true,
    });
    await db.insert(teacherApplications).values({
      id: newId(),
      userId: uid,
      bio: t.bio,
      country: t.country,
      hourlyRate: t.hourlyRate.toFixed(2),
      certificates: t.certificates,
      status: "approved",
      reviewedAt: new Date(),
    });
    await db.insert(notifications).values({
      id: newId(),
      userId: uid,
      title: "🎉 أهلاً بك في تِبيان!",
      body: "لقد حصلت على 1000 توكن مجاني لبدء رحلة التسميع الآلي. استمتع!",
      type: "success",
    });
    console.log(`✔ teacher seeded: ${t.fullName}`);
  }

  // ─── 5. طالب تجريبي ───────────────────────────────────────────────────────
  const demoEmail = "student@tibyan.app";
  const [demoExists] = await db.select().from(users).where(eq(users.email, demoEmail)).limit(1);
  if (!demoExists) {
    const uid = newId();
    await db.insert(users).values({
      id: uid,
      fullName: "أحمد الطالب",
      email: demoEmail,
      passwordHash: await hashPassword("Student@123"),
      userType: "student",
      authProvider: "email",
      emailVerified: true,
      level: "intermediate",
      goal: "تصحيح التلاوة والتجويد",
    });
    await db.insert(walletCredits).values({
      id: newId(),
      userId: uid,
      freeBalance: "1000.00",
      paidBalance: "25.00",
    });
    await db.insert(notifications).values({
      id: newId(),
      userId: uid,
      title: "🎉 أهلاً بك في تِبيان!",
      body: "لقد حصلت على 1000 توكن مجاني لبدء رحلة التسميع الآلي. استمتع!",
      type: "success",
    });
    console.log("✔ demo student seeded (student@tibyan.app / Student@123)");
  }

  console.log("✅ Seeding complete.");
  process.exit(0);
}

seed().catch((e) => {
  console.error("Seed failed:", e);
  process.exit(1);
});
