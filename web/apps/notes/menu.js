// Red Robin + Donatos menu (item names read from redrobin.com, Jan 2027) and the questions each item needs
// answered when you take a phone order. Used by the Work order editor to check an order live as you type.
// Menus vary by location; this is names only (no prices, no descriptions).

// ---- Questions ----
// Each option: [label to add to the order, pattern that means it's already answered]
export const ASKS = {
  temp: { q: 'Pink or no pink?', opts: [['Pink', /\bpink\b|\bmedium\b|\bmed\b/], ['No pink', /\bno pink\b|\bnopink\b|\bwell\b/]],
    any: /\bpink\b|\bmedium\b|\bmed\b|\bwell\b/, skip: /\b(turkey|chicken|veggie|impossible|no patty)\b/ },
  side: { q: 'Which side?', opts: [['Steak Fries', /steak fr/], ['Garlic Fries', /garlic fr/], ['Sweet Potato Fries', /sweet potato|\bspf\b/],
    ['Yukon Chips', /yukon|\bchips\b/], ['Steamed Broccoli', /steamed broc/], ['Garlic Parm Broccoli', /parm\w* broc/], ['House Salad', /house salad|side salad/],
    ['Side Caesar', /caesar/], ['Coleslaw', /slaw/], ['Mac It Yours', /\bmac\b/], ['No side', /no side/]],
    any: /fries|\bfry\b|chips|broc|salad|slaw|\bmac\b|no side|onion rings?|\brings\b|\bside\b/ },
  dressing: { q: 'Which dressing?', opts: [['Ranch', /ranch/], ['Bleu Cheese', /ble?ue? cheese|\bbleu\b/], ['Honey Mustard', /honey mustard/],
    ['Caesar', /caesar/], ['Salsa Ranch', /salsa ranch/], ['No dressing', /no dressing/]],
    any: /ranch|bleu|blue cheese|honey mustard|caesar|vinaigrette|italian|balsamic|dressing/ },
  patty: { q: 'Which patty?', opts: [['Beef', /beef/], ['Turkey', /turkey/], ['Grilled Chicken', /chicken/], ['Veggie', /veggie/], ['Impossible', /impossible/]],
    any: /beef|turkey|chicken|veggie|impossible/ },
  flavor: { q: 'Which flavor?', opts: [['Buzz', /\bbuzz\b/], ['Lemon Pepper', /lemon pepper/], ['Lemon Pepper Buzz', /lemon pepper buzz/],
    ["Mike's Hot Honey", /hot honey/], ['Scorpion', /scorpion/], ['Scorpion Dry Rub', /dry rub/], ['Garlic Parmesan', /garlic parm/],
    ['Salt & Pepper', /salt (n |and )?pepper/], ['Banzai', /banzai|teriyaki/], ['Whiskey River BBQ', /whiskey|bbq/], ['Island Heat', /island/], ['Plain', /plain|naked/]],
    any: /buzz|lemon|hot honey|scorpion|garlic|salt|banzai|teriyaki|whiskey|bbq|island|plain|naked|buffalo/ },
  count: { q: 'How many wings?', opts: [['8', /\b8\b/], ['12', /\b12\b/], ['16', /\b16\b/]], any: /\b(8|12|16)\b|eight|twelve|sixteen/ },
  size: { q: 'Which size?', opts: [['14"', /\b14\b/], ['10"', /\b10\b/]], any: /\b(14|10)\b|large|small|personal/ },
  kidsPizza: { q: 'Pepperoni or cheese?', opts: [['Pepperoni', /pepperoni/], ['Cheese', /cheese/]], any: /pepperoni|cheese/ },
  sauce: { q: 'Which dipping sauce?', opts: [['Ranch', /ranch/], ['Honey Mustard', /honey mustard/], ['BBQ', /bbq|whiskey/], ['Campfire', /campfire/], ['Buzz', /buzz/]],
    any: /ranch|mustard|bbq|whiskey|campfire|buzz|ketchup|sauce/ },
  shake: { q: 'Which flavor?', opts: [['Vanilla', /vanilla/], ['Chocolate', /chocolate/], ['Strawberry', /strawberry/], ['Oreo', /oreo/], ['Salted Caramel', /caramel/]],
    any: /vanilla|chocolate|strawberry|oreo|caramel|cookie dough|mint|peanut/ },
};
// Extra questions triggered by what's on a line (e.g. a house salad side needs a dressing)
export const LINE_RULES = [{ test: /house salad|side salad/, ask: 'dressing' }];

// ---- Items ----  [name, aliases, asks]
const BURGER = ['temp', 'side'];
const S = ['side'];
const CATS = {
  Burgers: [
    ['Royal Red Robin', ['royal', 'rrr'], BURGER],
    ['Red Robin Gourmet Cheeseburger', ['gourmet cheeseburger', 'gourmet', 'gcb', 'cheeseburger'], BURGER],
    ['Bacon Cheeseburger', ['bacon cheese'], BURGER],
    ['Whiskey River BBQ', ['whiskey river', 'whiskey', 'whiskey burger', 'wrbbq'], BURGER],
    ["Bacon 'N' Bleu", ['bacon bleu', 'bacon blue', 'bleu burger', 'blue burger'], BURGER],
    ['Banzai', ['banzai burger'], BURGER],
    ["Smashed Avocado 'n Bacon", ['smashed avocado', 'avocado bacon', 'avo bacon'], BURGER],
    ['Prime Rib Stack', ['prime rib'], BURGER],
    ['Haystack', ['haystack', 'haystack burger', 'hay stack'], BURGER],
    ['MadLove', ['mad love'], BURGER],
    ['A.1. Steakhouse', ['a1', 'a1 steakhouse', 'steakhouse'], BURGER],
    ['Jalapeño Heatwave', ['heatwave', 'jalapeno', 'heat wave'], BURGER],
    ["Sautéed 'Shroom", ['shroom', 'mushroom', 'sauteed shroom'], BURGER],
    ['Keep It Simple', ['simple', 'kis'], ['patty', { k: 'temp', only: /beef/ }, 'side']],
    ['The Wedgie', ['wedgie'], BURGER],
    ['The Impossible Cheeseburger', ['impossible', 'impossible burger'], S],
    ['The Veggie', ['veggie burger', 'veggie'], S],
    ['Turkey Burger', ['turkey'], S],
  ],
  'Wraps & Sandwiches': [
    ['Classic Crispy Chicken Sandwich', ['classic crispy', 'crispy chicken sandwich', 'chicken sandwich'], S],
    ['Bacon Club Crispy Chicken Sandwich', ['bacon club'], S],
    ['Buzz Ranch Crispy Chicken Sandwich', ['buzz ranch'], S],
    ['Hot Honey Crispy Chicken Sandwich', ['hot honey chicken', 'hot honey sandwich'], S],
    ['Teriyaki Chicken Sandwich', ['teriyaki chicken', 'teriyaki sandwich'], S],
    ['California Chicken', ['california'], S],
    ['Whiskey River BBQ Chicken Sandwich', ['whiskey chicken', 'whiskey river chicken', 'bbq chicken sandwich'], S],
    ['Whiskey River BBQ Chicken Wrap', ['whiskey wrap', 'whiskey river wrap', 'whiskey river chicken wrap', 'bbq chicken wrap', 'bbq wrap'], S],
    ['Crispy Chicken Wrap', ['chicken wrap', 'crispy wrap'], S],
    ['Everything Chicken Caesar Wrap', ['caesar wrap', 'chicken caesar wrap'], S],
    ['Crispy Fish Sandwich', ['fish sandwich'], S],
    ['BLTA Croissant', ['blta'], S],
  ],
  'Donatos Pizza': [
    ['Pepperoni Pizza', ['pepperoni'], ['size']],
    ["Mike's Hot Honey Pepperoni", ['hot honey pepperoni', 'hot honey pizza'], ['size']],
    ['The Works', ['works', 'works pizza'], ['size']],
    ['Serious Cheese', ['cheese pizza'], ['size']],
    ['Serious Meat', ['meat pizza'], ['size']],
    ["Founder's Favorite", ['founders', 'founder'], ['size']],
    ['Very Vegy', ['vegy', 'veggie pizza'], ['size']],
    ['Very Vegy, Gluten Free Cauliflower Crust', ['gluten free pizza', 'cauliflower', 'gf pizza'], []],
    ['Create Your Own Pizza', ['create your own', 'cyo', 'build your own pizza'], ['size']],
  ],
  Wings: [
    ['Bone-In Wings', ['wings', 'wing', 'bone in'], ['flavor', 'count']],
    ['Boneless Bites', ['boneless', 'boneless wings', 'chicken bites', 'bites'], ['flavor']],
  ],
  Appetizers: [
    ['Towering Onion Rings', ['towering', 'onion rings'], []],
    ['The Onion Ring Shorty', ['shorty', 'onion ring shorty'], []],
    ['Pretzel Bites', ['pretzel', 'pretzels'], []],
    ['Cheesy Mozzarella Twists', ['mozz twists', 'mozzarella', 'twists', 'mozz'], []],
    ['Triple YUMMM Platter', ['triple yum', 'yummm platter', 'yum platter', 'platter'], []],
    ['Spinach Artichoke Dip', ['spinach dip', 'artichoke', 'spin dip'], []],
    ['Zucchini Fries', ['zucchini'], []],
    ['Crispy Fried Pickles', ['pickles', 'fried pickles'], []],
    ['Queso Fundido', ['queso'], []],
    ["Shrimp 'N Chip Basket", ['shrimp basket', 'shrimp n chip'], []],
    ['Guacamole, Salsa and Chips', ['guac', 'chips and salsa', 'guacamole'], []],
  ],
  Entrées: [
    ['Clucks & Fries', ['clucks', 'tenders', 'chicken tenders', 'chicken strips'], ['sauce']],
    ['Santa Fe Salmon', ['santa fe'], S],
    ['Grilled Salmon', ['salmon'], S],
    ['Teriyaki Salmon', [], S],
    ['Grilled Blackened Salmon', ['blackened salmon', 'blackened'], S],
    ['Crispy Fried Shrimp', ['fried shrimp', 'shrimp'], S],
    ['Crispy Fish & Shrimp Duo', ['fish and shrimp', 'duo'], S],
    ['House Battered Fish & Chips', ['fish and chips', 'fish n chips', 'fish chips'], []],
    ['Whiskey River BBQ Ribs', ['ribs'], S],
    ['Two For You Combo', ['two for you', '2 for you'], []],
  ],
  Salads: [
    ['Everything Caesar Salad', ['caesar', 'caesar salad'], []],
    ['Avo-Cobb-O Salad', ['cobb', 'avo cobb', 'cobb salad'], []],
    ['Southwest Salad', ['southwest'], []],
    ['Simply Grilled Chicken Salad', ['grilled chicken salad', 'simply grilled'], ['dressing']],
    ['Crispy Chicken Strips Salad', ['chicken strip salad', 'crispy chicken salad'], ['dressing']],
  ],
  Sides: [
    ['Steak Fries', ['fries', 'steak fry'], []],
    ['Garlic Fries', [], []],
    ['Sweet Potato Fries', ['sweet potato', 'spf'], []],
    ['Yukon Chips', ['yukon', 'chips'], []],
    ['Steamed Broccoli', ['broccoli', 'brocc'], []],
    ['Garlic Parmesan Broccoli', ['garlic parm broccoli', 'parm broccoli'], []],
    ['House Salad', ['side salad'], ['dressing']],
    ['Side Caesar', ['side caesar', 'caesar side'], []],
    ['Coleslaw', ['slaw'], []],
    ['Mac It Yours', ['mac', 'mac and cheese', 'mac n cheese'], []],
  ],
  Kids: [
    ["Red's Cheeseburger", ['kids cheeseburger', 'kids burger'], ['patty', 'side']],
    ['Corn Doggies', ['corn dog', 'corn dogs'], ['side']],
    ['Cluck-A-Doodles', ['cluck a doodles', 'kids chicken', 'kids tenders'], ['side']],
    ["Grilled Chicken Dip'ns", ['dipns', 'kids grilled chicken'], ['side']],
    ['Donatos 7" Kids Pizza', ['kids pizza'], ['kidsPizza']],
  ],
  Desserts: [
    ['Milkshake', ['shake', 'milk shake'], ['shake']],
    ['Cookie Dough Mudd Pie', ['mudd pie', 'mud pie'], []],
    ['Lemon Cream Layer Cake', ['lemon cake'], []],
    ['Fudge-Filled Chocolate Chip Cookies', ['cookies', 'cookie'], []],
    ["Cinnamon Sugar Doh! Ring Shorty", ['doh ring shorty', 'donut shorty'], []],
    ['Cinnamon Sugar Towering Doh! Rings', ['doh rings', 'donut rings', 'towering doh'], []],
    ['Gooey Chocolate Brownie Cake', ['brownie cake'], []],
    ['Warm Brownie Sundae', ['brownie sundae'], []],
    ['Warm Cookie Sundae', ['cookie sundae'], []],
    ['Kids Sundae', [], []],
  ],
  Drinks: [
    ['Soft Drink', ['soda', 'pop', 'coke', 'diet coke', 'sprite'], []],
    ['Freckled Lemonade', ['freckled'], []],
    ['Flavored Lemonade', ['lemonade'], []],
    ['Iced Tea', ['tea', 'gold peak'], []],
    ['Root Beer Float', ['float'], []],
    ['Red Bull', [], []],
    ['Tropical Dragon Fruit Refresher', ['dragon fruit refresher'], []],
    ['Sunset Refresher', [], []],
    ["Poppin' Purple Refresher", ['poppin purple'], []],
    ['Raspberry Limeade Refresher', ['raspberry limeade'], []],
    ['Mango Passion Refresher', ['mango passion', 'mango'], []],
    ['Island Breeze Dirty Soda', ['island breeze'], []],
    ['Coconut Cola Dirty Soda', ['coconut cola'], []],
    ['Vanilla Dr Pepper Dirty Soda', ['vanilla dr pepper'], []],
    ['Desert Pear Dirty Soda', ['desert pear'], []],
    ['Dragon Fruit Dirty Soda', ['dragon fruit soda'], []],
    ['Wild Raspberry Dirty Soda', ['wild raspberry'], []],
    ['Candied Orange Dirty Soda', ['candied orange'], []],
  ],
};

// ---- Matching ----
const STOP = new Set(['the', 'n', 'and', 'a', 'of', 'on', 'with', 'w', 's', 'an', 'x']);
export const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const stem = t => (t.length > 3 && t.endsWith('s') ? t.slice(0, -1) : t);
const toks = s => norm(s).split(' ').filter(t => t && !STOP.has(t)).map(stem);

export const MENU = Object.entries(CATS).flatMap(([cat, list]) => list.map(([name, aliases, asks]) => ({
  name, cat, asks, side: cat === 'Sides', wing: cat === 'Wings',
  keys: [toks(name), ...aliases.map(toks)].filter(k => k.length),
})));

const has = (lineToks, t) => lineToks.some(l => l === t || (l.length >= 4 && t.startsWith(l)));
/** Best menu item named on a line, or null. Every word of the name (or of one nickname) must be there. */
export function matchLine(text) {
  const lt = toks(text); if (!lt.length) return null;
  const wingy = /\b(wings?|boneless|bites)\b/.test(norm(text));
  let best = null, bestScore = 0;
  for (const it of MENU) {
    let s = 0;
    for (const k of it.keys) if (k.every(t => has(lt, t))) s = Math.max(s, k.length + (k === it.keys[0] ? 0.5 : 0));
    if (!s) continue;
    if (it.wing && wingy) s += 5;
    if (!it.side) s += 100; // a line naming a burger and a side ("royal, sweet potato fries") is the burger
    if (s > bestScore) { bestScore = s; best = it; }
  }
  return best;
}

/** Menu items that start like what you're typing (for autocomplete). */
export function suggest(text, n = 4) {
  const q = toks(text); if (!q.length || norm(text).length < 2) return [];
  const out = [];
  for (const it of MENU) {
    let s = 0;
    for (const k of it.keys) {
      const ok = q.every(w => k.some(t => t.startsWith(w)));
      if (ok) s = Math.max(s, (k === it.keys[0] ? 2 : 1) + (k[0].startsWith(q[0]) ? 1 : 0));
    }
    if (s) out.push([s, it]);
  }
  return out.sort((a, b) => b[0] - a[0] || a[1].name.length - b[1].name.length).slice(0, n).map(x => x[1]);
}

/**
 * Read a whole order: which item each line is, and what still needs asking.
 * Lines that aren't an item ("pink", "no onions") count toward the item above them;
 * a side on its own line answers the side question for the item above it.
 */
export function analyze(text) {
  const lines = String(text || '').split('\n');
  const entries = [];
  lines.forEach((raw, i) => {
    const t = raw.trim(); if (!t) return;
    const item = matchLine(t);
    const prev = entries[entries.length - 1];
    if (!item) { if (prev) prev.extra.push(t); return; }
    if (item.side && prev && prev.item.asks.some(a => (a.k || a) === 'side') && !prev.sideLine && !ASKS.side.any.test(norm(prev.raw + ' ' + prev.extra.join(' ')))) {
      prev.sideLine = i; prev.extra.push(t); return;
    }
    entries.push({ i, raw: t, item, extra: [] });
  });
  for (const e of entries) {
    const all = norm(e.raw + ' ' + e.extra.join(' '));
    const rest = norm(e.raw.replace(/^[^,]*/, '')) + ' ' + norm(e.extra.join(' ')); // what came after the item name
    e.missing = [];
    const need = [...e.item.asks];
    LINE_RULES.forEach(r => { if (r.test.test(all)) need.push(r.ask); });
    for (const a of need) {
      const k = a.k || a, A = ASKS[k];
      if (a.only && !a.only.test(all)) continue;
      if (A.skip && A.skip.test(all)) continue;
      // For side/patty questions look at the whole line; item names like "Bacon Cheeseburger" don't answer "cheese"
      const hay = k === 'kidsPizza' || k === 'flavor' || k === 'sauce' || k === 'shake' ? rest + ' ' + all.replace(norm(e.item.name), '') : all;
      if (!A.any.test(hay) && !e.missing.includes(k)) e.missing.push(k);
    }
  }
  return entries;
}
