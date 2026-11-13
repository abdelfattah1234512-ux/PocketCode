import { LearningExercise } from '../types/editor';
import { colorsMatch } from '../utils/learningChecker';

export const LEARNING_EXERCISES: LearningExercise[] = [
  // ==========================================
  // 1. HTML Basics (أساسيات HTML)
  // ==========================================
  {
    id: 'html-1',
    topic: 'html-basics',
    order: 1,
    title: '1. العنوان الرئيسي والفقرة (h1 & p)',
    instructions:
      'أنشئ صفحة تحتوي على عنوان رئيسي <h1> وبداخله كلمة "PocketCode"، وأضف أسفله عنصر فقرة <p> يحتوي على نص تعريفي لا يقل عن 10 أحرف.',
    hint: 'استخدم <h1>PocketCode</h1> و <p>مرحباً بكم في محرر الويب</p> داخل وسم <body>.',
    starter: {
      html: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Welcome</title>
</head>
<body>
  <!-- اكتب الكود هنا -->
  
</body>
</html>`,
      css: `body { font-family: system-ui, sans-serif; padding: 24px; background: #0f172a; color: #f8fafc; }`,
      js: ``,
    },
    checks: [
      {
        label: 'وجود وسم <h1> يحتوي على PocketCode',
        explanation: 'أضف عنصراً من نوع <h1> واكتب بداخله PocketCode.',
        test: (doc) => {
          const h1 = doc.querySelector('h1');
          return Boolean(h1 && h1.textContent && h1.textContent.toLowerCase().includes('pocketcode'));
        },
      },
      {
        label: 'وجود وسم <p> يحتوي على 10 أحرف على الأقل',
        explanation: 'تأكد من وجود وسم <p> به جملة وصفية من 10 أحرف أو أكثر.',
        test: (doc) => {
          const p = doc.querySelector('p');
          return Boolean(p && p.textContent && p.textContent.trim().length >= 10);
        },
      },
    ],
  },
  {
    id: 'html-2',
    topic: 'html-basics',
    order: 2,
    title: '2. القائمة غير المرتبة (ul & li)',
    instructions:
      'أنشئ قائمة غير مرتبة <ul> تحتوي على 3 عناصر <li> على الأقل (مثل HTML و CSS و JavaScript)، وكل عنصر يجب أن يحتوي على نص غير فارغ.',
    hint: 'استخدم اختصار Emmet مثل ul>li*3 ثم اضغط Tab لتوليدها بسرعة!',
    starter: {
      html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"></head>
<body>
  <h2>مهارات الويب</h2>
  <!-- أضف ul هنا -->
  
</body>
</html>`,
      css: `body { font-family: system-ui, sans-serif; padding: 24px; }`,
      js: ``,
    },
    checks: [
      {
        label: 'وجود قائمة <ul> في الصفحة',
        explanation: 'لم يتم العثور على عنصر <ul>.',
        test: (doc) => Boolean(doc.querySelector('ul')),
      },
      {
        label: 'تحتوي القائمة على 3 عناصر <li> على الأقل بنص واضح',
        explanation: 'أضف 3 عناصر <li> داخل <ul> وبداخل كل عنصر نص غير فارغ.',
        test: (doc) => {
          const items = Array.from(doc.querySelectorAll('ul > li'));
          return items.length >= 3 && items.every((li) => (li.textContent || '').trim().length > 0);
        },
      },
    ],
  },
  {
    id: 'html-3',
    topic: 'html-basics',
    order: 3,
    title: '3. الروابط والصور (a & img)',
    instructions:
      'أضف رابطاً <a href="https://example.com"> بنص واضح، وصورة <img> تحتوي على خاصيتي src و alt لوصف الصورة.',
    hint: '<img src="data:image/svg+xml,..." alt="Logo" /> وأضف href للرابط.',
    starter: {
      html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"></head>
<body>
  <div class="card">
    <!-- أضف الصورة والرابط هنا -->
    
  </div>
</body>
</html>`,
      css: `body { font-family: system-ui, sans-serif; padding: 24px; } img { width: 80px; height: 80px; display: block; margin-bottom: 12px; }`,
      js: ``,
    },
    checks: [
      {
        label: 'وجود رابط <a> يحتوي على href غير فارغ ونص للرابط',
        explanation: 'أضف وسم <a href="https://...">...</a>.',
        test: (doc) => {
          const a = doc.querySelector('a[href]');
          return Boolean(a && (a.getAttribute('href') || '').trim().length > 0 && (a.textContent || '').trim().length > 0);
        },
      },
      {
        label: 'وجود صورة <img> مع خاصيتي src و alt',
        explanation: 'يجب إضافة وسم <img> مع src غير فارغ و alt غير فارغ لدعم الوصول Accessibility.',
        test: (doc) => {
          const img = doc.querySelector('img');
          return Boolean(
            img &&
              (img.getAttribute('src') || '').trim().length > 0 &&
              (img.getAttribute('alt') || '').trim().length > 0
          );
        },
      },
    ],
  },
  {
    id: 'html-4',
    topic: 'html-basics',
    order: 4,
    title: '4. نموذج الإدخال (form & input)',
    instructions:
      'أنشئ نموذجاً <form> يحتوي على <label> مرتبط أو وصفي، وحقل إدخال للبريد الإلكتروني <input type="email" required>، وزر إرسال <button type="submit">.',
    hint: 'اكتب <form> وبداخله <label>Email</label><input type="email" required><button type="submit">Send</button></form>',
    starter: {
      html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"></head>
<body>
  <!-- أنشئ النموذج هنا -->
  
</body>
</html>`,
      css: `body { font-family: system-ui, sans-serif; padding: 24px; } form { display: flex; flex-direction: column; gap: 8px; max-width: 280px; }`,
      js: ``,
    },
    checks: [
      {
        label: 'وجود وسم <form> وبداخله حقل <input type="email">',
        explanation: 'ضع <input type="email" required> داخل <form>.',
        test: (doc) => Boolean(doc.querySelector('form input[type="email"]')),
      },
      {
        label: 'وجود <label> وزر <button type="submit"> داخل النموذج',
        explanation: 'أضف وسم <label> وزر من نوع submit داخل نفس <form>.',
        test: (doc) =>
          Boolean(doc.querySelector('form label') && doc.querySelector('form button[type="submit"]')),
      },
    ],
  },

  // ==========================================
  // 2. CSS Basics (أساسيات CSS)
  // ==========================================
  {
    id: 'css-1',
    topic: 'css-basics',
    order: 5,
    title: '5. الألوان والخلفيات (color & background)',
    instructions:
      'غيّر لون النص لعنصر h1 ليصبح الأحمر (red أو #ff0000)، واجعل خلفية العنصر .box باللون #0f172a.',
    hint: 'في ملف CSS اكتب color: red; للعنوان h1 و background-color: #0f172a; للعنصر .box.',
    starter: {
      html: `<div class="box">
  <h1>Color Challenge</h1>
  <p>Style this box with CSS</p>
</div>`,
      css: `.box {
  padding: 24px;
  color: #f8fafc;
}

h1 {
  /* أضف اللون هنا */
}`,
      js: ``,
    },
    checks: [
      {
        label: 'لون العنوان h1 هو الأحمر (red / #f00 / rgb(255, 0, 0))',
        explanation: 'اضبط الخاصية color: red; على العنصر h1.',
        test: (doc, win) => {
          const h1 = doc.querySelector('h1');
          if (!h1) return false;
          return colorsMatch(win.getComputedStyle(h1).color, 'red');
        },
      },
      {
        label: 'لون خلفية .box هو #0f172a',
        explanation: 'اضبط background-color: #0f172a; داخل قاعدة .box.',
        test: (doc, win) => {
          const box = doc.querySelector('.box');
          if (!box) return false;
          return colorsMatch(win.getComputedStyle(box).backgroundColor, '#0f172a');
        },
      },
    ],
  },
  {
    id: 'css-2',
    topic: 'css-basics',
    order: 6,
    title: '6. نموذج الصندوق (Padding, Border & Radius)',
    instructions:
      'نسّق البطاقة .card بإعطائها padding داخلي لا يقل عن 20px، وإطار border بسمك 2px solid، وزوايا دائرية border-radius بقيمة 12px أو أكثر.',
    hint: 'استخدم padding: 20px; border: 2px solid #38bdf8; border-radius: 12px;',
    starter: {
      html: `<div class="card">PocketCode Card</div>`,
      css: `.card {
  background: #1e293b;
  color: white;
  /* أضف الخصائص هنا */
}`,
      js: ``,
    },
    checks: [
      {
        label: 'مساحة padding داخلية >= 20px',
        explanation: 'تأكد أن padding-top في .card لا يقل عن 20px.',
        test: (doc, win) => {
          const el = doc.querySelector('.card');
          if (!el) return false;
          return parseFloat(win.getComputedStyle(el).paddingTop) >= 20;
        },
      },
      {
        label: 'إطار border بسمك 2px ونمط solid',
        explanation: 'اكتب border: 2px solid #38bdf8; مثلاً على .card.',
        test: (doc, win) => {
          const el = doc.querySelector('.card');
          if (!el) return false;
          const st = win.getComputedStyle(el);
          return parseFloat(st.borderTopWidth) >= 2 && st.borderTopStyle === 'solid';
        },
      },
      {
        label: 'زوايا دائرية border-radius >= 12px',
        explanation: 'اضبط border-radius: 12px; أو أكثر على .card.',
        test: (doc, win) => {
          const el = doc.querySelector('.card');
          if (!el) return false;
          return parseFloat(win.getComputedStyle(el).borderTopLeftRadius) >= 12;
        },
      },
    ],
  },
  {
    id: 'css-3',
    topic: 'css-basics',
    order: 7,
    title: '7. تنسيق الخط والمحاذاة (Typography)',
    instructions:
      'قم بمحاذاة النص في العنصر .title إلى المنتصف (text-align: center)، واجعل حجم الخط font-size لا يقل عن 28px وبوزن عريض font-weight >= 700.',
    hint: 'text-align: center; font-size: 28px; font-weight: bold;',
    starter: {
      html: `<h1 class="title">Typographic Hero</h1>`,
      css: `.title {
  color: #0284c7;
  /* نسق الخط هنا */
}`,
      js: ``,
    },
    checks: [
      {
        label: 'محاذاة النص في المنتصف (text-align: center)',
        explanation: 'أضف text-align: center; إلى .title.',
        test: (doc, win) => {
          const el = doc.querySelector('.title');
          return Boolean(el && win.getComputedStyle(el).textAlign === 'center');
        },
      },
      {
        label: 'حجم الخط 28px على الأقل وبوزن عريض (700/bold)',
        explanation: 'اضبط font-size: 28px; و font-weight: 700;.',
        test: (doc, win) => {
          const el = doc.querySelector('.title');
          if (!el) return false;
          const st = win.getComputedStyle(el);
          const weight = parseInt(st.fontWeight, 10);
          return parseFloat(st.fontSize) >= 28 && (weight >= 700 || st.fontWeight === 'bold');
        },
      },
    ],
  },
  {
    id: 'css-4',
    topic: 'css-basics',
    order: 8,
    title: '8. زر تفاعلي احترافي (Button Style)',
    instructions:
      'نسّق الزر .cta-btn ليكون بمؤشر يد cursor: pointer، وبدون حدود خارجية (border: none)، وبخلفية بلون #10b981 ونص أبيض.',
    hint: 'cursor: pointer; border: none; background-color: #10b981; color: #ffffff;',
    starter: {
      html: `<button class="cta-btn">ابدأ الآن</button>`,
      css: `.cta-btn {
  padding: 12px 24px;
  border-radius: 8px;
  /* أكمل التنسيق */
}`,
      js: ``,
    },
    checks: [
      {
        label: 'مؤشر الفأرة cursor: pointer',
        explanation: 'أضف cursor: pointer; على .cta-btn.',
        test: (doc, win) => {
          const el = doc.querySelector('.cta-btn');
          return Boolean(el && win.getComputedStyle(el).cursor === 'pointer');
        },
      },
      {
        label: 'لون الخلفية #10b981 ولون النص أبيض #ffffff',
        explanation: 'أضف background-color: #10b981; و color: white;.',
        test: (doc, win) => {
          const el = doc.querySelector('.cta-btn');
          if (!el) return false;
          const st = win.getComputedStyle(el);
          return colorsMatch(st.backgroundColor, '#10b981') && colorsMatch(st.color, '#ffffff');
        },
      },
    ],
  },

  // ==========================================
  // 3. Flexbox Layout (تنسيق Flexbox)
  // ==========================================
  {
    id: 'flex-1',
    topic: 'flexbox',
    order: 9,
    title: '9. الصف المرن والمسافات (Flex Row & Gap)',
    instructions:
      'حوّل الحاوية .row إلى Flex container بوضع العناصر أفقياً في صف مع مسافة gap تساوي 16px على الأقل بينها.',
    hint: 'display: flex; gap: 16px;',
    starter: {
      html: `<div class="row">
  <div class="pill">One</div>
  <div class="pill">Two</div>
  <div class="pill">Three</div>
</div>`,
      css: `.row {
  background: #1e293b;
  padding: 16px;
  /* فعّل flex هنا */
}
.pill {
  background: #38bdf8;
  color: #0f172a;
  padding: 10px 18px;
  font-weight: bold;
}`,
      js: ``,
    },
    checks: [
      {
        label: 'الحاوية .row تستخدم display: flex',
        explanation: 'أضف display: flex; داخل قاعدة .row.',
        test: (doc, win) => {
          const el = doc.querySelector('.row');
          return Boolean(el && win.getComputedStyle(el).display === 'flex');
        },
      },
      {
        label: 'وجود مسافة gap لا تقل عن 16px بين العناصر',
        explanation: 'استخدم gap: 16px; داخل .row.',
        test: (doc, win) => {
          const el = doc.querySelector('.row');
          if (!el) return false;
          const gapVal = parseFloat(win.getComputedStyle(el).columnGap || '0');
          return gapVal >= 16;
        },
      },
    ],
  },
  {
    id: 'flex-2',
    topic: 'flexbox',
    order: 10,
    title: '10. التوسيط المثالي (Center Everything)',
    instructions:
      'اجعل البطاقة .badge تتوسط تماماً أفقياً وعمودياً داخل الحاوية .stage ذات الارتفاع 300px باستخدام Flexbox.',
    hint: 'display: flex; justify-content: center; align-items: center;',
    starter: {
      html: `<div class="stage">
  <div class="badge">Centered!</div>
</div>`,
      css: `.stage {
  height: 300px;
  background: #0f172a;
  /* أضف خصائص التوسيط هنا */
}
.badge {
  padding: 14px 24px;
  background: #38bdf8;
  color: #0f172a;
  font-weight: 700;
  border-radius: 10px;
}`,
      js: ``,
    },
    checks: [
      {
        label: 'تفعيل justify-content: center و align-items: center',
        explanation: 'تأكد من كتابة display: flex; justify-content: center; align-items: center;.',
        test: (doc, win) => {
          const stage = doc.querySelector('.stage');
          if (!stage) return false;
          const st = win.getComputedStyle(stage);
          return st.display === 'flex' && st.justifyContent === 'center' && st.alignItems === 'center';
        },
      },
    ],
  },
  {
    id: 'flex-3',
    topic: 'flexbox',
    order: 11,
    title: '11. شريط التنقل (Navbar Space-Between)',
    instructions:
      'رتّب عناصر الشريط .navbar باستخدام Flexbox بحيث يكون الشعار .brand في طرف والروابط .links في الطرف المقابل (space-between) ومتحاذين عمودياً في الوسط.',
    hint: 'أضف display: flex; justify-content: space-between; align-items: center; على .navbar.',
    starter: {
      html: `<nav class="navbar">
  <div class="brand">PocketCode</div>
  <div class="links">
    <a href="#">Docs</a>
    <a href="#">Learn</a>
  </div>
</nav>`,
      css: `.navbar {
  background: #1e293b;
  color: white;
  padding: 12px 20px;
  /* أكمل خصائص Flexbox */
}
.links {
  display: flex;
  gap: 16px;
}
a { color: #38bdf8; text-decoration: none; }`,
      js: ``,
    },
    checks: [
      {
        label: 'توزيع space-between وتوسيط عمودي align-items: center',
        explanation: 'أضف display: flex; justify-content: space-between; align-items: center; لـ .navbar.',
        test: (doc, win) => {
          const nav = doc.querySelector('.navbar');
          if (!nav) return false;
          const st = win.getComputedStyle(nav);
          return st.display === 'flex' && st.justifyContent === 'space-between' && st.alignItems === 'center';
        },
      },
    ],
  },
  {
    id: 'flex-4',
    topic: 'flexbox',
    order: 12,
    title: '12. التفاف البطاقات (Flex Wrap & Grow)',
    instructions:
      'اسمح للبطاقات داخل .cards بالالتفاف لسطر جديد (flex-wrap: wrap)، واجعل كل بطاقة .card تتمدد لتملأ المساحة المتاحة عبر flex-grow: 1 (أو flex: 1).',
    hint: 'في .cards أضف display: flex; flex-wrap: wrap; gap: 12px; وفي .card أضف flex: 1 1 180px;',
    starter: {
      html: `<div class="cards">
  <div class="card">Card A</div>
  <div class="card">Card B</div>
  <div class="card">Card C</div>
</div>`,
      css: `.cards {
  display: flex;
  gap: 12px;
  /* أضف التفاف الأسطر هنا */
}
.card {
  min-width: 180px;
  padding: 16px;
  background: #334155;
  color: white;
  /* أضف التمدد هنا */
}`,
      js: ``,
    },
    checks: [
      {
        label: 'الحاوية .cards لديها flex-wrap: wrap',
        explanation: 'أضف flex-wrap: wrap; داخل .cards.',
        test: (doc, win) => {
          const el = doc.querySelector('.cards');
          return Boolean(el && win.getComputedStyle(el).flexWrap === 'wrap');
        },
      },
      {
        label: 'العناصر .card لديها flex-grow يساوي 1 أو أكثر',
        explanation: 'أضف flex-grow: 1; (أو flex: 1;) داخل .card.',
        test: (doc, win) => {
          const card = doc.querySelector('.card');
          return Boolean(card && parseFloat(win.getComputedStyle(card).flexGrow) >= 1);
        },
      },
    ],
  },

  // ==========================================
  // 4. CSS Grid Layout (شبكة CSS Grid)
  // ==========================================
  {
    id: 'grid-1',
    topic: 'grid',
    order: 13,
    title: '13. شبكة من 3 أعمدة (3-Column Grid)',
    instructions:
      'حوّل .gallery إلى شبكة CSS Grid مكونة من 3 أعمدة متساوية العرض، مع مسافة gap قدرها 12px.',
    hint: 'display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px;',
    starter: {
      html: `<div class="gallery">
  <div class="cell">1</div>
  <div class="cell">2</div>
  <div class="cell">3</div>
  <div class="cell">4</div>
  <div class="cell">5</div>
  <div class="cell">6</div>
</div>`,
      css: `.gallery {
  padding: 16px;
  /* حوّل إلى Grid من 3 أعمدة */
}
.cell {
  background: #0284c7;
  color: white;
  padding: 20px;
  text-align: center;
  border-radius: 8px;
}`,
      js: ``,
    },
    checks: [
      {
        label: 'تفعيل display: grid على .gallery',
        explanation: 'أضف display: grid; داخل قاعدة .gallery.',
        test: (doc, win) => {
          const g = doc.querySelector('.gallery');
          return Boolean(g && win.getComputedStyle(g).display === 'grid');
        },
      },
      {
        label: 'تقسيم الشبكة إلى 3 أعمدة متساوية مع gap',
        explanation: 'استخدم grid-template-columns: repeat(3, 1fr); و gap: 12px;.',
        test: (doc, win) => {
          const g = doc.querySelector('.gallery');
          if (!g) return false;
          const st = win.getComputedStyle(g);
          const cols = st.gridTemplateColumns.trim().split(/\s+/).filter(Boolean);
          return cols.length === 3 && parseFloat(st.gap || st.columnGap || '0') >= 12;
        },
      },
    ],
  },
  {
    id: 'grid-2',
    topic: 'grid',
    order: 14,
    title: '14. توسيط الشبكة السريع (Place Items Center)',
    instructions:
      'استخدم CSS Grid مع خاصية place-items: center لتوسيط البطاقة .hero-box داخل .hero بارتفاع 240px.',
    hint: 'display: grid; place-items: center; على العنصر .hero.',
    starter: {
      html: `<div class="hero">
  <div class="hero-box">Grid Center</div>
</div>`,
      css: `.hero {
  height: 240px;
  background: #1e293b;
  /* أضف Grid + place-items */
}
.hero-box {
  background: #f59e0b;
  color: #0f172a;
  padding: 14px 24px;
  font-weight: bold;
  border-radius: 10px;
}`,
      js: ``,
    },
    checks: [
      {
        label: 'تفعيل display: grid و align-items/justify-items: center',
        explanation: 'اكتب display: grid; place-items: center; على .hero.',
        test: (doc, win) => {
          const hero = doc.querySelector('.hero');
          if (!hero) return false;
          const st = win.getComputedStyle(hero);
          return st.display === 'grid' && st.alignItems === 'center' && st.justifyItems === 'center';
        },
      },
    ],
  },
  {
    id: 'grid-3',
    topic: 'grid',
    order: 15,
    title: '15. تمديد عنصر عبر عمودين (Grid Span)',
    instructions:
      'في شبكة الأعمدة الثلاثة .board، اجعل العنصر .featured يمتد ليأخذ مساحة عمودين (span 2) باستخدام grid-column.',
    hint: 'في .featured أضف grid-column: span 2;',
    starter: {
      html: `<div class="board">
  <div class="tile featured">Featured (2 cols)</div>
  <div class="tile regular">Regular</div>
  <div class="tile regular">Small 1</div>
  <div class="tile regular">Small 2</div>
  <div class="tile regular">Small 3</div>
</div>`,
      css: `.board {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
}
.tile {
  background: #334155;
  color: white;
  padding: 18px;
  border-radius: 8px;
}
.featured {
  background: #10b981;
  color: #0f172a;
  font-weight: bold;
  /* مدده لعمودين */
}`,
      js: ``,
    },
    checks: [
      {
        label: 'امتداد .featured عبر عمودين ليصبح عرضه أكبر من .regular',
        explanation: 'أضف grid-column: span 2; داخل .featured.',
        test: (doc) => {
          const feat = doc.querySelector('.featured');
          const reg = doc.querySelector('.regular');
          if (!feat || !reg) return false;
          return feat.getBoundingClientRect().width > reg.getBoundingClientRect().width * 1.5;
        },
      },
    ],
  },
  {
    id: 'grid-4',
    topic: 'grid',
    order: 16,
    title: '16. هيكل صفحة بالشبكة (Grid Page Shell)',
    instructions:
      'نسّق .page ليكون شبكة صفوف رأسية تحتوي على header ثم main يأخذ المساحة المرنة (1fr) ثم footer في الأسفل داخل ارتفاع 100vh.',
    hint: 'display: grid; grid-template-rows: auto 1fr auto; min-height: 100vh;',
    starter: {
      html: `<div class="page">
  <header>Header</header>
  <main>Main Content</main>
  <footer>Footer</footer>
</div>`,
      css: `body { margin: 0; }
.page {
  min-height: 100vh;
  /* فعّل شبكة الصفوف الثلاثة */
}
header, footer { background: #0f172a; color: white; padding: 12px; }
main { background: #1e293b; color: #e2e8f0; padding: 16px; }`,
      js: ``,
    },
    checks: [
      {
        label: 'تفعيل display: grid و 3 صفوف في .page',
        explanation: 'أضف display: grid; و grid-template-rows: auto 1fr auto; لـ .page.',
        test: (doc, win) => {
          const page = doc.querySelector('.page');
          if (!page) return false;
          const st = win.getComputedStyle(page);
          const rows = st.gridTemplateRows.trim().split(/\s+/).filter(Boolean);
          return st.display === 'grid' && rows.length === 3;
        },
      },
      {
        label: 'تمدد main ليصبح أطول من header و footer',
        explanation: 'تأكد من أن الصف الأوسط أخذ القيمة 1fr في grid-template-rows.',
        test: (doc) => {
          const main = doc.querySelector('main');
          const header = doc.querySelector('header');
          if (!main || !header) return false;
          return main.getBoundingClientRect().height > header.getBoundingClientRect().height * 2;
        },
      },
    ],
  },

  // ==========================================
  // 5. JavaScript Basics (أساسيات JavaScript)
  // ==========================================
  {
    id: 'js-1',
    topic: 'js-basics',
    order: 17,
    title: '17. تغيير محتوى الصفحة بـ JavaScript',
    instructions:
      'استخدم JavaScript لجلب العنصر #greeting وتغيير محتواه النصي (textContent) إلى عبارة تحتوي على "Hello PocketCode".',
    hint: `document.getElementById('greeting').textContent = 'Hello PocketCode!';`,
    starter: {
      html: `<h2 id="greeting">Loading...</h2>`,
      css: `body { font-family: system-ui; padding: 24px; }`,
      js: `// عدّل النص البرمجي لعنصر #greeting هنا
`,
    },
    checks: [
      {
        label: 'تغيير نص #greeting ليحتوي على Hello PocketCode',
        explanation: 'استخدم document.getElementById("greeting").textContent لتحديث النص.',
        test: (doc) => {
          const el = doc.getElementById('greeting');
          return Boolean(el && (el.textContent || '').includes('Hello PocketCode'));
        },
      },
    ],
  },
  {
    id: 'js-2',
    topic: 'js-basics',
    order: 18,
    title: '18. الحساب بالمصفوفات (Arrays Sum)',
    instructions:
      'احسب مجموع الأرقام في المصفوفة prices = [40, 60, 50] بواسطة JavaScript واعرض النتيجة (150) داخل العنصر #total.',
    hint: 'استخدم prices.reduce((a, b) => a + b, 0) ثم ضع النتيجة في document.getElementById("total").textContent.',
    starter: {
      html: `<div>Total: <strong id="total">0</strong></div>`,
      css: `body { font-family: system-ui; padding: 24px; font-size: 20px; }`,
      js: `const prices = [40, 60, 50];
// احسب المجموع واعرضه في #total
`,
    },
    checks: [
      {
        label: 'عرض المجموع الصحيح (150) داخل #total',
        explanation: 'اجمع عناصر prices [40, 60, 50] وأسند الناتج 150 إلى #total.',
        test: (doc) => {
          const total = doc.getElementById('total');
          return Boolean(total && (total.textContent || '').trim() === '150');
        },
      },
    ],
  },
  {
    id: 'js-3',
    topic: 'js-basics',
    order: 19,
    title: '19. التكرار وبناء العناصر (Loops)',
    instructions:
      'استخدم حلقة تكرار (for أو forEach) لإنشاء 4 عناصر <li> من مصفوفة langs وإضافتها داخل القائمة #items-list.',
    hint: 'استخدم document.createElement("li") وأسند textContent ثم ul.appendChild(li).',
    starter: {
      html: `<ul id="items-list"></ul>`,
      css: `body { font-family: system-ui; padding: 24px; }`,
      js: `const langs = ['HTML', 'CSS', 'JavaScript', 'React'];
const list = document.getElementById('items-list');
// أضف العناصر الأربعة هنا
`,
    },
    checks: [
      {
        label: 'توليد 4 عناصر <li> داخل #items-list',
        explanation: 'تأكد من إضافة جميع عناصر مصفوفة langs الأربعة كـ <li> داخل #items-list.',
        test: (doc) => {
          const items = Array.from(doc.querySelectorAll('#items-list li'));
          return items.length === 4 && items.some((li) => (li.textContent || '').includes('React'));
        },
      },
    ],
  },
  {
    id: 'js-4',
    topic: 'js-basics',
    order: 20,
    title: '20. الشروط وتغيير الكلاسات (Conditionals & classList)',
    instructions:
      'إذا كان المتغير isReady يساوي true، أضف الكلاس "active" إلى العنصر #status وغير نصه إلى "Active".',
    hint: 'if (isReady) { statusEl.classList.add("active"); statusEl.textContent = "Active"; }',
    starter: {
      html: `<div id="status" class="badge">Offline</div>`,
      css: `.badge { display: inline-block; padding: 8px 16px; border-radius: 8px; background: #334155; color: white; }
.badge.active { background: #10b981; color: #052e16; font-weight: bold; }`,
      js: `const isReady = true;
const statusEl = document.getElementById('status');
// اكتب الشرط هنا
`,
    },
    checks: [
      {
        label: 'إضافة الكلاس "active" وتحديث النص إلى Active',
        explanation: 'استخدم statusEl.classList.add("active") واجعل النص Active.',
        test: (doc) => {
          const el = doc.getElementById('status');
          return Boolean(
            el && el.classList.contains('active') && (el.textContent || '').trim().toLowerCase() === 'active'
          );
        },
      },
    ],
  },

  // ==========================================
  // 6. DOM & Events (التفاعل مع DOM)
  // ==========================================
  {
    id: 'dom-1',
    topic: 'dom',
    order: 21,
    title: '21. زر العداد التفاعلي (Click Event)',
    instructions:
      'أضف مستمع حدث click على الزر #inc-btn بحيث تزداد قيمة العداد #count بمقدار 1 في كل نقرة.',
    hint: `btn.addEventListener('click', () => { count++; countEl.textContent = String(count); });`,
    starter: {
      html: `<div>
  <span id="count">0</span>
  <button id="inc-btn">+1</button>
</div>`,
      css: `body { font-family: system-ui; padding: 24px; } button { padding: 8px 16px; margin-left: 8px; }`,
      js: `let count = 0;
const countEl = document.getElementById('count');
const incBtn = document.getElementById('inc-btn');
// اربط حدث النقر هنا
`,
    },
    checks: [
      {
        label: 'النقر على #inc-btn مرتين يرفع قيمة #count إلى 2',
        explanation: 'ربط addEventListener("click", ...) على #inc-btn يجب أن يزيد الرقم في #count عند كل ضغطة.',
        test: (doc) => {
          const btn = doc.getElementById('inc-btn') as HTMLButtonElement | null;
          const countEl = doc.getElementById('count');
          if (!btn || !countEl) return false;
          const initial = parseInt(countEl.textContent || '0', 10) || 0;
          btn.click();
          btn.click();
          const after = parseInt(countEl.textContent || '0', 10);
          return after === initial + 2;
        },
      },
    ],
  },
  {
    id: 'dom-2',
    topic: 'dom',
    order: 22,
    title: '22. مبدّل الثيم الليلي (classList.toggle)',
    instructions:
      'عند النقر على الزر #theme-btn، قم بتبديل الكلاس "dark" على العنصر #panel باستخدام classList.toggle("dark").',
    hint: `themeBtn.addEventListener('click', () => panel.classList.toggle('dark'));`,
    starter: {
      html: `<div id="panel" class="panel">
  <p>Theme Box</p>
  <button id="theme-btn">Toggle Dark</button>
</div>`,
      css: `.panel { padding: 20px; background: #f8fafc; color: #0f172a; border-radius: 12px; }
.panel.dark { background: #0f172a; color: #f8fafc; }`,
      js: `const panel = document.getElementById('panel');
const themeBtn = document.getElementById('theme-btn');
// أضف التبديل هنا
`,
    },
    checks: [
      {
        label: 'النقر الأول يفعّل الكلاس dark والنقر الثاني يزيله',
        explanation: 'استخدم classList.toggle("dark") داخل مستمع النقر على #theme-btn.',
        test: (doc) => {
          const btn = doc.getElementById('theme-btn') as HTMLButtonElement | null;
          const panel = doc.getElementById('panel');
          if (!btn || !panel) return false;
          const hadDark = panel.classList.contains('dark');
          btn.click();
          const afterFirst = panel.classList.contains('dark');
          btn.click();
          const afterSecond = panel.classList.contains('dark');
          return afterFirst !== hadDark && afterSecond === hadDark;
        },
      },
    ],
  },
  {
    id: 'dom-3',
    topic: 'dom',
    order: 23,
    title: '23. القراءة الفورية لحقل النص (Input Event)',
    instructions:
      'استمع لحدث "input" على الحقل #name-input وحدّث نص العنصر #preview-name ليعرض القيمة المكتوبة فوراً.',
    hint: `input.addEventListener('input', (e) => { preview.textContent = e.target.value; });`,
    starter: {
      html: `<input id="name-input" type="text" placeholder="Type your name..." />
<p>مرحباً <span id="preview-name">...</span></p>`,
      css: `body { font-family: system-ui; padding: 24px; } input { padding: 8px 12px; }`,
      js: `const input = document.getElementById('name-input');
const preview = document.getElementById('preview-name');
// استمع لحدث input هنا
`,
    },
    checks: [
      {
        label: 'الكتابة في #name-input تظهر مباشرة في #preview-name',
        explanation: 'استخدم addEventListener("input", ...) وانسخ value إلى #preview-name.',
        test: (doc, win) => {
          const input = doc.getElementById('name-input') as HTMLInputElement | null;
          const preview = doc.getElementById('preview-name');
          if (!input || !preview) return false;
          input.value = 'Sara';
          const EventCtor = (win as any).Event || Event;
          input.dispatchEvent(new EventCtor('input', { bubbles: true }));
          return (preview.textContent || '').includes('Sara');
        },
      },
    ],
  },
  {
    id: 'dom-4',
    topic: 'dom',
    order: 24,
    title: '24. تطبيق قائمة مهام مصغّر (Mini Todo)',
    instructions:
      'عند كتابة نص في #todo-input والضغط على الزر #add-btn، أنشئ عنصر <li> جديد يحتوي على ذلك النص وأضفه إلى #todo-list.',
    hint: `addBtn.addEventListener('click', () => { if (!input.value.trim()) return; const li = document.createElement('li'); li.textContent = input.value; list.appendChild(li); });`,
    starter: {
      html: `<div>
  <input id="todo-input" type="text" placeholder="New task..." />
  <button id="add-btn">Add Task</button>
  <ul id="todo-list"></ul>
</div>`,
      css: `body { font-family: system-ui; padding: 24px; }`,
      js: `const input = document.getElementById('todo-input');
const addBtn = document.getElementById('add-btn');
const list = document.getElementById('todo-list');
// أضف منطق إضافة المهمة هنا
`,
    },
    checks: [
      {
        label: 'كتابة مهمة والضغط على #add-btn يضيف عنصر <li> جديداً إلى #todo-list',
        explanation: 'عند الضغط على #add-btn، أنشئ <li> بالنص المأخوذ من input.value وألحقه بـ #todo-list.',
        test: (doc) => {
          const input = doc.getElementById('todo-input') as HTMLInputElement | null;
          const addBtn = doc.getElementById('add-btn') as HTMLButtonElement | null;
          const list = doc.getElementById('todo-list');
          if (!input || !addBtn || !list) return false;
          const beforeCount = list.querySelectorAll('li').length;
          input.value = 'Build PocketCode App';
          addBtn.click();
          const items = Array.from(list.querySelectorAll('li'));
          return (
            items.length === beforeCount + 1 &&
            items.some((li) => (li.textContent || '').includes('Build PocketCode App'))
          );
        },
      },
    ],
  },
];
