# סידור עבודה

אפליקציה לסידור העבודה של עובדי החנות.
- **עובדים** רואים את הסידור ואת המשמרות שלהם ומגישים אילוצים לשבוע הבא עם קוד אישי.
- **מנהלים** נכנסים עם חשבון Google ובונים את הסידור. בבחירת עובד למשבצת רואים את האילוצים שלו.
- כפתור "שתף תמונה" פותח את חלון השיתוף של הטלפון, כולל וואטסאפ.

## הקמה (פעם אחת)

### 1. Firebase
1. נכנסים ל-https://console.firebase.google.com ויוצרים פרויקט חדש, למשל `shifts-yarookale`. את Google Analytics אפשר לכבות.
2. **Build → Firestore Database → Create database.** בוחרים מיקום `europe-west` ו-**production mode**.
3. **Build → Authentication → Get started → Sign-in method.** מפעילים את **Google** ואת **Anonymous**.
4. **Authentication → Settings → Authorized domains → Add domain.** מוסיפים את `tomh6.github.io`.
5. **Project settings** (גלגל השיניים) **→ Your apps →** לוחצים על סמל ה-Web `</>` ונותנים שם לאפליקציה. **לא** צריך לסמן Hosting. מעתיקים את האובייקט `firebaseConfig`.

### 2. הגדרות באפליקציה
- ב-`firebase-config.js` מדביקים את ה-config במקום `null`, ורושמים את כתובת ה-Gmail ב-`OWNER_EMAIL`.
- ב-`firestore.rules` מחליפים את `YOUR_EMAIL@gmail.com` באותה כתובת.
- מעתיקים את כל התוכן של `firestore.rules` אל **Firestore → Rules** ולוחצים על **Publish**.

### 3. GitHub Pages
בריפו: **Settings → Pages → Deploy from a branch → main / root.**
הכתובת תהיה `https://tomh6.github.io/<שם-הריפו>/`.

## שימוש
- שולחים לעובדים את הקישור. בטלפון אפשר "להוסיף למסך הבית" והאפליקציה תיפתח כמו אפליקציה רגילה.
- כל עובד בוחר את השם שלו פעם אחת, והטלפון זוכר אותו.
- כדי להגיש אילוצים, עובד צריך קוד אישי של 4 ספרות. המנהל יוצר אותו ב**הגדרות → עובדים** ומוסר אותו לעובד. רק מנהלים רואים את הקודים ואת האילוצים.
- מנהלים נוספים: **הגדרות → מנהלים**. מוסיפים את כתובת ה-Gmail שלהם.
- כל עוד אין config, האפליקציה עובדת במצב הדגמה ושומרת רק במכשיר.
