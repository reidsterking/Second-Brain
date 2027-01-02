// Red Robin + Donatos menu (every item name on redrobin.com/menu, all 18 sections, Jan 2027) and the questions each item needs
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
  // Gourmet Wing & Sauce Bar (about 5 lbs of bone-in wings with coleslaw): which sauces go in the bar
  barSauces: { q: 'Which sauces for the bar?', opts: [['All 5 sauces', /all (5|five)|all sauces/], ['Ranch', /ranch/], ['Bleu Cheese', /ble?ue? cheese|\bbleu\b/], ['Buzz', /buzz/],
    ['Whiskey River BBQ', /whiskey|bbq/], ['Teriyaki', /teriyaki/]],
    any: /all (5|five)|all sauces|ranch|bleu|blue cheese|buzz|whiskey|bbq|teriyaki/ },
  count: { q: 'How many wings?', opts: [['8', /\b8\b/], ['12', /\b12\b/], ['16', /\b16\b/]], any: /\b(8|12|16)\b|eight|twelve|sixteen/ },
  size: { q: 'Which size?', opts: [['14"', /\b14\b/], ['10"', /\b10\b/]], any: /\b(14|10)\b|large|small|personal/ },
  // Donatos toppings (the ones on Red Robin's Donatos pizzas). Create Your Own needs at least one.
  toppings: { q: 'Which toppings? (1 is free)', opts: [['Pepperoni', /pepperoni/], ['Sausage', /sausage/], ['Bacon', /bacon/], ['Ham', /\bham\b/],
    ['Ground Beef', /beef/], ['Mushrooms', /mushroom/], ['Green Peppers', /green pepper/], ['Banana Peppers', /banana/], ['Onions', /onion/],
    ['Tomatoes', /tomato/], ['Spinach', /spinach/], ['Green Olives', /olive/], ['Extra Cheese', /extra cheese/]],
    any: /pepperoni|sausage|bacon|ham|ground beef|beef|banana pepper|green pepper|pepper|onion|mushroom|tomato|spinach|olive|provolone|extra cheese|hot honey/ },
  pizzaKind: { q: 'Which pizza?', opts: [['Pepperoni', /pepperoni/], ["Mike's Hot Honey Pepperoni", /hot honey/], ['The Works', /works/], ['Serious Cheese', /cheese/],
    ['Serious Meat', /meat/], ["Founder's Favorite", /founder/], ['Very Vegy', /vegy|veggie/], ['Create Your Own', /create|own|cyo/]],
    any: /create|own|cyo|works|cheese|meat|founder|vegy|veggie|pepperoni|sausage|bacon|ham|ground beef|beef|banana pepper|green pepper|pepper|onion|mushroom|tomato|spinach|olive|provolone|extra cheese|hot honey/ },
  kidsPizza: { q: 'Pepperoni or cheese?', opts: [['Pepperoni', /pepperoni/], ['Cheese', /cheese/]], any: /pepperoni|cheese/ },
  sauce: { q: 'Which sauce?', opts: [['Ranch', /ranch/], ['Honey Mustard', /honey mustard/], ['Whiskey River BBQ', /bbq|whiskey/], ['Campfire Sauce', /campfire sauce/], ['Campfire Mayo', /campfire mayo/],
    ['Smoke & Pepper Ketchup', /ketchup/], ['Salsa', /salsa/], ['Buzz', /buzz/]],
    any: /ranch|mustard|bbq|whiskey|campfire|buzz|ketchup|sauce/ },
  shake: { q: 'Which flavor?', opts: [['Vanilla', /vanilla/], ['Chocolate', /chocolate/], ['Strawberry', /strawberry/], ['Oreo Cookie Magic', /oreo/],
    ['Salted Caramel Brownie', /caramel/], ['Cookie Dough', /cookie dough/], ['Oreo Candy Cane', /candy cane/], ['Chocolate Covered Pretzel', /pretzel/]],
    any: /vanilla|chocolate|strawberry|oreo|caramel|cookie dough|candy cane|pretzel/ },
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
    ['MadLove', ['mad love'], BURGER],
    ['A.1. Steakhouse', ['a1', 'a1 steakhouse', 'steakhouse'], BURGER],
    ['Jalapeño Heatwave', ['heatwave', 'jalapeno', 'heat wave'], BURGER],
    ["Sautéed 'Shroom", ['shroom', 'mushroom', 'sauteed shroom'], BURGER],
    ['Monster Double', ['monster'], BURGER],
    ['Cheesy Bacon Fondue', ['fondue', 'bacon fondue'], BURGER],
    ['Keep It Simple', ['simple', 'kis'], ['patty', { k: 'temp', only: /beef/ }, 'side']],
    ['The Wedgie', ['wedgie'], BURGER],
    ['The Impossible Cheeseburger', ['impossible', 'impossible burger'], S],
    ['The Veggie', ['veggie burger', 'veggie'], S],
    ['Turkey Burger', ['turkey'], S],
  ],
  'Big Yummm Deals': [
    ['Haystack Double Burger Deal', ['haystack', 'haystack burger', 'hay stack', 'haystack double'], BURGER],
    ["Red's Double Burger Deal", ['reds double', 'red double'], BURGER],
    ['Bacon Ranch Double Burger Deal', ['bacon ranch', 'bacon ranch double'], BURGER],
    ['Bleu Ribbon Burger Deal', ['bleu ribbon', 'blue ribbon'], BURGER],
    ['Donatos 7" Pizza Deal', ['7 pizza deal', 'pizza deal'], ['kidsPizza']],
    ['Signature Grilled Chicken & Broccoli Deal', ['grilled chicken broccoli', 'chicken broccoli deal', 'chicken and broccoli'], []],
  ],
  'Wraps & Sandwiches': [
    ['Crispy Chicken Sandwich', ['crispy chicken'], S],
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
    ['Very Vegy, Gluten Free Cauliflower Crust', ['gluten free pizza', 'cauliflower', 'gf pizza', 'very vegy cauliflower', 'vegy cauliflower', 'cauliflower crust', 'very vegy gf'], []],
    ['Create Your Own Pizza', ['create your own', 'cyo', 'build your own pizza', 'build your own'], ['size', 'toppings']],
    ['Donatos 10" Pizza (appetizer)', ['10 pizza', 'app pizza', 'appetizer pizza'], ['pizzaKind']],
    ['Donatos Pizza', ['pizza', 'donatos', 'donatos pizza'], ['pizzaKind', 'size']],
  ],
  Wings: [
    ['Bone-In Wings', ['wings', 'wing', 'bone in'], ['flavor', 'count']],
    ['Gourmet Wing & Sauce Bar', ['wing bar', 'sauce bar', 'wing sauce bar', 'wing and sauce bar', '5 lb wings', '5lb wings'], ['barSauces']],
    ['Boneless Bites', ['boneless', 'boneless wings', 'boneless chicken bites', 'boneless bites'], ['flavor']],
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
    ['Clucks & Fries', ['clucks', 'tenders', 'chicken tenders'], ['sauce']],
    ['Crispy Chicken Strips', ['chicken strips', 'strips'], ['sauce', 'side']],
    ['Buzz Crispy Chicken Strips', ['buzz strips', 'buzz chicken strips'], ['side']],
    ['Ensenada Chicken Platter', ['ensenada'], []],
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
    ['Everything Caesar Salad - Side', ['side caesar', 'caesar side'], []],
    ['Coleslaw', ['slaw'], []],
    ['Mac It Yours', ['mac', 'mac and cheese', 'mac n cheese'], []],
    ['Side of Sauce', ['side sauce', 'extra sauce', 'get saucy'], ['sauce']],
  ],
  Kids: [
    ["Red's Cheeseburger", ['kids cheeseburger', 'kids burger'], ['patty', 'side']],
    ['Corn Doggies', ['corn dog', 'corn dogs'], ['side']],
    ['Cluck-A-Doodles', ['cluck a doodles', 'kids chicken', 'kids tenders'], ['side']],
    ["Grilled Chicken Dip'ns", ['dipns', 'kids grilled chicken'], ['side']],
    ['Donatos 7" Kids Pizza', ['kids pizza', 'donatos 7 pizza', '7 pizza'], ['kidsPizza']],
    ['Kids Creamy Milkshake', ['kids shake', 'kids milkshake', 'creamy milkshake'], ['shake']],
    ['Kids Oreo Cookie Magic Milkshake', ['kids oreo shake'], []],
    ['Kids Salted Caramel Brownie Milkshake', ['kids caramel shake'], []],
    ['Kids Cookie Dough Milkshake', ['kids cookie dough shake'], []],
    ['Kids Oreo Candy Cane Milkshake', ['kids candy cane shake'], []],
    ['Kids Root Beer Float', ['kids float'], []],
    ['Kids Island Breeze Dirty Soda', ['kids island breeze'], []],
    ['Kids Coconut Cola Dirty Soda', ['kids coconut cola'], []],
    ['Kids Wild Raspberry Dirty Soda', ['kids wild raspberry'], []],
    ['Kids Dragon Fruit Dirty Soda', ['kids dragon fruit'], []],
    ['Kids Desert Pear Dirty Soda', ['kids desert pear'], []],
    ['Kids Candied Orange Dirty Soda', ['kids candied orange'], []],
    ['Kids Vanilla Dr Pepper Dirty Soda', ['kids vanilla dr pepper'], []],
    ['Kids Freckled Lemonade', ['kids freckled', 'kids lemonade'], []],
    ['Kids Sunset Lemonade', ['kids sunset'], []],
    ["Kids Poppin' Purple Lemonade", ['kids poppin purple', 'kids purple lemonade'], []],
  ],
  Desserts: [
    ['Milkshake', ['shake', 'milk shake'], ['shake']],
    ['Vanilla Milkshake', ['vanilla shake'], []],
    ['Chocolate Milkshake', ['chocolate shake'], []],
    ['Strawberry Milkshake', ['strawberry shake'], []],
    ['Oreo Cookie Magic Milkshake', ['oreo shake', 'oreo cookie magic'], []],
    ['Salted Caramel Brownie Milkshake', ['salted caramel shake', 'caramel brownie shake'], []],
    ['Cookie Dough Milkshake', ['cookie dough shake'], []],
    ['Oreo Candy Cane Milkshake', ['candy cane shake', 'oreo candy cane'], []],
    ['Chocolate Covered Pretzel Milkshake', ['pretzel shake', 'chocolate pretzel shake'], []],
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
    ['Tropical Dragon Fruit Red Bull Refresher', ['dragon fruit red bull'], []],
    ['Sunset Red Bull Refresher', ['sunset red bull'], []],
    ["Poppin' Purple Red Bull Refresher", ['poppin purple red bull', 'purple red bull'], []],
    ['Raspberry Limeade Red Bull Refresher', ['raspberry limeade red bull'], []],
    ['Mango Passion Red Bull Refresher', ['mango red bull', 'mango passion red bull'], []],
    ["Santa's Little Helper Dirty Soda", ['santas little helper', 'santa'], []],
    ['Sunset Lemonade', [], []],
    ['Very Berry Raspberry Limeade', ['very berry', 'berry limeade'], []],
    ['Orange Cream Soda', ['orange cream'], []],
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
  Bar: [
    ['Spiked Coconut Cola Dirty Soda', ['spiked coconut cola'], []],
    ['Spiked Dragon Fruit Dirty Soda', ['spiked dragon fruit'], []],
    ['Spiked Desert Pear Dirty Soda', ['spiked desert pear'], []],
    ['Spiked Wild Raspberry Dirty Soda', ['spiked wild raspberry'], []],
    ['Spiked Candied Orange Dirty Soda', ['spiked candied orange'], []],
    ['Spiked Vanilla Dr Pepper Dirty Soda', ['spiked vanilla dr pepper', 'spiked dr pepper'], []],
    ["Spiked Santa's Little Helper Dirty Soda", ['spiked santa'], []],
    ['Spiked Freckled Lemonade', ['spiked freckled', 'spiked lemonade'], []],
    ['Garage Beer', [], []],
    ['Garage Beer Lime', ['garage lime'], []],
    ['Blue Moon Belgian White', ['blue moon'], []],
    ['Guinness', [], []],
    ['House Margarita', ['margarita', 'marg'], []],
    ['Watermelon Dragon Fruit Margarita', ['watermelon margarita', 'watermelon marg'], []],
    ['Spicy Passion Mango Margarita', ['spicy mango margarita', 'spicy marg'], []],
    ['Ocean Blue Patrón Margarita', ['ocean blue', 'patron margarita'], []],
    ['Casamigos Cadillac Margarita', ['cadillac', 'casamigos'], []],
    ['Freckled Strawberry Daiqurita', ['daiqurita', 'strawberry daiqurita'], []],
    ['Captain Colada', ['colada'], []],
    ['Tropical Mai Tai', ['mai tai'], []],
    ['Long Island Iced Tea', ['long island'], []],
    ['Espresso Martini', [], []],
    ['Peppermint Espresso Martini', ['peppermint martini'], []],
    ['Pop Pop Fizz', [], []],
    ["Tito's Fishbowl", ['fishbowl', 'titos'], []],
    ['Old Fashioned', [], []],
  ],
};

// ---- Matching ----
const STOP = new Set(['the', 'n', 'and', 'a', 'of', 'on', 'with', 'w', 's', 'an', 'x']);
export const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const stem = t => (t.length > 3 && t.endsWith('s') ? t.slice(0, -1) : t);
const toks = s => norm(s).split(' ').filter(t => t && !STOP.has(t)).map(stem);

export const MENU = Object.entries(CATS).flatMap(([cat, list]) => list.map(([name, aliases, asks]) => ({
  name, cat, asks, side: cat === 'Sides', wing: cat === 'Wings', pizza: /pizza/i.test(name) || cat === 'Donatos Pizza', generic: name === 'Donatos Pizza', kids: cat === 'Kids',
  keys: [toks(name), ...aliases.map(toks)].filter(k => k.length),
})));

// A word counts if it's the same, or a big enough start of it ("cheeseburg"), but "steak" isn't "steakhouse"
const has = (lineToks, t) => lineToks.some(l => l === t || (l.length >= 4 && t.startsWith(l) && l.length >= t.length * 0.6));
/** Best menu item named on a line, or null. Every word of the name (or of one nickname) must be there. */
export function matchLine(text) {
  const lt = toks(text); if (!lt.length) return null;
  const wingy = /\b(wings?|boneless|sauce bar)\b/.test(norm(text));
  const pizzay = /\b(pizza|cyo|donatos|create your own|build your own)\b/.test(norm(text));
  let best = null, bestScore = 0, bestKey = null, main = null, mainScore = 0, mainKey = null;
  for (const it of MENU) {
    let s = 0, key = null;
    for (const k of it.keys) if (k.every(t => has(lt, t))) { const v = k.length + (k === it.keys[0] ? 0.5 : 0); if (v > s) { s = v; key = k; } }
    if (!s) continue;
    if (it.wing && wingy) s += 5;
    if (it.pizza && pizzay && !it.generic) s += 5;
    if (it.kids && /\bkids?\b/.test(norm(text))) s += 3; // "cyo bacon mushrooms" is a pizza, not the 'Shroom burger
    if (s > bestScore) { bestScore = s; best = it; bestKey = key; }
    if (!it.side && s > mainScore) { mainScore = s; main = it; mainKey = key; }
  }
  // A line naming a burger and a side ("royal sub turkey, sweet potato fries") is the burger,
  // unless the side's name contains the other one ("everything caesar salad side" is the side).
  if (best?.side && main && !mainKey.every(t => bestKey.includes(t))) return main;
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
      const hay = k === 'barSauces' || k === 'kidsPizza' || k === 'pizzaKind' || k === 'toppings' || k === 'flavor' || k === 'sauce' || k === 'shake' ? rest + ' ' + all.replace(norm(e.item.name), '') : all;
      if (!A.any.test(hay) && !e.missing.includes(k)) e.missing.push(k);
    }
  }
  return entries;
}
