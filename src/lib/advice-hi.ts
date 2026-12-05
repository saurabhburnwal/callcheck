import type { Verdict } from './rules';

/**
 * Hindi versions of the verified advice in `advice.ts`, used only for
 * "Read aloud in Hindi". The screen stays in English.
 *
 * These are fixed, checked sentences (not AI output), so the spoken advice is
 * always safe even when the AI is down. They are written for text-to-speech:
 * numbers and short forms are spelled out so a Hindi voice says them clearly
 * (for example "1930" would otherwise be read as the year "उन्नीस सौ तीस").
 * The sentences avoid gendered verb endings so they suit every listener.
 */

export interface SpokenAdvice {
  title: string;
  summary: string;
  whatToSay: string;
  whatToDoNow: readonly string[];
}

const HELPLINE = 'एक नौ तीन शून्य';

export const HINDI_SPOKEN_ADVICE: Readonly<Record<Verdict, SpokenAdvice>> = Object.freeze({
  SCAM: {
    title: 'यह कॉल एक धोखा है। यह स्कैम है। अभी फ़ोन काट दीजिए।',
    summary:
      'यह डिजिटल अरेस्ट स्कैम है। असली पुलिस कभी फ़ोन या वीडियो कॉल पर किसी को गिरफ़्तार नहीं करती, और कभी पैसे नहीं मांगती।',
    whatToSay:
      'मुझे वीडियो कॉल पर बात नहीं करनी है। आप लिखित नोटिस भेजिए। बाकी बात परिवार के साथ नज़दीकी पुलिस स्टेशन में होगी। नमस्ते।',
    whatToDoNow: [
      'अभी फ़ोन काट दीजिए। आप गिरफ़्तार नहीं हैं।',
      'कोई पैसा, ओ टी पी, पिन या बैंक की जानकारी मत भेजिए।',
      'किसी परिवार वाले या दोस्त को फ़ोन करके बताइए कि क्या हुआ।',
      `अगर पैसे भेज चुके हैं, तो तुरंत ${HELPLINE} पर फ़ोन कीजिए। जल्दी शिकायत करने से पैसा रोका जा सकता है।`,
      'उस नंबर की शिकायत साइबर क्राइम डॉट जी ओ वी डॉट इन पर, या संचार साथी के चक्षु पर कीजिए।',
    ],
  },
  SUSPICIOUS: {
    title: 'सावधान रहिए। यह कॉल संदिग्ध लग रहा है।',
    summary: 'इसमें स्कैम के कुछ संकेत हैं। खुद जाँच किए बिना इस कॉल की कोई बात मत मानिए।',
    whatToSay: 'परिवार से और सरकारी नंबर से जाँच करने के बाद ही आगे बात होगी।',
    whatToDoNow: [
      'पैसे मत भेजिए। ओ टी पी, पिन या बैंक की जानकारी किसी को मत दीजिए।',
      'फ़ोन काटिए। फिर खुद सरकारी नंबर पर फ़ोन कीजिए, जो बैंक कार्ड या सरकारी वेबसाइट पर लिखा हो। उस नंबर पर नहीं, जिससे कॉल आया था।',
      'कुछ भी करने से पहले किसी भरोसेमंद व्यक्ति को इस कॉल के बारे में बताइए।',
      `अगर वे गिरफ़्तारी की धमकी दें या बात छुपाने को कहें, तो यह स्कैम है। ${HELPLINE} पर फ़ोन कीजिए।`,
    ],
  },
  LOW_RISK: {
    title: 'इसमें स्कैम के साफ़ संकेत नहीं मिले।',
    summary: 'हमें डिजिटल अरेस्ट स्कैम के साफ़ संकेत नहीं मिले, लेकिन सावधान रहिए।',
    whatToSay: 'कृपया जानकारी लिखित में भेजिए। जाँच करने के बाद जवाब दिया जाएगा।',
    whatToDoNow: [
      'ओ टी पी, पिन या पासवर्ड किसी को मत बताइए, चाहे वह खुद को पुलिस या बैंक वाला बताए।',
      `अगर बाद में कोई गिरफ़्तारी की धमकी दे या पैसे मांगे, तो फ़ोन काटिए और ${HELPLINE} पर फ़ोन कीजिए।`,
    ],
  },
});

/** The full Hindi message to speak for a verdict. */
export function hindiReadout(verdict: Verdict): string {
  const advice = HINDI_SPOKEN_ADVICE[verdict];
  return [
    advice.title,
    advice.summary,
    `यह बोलिए: ${advice.whatToSay}`,
    `अब क्या करें: ${advice.whatToDoNow.join(' ')}`,
  ].join(' ');
}
