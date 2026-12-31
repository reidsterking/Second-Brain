// Built-in nutrition table (per serving), from USDA FoodData Central values and typical US restaurant portions.
// [name, aliases (| separated), serving label, grams per serving (for g/oz math), cal, protein, carbs, fat, sizeQuestion?]
// sizeQuestion: portions vary a lot, so Brain asks how big it was when you don't say.
export const FOODS = [
  ['Egg', 'egg|eggs|fried egg|boiled egg|scrambled egg|scrambled eggs|hard boiled egg|poached egg', '1 large', 50, 72, 6.3, 0.4, 4.8],
  ['Egg white', 'egg white|egg whites', '1 large', 33, 17, 3.6, 0.2, 0.1],
  ['Omelette (3 eggs, cheese)', 'omelette|omelet', '1', 200, 330, 22, 2, 26],
  ['Toast', 'toast|white bread|bread|slice of bread|white toast', '1 slice', 28, 75, 2.6, 14, 1],
  ['Whole wheat toast', 'whole wheat toast|wheat toast|whole wheat bread|wheat bread|multigrain bread|sourdough|sourdough toast', '1 slice', 32, 80, 4, 14, 1.1],
  ['Bagel', 'bagel', '1 medium', 105, 280, 11, 55, 1.5],
  ['English muffin', 'english muffin', '1', 57, 130, 4.5, 25, 1],
  ['Butter', 'butter', '1 tbsp', 14, 102, 0.1, 0, 11.5],
  ['Peanut butter', 'peanut butter|pb|almond butter', '1 tbsp', 16, 95, 3.5, 3.5, 8],
  ['Jam', 'jam|jelly|preserves', '1 tbsp', 20, 56, 0, 14, 0],
  ['Cream cheese', 'cream cheese|schmear', '1 tbsp', 15, 50, 1, 1, 5],
  ['Oatmeal', 'oatmeal|oats|porridge|overnight oats', '1 cup cooked', 234, 166, 6, 28, 3.6],
  ['Granola', 'granola', '1/2 cup', 60, 270, 6, 38, 11],
  ['Cereal', 'cereal|cheerios|corn flakes|frosted flakes|raisin bran', '1 cup', 30, 110, 2, 24, 1],
  ['Pancake', 'pancake|pancakes|flapjack', '1 (6 in)', 77, 175, 5, 22, 7],
  ['Waffle', 'waffle|waffles', '1', 75, 220, 6, 25, 11],
  ['Maple syrup', 'syrup|maple syrup', '2 tbsp', 40, 104, 0, 27, 0],
  ['Croissant', 'croissant', '1', 57, 230, 5, 26, 12],
  ['Blueberry muffin', 'muffin|blueberry muffin', '1 bakery', 113, 380, 5, 54, 16],
  ['Donut', 'donut|doughnut|glazed donut', '1', 60, 260, 3, 31, 14],
  ['Hash browns', 'hash brown|hash browns', '1 serving', 70, 140, 1.5, 15, 8],
  ['Bacon', 'bacon|bacon strip|strip of bacon', '1 slice', 8, 43, 3, 0.1, 3.3],
  ['Sausage link', 'sausage|breakfast sausage|sausage link', '1 link', 25, 90, 4, 1, 8],
  ['Milk (2%)', 'milk|2% milk|glass of milk', '1 cup', 244, 122, 8, 12, 4.8],
  ['Whole milk', 'whole milk', '1 cup', 244, 149, 8, 12, 8],
  ['Skim milk', 'skim milk|nonfat milk|fat free milk', '1 cup', 245, 83, 8, 12, 0.2],
  ['Almond milk', 'almond milk', '1 cup', 240, 30, 1, 1, 2.5],
  ['Oat milk', 'oat milk', '1 cup', 240, 120, 3, 16, 5],
  ['Splash of milk', 'splash of milk|splash milk|milk in coffee', '2 tbsp', 30, 15, 1, 1.5, 0.6],
  ['Coffee creamer', 'creamer|coffee creamer|half and half|cream', '1 tbsp', 15, 35, 0, 5, 1.5],
  ['Sugar', 'sugar', '1 tsp', 4, 16, 0, 4, 0],
  ['Honey', 'honey', '1 tbsp', 21, 64, 0, 17, 0],
  ['Coffee', 'coffee|black coffee|cold brew|americano|drip coffee|iced coffee', '1 cup', 240, 2, 0.3, 0, 0],
  ['Espresso', 'espresso|shot of espresso', '1 shot', 30, 3, 0.2, 0.5, 0],
  ['Latte', 'latte|iced latte|vanilla latte', '16 oz', 480, 190, 13, 19, 7, 'size'],
  ['Cappuccino', 'cappuccino|flat white', '12 oz', 360, 110, 7, 10, 4, 'size'],
  ['Tea', 'tea|green tea|black tea|iced tea unsweetened', '1 cup', 240, 2, 0, 0.5, 0],
  ['Orange juice', 'orange juice|oj|juice', '1 cup', 248, 112, 1.7, 26, 0.5],
  ['Soda', 'soda|coke|pepsi|sprite|dr pepper|pop|cola', '12 oz can', 370, 140, 0, 39, 0],
  ['Diet soda', 'diet soda|diet coke|coke zero|pepsi zero|sparkling water|seltzer|la croix', '12 oz can', 355, 0, 0, 0, 0],
  ['Energy drink', 'energy drink|red bull|monster|celsius', '16 oz', 473, 210, 0, 54, 0],
  ['Sports drink', 'gatorade|powerade|sports drink', '20 oz', 591, 140, 0, 36, 0],
  ['Water', 'water', '1 glass', 240, 0, 0, 0, 0],
  ['Beer', 'beer|ipa|lager', '12 oz', 355, 153, 1.6, 13, 0],
  ['Light beer', 'light beer|bud light|coors light|michelob ultra', '12 oz', 355, 103, 0.9, 6, 0],
  ['Wine', 'wine|glass of wine|red wine|white wine', '5 oz glass', 148, 123, 0.1, 4, 0],
  ['Liquor shot', 'shot|vodka|whiskey|tequila|rum|gin', '1.5 oz', 42, 97, 0, 0, 0],
  ['Smoothie', 'smoothie|fruit smoothie', '16 oz', 480, 300, 5, 65, 3, 'size'],
  ['Protein shake', 'protein shake|whey|protein powder|scoop of protein|scoop of whey', '1 scoop', 30, 120, 24, 3, 1.5],
  ['Greek yogurt', 'greek yogurt|plain greek yogurt|nonfat greek yogurt|skyr', '1 cup (170 g)', 170, 100, 17, 6, 0.7],
  ['Yogurt', 'yogurt|flavored yogurt|yoghurt', '1 cup', 170, 150, 6, 25, 2.5],
  ['Cottage cheese', 'cottage cheese', '1 cup', 226, 206, 28, 8, 9],
  ['Cheese', 'cheese|cheddar|slice of cheese|american cheese|swiss cheese', '1 slice (28 g)', 28, 113, 7, 0.4, 9.3],
  ['Mozzarella', 'mozzarella|string cheese', '1 oz', 28, 85, 6, 1, 6],
  ['Banana', 'banana|bananas', '1 medium', 118, 105, 1.3, 27, 0.4],
  ['Apple', 'apple|apples', '1 medium', 182, 95, 0.5, 25, 0.3],
  ['Orange', 'orange|oranges|clementine|mandarin', '1 medium', 131, 62, 1.2, 15, 0.2],
  ['Blueberries', 'blueberries|berries|mixed berries|raspberries|blackberries', '1 cup', 148, 84, 1.1, 21, 0.5],
  ['Strawberries', 'strawberries|strawberry', '1 cup', 152, 49, 1, 12, 0.5],
  ['Grapes', 'grapes', '1 cup', 151, 104, 1.1, 27, 0.2],
  ['Avocado', 'avocado|avocados', '1 whole', 150, 240, 3, 13, 22],
  ['Guacamole', 'guacamole|guac', '2 tbsp', 30, 50, 0.6, 3, 4.5],
  ['Salsa', 'salsa|pico de gallo', '2 tbsp', 32, 10, 0.5, 2, 0],
  ['Chicken breast', 'chicken|chicken breast|grilled chicken|baked chicken|rotisserie chicken', '4 oz cooked', 112, 187, 35, 0, 4],
  ['Chicken thigh', 'chicken thigh|chicken thighs', '4 oz cooked', 112, 232, 28, 0, 13],
  ['Fried chicken', 'fried chicken|chicken tenders|chicken strips', '1 piece', 140, 360, 35, 12, 19],
  ['Chicken nuggets', 'nuggets|chicken nuggets', '6 pieces', 96, 270, 14, 16, 17],
  ['Ground beef', 'ground beef|beef|hamburger meat|taco meat', '4 oz cooked', 112, 307, 29, 0, 20],
  ['Steak', 'steak|sirloin|ribeye|filet', '6 oz cooked', 170, 350, 52, 0, 14, 'size'],
  ['Salmon', 'salmon', '4 oz cooked', 112, 233, 25, 0, 14],
  ['Tuna', 'tuna|can of tuna|canned tuna', '1 can drained', 142, 180, 40, 0, 1.5],
  ['Shrimp', 'shrimp|prawns', '4 oz', 112, 112, 27, 0, 0.5],
  ['White fish', 'fish|cod|tilapia|halibut', '4 oz cooked', 112, 120, 26, 0, 1],
  ['Turkey slices', 'turkey|deli turkey|sliced turkey', '2 oz', 56, 60, 10, 2, 1],
  ['Ham', 'ham|deli ham', '2 oz', 56, 60, 10, 2, 2],
  ['Tofu', 'tofu', '1/2 cup', 126, 94, 10, 2, 6],
  ['White rice', 'rice|white rice|jasmine rice|bowl of rice', '1 cup cooked', 158, 205, 4.3, 45, 0.4],
  ['Brown rice', 'brown rice', '1 cup cooked', 195, 216, 5, 45, 1.8],
  ['Fried rice', 'fried rice', '1 cup', 137, 240, 6, 34, 9],
  ['Pasta', 'pasta|spaghetti|penne|noodles|macaroni', '1 cup cooked', 140, 220, 8, 43, 1.3, 'size'],
  ['Quinoa', 'quinoa', '1 cup cooked', 185, 222, 8, 39, 3.6],
  ['Baked potato', 'potato|baked potato|potatoes|mashed potatoes', '1 medium', 173, 161, 4.3, 37, 0.2],
  ['Sweet potato', 'sweet potato|yam', '1 medium', 114, 112, 2, 26, 0.1],
  ['French fries', 'fries|french fries|chips (fries)', '1 medium order', 117, 365, 4, 48, 17, 'size'],
  ['Flour tortilla', 'tortilla|flour tortilla|wrap', '1 (8 in)', 49, 140, 4, 24, 3.5],
  ['Corn tortilla', 'corn tortilla', '1', 26, 52, 1.4, 11, 0.7],
  ['Black beans', 'beans|black beans|pinto beans|refried beans', '1/2 cup', 86, 114, 7.6, 20, 0.5],
  ['Broccoli', 'broccoli|vegetables|veggies|green beans|asparagus|spinach|zucchini', '1 cup', 91, 31, 2.5, 6, 0.3],
  ['Carrots', 'carrots|carrot|baby carrots', '1 cup', 128, 52, 1.2, 12, 0.3],
  ['Side salad', 'salad|side salad|green salad|lettuce|mixed greens', '2 cups', 70, 20, 1.5, 4, 0.2],
  ['Caesar salad with chicken', 'caesar salad|chicken caesar|chicken salad', '1 entree', 350, 450, 35, 15, 28, 'size'],
  ['Salad dressing', 'dressing|ranch|vinaigrette|caesar dressing|italian dressing', '2 tbsp', 30, 130, 0.4, 2, 13],
  ['Olive oil', 'olive oil|oil', '1 tbsp', 14, 119, 0, 0, 13.5],
  ['Mayonnaise', 'mayo|mayonnaise', '1 tbsp', 14, 94, 0, 0, 10],
  ['Ketchup', 'ketchup', '1 tbsp', 17, 20, 0, 5, 0],
  ['Sour cream', 'sour cream', '2 tbsp', 24, 60, 1, 1, 6],
  ['Hummus', 'hummus', '2 tbsp', 30, 70, 2, 4, 5],
  ['Almonds', 'almonds|nuts|mixed nuts|cashews|walnuts', '1 oz (handful)', 28, 164, 6, 6, 14],
  ['Peanuts', 'peanuts', '1 oz', 28, 161, 7, 5, 14],
  ['Potato chips', 'chips|potato chips|tortilla chips|doritos', '1 oz', 28, 152, 2, 15, 10],
  ['Popcorn', 'popcorn', '3 cups', 24, 93, 3, 19, 1],
  ['Granola bar', 'granola bar|nature valley|kind bar', '1 bar', 42, 190, 4, 29, 7],
  ['Protein bar', 'protein bar|quest bar|rxbar|clif bar', '1 bar', 60, 200, 20, 22, 7],
  ['Dark chocolate', 'chocolate|dark chocolate|candy bar', '1 oz', 28, 170, 2, 13, 12],
  ['Cookie', 'cookie|cookies|chocolate chip cookie', '1 medium', 35, 150, 2, 20, 7],
  ['Ice cream', 'ice cream|gelato|frozen yogurt', '1/2 cup', 66, 137, 2.3, 16, 7, 'size'],
  ['Cheese pizza', 'pizza|cheese pizza|slice of pizza', '1 large slice', 107, 285, 12, 36, 10, 'count'],
  ['Pepperoni pizza', 'pepperoni pizza|pepperoni', '1 large slice', 111, 313, 13, 36, 13, 'count'],
  ['Burger', 'burger|hamburger|cheeseburger|big mac', '1 sandwich', 215, 540, 25, 45, 28, 'size'],
  ['Hot dog', 'hot dog|hotdog|bratwurst', '1 with bun', 98, 290, 10, 24, 17],
  ['Chicken burrito', 'burrito|chicken burrito|steak burrito|breakfast burrito', '1 restaurant', 450, 1000, 50, 110, 35, 'size'],
  ['Burrito bowl', 'burrito bowl|chipotle bowl|rice bowl|poke bowl|grain bowl', '1 bowl', 450, 700, 45, 70, 25, 'size'],
  ['Taco', 'taco|tacos|street taco', '1', 100, 170, 9, 13, 9],
  ['Quesadilla', 'quesadilla', '1 (whole)', 220, 600, 30, 45, 32, 'size'],
  ['Sandwich', 'sandwich|turkey sandwich|ham sandwich|club sandwich|blt', '1', 230, 400, 25, 40, 14],
  ['Sub (6 in)', 'sub|subway|hoagie|footlong', '6 inch', 230, 400, 22, 46, 14],
  ['Grilled cheese', 'grilled cheese', '1', 140, 440, 15, 33, 27],
  ['Sushi roll', 'sushi|sushi roll|california roll|spicy tuna roll', '1 roll (8 pc)', 200, 255, 9, 38, 7, 'count'],
  ['Ramen (restaurant)', 'ramen|pho', '1 bowl', 650, 550, 20, 70, 20],
  ['Instant ramen', 'instant ramen|cup noodles|top ramen', '1 package', 85, 380, 8, 52, 14],
  ['Mac and cheese', 'mac and cheese|mac n cheese|macaroni and cheese', '1 cup', 200, 350, 13, 45, 13],
  ['Chicken noodle soup', 'soup|chicken soup|chicken noodle soup|tomato soup', '1 cup', 240, 120, 7, 15, 3],
  ['Chili', 'chili', '1 cup', 250, 260, 18, 22, 11],
  ['Pad thai', 'pad thai|lo mein|chow mein|stir fry noodles', '1 plate', 400, 700, 25, 85, 27, 'size'],
  ['Stir fry', 'stir fry|chicken stir fry', '1 plate', 350, 450, 30, 40, 18],
  ['Curry with rice', 'curry|chicken curry|tikka masala', '1 plate', 450, 700, 32, 75, 28, 'size'],
];

const norm = s => s.toLowerCase().replace(/[^a-z0-9% ]+/g, ' ').replace(/\s+/g, ' ').trim();
const singular = w => w.replace(/(ies)$/, 'y').replace(/(oes)$/, 'o').replace(/([^s])s$/, '$1');
const INDEX = FOODS.flatMap((f, i) => f[1].split('|').map(a => [norm(a), i]));

/** Best match for a food phrase, or null. Prefers the longest alias found in the phrase. */
export function match(phrase) {
  const p = ' ' + norm(phrase) + ' ', ps = ' ' + norm(phrase).split(' ').map(singular).join(' ') + ' ';
  let best = null;
  for (const [a, i] of INDEX) {
    if ((p.includes(' ' + a + ' ') || ps.includes(' ' + a + ' ')) && (!best || a.length > best[0].length)) best = [a, i];
  }
  return best ? FOODS[best[1]] : null;
}

const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, half: 0.5, couple: 2, few: 3, dozen: 12, double: 2 };
/** Quantity and unit from a phrase like "2 slices", "half an avocado", "8 oz", "200g". */
export function quantity(phrase) {
  const t = norm(phrase);
  let m = t.match(/(\d+(?:\.\d+)?)\s*(g|grams?|oz|ounces?)\b/);
  if (m) return { qty: +m[1], unit: m[2].startsWith('o') ? 'oz' : 'g' };
  m = t.match(/(\d+(?:\.\d+)?)\s*\/\s*(\d+)/); if (m) return { qty: +m[1] / +m[2], unit: null };
  m = t.match(/(\d+(?:\.\d+)?)/); if (m) return { qty: +m[1], unit: null };
  for (const w of t.split(' ')) if (w in NUM) return { qty: NUM[w] * (/\bhalf\b/.test(t) && w !== 'half' ? 0.5 : 1), unit: null, word: true };
  return { qty: 1, unit: null, implied: true };
}
/** Size words: "big bowl", "small latte". Returns a multiplier, or null when none is said. */
export function sizeWord(phrase) {
  const t = norm(phrase);
  if (/\b(huge|giant|extra large|xl|venti)\b/.test(t)) return 1.8;
  if (/\b(big|large|grande|double|heaping)\b/.test(t)) return 1.4;
  if (/\b(small|little|mini|tall|light)\b/.test(t) && !/light beer/.test(t)) return 0.7;
  if (/\b(medium|regular|normal)\b/.test(t)) return 1;
  return null;
}

/** Nutrition for one item: { name, serving, qty, cal, protein, carbs, fat, source } */
export function nutrition(food, qty, unit, mult = 1) {
  const [name, , serving, grams, cal, p, c, f] = food;
  const servings = unit === 'g' ? qty / grams : unit === 'oz' ? qty * 28.35 / grams : qty;
  const k = servings * mult, r = v => Math.round(v * k * 10) / 10;
  return { name, serving, qty: Math.round(servings * 100) / 100, cal: Math.round(cal * k), protein: r(p), carbs: r(c), fat: r(f), source: 'table' };
}

/** Split a description into item phrases without AI. "2 eggs, toast with butter and coffee with milk" */
export function splitMeal(text) {
  const parts = text.toLowerCase().replace(/\b(i had|i ate|had|ate|for (breakfast|lunch|dinner)|this morning|tonight|today)\b/g, ' ')
    .split(/\s*(?:,|\.|\band\b|\bwith\b|\bplus\b|\bon\b|\btopped with\b|\+|;|&|\bthen\b)\s*/).map(norm).filter(s => s && s.length > 1);
  // "coffee with milk": milk after a coffee/tea is a splash, not a glass.
  return parts.map((s, i) => (/^(some |a little |a splash of )?milk$/.test(s) && i && /coffee|tea|latte|espresso/.test(parts[i - 1])) ? 'splash of milk' : s);
}
