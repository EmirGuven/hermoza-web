// Sitedeki sohbet botu: hazır akış, yapay zeka yok. Sırayla 4 şey sorar, sonra iletişim formunu açar.
// Cevaplardaki bilgiler lib/brand.ts'teki sık sorulan sorularla aynı olmalı; fiyat ve teslim süresi verilmez.
// Bot mesajlarında ":" ";" ve şapkalı harf kullanılmaz.

export type Info = { address: string; phone: string };

export const STEPS: { ask: string; chips: string[] }[] = [
  {
    ask: "Merhaba, hoş geldiniz. Hangi alan için bir şeyler düşünüyorsunuz?",
    chips: ["Mutfak", "Yaşam alanı", "Banyo", "Giyinme odası"],
  },
  {
    ask: "Güzel. Yeni bir yer mi hazırlıyorsunuz, yoksa mevcut olanı mı yeniliyorsunuz?",
    chips: ["Yeni bir yer", "Yenileme", "Henüz araştırıyorum"],
  },
  {
    ask: "Aşağı yukarı ne zaman yaptırmayı düşünüyorsunuz?",
    chips: ["En kısa sürede", "1-3 ay içinde", "Daha sonra"],
  },
  {
    ask: "Aklınızdakini birkaç cümleyle yazar mısınız? Ölçü, tarz ya da merak ettiğiniz bir şey olabilir.",
    chips: ["Şimdilik yok"],
  },
];

export const FORM_STEP = STEPS.length;
const FORM_TEXT = "Teşekkürler. Bilgilerinizi aşağıya bırakırsanız ekibimiz size dönüş yapsın.";

export type BotState = {
  /** Sıradaki soru. FORM_STEP: sorular bitti, form açıldı */
  step: number;
  answers: string[];
  /** Ekibin cevaplaması gereken sorular, forma not olarak eklenir */
  questions: string[];
};

export const initialBot: BotState = { step: 0, answers: [], questions: [] };

const CALL_ME = /arayın|arar mısınız|arasın|arayabilir|aranmak|beni ara|randevu|teklif|yetkili/;

/** Hazır cevabı olan konular. Sıra önemli: ilk eşleşen kazanır. teamAnswers: soru ekibe de not edilir */
const TOPICS: { match: RegExp; answer: (i: Info) => string; teamAnswers?: boolean }[] = [
  {
    match: /robot|bot mu|insan mı|gerçek (biri|kişi|insan)|yapay/,
    answer: () => "Ben Hermoza'nın otomatik asistanıyım. Bilgilerinizi bırakırsanız ekibimizden biri sizinle konuşur.",
  },
  {
    match: /(keşif|ölçü).*(ücret|para)|ücretsiz mi/,
    answer: () => "Keşif ücretsiz. Talebinize 48 saat içinde dönüş yapıyoruz ve mekanınızı yerinde ölçüyoruz.",
  },
  {
    match: /süreç|nasıl çalışıyor|nasıl ilerli/,
    answer: () => "Önce yerinde keşif ve ölçü alıyoruz, sonra tasarımı ve malzemeyi birlikte seçiyoruz. Ardından atölyede üretip kendi ekibimizle monte ediyoruz.",
  },
  {
    match: /ne kadar (zamanda|sürede|sürer|sürüyor)|teslim|kaç (günde|haftada|ayda|gün sürer|hafta sürer)/,
    answer: () => "Teslim süresi projeye göre değişiyor, o yüzden ekibimizin söylemesi daha doğru olur.",
    teamAnswers: true,
  },
  {
    match: /fiyat|ücret|kaça|kaç para|ne kadar|maliyet|bütçe/,
    answer: () => "Fiyat ölçüye, malzemeye ve tasarıma göre değiştiği için buradan rakam veremiyorum. Keşif ücretsiz, ekibimiz projenizi dinleyince daha net konuşabilir.",
    teamAnswers: true,
  },
  {
    match: /üretim|atölye|montaj/,
    answer: () => "Mobilyaları kendi atölyemizde ölçüye özel üretiyoruz, montajı da kendi ekibimiz yapıyor.",
  },
  {
    match: /adres|nerede|showroom|konum/,
    answer: (i) => `Showroom adresimiz ${i.address}. Malzemeleri yerinde görmek isterseniz randevu oluşturabiliriz.`,
  },
  {
    match: /telefon|numara/,
    answer: (i) => `Bize ${i.phone} numarasından ulaşabilirsiniz. İsterseniz numaranızı bırakın, biz arayalım.`,
  },
];

const isQuestion = (t: string) => t.includes("?") || /(^|\s)(mi|mı|mu|mü)(sin|sın|siniz|sınız|sunuz|sünüz|dir|dır)?(\s|$)|nedir|nasıl|kaç|ne kadar/.test(t);

export type BotTurn = { state: BotState; replies: string[]; openForm?: boolean };

/** Ziyaretçinin mesajına botun cevabı. chip: hazır düğmeye basıldı (her zaman sorunun cevabıdır) */
export function reply(state: BotState, input: string, info: Info, chip = false): BotTurn {
  const text = input.trim();
  const low = text.toLocaleLowerCase("tr-TR");
  const asking = state.step < FORM_STEP;
  const again = asking ? [STEPS[state.step].ask.replace(/^(Merhaba, hoş geldiniz\. |Güzel\. )/, "")] : [];

  if (!chip) {
    const question = isQuestion(low);
    // Uzun bir anlatımın içinde geçen "showroom", "montaj" gibi kelimeler soru sayılmasın
    const short = low.split(/\s+/).length <= 4;

    if (CALL_ME.test(low))
      return {
        // "beni arayın" gibi kısa komut nota eklenmez; uzun mesajda anlatılan ihtiyaç eklenir
        state: { ...state, step: FORM_STEP, questions: short ? state.questions : [...state.questions, text] },
        replies: ["Tabii. Bilgilerinizi aşağıya bırakın, ekibimiz size ulaşsın."],
        openForm: true,
      };

    const topic = question || short ? TOPICS.find((t) => t.match.test(low)) : undefined;
    if (topic)
      return {
        state: topic.teamAnswers ? { ...state, questions: [...state.questions, text] } : state,
        replies: [topic.answer(info), ...again],
      };

    if (/^(merhaba|merhabalar|selam|selamlar|iyi günler|iyi akşamlar|günaydın)[\s.!]*$/.test(low))
      return { state, replies: [asking ? `Merhaba. ${again[0]}` : "Merhaba."] };

    if (question)
      return {
        state: { ...state, questions: [...state.questions, text] },
        replies: ["Bunu ekibimizin cevaplaması daha doğru olur, sorunuzu not aldım.", ...again],
      };
  }

  if (!asking)
    return {
      state: { ...state, questions: [...state.questions, text] },
      replies: ["Not aldım. Formdaki proje alanına da ekleyebilirsiniz."],
    };

  const answers = [...state.answers];
  answers[state.step] = text;
  const step = state.step + 1;
  const done = step === FORM_STEP;
  return { state: { ...state, step, answers }, replies: [done ? FORM_TEXT : STEPS[step].ask], openForm: done };
}

/** Formdaki "Projeniz" alanına hazır gelen özet (panelde Mesajlar'da görünür) */
export function leadNote({ answers, questions }: BotState) {
  const [area, status, when, detail] = answers;
  return [
    area && `İlgilendiğim alan, ${area}.`,
    status && `Durum, ${status}.`,
    when && `Zamanlama, ${when}.`,
    detail && detail !== "Şimdilik yok" && detail,
    ...questions,
  ]
    .filter(Boolean)
    .join("\n");
}
