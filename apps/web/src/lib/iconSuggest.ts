/**
 * Title text → icon suggestions for the icon picker. Local table, no network.
 * An icon is a drawn key (ICONS in the contract) or an emoji; drawn keys win ties when they fit.
 */
import { isIconKey, type Icon } from "../../shared/contract";
import { EMOJI, termScore } from "./emojiData";

/**
 * Rows: [keywords, icons, weight?]. Keywords are space-separated; use "_" inside a keyword for a
 * phrase ("ice_cream"). Icons are space-separated drawn keys or emoji, best first.
 * Weight < 1 for generic verbs ("clean", "help") so a noun in the same title wins.
 */
type Row = readonly [string, string, number?];

const ROWS: readonly Row[] = [
  // ---- chores & home
  ["bed beds bedroom pillow sheets blanket duvet", "bed 🛏️"],
  ["make_bed", "bed 🛏️"],
  ["dish dishes dishwasher plate plates cutlery silverware", "dishes 🍽️ 🧽"],
  ["unload load", "dishes 🍽️", 0.6],
  ["wash washing scrub", "🧼 🧽", 0.6],
  ["sweep broom floor floors dust dusting", "broom 🧹"],
  ["vacuum hoover", "broom 🧹"],
  ["mop mopping", "broom 🪣 🧹"],
  ["clean cleaning tidy tidying neat declutter", "broom 🧹 ✨", 0.7],
  ["room", "broom 🧹 🛏️", 0.6],
  ["toys toy", "lego 🧸 🪀"],
  ["trash garbage rubbish bin bins litter", "trash 🗑️"],
  ["recycle recycling compost", "trash ♻️ 🗑️"],
  ["laundry clothes fold folding hamper socks", "laundry 🧺 👕 🧦"],
  ["dress dressed", "laundry 👕 👗", 0.8],
  ["iron ironing", "laundry 👕"],
  ["cook cooking dinner supper chef kitchen", "pot 🍳 🧑‍🍳"],
  ["lunch", "pot 🥪 🍱"],
  ["breakfast", "pot 🥣 🥞 🍳"],
  ["bake baking cookies muffin muffins", "pot 🍪 🧁"],
  ["table set_table", "dishes 🍽️ 🍴"],
  ["groceries grocery shopping", "car 🛒 🛍️"],
  ["plant plants garden gardening weed weeds weeding flower flowers", "plant 🪴 🌱 🌻"],
  ["water watering", "plant 💧 🪴", 0.7],
  ["rake leaves yard lawn mow mowing grass", "plant 🍂 🍃 🌳"],
  ["snow shovel shoveling", "❄️ ⛄"],
  ["car cars drive driveway", "car 🚗 🚙"],
  ["wash_car car_wash", "car 🚗 🧽"],
  ["window windows glass", "🪟 ✨"],
  ["bathroom toilet potty", "🚽 🧻 🧼"],
  ["bath bathtub", "🛁 🛀 🧼"],
  ["shower", "🚿 🧼"],
  ["mail letter letters post", "✉️ 📬"],
  ["fix repair build tools", "🔧 🔨 🧰"],
  ["shoes shoe boots", "👟 👞 🥾"],
  ["coat jacket", "🧥"],
  ["backpack bag", "🎒"],
  ["lights light lamp", "💡"],
  ["chores chore jobs job tasks", "broom 📋 ✅", 0.6],
  ["help helping helper", "heart 🙋 🤝", 0.6],
  ["sibling siblings brother sister baby", "heart 👶 🧒 🤝"],
  // ---- hygiene & body
  ["teeth tooth brush brushing floss flossing dentist toothbrush", "🦷 🪥"],
  ["hair comb hairbrush haircut", "💇 🎀"],
  ["hands handwash", "🧼 ✋"],
  ["nails", "💅"],
  ["sunscreen lotion", "🧴 ☀️"],
  ["medicine vitamin vitamins pills", "💊"],
  ["doctor checkup", "🩺 🧑‍⚕️"],
  ["sleep bedtime nap asleep", "moon 🛌 😴 💤"],
  ["night tonight evening", "moon 🌙", 0.7],
  ["wake morning early alarm", "clock ⏰ 🌅"],
  ["late stay_up", "moon 🌙 🦉"],
  ["pajamas pyjamas pjs", "moon 🛌"],
  ["exercise workout stretch fitness", "💪 🏃 🧘"],
  ["healthy veggies vegetables vegetable greens broccoli", "🥦 🥕 🥗"],
  ["fruit apple", "🍎 🍌"],
  ["drink water_bottle", "💧 🥛"],
  // ---- pets & animals
  ["dog dogs puppy pup", "dog 🐕 🐶 🦮"],
  ["walk walking leash", "dog 🦮 🚶", 0.8],
  ["pet pets", "dog 🐾 🐶 🐱"],
  ["feed feeding", "dog 🐾 🍽️", 0.6],
  ["cat cats kitty kitten litter_box", "🐈 🐱 🐾"],
  ["fish fishtank aquarium tank", "🐠 🐟"],
  ["hamster gerbil guinea", "🐹"],
  ["rabbit bunny", "🐇 🐰"],
  ["bird birds parrot", "🐦 🦜"],
  ["horse pony riding", "🐴"],
  ["chicken chickens hens eggs coop", "🐔 🥚"],
  ["turtle tortoise", "🐢"],
  ["lizard gecko reptile", "🦎"],
  ["zoo safari", "🦁 🦒 🐘 🦓"],
  ["aquarium", "🐠 🐬 🦈"],
  ["farm", "🐮 🐷 🚜"],
  ["dinosaur dinosaurs dino", "🦖 🦕"],
  ["unicorn", "🦄"],
  // ---- school & learning
  ["homework study studying assignment worksheet", "book 📚 ✏️ 📝"],
  ["read reading book books library story", "book 📚 📖"],
  ["write writing journal spelling", "✏️ 📝 📓"],
  ["math maths numbers times_tables", "🧮 🔢 📐"],
  ["science experiment", "🔬 🧪"],
  ["school class teacher", "book 🏫 🎒"],
  ["test exam quiz grade grades report_card", "📝 💯 🎓"],
  ["practice", "🎼 🎹 ⏱️", 0.6],
  ["piano keyboard", "🎹"],
  ["guitar", "🎸"],
  ["violin", "🎻"],
  ["drums drum", "🥁"],
  ["music song sing singing choir", "🎵 🎶 🎤"],
  ["lesson lessons class", "🎵 book", 0.5],
  ["art draw drawing paint painting craft crafts", "🎨 🖍️ 🖌️"],
  ["code coding computer", "💻"],
  ["language spanish french", "💬 🌍"],
  // ---- food & treats
  ["ice_cream icecream gelato sundae froyo", "icecream 🍦 🍨"],
  ["dessert treat treats sweets", "icecream 🍰 🍪 🍭"],
  ["candy lollipop", "🍬 🍭 🍫"],
  ["chocolate", "🍫"],
  ["cake cupcake birthday", "🎂 🧁 🎉"],
  ["cookie cookies", "🍪"],
  ["donut donuts doughnut", "🍩"],
  ["pizza", "pizza 🍕"],
  ["burger burgers mcdonalds fries", "🍔 🍟"],
  ["taco tacos", "🌮"],
  ["pancake pancakes waffle waffles", "🥞 🧇"],
  ["popcorn", "🍿 film"],
  ["restaurant eat_out takeout", "🍽️ 🍔 🍕"],
  ["milkshake smoothie soda", "🥤"],
  ["hot_chocolate cocoa", "☕"],
  ["snack snacks chips", "🍿 🥨 🍎"],
  ["pick_dinner choose_dinner", "pizza 🍕 🍔"],
  // ---- screen time & games
  ["screen screens ipad phone device", "screen 📱 📺"],
  ["screen_time", "screen 📱 ⏰"],
  ["tv television show shows cartoon cartoons", "screen 📺"],
  ["youtube video videos", "screen 📺 🎬", 0.7],
  ["game games", "game 🎮 🕹️", 0.7],
  ["gaming videogame video_game video_games console controller", "game 🎮 🕹️"],
  ["xbox playstation nintendo switch minecraft roblox fortnite", "game 🎮"],
  ["movie movies film cinema theater theatre", "film 🎬 🍿 🎟️"],
  ["movie_night", "film 🍿 🎬"],
  ["board_game boardgame dice", "🎲 ♟️"],
  ["puzzle puzzles jigsaw", "🧩"],
  ["cards card_game", "🃏"],
  ["chess", "♟️"],
  // ---- toys & fun
  ["lego legos blocks bricks", "lego 🧱"],
  ["teddy stuffy plush", "🧸"],
  ["doll dolls", "🪆 🎎"],
  ["robot robots", "🤖"],
  ["kite", "🪁"],
  ["balloon balloons", "🎈"],
  ["party sleepover playdate friends", "🎉 🥳 🎈"],
  ["gift present presents surprise", "gift 🎁"],
  ["prize prizes reward", "gift 🏆 🎁", 0.8],
  ["new_toy toy_store", "lego 🧸 🎁"],
  ["magic", "🪄 ✨"],
  // ---- sports & activity
  ["swim swimming pool swimmer", "🏊 🤿 🩱"],
  ["soccer football", "⚽ 🥅"],
  ["basketball", "🏀"],
  ["baseball softball tball", "⚾ 🥎"],
  ["tennis", "🎾"],
  ["volleyball", "🏐"],
  ["hockey", "🏒"],
  ["golf", "⛳"],
  ["run running jog race track", "🏃 👟"],
  ["bike bicycle cycling ride", "🚲 🚴"],
  ["scooter", "🛴"],
  ["skate skating skateboard", "🛹 🛼 ⛸️"],
  ["ski skiing snowboard sled sledding", "🎿 🏂 🛷"],
  ["dance dancing ballet", "💃 🩰 🕺"],
  ["gymnastics cartwheel tumbling", "🤸"],
  ["karate taekwondo judo martial", "🥋"],
  ["yoga", "🧘"],
  ["climb climbing", "🧗"],
  ["fishing", "🎣"],
  ["bowling", "🎳"],
  ["sport sports team game_day", "⚽ 🏀 🏆", 0.8],
  ["trophy win champion", "🏆 🥇"],
  // ---- outings & trips
  ["park playground swing swings slide", "🛝 🌳"],
  ["beach ocean sea sand", "🏖️ 🌊"],
  ["camp camping tent campfire", "🏕️ ⛺ 🔥"],
  ["hike hiking mountain mountains", "⛰️ 🥾"],
  ["trip vacation holiday travel", "car ✈️ 🧳", 0.8],
  ["plane flight airport fly", "✈️"],
  ["train", "🚂"],
  ["boat sail sailing kayak canoe", "⛵ 🛶"],
  ["museum", "🏛️ 🦖"],
  ["castle disney disneyland princess", "🏰 👑"],
  ["theme_park amusement rollercoaster roller_coaster rides", "🎢 🎡 🎠"],
  ["fair carnival", "🎡 🎠"],
  ["circus", "🎪"],
  ["bowling_alley arcade", "🕹️ 🎳"],
  ["mall store shop", "🛍️ 🏬"],
  ["concert show", "🎤 🎟️"],
  ["day_out outing adventure", "car 🗺️ 🎒"],
  ["grandma grandpa grandparents nana papa", "heart 👵 👴"],
  ["visit friend", "🏡 🤗", 0.8],
  ["library_trip", "book 📚"],
  ["christmas", "🎄 🎅"],
  ["halloween", "🎃 👻"],
  ["easter", "🐣"],
  // ---- money
  ["money cash dollar dollars allowance pocket", "💵 💰 🪙"],
  ["save saving savings piggy bank", "🐷 🏦 🪙"],
  ["spend buy shopping_trip", "🛍️ 💳"],
  ["coin coins", "🪙"],
  // ---- behaviour (good)
  ["kind kindness nice", "heart 💖 🤗"],
  ["share sharing", "heart 🤝"],
  ["polite manners please thank thanks", "heart 🙏"],
  ["hug hugs love", "heart 🤗 ❤️"],
  ["listen listening", "👂 heart"],
  ["good behaviour behavior behave brave", "star 😇 🌟"],
  ["star great awesome bonus super", "star 🌟 ⭐"],
  ["patience patient calm", "🧘 heart"],
  ["try trying effort", "💪 star"],
  ["first finish finished done complete", "✅ 🏁", 0.6],
  ["on_time", "clock ⏰ ✅"],
  ["streak", "🔥 star"],
  ["happy smile", "😊 😄"],
  ["quiet", "🤫"],
  // ---- behaviour (deductions)
  ["not_listening ignore ignoring", "alert 🙉 👂"],
  ["fight fighting hit hitting kick biting bite", "alert 🚫 😠"],
  ["yell yelling scream screaming shout", "alert 📣 😤"],
  ["rude talk_back talking_back sass", "alert 😤"],
  ["whine whining tantrum meltdown", "alert 😭 😤"],
  ["swear swearing bad_word bad_words", "alert 🤬"],
  ["lie lying", "alert 🤥 🚫"],
  ["mess messy", "alert 🧹", 0.8],
  ["over overtime too_long", "clock ⏰", 0.6],
  ["time timer minutes", "clock ⏰ ⏳", 0.6],
  ["late_for", "clock ⏰"],
  ["warning naughty", "alert ⚠️ 😈"],
  ["no_phone phone_free screen_free", "📵"],
];

/** Words that never drive a suggestion on their own. */
const STOP = new Set(["the", "and", "for", "out", "your", "you", "our", "with", "from", "into", "off", "all", "get", "got", "put", "take", "make", "do", "does", "extra", "some", "each", "every", "day", "days", "new", "big", "little", "one", "two"]);

/** Suffixes that turn a keyword into a related word ("brush" → "brushing"). */
const SUFFIXES = ["s", "es", "ed", "d", "ing", "er", "ers", "y", "ies", "ie", "ly", "ful", "time", "room", "ball"];

interface Compiled {
  row: number;
  key: string; // single word, or phrase with spaces
  phrase: boolean;
  icons: Icon[];
  weight: number;
}

const COMPILED: Compiled[] = ROWS.flatMap(([kw, icons, weight = 1], row) => {
  const list = icons.split(/\s+/).filter(Boolean) as Icon[];
  return kw.split(/\s+/).filter(Boolean).map((k) => ({ row, key: k.replace(/_/g, " "), phrase: k.includes("_"), icons: list, weight }));
});

if (import.meta.env.DEV) {
  for (const c of COMPILED)
    for (const i of c.icons) if (/^[a-z]+$/.test(i) && !isIconKey(i)) console.warn(`iconSuggest: "${i}" is not a drawn icon key`);
}

export const SUGGEST_KEYWORD_COUNT = COMPILED.length;

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function wordScore(w: string, k: string, isLast: boolean): number {
  if (w === k) return 3;
  if (w.startsWith(k)) {
    const rest = w.slice(k.length);
    if (SUFFIXES.includes(rest)) return 2.6;
    if (k.length >= 5) return 2;
    return 0;
  }
  // Still typing the last word: "tee" → "teeth".
  if (isLast && w.length >= 3 && k.startsWith(w)) return 1.4;
  // Stem: "danc" from "dancing" vs keyword "dance".
  if (w.length >= 5 && k.length >= 5 && k.slice(0, -1) === w.slice(0, k.length - 1)) return 1.8;
  return 0;
}

/**
 * Ranked icon suggestions for a title. Empty title → `fallback`.
 * `typing` = the user may still be typing the last word (enables prefix matching on it).
 */
export function suggestIcons(title: string, fallback: readonly Icon[] = [], limit = 12, typing = true): Icon[] {
  const text = normalize(title);
  if (!text) return fallback.slice(0, limit);
  const words = text.split(" ");
  const lastOpen = typing && !/[\s]$/.test(title);
  const scores = new Map<Icon, number>();
  // Per icon: best single match, plus a little for every other keyword that also points at it.
  const best = new Map<Icon, number>();
  const sum = new Map<Icon, number>();
  const add = (icon: Icon, s: number) => {
    best.set(icon, Math.max(best.get(icon) ?? 0, s));
    sum.set(icon, (sum.get(icon) ?? 0) + s);
    scores.set(icon, best.get(icon)! + 0.2 * (sum.get(icon)! - best.get(icon)!));
  };

  // Best keyword per row (synonyms in one row count once).
  const rowBest = new Map<number, { c: Compiled; s: number }>();
  /** Words the table already explained (strong matches only); the emoji long tail skips them. */
  const used = new Set<string>();
  for (const c of COMPILED) {
    let s = 0;
    if (c.phrase) {
      if ((" " + text + " ").includes(" " + c.key + " ")) {
        s = 3.5;
        for (const w of c.key.split(" ")) used.add(w);
      }
      else if (lastOpen && text.length >= 4 && c.key.startsWith(words.slice(-2).join(" ")) && words.length >= 2) s = 1.6;
    } else {
      words.forEach((w, i) => {
        const ws = wordScore(w, c.key, lastOpen && i === words.length - 1);
        if (ws >= 2.6) used.add(w);
        s = Math.max(s, ws);
      });
    }
    if (!s) continue;
    const cur = rowBest.get(c.row);
    if (!cur || cur.s < s) rowBest.set(c.row, { c, s });
  }
  for (const { c, s } of rowBest.values()) {
    c.icons.forEach((icon, i) => add(icon, s * c.weight * (1 - 0.1 * i) + (isIconKey(icon) ? 0.5 : 0)));
  }

  // Emoji names as a long tail ("giraffe", "volcano"), weaker than the table; never re-boosts table hits.
  const fromTable = new Set(scores.keys());
  for (const e of EMOJI) {
    if (fromTable.has(e.emoji)) continue;
    let s = 0;
    words.forEach((w, i) => {
      if (w.length < 3 || STOP.has(w) || used.has(w)) return;
      const t = termScore(e, w);
      if (t && (t >= 2 || (lastOpen && i === words.length - 1))) s = Math.max(s, t);
    });
    if (s) add(e.emoji, s * 0.45);
  }

  const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1]).map(([icon]) => icon);
  const out = ranked.slice(0, limit);
  for (const f of fallback) {
    if (out.length >= limit) break;
    if (!out.includes(f)) out.push(f);
  }
  return out;
}

