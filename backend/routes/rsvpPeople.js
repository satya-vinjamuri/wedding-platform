// People on an invitation, their replies and meals, nickname-aware name
// search, and the couple's RSVP settings. Pure functions, no Firestore, so
// routes/rsvp.js and the tests share them.
//
// An invitation (a guest doc) is one household:
//   members:       [{ id: 'm1', name }]   people the couple named, any number
//   plusOnes:      number                 extra seats the guest may fill in
//   plusOneGuests: [{ id: 'p1', name }]   names the guest gave those seats
//   responses:     { [eventId]: { [personId]: 'yes' | 'no' } }
//   meals:         { [eventId]: { [personId]: mealOption } }
// Older docs have none of these: just `name`, `allowedGuests`, and one
// household reply per event in `eventResponses` with a head count in
// `guestsAttending`. Those read as one member (the invitation name) plus
// allowedGuests - 1 plus-one seats, so every guest doc works the same way.

// ---------- names ----------

function normalizeName(name) {
  return (name || '')
    .toString()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function nameTokens(name) {
  return normalizeName(name)
    .split(' ')
    .filter((t) => t && t !== 'and');
}

// Common English given names and their usual short forms. A guest typing
// "Bob Smith" finds "Robert Smith", and the other way round.
const NICKNAME_GROUPS = [
  ['robert', 'bob', 'bobby', 'rob', 'robbie', 'bert'],
  ['william', 'will', 'bill', 'billy', 'willy', 'liam'],
  ['elizabeth', 'liz', 'lizzie', 'beth', 'betsy', 'betty', 'eliza', 'libby'],
  ['katherine', 'catherine', 'kathryn', 'kate', 'katie', 'kathy', 'cathy', 'kat'],
  ['michael', 'mike', 'mikey', 'mick'],
  ['james', 'jim', 'jimmy', 'jamie'],
  ['john', 'jack', 'johnny'],
  ['jonathan', 'jon', 'jonny'],
  ['richard', 'rich', 'rick', 'ricky', 'dick'],
  ['thomas', 'tom', 'tommy'],
  ['christopher', 'chris', 'topher'],
  ['christina', 'christine', 'chris', 'tina', 'chrissy'],
  ['daniel', 'dan', 'danny'],
  ['danielle', 'dani'],
  ['david', 'dave', 'davey'],
  ['joseph', 'joe', 'joey'],
  ['josephine', 'jo', 'josie'],
  ['matthew', 'matt', 'matty'],
  ['anthony', 'tony'],
  ['andrew', 'andy', 'drew'],
  ['alexander', 'alex', 'xander', 'sasha'],
  ['alexandra', 'alex', 'lexi', 'sasha', 'sandra'],
  ['benjamin', 'ben', 'benny', 'benji'],
  ['samuel', 'sam', 'sammy'],
  ['samantha', 'sam', 'sammy'],
  ['nicholas', 'nick', 'nicky'],
  ['edward', 'ed', 'eddie', 'ted', 'ned'],
  ['margaret', 'maggie', 'meg', 'peggy', 'greta'],
  ['jennifer', 'jen', 'jenny'],
  ['jessica', 'jess', 'jessie'],
  ['rebecca', 'becky', 'becca'],
  ['patricia', 'pat', 'patty', 'trish'],
  ['patrick', 'pat', 'paddy'],
  ['stephen', 'steven', 'steve'],
  ['charles', 'charlie', 'chuck', 'chas'],
  ['charlotte', 'charlie', 'lottie'],
  ['victoria', 'vicky', 'tori'],
  ['susan', 'sue', 'susie'],
  ['deborah', 'debbie', 'deb'],
  ['gregory', 'greg'],
  ['timothy', 'tim', 'timmy'],
  ['kenneth', 'ken', 'kenny'],
  ['ronald', 'ron', 'ronnie'],
  ['donald', 'don', 'donnie'],
  ['jacob', 'jake'],
  ['joshua', 'josh'],
  ['nathaniel', 'nathan', 'nate'],
  ['zachary', 'zach', 'zack'],
  ['abigail', 'abby', 'abbie'],
  ['madeline', 'madeleine', 'maddie', 'maddy'],
  ['gabriel', 'gabe'],
  ['gabrielle', 'gabby', 'gabi'],
  ['isabella', 'isabel', 'izzy', 'bella'],
  ['theodore', 'theo', 'ted', 'teddy'],
  ['frederick', 'fred', 'freddie'],
  ['peter', 'pete'],
  ['philip', 'phillip', 'phil'],
  ['raymond', 'ray'],
  ['lawrence', 'larry'],
  ['leonard', 'leo', 'len', 'lenny'],
  ['harold', 'harry', 'hal'],
  ['henry', 'hank', 'harry'],
  ['douglas', 'doug'],
  ['jeffrey', 'geoffrey', 'jeff'],
  ['kimberly', 'kim'],
  ['pamela', 'pam'],
  ['cynthia', 'cindy'],
  ['judith', 'judy'],
  ['eleanor', 'ellie', 'nora'],
  ['emily', 'em', 'emmy'],
  ['olivia', 'liv', 'livvy'],
  ['sophia', 'sophie'],
  ['vincent', 'vince', 'vinny'],
  ['walter', 'walt', 'wally'],
  ['francis', 'frank', 'frankie'],
  ['francesca', 'fran', 'frankie'],
  ['louis', 'lou'],
  ['anne', 'ann', 'annie', 'anna'],
  ['mary', 'molly', 'mae'],
  ['sarah', 'sara', 'sally'],
  ['caroline', 'carol', 'carrie'],
  ['allison', 'alison', 'ali', 'allie'],
  ['nicole', 'nikki'],
  ['valerie', 'val'],
  ['gerald', 'gerry', 'jerry'],
  ['jeremy', 'jerry'],
  ['terence', 'terrence', 'terry'],
  ['teresa', 'theresa', 'terry', 'tess'],
  ['dominic', 'dom'],
  ['maximilian', 'max'],
  ['maxwell', 'max'],
];

const NICKNAMES = new Map();
NICKNAME_GROUPS.forEach((group) => {
  group.forEach((n) => {
    if (!NICKNAMES.has(n)) NICKNAMES.set(n, new Set());
    group.forEach((m) => NICKNAMES.get(n).add(m));
  });
});

function sameName(a, b) {
  return a === b || !!(NICKNAMES.get(a) && NICKNAMES.get(a).has(b));
}

// Every word the guest typed matches a word of `stored`, allowing nicknames.
function nameMatches(entered, stored) {
  const want = nameTokens(entered);
  const have = nameTokens(stored);
  return want.length > 0 && want.every((t) => have.some((h) => sameName(t, h)));
}

// The name search asks for a first and a last name, so it can't be used to
// list the whole guest list one letter at a time.
function isSearchableName(entered) {
  const tokens = nameTokens(entered);
  return tokens.length >= 2 && tokens.join('').length >= 4;
}

// ---------- people ----------

const clean = (s) => (s || '').toString().trim();

function hasMembers(guest) {
  return Array.isArray(guest.members) && guest.members.some((m) => m && m.id);
}

function membersOf(guest) {
  if (hasMembers(guest)) {
    return guest.members
      .filter((m) => m && m.id)
      .map((m) => ({ id: String(m.id), name: clean(m.name), plusOne: false }));
  }
  return [{ id: 'm1', name: clean(guest.name), plusOne: false }];
}

function plusOneCount(guest) {
  if (Number.isFinite(guest.plusOnes)) return Math.max(0, Math.floor(guest.plusOnes));
  if (hasMembers(guest)) return 0;
  return Math.max(0, (Number(guest.allowedGuests) || 1) - 1);
}

function plusOneSlots(guest) {
  const named = Array.isArray(guest.plusOneGuests) ? guest.plusOneGuests : [];
  const slots = [];
  for (let i = 1; i <= plusOneCount(guest); i += 1) {
    const id = `p${i}`;
    const given = named.find((p) => p && p.id === id);
    slots.push({ id, name: clean(given && given.name), plusOne: true });
  }
  return slots;
}

function peopleOf(guest) {
  return [...membersOf(guest), ...plusOneSlots(guest)];
}

// Couple-entered members: names in, ids kept for people already on the
// invitation (so their replies stay with them) and new ids for the rest.
function normalizeMembers(input, existing) {
  const list = Array.isArray(input) ? input : [];
  const old = Array.isArray(existing) ? existing : [];
  const used = new Set(old.map((m) => m && m.id).filter(Boolean));
  let next = 1;
  const freshId = () => {
    while (used.has(`m${next}`)) next += 1;
    used.add(`m${next}`);
    return `m${next}`;
  };
  const out = [];
  list.forEach((m) => {
    const name = clean(typeof m === 'string' ? m : m && m.name);
    if (!name) return;
    const id = m && typeof m === 'object' && m.id && old.some((o) => o && o.id === m.id) ? String(m.id) : null;
    out.push({ id: id || freshId(), name });
  });
  return out;
}

// "Jordan Rivera" + "Sam Rivera" -> "Jordan & Sam Rivera"; otherwise "A, B & C".
function householdName(members) {
  const names = members.map((m) => clean(m.name)).filter(Boolean);
  if (names.length === 0) return '';
  if (names.length === 1) return names[0];
  const lasts = names.map((n) => n.split(/\s+/).slice(-1)[0]);
  const shared = names.every((n) => n.split(/\s+/).length > 1) && lasts.every((l) => l.toLowerCase() === lasts[0].toLowerCase());
  const firsts = shared ? names.map((n) => n.split(/\s+/).slice(0, -1).join(' ')) : names;
  const joined = firsts.length === 2 ? firsts.join(' & ') : `${firsts.slice(0, -1).join(', ')} & ${firsts[firsts.length - 1]}`;
  return shared ? `${joined} ${lasts[0]}` : joined;
}

// ---------- couple's RSVP settings ----------

function rsvpSettings(data) {
  const s = (data && data.rsvpSettings) || {};
  const mealOptions = (Array.isArray(s.mealOptions) ? s.mealOptions : []).map(clean).filter(Boolean);
  return {
    mealOptions,
    events: s.events && typeof s.events === 'object' ? s.events : {},
    smallWeddingNote: !!s.smallWeddingNote,
    lockAtDeadline: s.lockAtDeadline !== false,
  };
}

// Per event: ask attending guests for a meal? Can plus-ones come?
function eventOptions(settings, eventId) {
  const o = settings.events[eventId] || {};
  return {
    askMeal: !!o.meals && settings.mealOptions.length > 0,
    plusOnes: o.plusOnes !== false,
  };
}

// RSVPs close at the end of the deadline day wherever the guest is: the last
// time zone to finish that day is UTC-12.
function deadlineState(data, now = new Date()) {
  const deadline = clean(data && data.rsvpDeadline);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline)) return { deadline: '', locked: false };
  const closes = new Date(`${deadline}T23:59:59-12:00`);
  const locked = rsvpSettings(data).lockAtDeadline && now.getTime() > closes.getTime();
  return { deadline, locked };
}

// ---------- replies ----------

// The household's one-word reply for an event (older docs keyed it by name).
function householdReply(guest, event) {
  const r = guest.eventResponses || {};
  return r[event.id] || r[event.name] || '';
}

function hasPersonReplies(guest) {
  return !!(guest.responses && typeof guest.responses === 'object');
}

// Each person's reply for one event: 'yes', 'no' or '' (no reply yet).
// Older docs only have a household reply and a head count, so the first
// `guestsAttending` people are counted as coming.
function personReplies(guest, event) {
  const people = peopleOf(guest);
  if (hasPersonReplies(guest)) {
    const byPerson = guest.responses[event.id] || {};
    return people.map((p) => ({ ...p, reply: byPerson[p.id] === 'yes' || byPerson[p.id] === 'no' ? byPerson[p.id] : '' }));
  }
  const household = householdReply(guest, event);
  const coming = Math.max(1, Number(guest.guestsAttending) || 1);
  return people.map((p, i) => ({
    ...p,
    reply: household === 'yes' ? (i < coming ? 'yes' : 'no') : household === 'no' ? 'no' : '',
  }));
}

function mealFor(guest, event, personId) {
  const m = (guest.meals && guest.meals[event.id]) || {};
  return clean(m[personId]);
}

// Checks a guest's per-person replies against the invitation and returns the
// fields to store, or { error }.
//   replies: { [eventId]: { [personId]: 'yes' | 'no' } }
//   meals:   { [eventId]: { [personId]: option } }
//   plusOneGuests: [{ id, name }]
function buildReplies(guest, invited, settings, body) {
  const replies = body.replies && typeof body.replies === 'object' ? body.replies : {};
  const mealsIn = body.meals && typeof body.meals === 'object' ? body.meals : {};
  const namesIn = Array.isArray(body.plusOneGuests) ? body.plusOneGuests : [];

  const members = membersOf(guest);
  const slots = plusOneSlots(guest).map((s) => {
    const given = namesIn.find((p) => p && p.id === s.id);
    return { ...s, name: clean(given ? given.name : s.name).slice(0, 120) };
  });

  const responses = {};
  const meals = {};
  const missing = [];
  const needMeal = [];
  const needName = [];

  invited.forEach((event) => {
    const opts = eventOptions(settings, event.id);
    const incoming = replies[event.id] || {};
    const out = {};
    members.forEach((m) => {
      const r = incoming[m.id];
      if (r === 'yes' || r === 'no') out[m.id] = r;
      else missing.push(event.name);
    });
    // Plus-ones only where the couple allows them, and only with a name.
    // Nobody beyond the seats on the invitation can be added.
    if (opts.plusOnes) {
      slots.forEach((s) => {
        if (incoming[s.id] !== 'yes') return;
        if (!s.name) needName.push(event.name);
        else out[s.id] = 'yes';
      });
    }
    responses[event.id] = out;

    if (opts.askMeal) {
      const chosen = mealsIn[event.id] || {};
      const eventMeals = {};
      Object.keys(out).forEach((pid) => {
        if (out[pid] !== 'yes') return;
        const meal = clean(chosen[pid]);
        if (settings.mealOptions.includes(meal)) eventMeals[pid] = meal;
        else needMeal.push(event.name);
      });
      meals[event.id] = eventMeals;
    }
  });

  const uniq = (a) => [...new Set(a)];
  if (missing.length) return { error: `Please reply for everyone on the invitation: ${uniq(missing).join(', ')}.` };
  if (needName.length) return { error: `Add your guest's name to bring them: ${uniq(needName).join(', ')}.` };
  if (needMeal.length) return { error: `Please choose a meal for everyone attending: ${uniq(needMeal).join(', ')}.` };

  // The household-level fields older screens and the mobile app read.
  const eventResponses = {};
  let guestsAttending = 0;
  invited.forEach((event) => {
    const yes = Object.values(responses[event.id]).filter((r) => r === 'yes').length;
    eventResponses[event.id] = yes > 0 ? 'yes' : 'no';
    guestsAttending = Math.max(guestsAttending, yes);
  });
  const anyYes = guestsAttending > 0;

  return {
    fields: {
      responses,
      meals,
      plusOneGuests: slots.filter((s) => s.name).map((s) => ({ id: s.id, name: s.name })),
      eventResponses,
      guestsAttending,
      rsvpStatus: anyYes ? 'confirmed' : 'declined',
    },
  };
}

module.exports = {
  normalizeName,
  nameTokens,
  nameMatches,
  isSearchableName,
  sameName,
  membersOf,
  plusOneCount,
  plusOneSlots,
  peopleOf,
  normalizeMembers,
  householdName,
  rsvpSettings,
  eventOptions,
  deadlineState,
  householdReply,
  personReplies,
  mealFor,
  buildReplies,
};
