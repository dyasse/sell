const hadith = (book, id, label, grade = '') => ({
  label: `${label}، ${id}`, url: `https://sunnah.com/${book}:${id}`, grade,
});
const verse = (number, label) => ({ label, url: `https://quran.com/${number}` });
const darussalam = 'صحيح (دار السلام)';
const albani = 'صحيح (الألباني)';

export const duaSources = [
  { ...verse('2/201', 'البقرة، الآية 201'), note: 'من الآية.' },
  { ...verse('2/286', 'البقرة، الآية 286'), note: 'من الآية.' },
  { ...verse('14/40', 'إبراهيم، الآية 40'), note: 'الآية كاملة.' },
  { ...verse('21/87', 'الأنبياء، الآية 87'), note: 'من الآية.' },
  { ...verse('20/25-26', 'طه، الآيتان 25–26'), note: 'من دعاء موسى عليه السلام.' },
  { ...hadith('ibnmajah', '925', 'سنن ابن ماجه', darussalam), note: 'ورد في الحديث عند التسليم من صلاة الصبح.' },
  hadith('tirmidhi', '2140', 'جامع الترمذي', 'حسن (الترمذي)'),
  { ...hadith('ibnmajah', '3850', 'سنن ابن ماجه', darussalam), note: 'دعاء ليلة القدر.' },
];

const sourced = (ref, changes = {}) => ({ ...ref, mode: 'counter', ...changes });
const start = hadith('muslim', '2723b', 'صحيح مسلم');
const dayAndNight = hadith('adab', '1199', 'الأدب المفرد للبخاري');

export const adhkarSources = {
  sabah: {
    1: sourced(start, { note: 'مقتطف من ذكر الصباح الوارد في الرواية.' }),
    2: sourced(dayAndNight),
    3: sourced(hadith('muslim', '2692', 'صحيح مسلم'), { repeat: 100, mode: 'prescribed' }),
    4: sourced(hadith('ibnmajah', '3870', 'سنن ابن ماجه', 'حسن (دار السلام)'), {
      repeat: 1,
      note: 'الرواية المرتبطة لا تذكر عددًا محددًا. لا يوصي العداد بالتكرار ثلاث مرات.',
    }),
  },
  masa: {
    1: sourced(start, { note: 'مقتطف من ذكر المساء الوارد في الرواية.' }),
    2: sourced(dayAndNight),
    3: sourced(hadith('tirmidhi', '3604b', 'جامع الترمذي', 'حسن (الترمذي)'), {
      repeat: 3, mode: 'prescribed',
    }),
    4: sourced(hadith('abudawud', '5088', 'سنن أبي داود', albani), {
      text: 'بسم الله الذي لا يضر مع اسمه شيء في الأرض ولا في السماء وهو السميع العليم.',
      repeat: 3, mode: 'prescribed',
    }),
  },
  nawm: {
    1: sourced(hadith('bukhari', '6324', 'صحيح البخاري')),
    2: sourced(hadith('abudawud', '5045', 'سنن أبي داود', 'صحّح الألباني أصل الذكر دون زيادة «ثلاث مرار»'), {
      repeat: 1,
      note: 'ورد عند النوم، ولم نجعل التكرار ثلاث مرات هدفًا للعداد.',
    }),
    3: sourced(hadith('muslim', '2728a', 'صحيح مسلم'), {
      mode: 'sequence', note: 'الأعداد في النص لكل ذكر؛ زر الإتمام يتابع المجموعة كاملة.',
    }),
    4: sourced(hadith('bukhari', '6313', 'صحيح البخاري'), {
      text: 'اللهم أسلمت نفسي إليك، وفوضت أمري إليك، ووجهت وجهي إليك، وألجأت ظهري إليك، رغبةً ورهبةً إليك، لا ملجأ ولا منجا منك إلا إليك، آمنت بكتابك الذي أنزلت، وبنبيك الذي أرسلت.',
      equivalent: true,
    }),
  },
  shita: {
    1: sourced(hadith('nasai', '1523', 'سنن النسائي', darussalam), {
      text: 'اللهم اجعله صيّبًا نافعًا.', equivalent: true, note: 'يقال عند نزول المطر.',
    }),
    2: sourced(hadith('bukhari', '1014', 'صحيح البخاري'), { note: 'دعاء عند خشية ضرر المطر.' }),
    3: sourced(hadith('bukhari', '846', 'صحيح البخاري'), { note: 'يقال بعد نزول المطر.' }),
  },
  khouroj: {
    1: sourced(hadith('abudawud', '5095', 'سنن أبي داود', albani), {
      text: 'بسم الله، توكلت على الله، لا حول ولا قوة إلا بالله.', equivalent: true,
    }),
    2: sourced(hadith('abudawud', '5094', 'سنن أبي داود', albani)),
  },
  dokhol: {
    1: sourced(hadith('muslim', '2018a', 'صحيح مسلم'), {
      text: 'بسم الله.',
      note: 'مثال لذكر اسم الله عند الدخول؛ الحديث يذكر أصل الذكر ولا يعيّن هذه الصيغة.',
    }),
    2: sourced({
      ...hadith('adab', '1055', 'الأدب المفرد للبخاري'),
      note: 'أثرٌ عن عبد الله بن عمر في دخول بيتٍ غير مسكون، وليس حديثًا مرفوعًا.',
    }),
  },
};
