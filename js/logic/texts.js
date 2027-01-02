// Every Arabic text in the app. Nothing here was typed by hand: each was cut by a
// script from published copies of its source, and compared between copies, vowels
// included. tests/unit/deen4.test.mjs holds a fingerprint of each, so a changed
// letter fails. To add one, do the same and give a source link, or leave it out:
// the app then shows a marked placeholder.
//
// Quran: the Madinah mushaf text (Uthmani, Hafs) on quran.com. It writes a softened tanween as a tanween and
// a small meem, which this app's font would draw as a real meem, so those take the character the King Fahd
// Complex's own text has there. Hadith: the text on sunnah.com.
// tahmid and takbir drop the joining "wa" that Bukhari 843 has between them.
const BOOKS = { bukhari: 'Sahih al-Bukhari', muslim: 'Sahih Muslim', abudawud: 'Abu Dawud', tirmidhi: 'Tirmidhi', bulugh: 'Bulugh al-Maram' };

// 'bukhari:843' or 'quran:2/255' as a name and a link you can open.
export function source(ref) {
  const [book, n] = ref.split(':');
  if (book === 'quran') return { name: `Quran ${n.replace('/', ':')}`, url: `https://quran.com/${n}` };
  // 'bulugh:2/220' is book 2, hadith 220: that page has no single number on the site.
  return { name: `${BOOKS[book]} ${n.replace('/', ', ')}`, url: n.includes('/') ? `https://sunnah.com/${book}/${n}` : `https://sunnah.com/${book}:${n}` };
}

export const TEXTS = {
  istighfar: { from: 'muslim:591', ar: ['أَسْتَغْفِرُ اللَّهَ'] },
  tasbih: { from: 'bukhari:843', ar: ['سُبْحَانَ اللَّهِ'] },
  tahmid: { from: 'bukhari:843', ar: ['الْحَمْدُ لِلَّهِ'] },
  takbir: { from: 'bukhari:843', ar: ['اللَّهُ أَكْبَرُ'] },
  kursi: { from: 'quran:2/255', ar: ['ٱللَّهُ لَآ إِلَـٰهَ إِلَّا هُوَ ٱلْحَىُّ ٱلْقَيُّومُ ۚ لَا تَأْخُذُهُۥ سِنَةࣱ وَلَا نَوْمࣱ ۚ لَّهُۥ مَا فِى ٱلسَّمَـٰوَٰتِ وَمَا فِى ٱلْأَرْضِ ۗ مَن ذَا ٱلَّذِى يَشْفَعُ عِندَهُۥٓ إِلَّا بِإِذْنِهِۦ ۚ يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ ۖ وَلَا يُحِيطُونَ بِشَىْءࣲ مِّنْ عِلْمِهِۦٓ إِلَّا بِمَا شَآءَ ۚ وَسِعَ كُرْسِيُّهُ ٱلسَّمَـٰوَٰتِ وَٱلْأَرْضَ ۖ وَلَا يَـُٔودُهُۥ حِفْظُهُمَا ۚ وَهُوَ ٱلْعَلِىُّ ٱلْعَظِيمُ'] },
  baqarah: { from: 'quran:2/285-286', ar: ['ءَامَنَ ٱلرَّسُولُ بِمَآ أُنزِلَ إِلَيْهِ مِن رَّبِّهِۦ وَٱلْمُؤْمِنُونَ ۚ كُلٌّ ءَامَنَ بِٱللَّهِ وَمَلَـٰٓئِكَتِهِۦ وَكُتُبِهِۦ وَرُسُلِهِۦ لَا نُفَرِّقُ بَيْنَ أَحَدࣲ مِّن رُّسُلِهِۦ ۚ وَقَالُوا۟ سَمِعْنَا وَأَطَعْنَا ۖ غُفْرَانَكَ رَبَّنَا وَإِلَيْكَ ٱلْمَصِيرُ', 'لَا يُكَلِّفُ ٱللَّهُ نَفْسًا إِلَّا وُسْعَهَا ۚ لَهَا مَا كَسَبَتْ وَعَلَيْهَا مَا ٱكْتَسَبَتْ ۗ رَبَّنَا لَا تُؤَاخِذْنَآ إِن نَّسِينَآ أَوْ أَخْطَأْنَا ۚ رَبَّنَا وَلَا تَحْمِلْ عَلَيْنَآ إِصْرࣰا كَمَا حَمَلْتَهُۥ عَلَى ٱلَّذِينَ مِن قَبْلِنَا ۚ رَبَّنَا وَلَا تُحَمِّلْنَا مَا لَا طَاقَةَ لَنَا بِهِۦ ۖ وَٱعْفُ عَنَّا وَٱغْفِرْ لَنَا وَٱرْحَمْنَآ ۚ أَنتَ مَوْلَىٰنَا فَٱنصُرْنَا عَلَى ٱلْقَوْمِ ٱلْكَـٰفِرِينَ'] },
  ikhlas: { from: 'quran:112', ar: ['بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ', 'قُلْ هُوَ ٱللَّهُ أَحَدٌ', 'ٱللَّهُ ٱلصَّمَدُ', 'لَمْ يَلِدْ وَلَمْ يُولَدْ', 'وَلَمْ يَكُن لَّهُۥ كُفُوًا أَحَدٌۢ'] },
  falaq: { from: 'quran:113', ar: ['بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ', 'قُلْ أَعُوذُ بِرَبِّ ٱلْفَلَقِ', 'مِن شَرِّ مَا خَلَقَ', 'وَمِن شَرِّ غَاسِقٍ إِذَا وَقَبَ', 'وَمِن شَرِّ ٱلنَّفَّـٰثَـٰتِ فِى ٱلْعُقَدِ', 'وَمِن شَرِّ حَاسِدٍ إِذَا حَسَدَ'] },
  nas: { from: 'quran:114', ar: ['بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ', 'قُلْ أَعُوذُ بِرَبِّ ٱلنَّاسِ', 'مَلِكِ ٱلنَّاسِ', 'إِلَـٰهِ ٱلنَّاسِ', 'مِن شَرِّ ٱلْوَسْوَاسِ ٱلْخَنَّاسِ', 'ٱلَّذِى يُوَسْوِسُ فِى صُدُورِ ٱلنَّاسِ', 'مِنَ ٱلْجِنَّةِ وَٱلنَّاسِ'] },
  sayyid: { from: 'bukhari:6306', ar: ['اللَّهُمَّ أَنْتَ رَبِّي، لاَ إِلَهَ إِلاَّ أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَىَّ وَأَبُوءُ لَكَ بِذَنْبِي، فَاغْفِرْ لِي، فَإِنَّهُ لاَ يَغْفِرُ الذُّنُوبَ إِلاَّ أَنْتَ'] },
  bismillah: { from: 'abudawud:5088', ar: ['بِسْمِ اللَّهِ الَّذِي لاَ يَضُرُّ مَعَ اسْمِهِ شَىْءٌ فِي الأَرْضِ وَلاَ فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ'] },
  bihamdihi: { from: 'bukhari:6405', ar: ['سُبْحَانَ اللَّهِ وَبِحَمْدِهِ'] },
  talbiyah: { from: 'bukhari:1549', ar: ['لَبَّيْكَ اللَّهُمَّ لَبَّيْكَ، لَبَّيْكَ لاَ شَرِيكَ لَكَ لَبَّيْكَ، إِنَّ الْحَمْدَ وَالنِّعْمَةَ لَكَ وَالْمُلْكَ، لاَ شَرِيكَ لَكَ'] },
  safa: { from: 'abudawud:1905', ar: ['لاَ إِلَهَ إِلاَّ اللَّهُ وَحْدَهُ لاَ شَرِيكَ لَهُ لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ يُحْيِي وَيُمِيتُ وَهُوَ عَلَى كُلِّ شَىْءٍ قَدِيرٌ لاَ إِلَهَ إِلاَّ اللَّهُ وَحْدَهُ أَنْجَزَ وَعْدَهُ وَنَصَرَ عَبْدَهُ وَهَزَمَ الأَحْزَابَ وَحْدَهُ'] },
  rabbana: { from: 'quran:2/201', ar: ['رَبَّنَآ ءَاتِنَا فِى ٱلدُّنْيَا حَسَنَةࣰ وَفِى ٱلْـَٔاخِرَةِ حَسَنَةࣰ وَقِنَا عَذَابَ ٱلنَّارِ'] },
  safaAyah: { from: 'quran:2/158', ar: ['إِنَّ ٱلصَّفَا وَٱلْمَرْوَةَ مِن شَعَآئِرِ ٱللَّهِ'] },
};

// The weekly trait in Mind: reports of how the Prophet lived, in the English translation on
// sunnah.com. Cut by script from two published copies that match word for word, except a
// closing quote mark or full stop where a copy drops it. '…' marks where something is left out.
// Names, ideas and `lead` (who is speaking, where the quote alone wouldn't say) are this app's own words. Fingerprints are in tests/unit/mind.test.mjs.
export const TRAITS = [
  { id: 'generous', name: 'Generous', from: 'bukhari:6034', by: 'Jabir', text: "Never was the Prophet (ﷺ) asked for a thing to be given for which his answer was 'no'.", idea: 'Say yes to one thing you’d normally put off giving.' },
  { id: 'patient', name: 'Patient with people', from: 'bukhari:6038', by: 'Anas', text: "I served the Prophet (ﷺ) for ten years, and he never said to me, \"Uf\" (a minor harsh word denoting impatience) and never blamed me by saying, \"Why did you do so or why didn't you do so?\"", idea: 'When someone gets something wrong, help first and say nothing about blame.' },
  { id: 'cheerful', name: 'Cheerful', from: 'tirmidhi:3641', by: 'Ibn Jaz', text: "I have not seen anyone who smiled more than the Messenger of Allah (ﷺ).", idea: 'Smile first when you meet someone.' },
  { id: 'helpful', name: 'Helpful at home', from: 'bukhari:676', by: 'Aisha', text: "He used to keep himself busy serving his family and when it was the time for prayer he would go for it.", idea: 'Do one job at home before anyone asks.' },
  { id: 'forgiving', name: 'Forgiving', from: 'bukhari:3560', by: 'Aisha', text: "Allah's Messenger (ﷺ) never took revenge (over anybody) for his own sake but (he did) only when Allah's Legal Bindings were outraged in which case he would take revenge for Allah's Sake.", idea: 'Let one thing go that you’d normally bring up.' },
  { id: 'speech', name: 'Good with words', from: 'bukhari:3559', by: 'Abdullah bin Amr', text: "The Prophet (ﷺ) never used bad language … He used to say \"The best amongst you are those who have the best manners and character.\"", idea: 'No swearing or insults, even as a joke.' },
  { id: 'brave', name: 'Brave', from: 'bukhari:2820', by: 'Anas', text: "The Prophet (ﷺ) was the best, the bravest and the most generous of all the people. Once when the people of Medina got frightened, the Prophet (ﷺ) rode a horse and went ahead of them and said, \"We found this horse very fast.\"", idea: 'Go first at something you’ve been avoiding.' },
  { id: 'steady', name: 'Steady', from: 'bukhari:6462', by: 'Aisha', text: "The most beloved action to Allah's Messenger (ﷺ) was that whose doer did it continuously and regularly.", idea: 'Pick one small good thing and do it every day this week.' },
  { id: 'merciful', name: 'Merciful', from: 'bukhari:5997', by: 'Abu Huraira', text: "Allah's Messenger (ﷺ) kissed Al-Hasan bin `Ali … Al-Aqra said, \"I have ten children and I have never kissed anyone of them,\" Allah's Messenger (ﷺ) cast a look at him and said, \"Whoever is not merciful to others will not be treated mercifully.\"", idea: 'Show a child, or someone weaker than you, some warmth.' },
  { id: 'calm', name: 'Calm when pushed', from: 'bukhari:3149', by: 'Anas', text: "… a bedouin came upon the Prophet (ﷺ) and pulled his garment so violently that I could recognize the impress of the hem of the garment on his shoulder, caused by the violence of his pull. … The Prophet (ﷺ) turned to him and smiled, and ordered that a gift be given to him.", idea: 'When someone is rude, pause, then answer kindly.' },
  { id: 'clear', name: 'Clear when speaking', from: 'bukhari:3567', by: 'Aisha', text: "The Prophet (ﷺ) used to talk so clearly that if somebody wanted to count the number of his words, he could do so.", idea: 'Speak slowly, and finish one point before the next.' },
  { id: 'humble', name: 'Humble', from: 'bukhari:6247', by: 'Anas', lead: 'Anas walked past a group of boys and greeted them first. Then he said:', text: "The Prophet (ﷺ) used to do so.", idea: 'Greet someone people usually walk past.' },
  { id: 'content', name: 'Easy to please', from: 'bukhari:5409', by: 'Abu Huraira', text: "The Prophet (ﷺ) never criticized any food (he was invited to) but he used to eat if he liked the food, and leave it if he disliked it.", idea: 'Don’t complain about any food this week.' },
  { id: 'thankful', name: 'Thankful', from: 'bukhari:4837', by: 'Aisha', text: "The Prophet (ﷺ) used to offer prayer at night (for such a long time) that his feet used to crack. I said, \"O Allah's Messenger (ﷺ)! Why do you do it since Allah has forgiven you your faults of the past and those to follow?\" He said, \"Shouldn't I love to be a thankful slave (of Allah)?\"", idea: 'Thank Allah for one particular thing every night.' },
];
