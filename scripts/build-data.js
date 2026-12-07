'use strict';
// Content source of truth. Run `node scripts/build-data.js` to emit data.json (flat schema) and data.js (browser wrapper).
// Each item lists the contexts where it is a NORM (Y) or a TABOO (N), plus 1-line notes (max 45 chars).
// Notes resolve as: notes[contextCode] || notes.y / notes.n.
const fs = require('fs');
const path = require('path');

const CT = {
  JP: { id: 'jp_dining',        label: '🇯🇵 JAPAN // DINING',            color: '#FF1744' },
  US: { id: 'us_business',      label: '🇺🇸 USA // BUSINESS',            color: '#2979FF' },
  IN: { id: 'in_social',        label: '🇮🇳 INDIA // IN GUESTS',         color: '#FF9800' },
  CN: { id: 'cn_hospitality',   label: '🇨🇳 CHINA // HOSPITALITY',       color: '#D50000' },
  ME: { id: 'me_social',        label: '🇦🇪 MIDDLE EAST // IN GUESTS',   color: '#00BFA5' },
  DE: { id: 'de_business',      label: '🇩🇪 GERMANY // BUSINESS',        color: '#FFD600' },
  IT: { id: 'it_dining',        label: '🇮🇹 ITALY // DINING',            color: '#00E676' },
  KR: { id: 'kr_hierarchy',     label: '🇰🇷 KOREA // WITH ELDERS',       color: '#651FFF' },
  BR: { id: 'br_social',        label: '🇧🇷 BRAZIL // SOCIAL',           color: '#00B0FF' },
  CA: { id: 'ca_hospitality',   label: '🇰🇿 CENTRAL ASIA // HOSPITALITY', color: '#FF6D00' }
};
const MAX_NOTE = 45;
const items = [];
function add(category, id, title, icon, Y, N, notes) {
  items.push({ category, id, title, icon, Y: Y ? Y.split(' ') : [], N: N ? N.split(' ') : [], notes });
}

// ===================== POLARIZING / INVERTIBLE =====================
add('polar', 'slurping_noodles', 'Slurping Noodles', 'noodles', 'JP CN KR', 'US IT DE BR', {
  y: 'Normal; shows you enjoy the meal', JP: 'Shows appreciation for the noodles',
  n: 'Seen as noisy, poor table manners', IT: 'Pasta is twirled quietly' });
add('polar', 'tipping_15', 'Tipping 15%', 'cash', 'US DE IN ME', 'JP CN KR IT', {
  US: 'Expected at restaurants (15-20%)', DE: 'Generous; rounding up 5-10% is typical',
  IN: 'Tips of 10% or more are welcome', ME: 'Tips of 10-15% are appreciated',
  JP: 'Not customary; staff may refuse it', CN: 'Not customary in mainland China',
  KR: 'Not customary; may confuse the server', IT: 'Service is usually already included' });
add('polar', 'direct_eye_contact', 'Direct Eye Contact', 'eye', 'US DE ME BR IT', 'JP KR IN', {
  y: 'Signals honesty and confidence', ME: 'Sincere between same-gender peers', IT: 'Signals interest and sincerity',
  JP: 'Prolonged gaze feels confrontational', KR: 'Avoid staring at elders and seniors', IN: 'Avoid prolonged stares at elders' });
add('polar', 'gift_four', 'Gift Set of Four', 'four', 'US IN DE IT BR ME CA', 'CN JP KR', {
  y: 'No bad meaning attached to four', IN: 'Four carries no taboo in India',
  CN: "Four sounds like 'death' (si)", JP: "Four sounds like 'death' (shi)", KR: "Four sounds like 'death' (sa)" });
add('polar', 'arriving_late', 'Arriving 15m Late', 'clock', 'BR IT IN ME', 'DE US JP KR', {
  BR: 'Slight lateness is expected socially', IT: 'Short delays are normal socially',
  IN: 'Social timing is flexible', ME: 'Social timing is flexible',
  DE: 'Punctuality is a sign of respect', US: 'Lateness signals disrespect',
  JP: 'Punctuality is a sign of respect', KR: 'Keeping seniors waiting is rude' });
add('polar', 'emptying_plate', 'Emptying Your Plate', 'plate', 'DE JP US IT KR', 'CN ME', {
  DE: 'Shows appreciation; no waste', JP: 'Finishing everything shows gratitude', US: 'Compliments the cook',
  IT: 'Compliments the cook', KR: 'Wasting food is frowned upon',
  CN: 'Implies host did not serve enough food', ME: 'Host keeps refilling an empty plate' });
add('polar', 'initial_refusal', 'Refusing First Offer', 'stop', 'CN ME JP IN KR', 'DE US CA', {
  CN: 'Polite modesty before accepting', ME: 'Refuse once; accept when host insists',
  JP: 'A modest first refusal is polite', IN: 'Polite refusal first, then accept', KR: 'Polite refusal before accepting',
  DE: "A 'no' is taken at face value", US: "A 'no' is taken literally", CA: 'Refusing tea or bread offends the host' });
add('polar', 'one_hand_biz_card', 'One-Hand Biz Card', 'cardtoss', 'US', 'JP KR CN', {
  US: 'Casual exchange is perfectly normal', JP: 'Offer with both hands and a slight bow',
  KR: 'Use both hands to show respect', CN: 'Use both hands to show respect' });
add('polar', 'shoe_soles', 'Showing Shoe Soles', 'sole', 'US', 'ME IN JP KR CA', {
  US: 'Casual posture; no taboo', ME: 'Soles are seen as dirty and insulting', IN: 'Feet and soles are seen as impure',
  JP: 'Soles are considered unclean', KR: 'Pointing soles at elders is rude', CA: 'Soles toward others are disrespectful' });
add('polar', 'blowing_nose', 'Blowing Nose Publicly', 'tissue', 'DE US', 'JP KR BR', {
  DE: 'Accepted when done discreetly', US: 'Normal and expected',
  JP: 'Rude in public; excuse yourself', KR: 'Rude at the table; step away', BR: 'Rude at the table; step away' });
add('polar', 'thumbs_up', 'Thumbs Up', 'thumb', 'US DE BR IT JP CN', 'ME', {
  y: 'A positive approval sign', ME: 'Offensive in parts of the region' });
add('polar', 'ok_sign', 'OK Hand Sign', 'ok', 'US JP KR', 'BR ME', {
  US: "Means 'all good'", JP: "Means 'OK' (or 'money')", KR: "Means 'OK' (or 'money')",
  BR: 'Vulgar gesture in Brazil', ME: 'Can read as an insult or evil eye' });
add('polar', 'pointing_finger', 'Pointing With a Finger', 'finger', 'US', 'JP ME CN IN BR', {
  US: 'Normal, everyday gesture', JP: 'Point with an open hand instead', ME: 'Rude; gesture with an open hand',
  CN: 'Rude toward people; use an open palm', IN: 'Use the whole hand, not one finger', BR: 'Rude toward people; use an open palm' });
add('polar', 'left_hand', 'Using Left Hand', 'hand', 'US DE IT JP BR CN', 'IN ME CA', {
  y: 'No taboo around the left hand', IN: 'Left hand is considered unclean',
  ME: 'Left hand is seen as unclean', CA: 'Right hand for food and greetings' });
add('polar', 'white_flowers', 'White Flowers', 'flower', 'US DE ME IT BR', 'JP KR CN IN', {
  US: 'Common for weddings and gifts', DE: 'A normal, elegant gift', IT: 'A normal, elegant gift', BR: 'A normal, elegant gift',
  ME: 'Seen as pure and celebratory', JP: 'White blooms signal funerals', KR: 'White blooms signal funerals',
  CN: 'White is the color of mourning', IN: 'White is the color of mourning' });
add('polar', 'alcohol_toast', 'Toasting With Alcohol', 'glass', 'DE US JP KR CN IT BR', 'ME', {
  DE: 'Prost, with eye contact', US: 'Common at networking events', JP: 'Kanpai opens the meal',
  KR: 'Soju toasts are a social ritual', CN: 'Ganbei toasts are hospitality', IT: 'A social staple at meals',
  BR: 'A social staple at gatherings', ME: 'Alcohol is often avoided or banned' });
add('polar', 'pork_dish', 'Serving Pork', 'pig', 'US DE IT JP KR CN BR', 'ME', {
  y: 'A common, popular dish', CN: 'Pork is the staple meat', ME: 'Pork is forbidden (haram)' });
add('polar', 'beef_dish', 'Serving Beef', 'cow', 'US DE IT JP KR CN BR ME CA', 'IN', {
  y: 'A common, welcome dish', IN: 'Many Hindus revere the cow' });
add('polar', 'hug_greeting', 'Hugging Hello', 'hug', 'BR IT ME', 'US DE JP KR CN IN', {
  BR: 'Hugs are a normal greeting', IT: 'Warm greetings with hugs and kisses', ME: 'Hugs between same-gender friends',
  US: 'Handshake is the business norm', DE: 'Handshake first; hugs are for friends',
  JP: 'Bow instead; avoid physical contact', KR: 'A bow or handshake, not a hug',
  CN: 'Handshake or nod; hugs are unusual', IN: 'Namaste or handshake is typical' });
add('polar', 'cheek_kiss', 'Kiss on the Cheek', 'kiss', 'BR IT ME', 'JP KR CN US DE IN', {
  BR: 'A standard friendly greeting', IT: 'Standard among friends and family', ME: 'Same-gender friends greet this way',
  JP: 'Physical greetings are avoided', KR: 'Too intimate for a greeting', CN: 'Too intimate for a greeting',
  US: 'Too intimate for business', DE: 'Too intimate for business', IN: 'Public touch is generally avoided' });
add('polar', 'firm_handshake', 'Firm Handshake', 'handshake', 'US DE IT BR IN', 'ME JP CN', {
  US: 'Signals confidence', DE: 'Short, firm, with eye contact', IT: 'A warm, confident greeting',
  BR: 'Warm, repeated handshakes', IN: 'A common business greeting',
  ME: 'A gentle, longer clasp is preferred', JP: 'Light grip; a bow is preferred', CN: 'A gentler, longer clasp is typical' });
add('polar', 'white_gift_wrap', 'White Gift Wrap', 'gift', 'US DE IT BR ME', 'CN IN', {
  y: 'Neutral and classy', ME: 'Seen as pure and elegant', CN: 'White is the color of mourning',
  IN: 'White suits mourning; pick bright colors' });
add('polar', 'gift_clock', 'Gift of a Clock', 'clock', 'US DE IT BR ME', 'CN', {
  y: 'A neutral, practical gift', CN: "Sounds like 'attending a funeral'" });
add('polar', 'gift_knife', 'Gift of a Knife', 'knife', 'US BR', 'DE IT CN', {
  y: 'A practical, welcome gift', DE: "Said to 'cut' the friendship", IT: "Said to 'cut' the friendship",
  CN: 'Sharp gifts symbolize cutting ties' });
add('polar', 'wine_gift', 'Bottle of Wine as Gift', 'bottle', 'DE IT US JP KR CN BR', 'ME IN', {
  DE: 'Good wine is a fine host gift', IT: 'Quality wine is a welcome gift', US: 'A common host gift',
  JP: 'Wine or whisky suit as gifts', KR: 'Wine or whisky suit as gifts', CN: 'Spirits or wine are common gifts',
  BR: 'A bottle is a welcome gift', ME: 'Alcohol is forbidden for many Muslims', IN: 'Many hosts abstain; bring sweets instead' });
add('polar', 'leather_wallet', 'Leather Wallet Gift', 'wallet', 'US DE IT JP KR BR CN ME', 'IN', {
  y: 'A practical, well-liked gift', IN: 'Many Hindus avoid cow leather' });
add('polar', 'red_ink_names', 'Name in Red Ink', 'pen', 'US DE IT', 'KR JP CN', {
  y: 'Red ink has no special meaning', KR: 'Red-ink names are tied to death',
  JP: 'Red-ink names are considered bad luck', CN: 'Red-ink names suggest the deceased' });
add('polar', 'public_kissing', 'Public Kissing', 'heart', 'US DE IT BR', 'JP IN ME CA', {
  y: 'Common and accepted', n: 'Public affection is frowned upon' });
add('polar', 'admire_item', "Admiring Host's Item", 'house', 'US DE IT JP BR', 'ME', {
  y: 'Polite small talk', ME: 'May pressure the host to offer it' });
add('polar', 'first_names', 'Using First Names', 'nametag', 'US BR', 'DE JP KR CN IN ME CA', {
  US: 'Informal culture; first names are normal', BR: 'First names are common and friendly',
  DE: 'Use Herr/Frau and the surname', JP: 'Use the surname plus -san', KR: 'Use the surname and title',
  CN: 'Use the surname and title', IN: "Add a title or 'ji'", ME: 'Use titles until invited otherwise',
  CA: 'Use titles and respectful forms' });
add('polar', 'small_talk', 'Small Talk Before Business', 'talk', 'US CN ME BR IN JP KR CA IT', 'DE', {
  y: 'Rapport comes before business', US: 'Brief small talk builds rapport', CN: 'Relationships come before deals',
  DE: 'Get to the point; time is valued' });
add('polar', 'open_gift_now', 'Opening Gift Immediately', 'gift', 'US DE BR IT', 'JP CN KR IN', {
  y: 'Opening it shows appreciation', JP: 'Open it later, in private', CN: 'Open later; avoid seeming greedy',
  KR: 'Gifts are usually opened later', IN: 'Open it later, in private' });
add('polar', 'interrupting', 'Interrupting Mid-Sentence', 'chat', 'BR IT', 'US DE JP KR', {
  BR: 'Overlap shows engagement', IT: 'Overlap shows enthusiasm', US: 'Wait for your turn to speak',
  DE: 'Let others finish speaking', JP: 'Listen fully before replying', KR: 'Interrupting elders is disrespectful' });
add('polar', 'ankle_on_knee', 'Ankle Over Knee', 'chair', 'US', 'ME IN CA JP KR', {
  US: 'Relaxed posture is normal', ME: 'Exposes the sole; seen as rude', IN: 'Exposes the sole; seen as rude',
  CA: 'Exposes the sole; seen as rude', JP: 'Sloppy posture; keep both feet down', KR: 'Disrespectful in front of elders' });
add('polar', 'split_bill', 'Splitting the Bill', 'receipt', 'US DE IT', 'CN KR ME CA', {
  US: 'Normal among colleagues', DE: 'Separate checks are normal', IT: "Splitting 'alla romana' is common",
  CN: 'The inviter pays; splitting seems stingy', KR: 'The inviter or senior pays',
  ME: 'Host insists on paying; splitting insults', CA: 'The host pays for the guests' });
add('polar', 'sit_unasked', 'Sitting Before Being Shown', 'seat', 'US', 'ME JP KR CN CA', {
  US: 'Open seating is common', ME: 'Wait for the host to seat you', JP: 'Seating reflects rank',
  KR: 'Seating is arranged by rank', CN: 'The host seats guests by rank', CA: 'The guest of honor sits at the head' });
add('polar', 'saying_no', "Saying 'No' Directly", 'no', 'US DE', 'JP KR CN IN ME BR', {
  US: 'Clear refusals are accepted', DE: 'Directness is valued', JP: "A flat 'no' is avoided",
  KR: "A flat 'no' can embarrass", CN: 'Refuse indirectly to save face', IN: "A direct 'no' is softened",
  ME: 'Refusals are softened with courtesy', BR: "A flat 'no' is avoided" });
add('polar', 'boasting', 'Boasting of Success', 'star', 'US', 'JP KR CN DE BR', {
  US: 'Self-promotion shows confidence', JP: 'Modesty is valued', KR: 'Humility is expected',
  CN: 'Modesty is valued', DE: 'Facts beat self-promotion', BR: 'Modesty is valued' });
add('polar', 'unannounced_visit', 'Dropping By Unannounced', 'door', 'ME BR CA IN', 'DE US JP', {
  ME: 'Open-door hospitality', BR: 'Drop-in visits are welcome', CA: 'Guests are always welcome',
  IN: 'Unannounced guests are normal', DE: 'Call ahead; visits are planned', US: 'Call or text first',
  JP: 'Visits need advance notice' });
add('polar', 'cross_gender_handshake', 'Cross-Gender Handshake', 'handshake', 'US DE IT BR', 'ME CA IN', {
  y: 'A normal, polite greeting', n: 'Wait for them to offer a hand' });
add('polar', 'chrysanthemums', 'Chrysanthemum Bouquet', 'flower', 'US', 'JP IT DE KR CN BR', {
  US: 'A cheerful autumn flower', JP: 'Associated with funerals', IT: 'Flowers for funerals and graves',
  DE: 'Flowers for graves and All Saints', KR: 'Associated with funerals', CN: 'Used at funerals and graves', BR: 'Flowers for funerals and graves' });
add('polar', 'black_wedding', 'Wearing Black to a Wedding', 'shirt', 'US DE IT', 'CN IN', {
  y: 'Acceptable formal wear', CN: 'Black is unlucky at celebrations', IN: 'Black is inauspicious at weddings' });
add('polar', 'white_funeral', 'Wearing White to a Funeral', 'shirt', 'CN IN', 'US DE IT BR', {
  CN: 'White is traditional mourning attire', IN: 'White is worn in mourning', n: 'Black is the mourning color' });
add('polar', 'leaving_after_meal', 'Leaving Right After Eating', 'door', 'CN US', 'ME CA BR', {
  CN: 'Banquets end soon after the meal', US: 'Meetings end when the meal ends',
  ME: 'Linger for coffee or tea afterwards', CA: 'Stay for tea after the meal', BR: 'Linger for coffee or tea afterwards' });
add('polar', 'self_pour', 'Pouring Your Own Drink', 'bottle', 'US DE IT BR', 'KR JP CN', {
  y: 'Self-serving is normal', KR: 'Others pour yours; you pour theirs',
  JP: 'Pour for others; they pour yours', CN: 'Offer to pour for others first' });
add('polar', 'declining_tea', 'Declining Offered Tea', 'tea', 'US DE', 'CA ME', {
  y: "A polite 'no, thanks' is fine", CA: 'Refusing tea offends the host', ME: 'Refusing coffee or tea offends' });
add('polar', 'asking_age', "Asking Someone's Age", 'age', 'CN KR IN', 'US DE', {
  CN: 'Shows interest; guides courtesy', KR: 'Age sets the speech level', IN: 'Personal questions show warmth',
  US: 'Age is a private matter', DE: 'Personal questions feel intrusive' });
add('polar', 'shoes_indoors', 'Wearing Shoes Indoors', 'shoe', 'US', 'JP KR CN IN CA ME', {
  US: 'Common in offices and many homes', n: 'Shoes come off at the door', ME: 'Remove shoes in homes and mosques' });
add('polar', 'hand_gestures', 'Expressive Hand Gestures', 'gesture', 'IT BR ME', 'JP DE KR', {
  y: 'Expressive gestures are normal', JP: 'Restrained gestures are preferred',
  DE: 'Keep gestures reserved at work', KR: 'Keep gestures restrained with seniors' });
add('polar', 'standing_close', 'Standing Very Close', 'close', 'BR ME IT', 'US DE JP', {
  y: 'Close distance signals warmth', US: "Keep an arm's length", DE: 'Keep a larger personal distance',
  JP: 'Keep a respectful distance' });
add('polar', 'open_disagreement', 'Disagreeing Openly', 'swap', 'US DE', 'JP KR CN BR', {
  US: 'Debate is welcomed', DE: 'Open debate is valued', JP: 'Avoid open disagreement; save face',
  KR: 'Never openly contradict seniors', CN: 'Disagree privately to save face', BR: 'Avoid open disagreement; save face' });
add('polar', 'empty_handed', 'Visiting Empty-Handed', 'palms', 'US', 'JP CN KR IN ME CA DE BR', {
  US: 'Optional at casual gatherings', JP: 'Bring a small gift (temiyage)', CN: 'Bring fruit, tea, or a small gift',
  KR: 'Bring a small gift', IN: 'Bring sweets or fruit', ME: 'Bring dates, sweets, or pastries',
  CA: 'Bring bread, sweets, or tea', DE: 'Bring flowers or a small gift', BR: 'Bring flowers or a small gift' });

// ===================== CONTEXT-SPECIFIC TABOOS & NORMS =====================
add('specific', 'cappuccino_noon', 'Cappuccino After 12PM', 'coffee', '', 'IT', { IT: 'Milky coffee is a morning drink' });
add('specific', 'handshake_threshold', 'Handshake Over Threshold', 'door', '', 'CA', { CA: 'Greeting across a doorway is bad luck' });
add('specific', 'parmesan_seafood', 'Parmesan on Seafood Pasta', 'cheese', '', 'IT', { IT: 'Cheese clashes with seafood flavors' });
add('specific', 'cutting_pasta', 'Cutting Pasta With a Knife', 'knife', '', 'IT', { IT: 'Twirl pasta with a fork instead' });
add('specific', 'chopsticks_upright', 'Chopsticks Upright in Rice', 'chopsticks', '', 'JP CN KR', {
  JP: 'Resembles incense at funerals', CN: 'Resembles incense offered to the dead', KR: 'Resembles offerings to the dead' });
add('specific', 'chopstick_pass', 'Chopstick-to-Chopstick Pass', 'chopsticks', '', 'JP', { JP: 'Echoes the funeral bone-passing rite' });
add('specific', 'gift_eight', 'Gift Set of Eight', 'eight', 'CN JP DE', '', {
  CN: "Eight sounds like 'wealth' (fa)", JP: 'Eight (hachi) is considered auspicious', DE: 'No numeric taboo; any set is fine' });
add('specific', 'red_envelope', 'Cash in a Red Envelope', 'envelope', 'CN', '', { CN: 'Red envelopes bring luck and blessings' });
add('specific', 'head_wobble', 'Head Wobble', 'wobble', 'IN', '', { IN: "A friendly 'yes' or 'I hear you'" });
add('specific', 'namaste', 'Namaste Palms', 'namaste', 'IN', '', { IN: 'A respectful, traditional greeting' });
add('specific', 'bow_greeting', 'Bowing to Greet', 'bow', 'JP KR', '', {
  JP: 'The standard respectful greeting', KR: 'A common respectful greeting' });
add('specific', 'clink_no_eye', 'Clinking Without Eye Contact', 'glass', '', 'DE', { DE: 'Eye contact is expected when clinking' });
add('specific', 'bread_upside_down', 'Bread Placed Upside Down', 'bread', '', 'CA', { CA: 'Bread is sacred; never flip it over' });
add('specific', 'du_uninvited', "Saying 'Du' Uninvited", 'nametag', '', 'DE', { DE: "Use 'Sie' until offered the 'du'" });
add('specific', 'drop_title', "Dropping 'Herr Doktor'", 'nametag', '', 'DE', { DE: 'Academic titles are used in address' });
add('specific', 'greet_everyone', 'Greeting Everyone Present', 'handshake', 'DE', '', { DE: 'Greet each person individually' });
add('specific', 'hands_under_table', 'Hands Under the Table', 'palms', '', 'DE IT BR', {
  DE: 'Keep hands visible above the table', IT: 'Keep hands visible above the table', BR: 'Keep hands visible above the table' });
add('specific', 'soy_on_rice', 'Pouring Soy Sauce on Rice', 'rice', '', 'JP', { JP: 'Plain rice is eaten unseasoned' });
add('specific', 'sweets_gift', 'Bringing Sweets as a Gift', 'gift', 'IN ME CA', '', {
  IN: 'Sweets are a traditional gift', ME: 'Dates and sweets are traditional gifts', CA: 'Bread, sweets, and tea are warm gifts' });

// ===================== COGNITIVE TRAPS (look taboo, are norms) =====================
add('trap', 'remove_shoes', 'Removing Shoes', 'shoe', 'CA JP KR CN IN ME', '', { y: 'Shoes off at the door is the norm' });
add('trap', 'pour_for_others', 'Pouring for Others', 'bottle', 'KR JP CN CA ME', '', {
  KR: 'Serving others shows respect', JP: 'Pour for others; they pour yours', CN: 'Offer tea or drinks to others first',
  CA: 'Hosts pour tea for guests', ME: 'Hosts serve coffee and tea to guests' });
add('trap', 'shared_dishes', 'Sharing From One Dish', 'plate', 'CN KR ME CA', '', { y: 'Shared dishes are the norm' });
add('trap', 'eat_right_hand', 'Eating With Right Hand', 'hand', 'IN ME CA', '', {
  IN: 'Traditional way to eat in India', ME: 'The right hand is for eating', CA: 'Right hand for eating and greetings' });
add('trap', 'touch_elder_feet', "Touching an Elder's Feet", 'sole', 'IN', '', { IN: 'A deep sign of respect for elders' });
add('trap', 'both_hands_poured', 'Both Hands When Poured For', 'glass', 'KR JP', '', {
  KR: 'Shows respect to the elder pouring', JP: 'Hold your glass while others pour' });
add('trap', 'turn_away_drink', 'Turning Away to Drink', 'bow', 'KR', '', { KR: 'Turn from elders when you drink' });
add('trap', 'leave_food', 'Leaving Food on Plate', 'plate', 'CN ME', 'JP DE', {
  CN: 'Leaving a little shows you were fed well', ME: 'Leaving a little signals satisfaction',
  JP: 'Leftovers are seen as wasteful', DE: 'Leaving food is seen as wasteful' });
add('trap', 'tea_half_bowl', 'Half-Filled Tea Bowl', 'tea', 'CA', '', { CA: 'Half a bowl means attentive hosting' });
add('trap', 'hand_on_heart', 'Hand on Heart Greeting', 'heart', 'ME CA', '', {
  ME: 'Signals sincerity and respect', CA: 'Right hand on heart after greeting' });
add('trap', 'gift_both_hands', 'Gift Received With Both Hands', 'gift', 'JP KR CN CA', '', { y: 'Both hands show respect' });
add('trap', 'long_noodles', 'Not Cutting Long Noodles', 'noodles', 'CN', '', { CN: 'Long noodles symbolize long life' });
add('trap', 'serve_elders_first', 'Serving Elders First', 'plate', 'KR JP CN CA IN ME', '', { y: 'Elders are served and start first' });
add('trap', 'greet_elders_first', 'Greeting Elders First', 'bow', 'KR JP CN IN CA ME', '', { y: 'Greet the eldest person first' });

// ===================== COMPILE (EN / RU / KK) =====================
const TR = require('./translations.js');
const contexts = Object.keys(CT).map(code => {
  const c = CT[code];
  const tr = TR.contexts[c.id];
  if (!tr || !tr.ru || !tr.kk) throw new Error('missing context translation: ' + c.id);
  return { code, id: c.id, color: c.color, label: { en: c.label, ru: tr.ru, kk: tr.kk } };
});
const byCode = Object.fromEntries(contexts.map(c => [c.code, c]));
const rules = Object.fromEntries(contexts.map(c => [c.id, {}]));
const seen = new Set();
const outItems = [];
items.forEach(it => {
  if (seen.has(it.id)) throw new Error('duplicate item ' + it.id);
  seen.add(it.id);
  const both = it.Y.filter(c => it.N.includes(c));
  if (both.length) throw new Error(it.id + ' lists ' + both + ' as both Y and N');
  const itr = TR.items[it.id];
  if (!itr || !itr.ru || !itr.kk) throw new Error('missing item translation: ' + it.id);
  const put = (code, accept) => {
    const ctx = byCode[code]; if (!ctx) throw new Error(it.id + ': unknown context ' + code);
    const enNote = it.notes[code] || it.notes[accept ? 'y' : 'n'];
    if (!enNote) throw new Error(it.id + '/' + code + ': missing note');
    if (enNote.length > MAX_NOTE) throw new Error(it.id + '/' + code + ': note too long (' + enNote.length + '): ' + enNote);
    const ntr = TR.notes[enNote];
    if (!ntr || !ntr.ru || !ntr.kk) throw new Error(it.id + '/' + code + ': missing note translation for: ' + enNote);
    rules[ctx.id][it.id] = { accept, note: { en: enNote, ru: ntr.ru, kk: ntr.kk } };
  };
  it.Y.forEach(c => put(c, true)); it.N.forEach(c => put(c, false));
  outItems.push({ id: it.id, icon: it.icon, category: it.category, title: { en: it.title, ru: itr.ru, kk: itr.kk } });
});
const data = { contexts: contexts.map(({ code, ...c }) => c), items: outItems, rules };
const outDir = path.join(__dirname, '..', 'public');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'data.json'), JSON.stringify(data, null, 2) + '\n');
fs.writeFileSync(path.join(outDir, 'data.js'),
  '// GENERATED by scripts/build-data.js from the same content as data.json. Do not edit by hand.\n' +
  'window.GAME_DATA = ' + JSON.stringify(data) + ';\n');
const pairs = Object.values(data.rules).reduce((n, r) => n + Object.keys(r).length, 0);
console.log('items', data.items.length, 'contexts', data.contexts.length, 'pairs', pairs, '(en/ru/kk)');
data.contexts.forEach(c => console.log(' ', c.id.padEnd(16), Object.keys(data.rules[c.id]).length));
