// Turns what was said (English, Hindi or Marathi) into an action.
const APPS = {
  youtube: '(?:you ?tube|यू ?ट्यूब)',
  netflix: '(?:net ?flix|नेट ?फ्लिक्स)',
  prime: '(?:(?:amazon )?prime(?: video)?|प्राइम(?: वीडियो| व्हिडिओ)?)',
};
const OPEN_BEFORE = '(?:open|launch|start|play|go to)';
const OPEN_AFTER = '(?:open(?: karo)?|kholo|khol do|chalu karo|lagao|खोलो|खोल दो|चालू करो|लगाओ|उघडा|लावा|चालू करा)';

const CONTROLS = {
  pause: /^(?:pause|stop|pause video|stop video|ruko|roko|रुको|रोको|थांबा|थांब)$/,
  resume: /^(?:play|resume|continue|chalu|play video|चलाओ|चालू)$/,
  next: /^(?:next|next video|skip|अगला|पुढचा)$/,
  volumeUp: /^(?:volume up|increase volume|louder|volume badhao|आवाज़? बढ़ाओ|आवाज वाढवा)$/,
  volumeDown: /^(?:volume down|decrease volume|lower volume|volume kam karo|आवाज़? कम करो|आवाज कमी करा)$/,
  mute: /^(?:mute|unmute|म्यूट)$/,
  home: /^(?:home|go home|home screen)$/,
  back: /^(?:back|go back|वापस|मागे)$/,
};

const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const COUNT = new RegExp(`^(.+?) (?:by )?(\\d{1,2}|${Object.keys(WORDS).join('|')})(?: times| steps)?$`);

export function parse(said) {
  const text = String(said).toLowerCase().replace(/[.,!?।]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return { type: 'none' };

  for (const [action, re] of Object.entries(CONTROLS)) if (re.test(text)) return { type: 'control', action };

  // "volume up 5"
  const counted = COUNT.exec(text);
  if (counted) {
    const times = Math.min(Number(counted[2]) || WORDS[counted[2]], 30);
    for (const action of ['volumeUp', 'volumeDown']) {
      if (times && CONTROLS[action].test(counted[1])) return { type: 'control', action, times };
    }
  }
  const channel = /^(?:go to )?(?:channel|चैनल|चॅनल)(?: number)? (\d{1,4})$/.exec(text);
  if (channel) return { type: 'channel', number: channel[1] };

  for (const [app, name] of Object.entries(APPS)) {
    const bare = new RegExp(`^(?:${OPEN_BEFORE} )?${name}(?: ${OPEN_AFTER})?$`);
    if (bare.test(text)) return { type: 'open', app };
  }

  // "... on netflix" can't be searched from outside, so report which app was meant.
  for (const app of ['netflix', 'prime']) {
    const inApp = new RegExp(` (?:on|in) ${APPS[app]}$|^${APPS[app]} (?:par|pe|पर|वर) `);
    if (inApp.test(text)) return { type: 'appSearch', app };
  }

  let query = text
    .replace(new RegExp(` (?:on|in) ${APPS.youtube}$`), '')
    .replace(new RegExp(`^${APPS.youtube} (?:par |pe |पर |वर )?`), '')
    .replace(new RegExp(` (?:on|in) (?:the )?tv$`), '');

  let autoplay = false;
  const playBefore = /^(?:play|put on) (.+)$/.exec(query);
  const playAfter = /^(.+?) (?:lagao|chalao|bajao|लगाओ|चलाओ|बजाओ|लावा|वाजवा)$/.exec(query);
  if (playBefore || playAfter) {
    query = (playBefore ?? playAfter)[1];
    autoplay = true;
  } else {
    query = query.replace(/^(?:search for|search|find|show me|show) /, '').replace(/ (?:search karo|सर्च करो|शोधा)$/, '');
  }
  return { type: 'search', query, autoplay };
}
