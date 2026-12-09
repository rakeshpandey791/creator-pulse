import { getLanguage, type LanguageCode } from "@creator-pulse/contracts";

// Editorial prompts for original demonstrations. They carry no trend claims
// and never interpolate creator data into the shared catalogue.
const starters = {
  hi: [
    [
      "डेस्क से उठकर एक छोटा ब्रेक",
      "पहले अपना काम करने वाला सेटअप दिखाएँ, फिर खड़े होकर एक आरामदायक स्ट्रेच दिखाएँ।",
    ],
    [
      "बचे चावल से आज का नाश्ता",
      "सामग्री एक साथ दिखाएँ, फिर पैन से प्लेट तक तीन छोटे शॉट लें।",
    ],
    [
      "एक रसीद से अपना खर्च समझें",
      "एक काल्पनिक रसीद पर ज़रूरी और वैकल्पिक खर्च अलग करके दिखाएँ।",
    ],
    [
      "एक मुश्किल बात, एक आसान उदाहरण",
      "पहले एक सवाल पूछें, फिर कागज़ पर छोटा उदाहरण हल करके जवाब दें।",
    ],
    [
      "एक ही बात, दो अलग किरदार",
      "एक ही लाइन दो अंदाज़ में बोलें और एक कट में किरदार बदलें।",
    ],
    [
      "घर का एक कोना, पहले और बाद में",
      "एक ही कैमरा एंगल से कोने का पहला शॉट, एक बदलाव और फिर नतीजा दिखाएँ।",
    ],
  ],
  hinglish: [
    [
      "Desk break ka ek simple stretch",
      "Pehle apna desk setup dikhao, phir khade hokar ek comfortable stretch demo karo.",
    ],
    [
      "Bache hue chawal ka quick nashta",
      "Ingredients ka close-up lo, phir pan se plate tak teen short shots dikhao.",
    ],
    [
      "Ek receipt se apna kharcha samjho",
      "Ek sample receipt par zaroori aur optional kharche alag karke dikhao.",
    ],
    [
      "Ek tough concept, ek simple example",
      "Ek question se shuru karo, phir paper par ek chhota example solve karke jawab dikhao.",
    ],
    [
      "Same line, do alag characters",
      "Ek line do andaaz mein bolo aur ek cut se character switch dikhao.",
    ],
    [
      "Ghar ka ek kona, before aur after",
      "Same camera angle rakho, ek change dikhao aur phir final result reveal karo.",
    ],
  ],
  bho: [
    [
      "डेस्क से उठ के तनिका आराम",
      "पहिले आपन डेस्क देखाईं, फेर खड़ा होके देह के एगो आसान खिंचाव देखाईं।",
    ],
    [
      "बचल भात से नाश्ता",
      "पहिले सामान देखाईं, फेर कड़ाही से थारी तक तीन गो छोट शॉट लीं।",
    ],
    [
      "एगो रसीद से खरचा समझीं",
      "एगो नमूना रसीद पर जरूरी आ मन के खरचा अलग क के देखाईं।",
    ],
    [
      "मुश्किल बात के आसान उदाहरण",
      "एगो सवाल से शुरू करीं, फेर कागज पर छोट उदाहरण हल करीं।",
    ],
    [
      "एके बात, दू गो किरदार",
      "एके लाइन दू ढंग से बोलीं, बीच में कट लगा के किरदार बदलीं।",
    ],
    [
      "घर के एगो कोना, पहिले आ बाद में",
      "कैमरा एके जगह राखीं, एगो बदलाव करीं आ नतीजा देखाईं।",
    ],
  ],
  pa: [
    [
      "ਡੈਸਕ ਤੋਂ ਉੱਠ ਕੇ ਇੱਕ ਛੋਟਾ ਬ੍ਰੇਕ",
      "ਪਹਿਲਾਂ ਆਪਣਾ ਡੈਸਕ ਦਿਖਾਓ, ਫਿਰ ਖੜ੍ਹੇ ਹੋ ਕੇ ਇੱਕ ਆਰਾਮਦਾਇਕ ਸਟ੍ਰੈਚ ਦਿਖਾਓ।",
    ],
    [
      "ਬਚੇ ਚੌਲਾਂ ਨਾਲ ਅੱਜ ਦਾ ਨਾਸ਼ਤਾ",
      "ਸਮੱਗਰੀ ਦਿਖਾਓ ਅਤੇ ਪੈਨ ਤੋਂ ਪਲੇਟ ਤੱਕ ਤਿੰਨ ਛੋਟੇ ਸ਼ਾਟ ਲਓ।",
    ],
    [
      "ਇੱਕ ਰਸੀਦ ਨਾਲ ਆਪਣਾ ਖਰਚ ਸਮਝੋ",
      "ਨਮੂਨੇ ਦੀ ਰਸੀਦ ਉੱਤੇ ਜ਼ਰੂਰੀ ਤੇ ਚੋਣਵੇਂ ਖਰਚ ਵੱਖ ਕਰਕੇ ਦਿਖਾਓ।",
    ],
    [
      "ਔਖੀ ਗੱਲ ਦਾ ਇੱਕ ਸੌਖਾ ਉਦਾਹਰਨ",
      "ਇੱਕ ਸਵਾਲ ਨਾਲ ਸ਼ੁਰੂ ਕਰੋ ਤੇ ਕਾਗਜ਼ ਉੱਤੇ ਛੋਟੀ ਮਿਸਾਲ ਹੱਲ ਕਰੋ।",
    ],
    [
      "ਇੱਕੋ ਗੱਲ, ਦੋ ਵੱਖਰੇ ਕਿਰਦਾਰ",
      "ਇੱਕੋ ਲਾਈਨ ਦੋ ਢੰਗਾਂ ਨਾਲ ਬੋਲੋ ਅਤੇ ਕੱਟ ਨਾਲ ਕਿਰਦਾਰ ਬਦਲੋ।",
    ],
    [
      "ਘਰ ਦਾ ਇੱਕ ਕੋਨਾ, ਪਹਿਲਾਂ ਤੇ ਬਾਅਦ",
      "ਕੈਮਰਾ ਇੱਕੋ ਥਾਂ ਰੱਖੋ, ਇੱਕ ਬਦਲਾਅ ਕਰੋ ਅਤੇ ਨਤੀਜਾ ਦਿਖਾਓ।",
    ],
  ],
  bgc: [
    [
      "डेस्क तै उठ कै छोटा सा ब्रेक",
      "पहले आपणा डेस्क दिखाओ, फेर खड़े हो कै एक आराम का स्ट्रेच दिखाओ।",
    ],
    [
      "बचे चावल तै आज का नाश्ता",
      "सामान दिखाओ, फेर कड़ाही तै थाली तक तीन छोटे शॉट लो।",
    ],
    [
      "एक रसीद तै खर्चा समझो",
      "नमूने की रसीद पै जरूरी अर ऐच्छिक खर्चा अलग कर कै दिखाओ।",
    ],
    [
      "मुश्किल बात का एक आसान उदाहरण",
      "पहले सवाल पूछो, फेर कागज पै छोटा सा उदाहरण हल कर कै दिखाओ।",
    ],
    [
      "एकै बात, दो अलग किरदार",
      "एकै लाइन दो ढंग तै बोलो अर कट लगा कै किरदार बदलो।",
    ],
    [
      "घर का एक कोणा, पहले अर बाद में",
      "कैमरा एकै जगह राखो, एक बदलाव करो अर नतीजा दिखाओ।",
    ],
  ],
  te: [
    [
      "డెస్క్ దగ్గర నుంచి లేచి చిన్న విరామం",
      "ముందు మీ డెస్క్ చూపించి, నిలబడి సులువైన ఒక స్ట్రెచ్ చేసి చూపించండి.",
    ],
    [
      "మిగిలిన అన్నంతో ఈరోజు టిఫిన్",
      "పదార్థాలు చూపించి, పెనం నుంచి ప్లేట్ వరకు మూడు చిన్న షాట్లు తీయండి.",
    ],
    [
      "ఒక రసీదుతో మీ ఖర్చు అర్థం చేసుకోండి",
      "నమూనా రసీదులో అవసరమైన ఖర్చు, ఐచ్ఛిక ఖర్చును విడిగా చూపించండి.",
    ],
    [
      "కష్టమైన విషయానికి ఒక సులువైన ఉదాహరణ",
      "ఒక ప్రశ్నతో మొదలుపెట్టి కాగితం మీద చిన్న ఉదాహరణను పరిష్కరించి చూపించండి.",
    ],
    [
      "ఒకే మాట, రెండు పాత్రలు",
      "ఒకే మాటను రెండు రకాలుగా చెప్పి, ఒక కట్‌తో పాత్రను మార్చండి.",
    ],
    [
      "ఇంట్లో ఒక మూల, ముందు తర్వాత",
      "కెమెరా అదే చోట ఉంచి, ఒక మార్పు చేసి ఫలితాన్ని చూపించండి.",
    ],
  ],
  kn: [
    [
      "ಡೆಸ್ಕ್‌ನಿಂದ ಎದ್ದು ಒಂದು ಸಣ್ಣ ವಿರಾಮ",
      "ಮೊದಲು ನಿಮ್ಮ ಡೆಸ್ಕ್ ತೋರಿಸಿ, ನಂತರ ಎದ್ದು ಒಂದು ಸರಳ ಸ್ಟ್ರೆಚ್ ಮಾಡಿ ತೋರಿಸಿ.",
    ],
    [
      "ಉಳಿದ ಅನ್ನದಿಂದ ಇವತ್ತಿನ ತಿಂಡಿ",
      "ಪದಾರ್ಥಗಳನ್ನು ತೋರಿಸಿ, ನಂತರ ಬಾಣಲೆಯಿಂದ ತಟ್ಟೆಯವರೆಗೆ ಮೂರು ಚಿಕ್ಕ ಶಾಟ್‌ಗಳನ್ನು ತೆಗೆದುಕೊಳ್ಳಿ.",
    ],
    [
      "ಒಂದು ರಸೀದಿಯಿಂದ ನಿಮ್ಮ ಖರ್ಚು ತಿಳಿಯಿರಿ",
      "ಮಾದರಿ ರಸೀದಿಯಲ್ಲಿ ಅಗತ್ಯ ಮತ್ತು ಐಚ್ಛಿಕ ಖರ್ಚನ್ನು ಬೇರೆಬೇರೆಯಾಗಿ ತೋರಿಸಿ.",
    ],
    [
      "ಕಷ್ಟದ ವಿಷಯಕ್ಕೆ ಒಂದು ಸುಲಭ ಉದಾಹರಣೆ",
      "ಒಂದು ಪ್ರಶ್ನೆಯಿಂದ ಆರಂಭಿಸಿ, ಕಾಗದದ ಮೇಲೆ ಚಿಕ್ಕ ಉದಾಹರಣೆಯನ್ನು ಬಿಡಿಸಿ ತೋರಿಸಿ.",
    ],
    [
      "ಒಂದೇ ಮಾತು, ಎರಡು ಪಾತ್ರಗಳು",
      "ಒಂದೇ ಸಾಲನ್ನು ಎರಡು ರೀತಿಯಲ್ಲಿ ಹೇಳಿ, ಒಂದು ಕಟ್‌ನಲ್ಲಿ ಪಾತ್ರ ಬದಲಿಸಿ.",
    ],
    [
      "ಮನೆಯ ಒಂದು ಮೂಲೆ, ಮೊದಲು ಮತ್ತು ನಂತರ",
      "ಕ್ಯಾಮೆರಾವನ್ನು ಒಂದೇ ಕಡೆ ಇಟ್ಟು, ಒಂದು ಬದಲಾವಣೆ ಮಾಡಿ ಫಲಿತಾಂಶ ತೋರಿಸಿ.",
    ],
  ],
  en: [
    [
      "One stretch for a desk break",
      "Show your desk, then stand up and demonstrate one comfortable stretch.",
    ],
    [
      "Turn leftover rice into breakfast",
      "Show the ingredients, then take three short shots from pan to plate.",
    ],
    [
      "Understand your spending with one receipt",
      "Use a fictional receipt to separate essentials from optional purchases.",
    ],
    [
      "Explain one tricky idea with a worked example",
      "Open with a question, then solve a small example on paper.",
    ],
    [
      "One line, two different characters",
      "Deliver the same line in two different ways and cut between characters.",
    ],
    [
      "One corner of your home, before and after",
      "Use the same camera angle to show the starting point, one change, and the result.",
    ],
  ],
} as const satisfies Record<
  LanguageCode,
  readonly (readonly [string, string])[]
>;

const nicheIds = [
  "5f4e5c8b-3f7b-4f2a-9b31-000000000001",
  "5f4e5c8b-3f7b-4f2a-9b31-000000000002",
  "5f4e5c8b-3f7b-4f2a-9b31-000000000003",
  "5f4e5c8b-3f7b-4f2a-9b31-000000000004",
  "5f4e5c8b-3f7b-4f2a-9b31-000000000005",
  "5f4e5c8b-3f7b-4f2a-9b31-000000000006",
];

export const TODAY_STARTER_PREFIX = "today-starter:";

export function todayStarter(nicheId: string, languageId: string) {
  const language = getLanguage(languageId);
  const index = nicheIds.indexOf(nicheId);
  if (!language || index === -1) return null;
  const [title, filmingDirection] = starters[language.code][index]!;
  return { title, filmingDirection };
}
