import { toLocaleDigits } from '@/lib/locale-digits';
import type { RsvpKind, RsvpLocale } from './options';

type Facts = {
  title: string;
  date: string | null;
  arrivalTime: string;
  representative: string;
  contactName: string;
  person: 'SANA' | 'NAWAB';
  /** Good wishes would be wrong for a death. */
  condolence: boolean;
};

const PERSON = {
  SANA: {
    mr: 'आमदार श्रीमती सना मलिक शेख',
    hi: 'विधायक श्रीमती सना मलिक शेख',
    en: 'Smt. Sana Malik Shaikh, MLA',
  },
  NAWAB: { mr: 'श्री. नवाब मलिक', hi: 'श्री नवाब मलिक', en: 'Shri Nawab Malik' },
} as const;

const PARTS = {
  mr: ['सकाळी', 'दुपारी', 'सायंकाळी', 'रात्री'],
  hi: ['सुबह', 'दोपहर', 'शाम', 'रात'],
} as const;

const digits = (text: string, locale: RsvpLocale) =>
  locale === 'en' ? text : toLocaleDigits(text, 'mr');

export function formatRsvpTime(time: string, locale: RsvpLocale): string {
  const [hour, minute] = time.split(':').map(Number);
  const clock = `${hour % 12 || 12}:${String(minute).padStart(2, '0')}`;
  if (locale === 'en') return `${clock} ${hour < 12 ? 'am' : 'pm'}`;
  const part = PARTS[locale][hour < 12 ? 0 : hour < 16 ? 1 : hour < 20 ? 2 : 3];
  return digits(locale === 'mr' ? `${part} ${clock} वाजता` : `${part} ${clock} बजे`, locale);
}

/**
 * RSVP wording is fixed and filled from the record, so it costs nothing, works
 * without AI and never says more than what was decided. Staff can edit it.
 */
export function buildRsvpText(kind: RsvpKind, locale: RsvpLocale, facts: Facts): string {
  const who = PERSON[facts.person][locale];
  const date = facts.date
    ? digits(facts.date.slice(0, 10).split('-').reverse().join('/'), locale)
    : '';
  const time = facts.arrivalTime ? formatRsvpTime(facts.arrivalTime, locale) : '';
  const rep = facts.representative;

  if (locale === 'en') {
    const event = `"${facts.title}"${date ? ` on ${date}` : ''}`;
    const body: Record<RsvpKind, string> = {
      acknowledgement: `Thank you for the invitation to ${event}. It has reached the office of ${who}. We will write to you again about attendance.`,
      acceptance: `Thank you for the invitation to ${event}. ${who} will attend${time ? ` and is expected to arrive at about ${time}` : ''}.`,
      tentative: `Thank you for the invitation to ${event}. ${who} hopes to attend, but this is not yet confirmed. We will let you know.`,
      regret: `Thank you for the invitation to ${event}. ${who} is unable to attend because of prior commitments${facts.condolence ? '' : ', and sends best wishes'}.`,
      representative: `Thank you for the invitation to ${event}. ${rep} will attend on behalf of ${who}.`,
      revised_time: `About ${event}: ${who} is now expected to arrive at about ${time}.`,
      cancellation: `About ${event}: we regret that ${who} will not be able to attend as confirmed earlier. We apologise for the inconvenience.`,
      details_request: `Thank you for the invitation to ${event}. Please send us the full address, a Google Maps location and the programme timings.`,
    };
    return `${facts.contactName ? `Dear ${facts.contactName},` : 'Greetings,'}\n${body[kind]}\n\nOffice of ${who}`;
  }

  if (locale === 'hi') {
    const event = `${date ? `दिनांक ${date} के ` : ''}"${facts.title}" कार्यक्रम`;
    const body: Record<RsvpKind, string> = {
      acknowledgement: `${event} का निमंत्रण ${who} के कार्यालय को प्राप्त हुआ है। धन्यवाद। उपस्थिति के बारे में आपको अलग से सूचित किया जाएगा।`,
      acceptance: `${event} के निमंत्रण के लिए धन्यवाद। ${who} कार्यक्रम में उपस्थित रहेंगी${time ? ` और लगभग ${time} पहुँचेंगी` : ''}।`,
      tentative: `${event} के निमंत्रण के लिए धन्यवाद। ${who} की उपस्थिति अभी निश्चित नहीं है। निर्णय होते ही आपको सूचित किया जाएगा।`,
      regret: `${event} के निमंत्रण के लिए धन्यवाद। पूर्वनिर्धारित कार्यक्रमों के कारण ${who} उपस्थित नहीं रह सकेंगी।${facts.condolence ? '' : ' कार्यक्रम के लिए हार्दिक शुभकामनाएँ।'}`,
      representative: `${event} के निमंत्रण के लिए धन्यवाद। ${who} की ओर से ${rep} उपस्थित रहेंगे।`,
      revised_time: `${event} के संबंध में: ${who} अब लगभग ${time} पहुँचेंगी।`,
      cancellation: `${event} के संबंध में: खेद है कि पहले सूचित किए अनुसार ${who} उपस्थित नहीं रह सकेंगी। असुविधा के लिए क्षमा करें।`,
      details_request: `${event} के निमंत्रण के लिए धन्यवाद। कृपया पूरा पता, गूगल मैप लोकेशन और कार्यक्रम का समय भेजें।`,
    };
    const text = facts.person === 'NAWAB'
      ? body[kind].replace(/रहेंगी/g, 'रहेंगे').replace(/पहुँचेंगी/g, 'पहुँचेंगे').replace(/सकेंगी/g, 'सकेंगे')
      : body[kind];
    return `${facts.contactName ? `${facts.contactName} जी,` : 'नमस्कार,'}\n${text}\n\n${who} का कार्यालय`;
  }

  const event = `${date ? `दि. ${date} रोजीच्या ` : ''}"${facts.title}" या कार्यक्रमा`;
  const body: Record<RsvpKind, string> = {
    acknowledgement: `${event}चे निमंत्रण ${who} यांच्या कार्यालयास मिळाले आहे. धन्यवाद. उपस्थितीबाबत आपणास स्वतंत्रपणे कळविण्यात येईल.`,
    acceptance: `${event}च्या निमंत्रणाबद्दल धन्यवाद. ${who} कार्यक्रमास उपस्थित राहतील${time ? ` आणि अंदाजे ${time} पोहोचतील` : ''}.`,
    tentative: `${event}च्या निमंत्रणाबद्दल धन्यवाद. ${who} यांची उपस्थिती अद्याप निश्चित झालेली नाही. निर्णय होताच आपणास कळविण्यात येईल.`,
    regret: `${event}च्या निमंत्रणाबद्दल धन्यवाद. पूर्वनियोजित कार्यक्रमांमुळे ${who} उपस्थित राहू शकणार नाहीत.${facts.condolence ? '' : ' कार्यक्रमास हार्दिक शुभेच्छा.'}`,
    representative: `${event}च्या निमंत्रणाबद्दल धन्यवाद. ${who} यांच्या वतीने ${rep} उपस्थित राहतील.`,
    revised_time: `${event}बाबत: ${who} आता अंदाजे ${time} पोहोचतील.`,
    cancellation: `${event}बाबत: यापूर्वी कळविल्याप्रमाणे ${who} उपस्थित राहू शकणार नाहीत, याबद्दल दिलगीर आहोत.`,
    details_request: `${event}च्या निमंत्रणाबद्दल धन्यवाद. कृपया पूर्ण पत्ता, गूगल मॅप लोकेशन आणि कार्यक्रमाची वेळ पाठवावी.`,
  };
  return `${facts.contactName ? `${facts.contactName} यांस,` : 'नमस्कार,'}\n${body[kind]}\n\n${who} यांचे कार्यालय`;
}
