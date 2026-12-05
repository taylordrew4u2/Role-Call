// Shared (client + server safe) definitions for the Wardrobe & Props section:
// the two departments, item vocab (status / source / category), the standard
// prep → shoot → wrap checklists, and the script scanner that proposes items.

import type { ParsedScene } from "@/lib/parse-scenes";
import { namesInText } from "@/lib/match-names";

export const DEPARTMENTS = ["wardrobe", "props"] as const;
export type Department = (typeof DEPARTMENTS)[number];

export function isDepartment(v: unknown): v is Department {
  return v === "wardrobe" || v === "props";
}

export const DEPARTMENT_LABELS: Record<Department, string> = {
  wardrobe: "Wardrobe",
  props: "Props",
};

/** Name of the seeded template role that leads each department. */
export const DEPARTMENT_ROLE_NAMES: Record<Department, string> = {
  wardrobe: "Wardrobe Stylist",
  props: "Props Master",
};

/**
 * Which department(s) a role leads, judged by its name. Works for the seeded
 * template roles and for custom ones ("Costume Designer", "Props & Wardrobe").
 */
export function departmentsForRoleName(name: string): Department[] {
  const out: Department[] = [];
  if (/wardrobe|costume|stylist/i.test(name)) out.push("wardrobe");
  if (/\bprops?\b|\bproperty\b/i.test(name)) out.push("props");
  return out;
}

// ---------------------------------------------------------------------------
// Item vocabulary
// ---------------------------------------------------------------------------

export const ITEM_STATUSES = [
  "needed",
  "sourcing",
  "acquired",
  "ready",
  "returned",
] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];

export const STATUS_LABELS: Record<ItemStatus, string> = {
  needed: "Needed",
  sourcing: "Sourcing",
  acquired: "In hand",
  ready: "Set-ready",
  returned: "Wrapped",
};

/** What each status means, shown as help text in the item editor. */
export const STATUS_HINTS: Record<Department, Record<ItemStatus, string>> = {
  wardrobe: {
    needed: "Identified, nothing done yet",
    sourcing: "Shopping, pulling, or waiting on the actor",
    acquired: "We have it, not yet fitted or approved",
    ready: "Fitted, approved, clean, and labelled",
    returned: "Returned, stored, or handed back after wrap",
  },
  props: {
    needed: "Identified, nothing done yet",
    sourcing: "Shopping, borrowing, renting, or building",
    acquired: "We have it, not yet prepped or approved",
    ready: "Prepped, tested, approved, and labelled",
    returned: "Returned, stored, or disposed of after wrap",
  },
};

export const ITEM_SOURCES = [
  "own",
  "actor",
  "buy",
  "rent",
  "borrow",
  "build",
] as const;
export type ItemSource = (typeof ITEM_SOURCES)[number];

export const SOURCE_LABELS: Record<ItemSource, string> = {
  own: "Production already has it",
  actor: "Actor provides",
  buy: "Buy",
  rent: "Rent",
  borrow: "Borrow",
  build: "Make / build",
};

export const CATEGORIES: Record<Department, string[]> = {
  wardrobe: [
    "Full look",
    "Top",
    "Bottom",
    "Dress / one-piece",
    "Outerwear",
    "Footwear",
    "Accessory",
    "Jewelry / watch",
    "Uniform / specialty",
    "Base layer",
    "Other",
  ],
  props: [
    "Hand prop",
    "Hero prop",
    "Set dressing",
    "Food / drink",
    "Paper / graphic",
    "Phone / screen",
    "Weapon / safety",
    "Vehicle",
    "Breakaway / stunt",
    "Other",
  ],
};

/** Body measurements recorded per cast member for the wardrobe lead. */
export const SIZE_FIELDS = [
  { key: "height", label: "Height" },
  { key: "top", label: "Top" },
  { key: "bottom", label: "Bottom" },
  { key: "dress", label: "Dress / suit" },
  { key: "shoe", label: "Shoe" },
  { key: "hat", label: "Hat / ring" },
] as const;
export type SizeKey = (typeof SIZE_FIELDS)[number]["key"] | "notes";
export type CastSizes = Partial<Record<SizeKey, string>>;

// ---------------------------------------------------------------------------
// Checklists
// ---------------------------------------------------------------------------

export interface ChecklistPhase {
  id: string;
  title: string;
  when: string;
  tasks: { key: string; text: string }[];
}

function phase(
  id: string,
  title: string,
  when: string,
  tasks: string[]
): ChecklistPhase {
  return {
    id,
    title,
    when,
    tasks: tasks.map((text, i) => ({ key: `${id}-${i + 1}`, text })),
  };
}

// Task keys are positional ("prep-3"), so only ever append to these lists —
// reordering or deleting would re-point saved checkmarks at different tasks.
export const CHECKLISTS: Record<Department, ChecklistPhase[]> = {
  wardrobe: [
    phase("breakdown", "Script breakdown", "As soon as the script is locked", [
      "Read the whole script and list every character who appears on camera",
      "Log one look per character per story day (not per scene) — note every change",
      "Mark scenes where clothing gets wet, dirty, torn, or bloody — those need duplicates",
      "Flag stunts, quick changes, and anything worn under a mic or harness",
      "Talk through tone, palette, and period with the director and write it in the brief",
      "Agree a budget with the producer and enter estimates on each item",
    ]),
    phase("prep", "Sourcing & fittings", "The weeks before the shoot", [
      "Collect every actor's sizes (and any fabric allergies) on the Sizes tab",
      "Ask actors what they can bring from their own closet — photograph options",
      "Pull, buy, rent, or borrow every remaining piece; keep every receipt and tag",
      "Avoid tight stripes, small checks, pure white, and visible logos on camera",
      "Run a fitting with each actor; get the director's sign-off on each look",
      "Do alterations, then photograph each approved look front, back, and detail",
      "Label every piece with character, look, and scene numbers",
      "Buy or assemble duplicates for anything that gets damaged on camera",
    ]),
    phase("pack", "Night before", "Each shoot day's eve", [
      "Check the Shoot days tab — pack exactly the looks scheduled for tomorrow",
      "Steam or iron everything and hang it by character in scene order",
      "Pack the kit: steamer, lint roller, safety pins, topstick, sewing kit, stain wipes, scissors",
      "Pack spare socks, undershirts, and neutral base layers",
      "Confirm with actors what they are bringing themselves, and what to arrive wearing",
      "Bring garment bags, a rack or hooks, and bags for dirty laundry",
    ]),
    phase("set", "On set", "Every shoot day", [
      "Set up a changing area and hang looks before cast call",
      "Dress each actor and check against the approved fitting photo",
      "Photograph every actor in every look before the first take (front, back, details)",
      "Watch the monitor each setup for collars, cuffs, buttons, jewelry, and rolled sleeves",
      "Note how things were worn at the cut — tucked, zipped, sleeves up — in continuity notes",
      "Reset wardrobe between takes when a costume gets wet, stained, or disturbed",
      "Keep actors' own clothes and valuables bagged, labelled, and safe",
      "Mark each item Set-ready or Wrapped as the day moves",
    ]),
    phase("wrap", "Wrap", "End of each day and end of shoot", [
      "Collect every piece from every actor before they leave set",
      "Bag and label anything still needed for a later day — never let it go home",
      "Launder or dry-clean before returning anything",
      "Return rentals and borrowed pieces by their due date; mark them Wrapped",
      "Hand actors' own clothing back and get a quick confirmation",
      "Enter actual costs and pass receipts to the producer",
      "Store photos and continuity notes with the project for pickups or reshoots",
    ]),
  ],
  props: [
    phase("breakdown", "Script breakdown", "As soon as the script is locked", [
      "Read the whole script and list every object an actor touches, holds, or mentions using",
      "Separate hero props (seen close up) from background set dressing",
      "Flag anything eaten, drunk, broken, burned, or used up — count takes and multiply",
      "Flag anything that looks like a weapon, plus glass, fire, liquids, and vehicles",
      "Flag phones, screens, signs, labels, and paperwork that need custom graphics or clearance",
      "Go through the list with the director and agree what each key prop looks like",
      "Agree a budget with the producer and enter estimates on each item",
    ]),
    phase("prep", "Sourcing & build", "The weeks before the shoot", [
      "Check what cast and crew already own before spending anything",
      "Buy, rent, borrow, or build every remaining prop; keep every receipt",
      "Get a backup for every hero prop and enough multiples of every consumable",
      "Cover or replace brand logos and artwork you do not have permission to show",
      "Make any graphics: phone screens, letters, IDs, signs, labels",
      "Test everything that has to work — lighters, pens, phones, zips, latches, batteries",
      "Show hero props to the director for sign-off and photograph each one",
      "Tell the 1st AD and Safety Person about every weapon-like or hazardous prop",
      "Check food props against cast allergies and dietary needs",
    ]),
    phase("pack", "Night before", "Each shoot day's eve", [
      "Check the Shoot days tab — pack exactly the props scheduled for tomorrow",
      "Label each prop with scene numbers and the character who handles it",
      "Charge every battery; load the right screen graphics onto phones and laptops",
      "Pack the kit: gaffer tape, zip ties, scissors, glue, markers, wipes, batteries, tools",
      "Pack consumables with spares, plus a cooler if food has to stay fresh",
      "Bring a folding table and a cloth for the prop table",
    ]),
    phase("set", "On set", "Every shoot day", [
      "Set up the prop table off set, laid out in scene order — nobody takes without asking",
      "Hand each prop to the actor just before the take and collect it at cut",
      "Photograph where each prop sits and how it is held at the start of every setup",
      "Reset every prop to its start position between takes (drink levels, pages, clocks)",
      "Track continuity: which hand, how full, open or closed, lit or unlit",
      "Announce and personally supervise any weapon-like prop; lock it away between setups",
      "Replenish consumables before they run out mid-scene",
      "Mark each item Set-ready or Wrapped as the day moves",
    ]),
    phase("wrap", "Wrap", "End of each day and end of shoot", [
      "Count every prop back onto the table before anyone leaves set",
      "Box and label anything still needed for a later day",
      "Clean, repair, and return rentals and borrowed props by their due date",
      "Dispose of perishables and breakaways safely",
      "Mark returned items Wrapped; enter actual costs and pass receipts to the producer",
      "Store continuity photos and notes with the project for pickups or reshoots",
    ]),
  ],
};

/** The key under which a checklist tick is stored for a project. */
export function checklistKey(department: Department, taskKey: string): string {
  return `${department}:${taskKey}`;
}

export function isChecklistKey(key: string): boolean {
  const [dept, taskKey] = key.split(":");
  if (!isDepartment(dept)) return false;
  return CHECKLISTS[dept].some((p) => p.tasks.some((t) => t.key === taskKey));
}

// ---------------------------------------------------------------------------
// Script scanner
// ---------------------------------------------------------------------------

interface Term {
  /** Display name of the suggested item. */
  name: string;
  /** Regex source matched as whole words against action lines. */
  re: string;
  category: string;
}

// Deliberately a short, high-precision list of things that are almost always
// physical items when they appear in an action line. It is a head start for
// the department lead, not a replacement for reading the script.
const PROP_TERMS: Term[] = [
  { name: "Phone", re: "(?:cell ?|smart|mobile |i)?phones?", category: "Phone / screen" },
  { name: "Laptop", re: "laptops?|computers?", category: "Phone / screen" },
  { name: "Tablet", re: "tablets?|ipads?", category: "Phone / screen" },
  { name: "TV remote", re: "remotes?(?: control)?", category: "Hand prop" },
  { name: "Camera", re: "cameras?|camcorders?", category: "Hand prop" },
  { name: "Headphones", re: "headphones|earbuds|airpods", category: "Hand prop" },
  { name: "Microphone", re: "microphones?|mics?", category: "Hand prop" },
  { name: "Keys", re: "keys?|key ?rings?|key ?chains?", category: "Hand prop" },
  { name: "Wallet", re: "wallets?", category: "Hand prop" },
  { name: "Cash", re: "cash|dollar bills?|banknotes?|wad of (?:bills|money)", category: "Paper / graphic" },
  { name: "Credit card", re: "(?:credit|debit|business) cards?", category: "Paper / graphic" },
  { name: "ID / badge", re: "id cards?|driver'?s licen[sc]es?|passports?|badges?", category: "Paper / graphic" },
  { name: "Letter / envelope", re: "letters?|envelopes?|postcards?", category: "Paper / graphic" },
  { name: "Note", re: "(?:sticky |post-it )?notes?|post-its?", category: "Paper / graphic" },
  { name: "Document / file", re: "documents?|paperwork|folders?|files?|contracts?|clipboards?", category: "Paper / graphic" },
  { name: "Photograph", re: "photos?|photographs?|polaroids?|picture frames?", category: "Paper / graphic" },
  { name: "Newspaper / magazine", re: "newspapers?|magazines?", category: "Paper / graphic" },
  { name: "Book", re: "books?|notebooks?|diary|diaries|journals?", category: "Hand prop" },
  { name: "Map", re: "maps?", category: "Paper / graphic" },
  { name: "Pen / pencil", re: "pens?|pencils?|markers?", category: "Hand prop" },
  { name: "Bag", re: "bags?|backpacks?|briefcases?|suitcases?|duffels?|totes?|luggage", category: "Hand prop" },
  { name: "Box / package", re: "boxes|box|packages?|parcels?|crates?", category: "Hand prop" },
  { name: "Cup / mug", re: "cups?|mugs?|coffee|tea|lattes?", category: "Food / drink" },
  { name: "Glass / drink", re: "glass(?:es)? of \\w+|wine ?glass(?:es)?|cocktails?|drinks?|beers?|wine|whiske?y|champagne", category: "Food / drink" },
  { name: "Bottle", re: "bottles?|flasks?|cans?", category: "Food / drink" },
  { name: "Food", re: "food|meals?|plates?|sandwich(?:es)?|pizzas?|burgers?|cakes?|snacks?|cereal|fruit|apples?|donuts?|doughnuts?", category: "Food / drink" },
  { name: "Cutlery", re: "forks?|spoons?|chopsticks|cutlery|silverware", category: "Hand prop" },
  { name: "Cigarette / lighter", re: "cigarettes?|cigars?|lighters?|vapes?|joints?|ashtrays?|matches", category: "Weapon / safety" },
  { name: "Candle", re: "candles?", category: "Weapon / safety" },
  { name: "Gun", re: "guns?|pistols?|revolvers?|rifles?|shotguns?|firearms?", category: "Weapon / safety" },
  { name: "Knife", re: "kni(?:fe|ves)|blades?|daggers?|swords?|machetes?", category: "Weapon / safety" },
  { name: "Bat / club", re: "baseball bats?|crowbars?|clubs?|batons?", category: "Weapon / safety" },
  { name: "Fake blood", re: "blood|bloody|bleeding", category: "Breakaway / stunt" },
  { name: "Rope / tape", re: "ropes?|duct tape|handcuffs|zip ?ties?|chains?", category: "Hand prop" },
  { name: "Flashlight", re: "flashlights?|torch(?:es)?|lanterns?", category: "Hand prop" },
  { name: "Tools", re: "hammers?|screwdrivers?|wrench(?:es)?|shovels?|toolbox(?:es)?|drills?", category: "Hand prop" },
  { name: "Medication", re: "pills?|pill bottles?|medication|syringes?|bandages?|first[- ]aid kits?", category: "Hand prop" },
  { name: "Flowers", re: "flowers?|bouquets?|roses?", category: "Hand prop" },
  { name: "Gift", re: "gifts?|presents?|gift ?bags?", category: "Hand prop" },
  { name: "Ring", re: "(?:wedding |engagement )rings?|ring box(?:es)?", category: "Hero prop" },
  { name: "Umbrella", re: "umbrellas?", category: "Hand prop" },
  { name: "Guitar / instrument", re: "guitars?|violins?|keyboards?|drums?|ukuleles?", category: "Hand prop" },
  { name: "Ball / sports gear", re: "basketballs?|footballs?|soccer balls?|skateboards?|frisbees?", category: "Hand prop" },
  { name: "Toy", re: "toys?|dolls?|teddy bears?|stuffed animals?", category: "Hand prop" },
  { name: "Bicycle", re: "bikes?|bicycles?|scooters?", category: "Vehicle" },
  { name: "Car", re: "cars?|trucks?|vans?|suvs?|taxis?|cabs?", category: "Vehicle" },
  { name: "Motorcycle", re: "motorcycles?|motorbikes?", category: "Vehicle" },
  { name: "Trophy / award", re: "troph(?:y|ies)|medals?", category: "Hero prop" },
  { name: "Sign / poster", re: "signs?|posters?|banners?|placards?|flyers?", category: "Paper / graphic" },
  { name: "Clock / alarm", re: "alarm clocks?|clocks?|timers?|stopwatch(?:es)?", category: "Set dressing" },
  { name: "Blanket / pillow", re: "blankets?|pillows?|sleeping bags?", category: "Set dressing" },
  { name: "Mirror", re: "(?:hand )?mirrors?", category: "Set dressing" },
  { name: "Trash bag", re: "trash bags?|garbage bags?", category: "Hand prop" },
];

const WARDROBE_TERMS: Term[] = [
  { name: "Suit", re: "suits?|tuxedos?|tux|blazers?", category: "Full look" },
  { name: "Dress", re: "dress(?:es)?|gowns?|skirts?", category: "Dress / one-piece" },
  { name: "Uniform", re: "uniforms?|scrubs|lab coats?|aprons?|overalls|coveralls|jumpsuits?", category: "Uniform / specialty" },
  { name: "Costume", re: "costumes?|masks?|capes?|wigs?", category: "Uniform / specialty" },
  { name: "Jacket / coat", re: "jackets?|coats?|trench ?coats?|parkas?|raincoats?", category: "Outerwear" },
  { name: "Hoodie / sweater", re: "hoodies?|sweaters?|sweatshirts?|cardigans?|jumpers?", category: "Top" },
  { name: "Shirt", re: "t-?shirts?|shirts?|blouses?|tank tops?|jerseys?|polos?", category: "Top" },
  { name: "Pants / jeans", re: "pants|jeans|trousers|shorts|leggings|sweatpants", category: "Bottom" },
  { name: "Pajamas / robe", re: "pajamas|pyjamas|bathrobes?|robes?|nightgowns?", category: "Full look" },
  { name: "Swimwear / towel", re: "swimsuits?|bikinis?|swim trunks|towels?", category: "Base layer" },
  { name: "Shoes", re: "shoes?|boots?|sneakers?|heels|sandals?|slippers?|loafers?", category: "Footwear" },
  { name: "Hat", re: "hats?|caps?|beanies?|helmets?|hoods?", category: "Accessory" },
  { name: "Glasses", re: "sunglasses|eyeglasses|reading glasses|shades", category: "Accessory" },
  { name: "Scarf / gloves", re: "scar(?:f|ves)|gloves?|mittens?", category: "Accessory" },
  { name: "Tie", re: "neckties?|bow ?ties?|ties?", category: "Accessory" },
  { name: "Belt", re: "belts?|suspenders", category: "Accessory" },
  { name: "Watch", re: "wrist ?watch(?:es)?|watch(?:es)?(?= on| strap)", category: "Jewelry / watch" },
  { name: "Jewelry", re: "necklaces?|bracelets?|earrings?|pendants?|lockets?", category: "Jewelry / watch" },
  { name: "Veil / wedding dress", re: "wedding dress(?:es)?|veils?", category: "Dress / one-piece" },
];

// Words that match a term but are almost never the physical item in context.
const FALSE_FRIENDS: Record<string, RegExp> = {
  "Glass / drink": /\b(?:drinks? in|takes? in)\b/i,
  Tie: /\b(?:ties? (?:up|down|off|it|the|her|his|their|a))\b/i,
  Note: /\bnotes? (?:that|the|how|his|her)\b/i,
  "Document / file": /\b(?:files? (?:in|out|past|into))\b/i,
  Car: /\bcabs? (?:of|over)\b/i,
  Bottle: /\bcans? (?:not|be|see|hear|you|he|she|they|we|i)\b/i,
  Ring: /\brings? (?:out|up)\b/i,
  "Sign / poster": /\bsigns? (?:of|that|for|the|his|her|it)\b/i,
  "Clock / alarm": /\bclocks? (?:in|out|him|her|them)\b/i,
  Watch: /\bwatch(?:es)? (?:as|the|him|her|them|it|tv)\b/i,
  Hat: /\bcaps? (?:off|it)\b/i,
  Belt: /\bbelts? out\b/i,
  Map: /\bmaps? out\b/i,
  "Box / package": /\bbox(?:es)? (?:in|out|him|her)\b/i,
  Book: /\bbooks? (?:it|a|the|him|her)\b/i,
  "Pen / pencil": /\bpens? (?:a|the|in)\b/i,
  "Rope / tape": /\bchains? of\b/i,
  Tools: /\bdrills? (?:into|down|him|her)\b/i,
};

export interface ScanSuggestion {
  department: Department;
  name: string;
  category: string;
  /** Character who wears / handles it, when the line names exactly one. */
  character: string;
  /** Scene numbers (as parsed from the script) the item shows up in. */
  sceneNumbers: string[];
  /** One action line that triggered the match, so the lead can judge it. */
  evidence: string;
  /** How the script describes it ("wrinkled blue suit"); empty when it doesn't. */
  description: string;
  /** Every script sentence that mentions it, tagged with its scene number. */
  mentions: { sceneNumber: string; text: string }[];
}

// Words that end a descriptive phrase when walking backwards from the item:
// only a phrase introduced by one of these ("a chipped mug", "her red coat")
// is trusted, which keeps verbs out ("pours coffee" is not a description).
const DETERMINERS = new Set([
  "a", "an", "the", "his", "her", "their", "its", "my", "your", "our", "this", "that",
  "these", "those", "some", "another", "one", "two", "three", "four", "both", "each", "every",
]);
// Never part of a description — hitting one means there isn't a clean phrase.
const PHRASE_BREAKERS = new Set([
  "in", "on", "with", "of", "at", "by", "to", "from", "into", "onto", "for", "and", "or",
  "but", "as", "is", "are", "was", "has", "then", "while", "who", "which", "wearing",
]);
const MAX_DESCRIPTION_WORDS = 5;
const MAX_MENTIONS = 12;

/**
 * The noun phrase the script uses for an item, e.g. "wrinkled blue suit" from
 * "MAYA, in a wrinkled blue suit, pours coffee". Returns "" when the item is
 * mentioned bare ("her phone") — there is nothing descriptive to extract.
 */
export function describedAs(sentence: string, match: RegExpExecArray): string {
  const before = sentence.slice(0, match.index).split(/\s+/).filter(Boolean);
  const modifiers: string[] = [];
  let introduced = false;
  for (let i = before.length - 1; i >= 0; i--) {
    const word = before[i];
    const bare = word.toLowerCase().replace(/[^a-z0-9'’-]/g, "");
    if (/[.,;:!?)]$/.test(word)) break; // previous clause
    if (DETERMINERS.has(bare) || /['’]s$/.test(bare)) {
      introduced = true;
      break;
    }
    if (!bare || PHRASE_BREAKERS.has(bare)) break;
    if (modifiers.length >= MAX_DESCRIPTION_WORDS) break;
    modifiers.unshift(word.replace(/^[("“]+/, ""));
  }
  if (!introduced) return "";

  // "a glass of whiskey", "a bouquet of red roses" — keep a short "of …" tail.
  const after = sentence.slice(match.index + match[0].length);
  const tail = / of /i.test(match[0])
    ? null
    : after.match(/^ of (?:(?:the|a|an|his|her|their) )?([\w'’-]+(?: [\w'’-]+)?)/i);
  // A bare mention ("her phone") says nothing about what it looks like.
  if (modifiers.length === 0 && !tail && !/ of /i.test(match[0])) return "";
  return [...modifiers, match[0], ...(tail ? ["of", tail[1]] : [])].join(" ").toLowerCase();
}

/**
 * A term can match several words in one sentence ("pours coffee into a chipped
 * mug"): return the first match, and the first description any match yields.
 */
function findTerm(
  sentence: string,
  regex: RegExp
): { match: RegExpExecArray; description: string } | null {
  const all = new RegExp(regex.source, "gi");
  let first: RegExpExecArray | null = null;
  for (let m = all.exec(sentence); m; m = all.exec(sentence)) {
    first ??= m;
    const description = describedAs(sentence, m);
    if (description) return { match: first, description };
    if (m[0].length === 0) all.lastIndex++;
  }
  return first ? { match: first, description: "" } : null;
}

function splitSentences(line: string): string[] {
  return line.split(/(?<=[.!?])\s+(?=[A-Z("“])/).map((s) => s.trim()).filter(Boolean);
}

function titleCase(name: string): string {
  return name
    .toLowerCase()
    .replace(/(^|[\s\-'.])([a-z])/g, (_m, p: string, c: string) => p + c.toUpperCase());
}

/**
 * Read a parsed script and propose wardrobe and prop items.
 *
 *  - Props: every dictionary term found in an action line, merged across the
 *    scenes it appears in.
 *  - Wardrobe: one "base look" per character (covering each scene they are
 *    in), plus any specific garments the action lines call out.
 */
export function scanScriptForItems(
  scenes: ParsedScene[],
  characterNames: string[]
): ScanSuggestion[] {
  const byKey = new Map<string, ScanSuggestion>();
  const add = (s: ScanSuggestion) => {
    const key = `${s.department}|${s.name.toLowerCase()}|${s.character.toLowerCase()}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, { ...s, sceneNumbers: [...s.sceneNumbers], mentions: [...s.mentions] });
      return;
    }
    for (const n of s.sceneNumbers) {
      if (!existing.sceneNumbers.includes(n)) existing.sceneNumbers.push(n);
    }
    // Collect each distinct way the script describes it, and every mention.
    if (s.description) {
      const known = existing.description.split("; ").filter(Boolean);
      if (!known.includes(s.description)) {
        existing.description = [...known, s.description].join("; ");
      }
    }
    for (const m of s.mentions) {
      if (existing.mentions.length >= MAX_MENTIONS) break;
      if (!existing.mentions.some((x) => x.text === m.text)) existing.mentions.push(m);
    }
  };

  const compiled = (terms: Term[]) =>
    terms.map((t) => ({ ...t, regex: new RegExp(`\\b(?:${t.re})\\b`, "i") }));
  const propTerms = compiled(PROP_TERMS);
  const wardrobeTerms = compiled(WARDROBE_TERMS);

  // Which scenes each character appears in (speaks, or is named in action).
  const characterScenes = new Map<string, string[]>();

  for (const scene of scenes) {
    const present = new Set<string>();
    for (const beat of scene.dialogue) {
      if (beat.character) present.add(beat.character.toUpperCase());
    }
    for (const line of scene.action) {
      for (const n of namesInText(line, characterNames)) present.add(n.toUpperCase());
    }
    for (const name of present) {
      const list = characterScenes.get(name) ?? [];
      if (!list.includes(scene.sceneNumber)) list.push(scene.sceneNumber);
      characterScenes.set(name, list);
    }

    for (const line of scene.action) {
      // Work sentence by sentence so the description and the "who" come from
      // the words right around the item, not from elsewhere in the paragraph.
      for (const sentence of splitSentences(line)) {
        const named = namesInText(sentence, characterNames);
        const who = named.length === 1 ? titleCase(named[0]) : "";
        const evidence = sentence.length > 200 ? sentence.slice(0, 197) + "…" : sentence;
        const mentions = [{ sceneNumber: scene.sceneNumber, text: evidence }];

        for (const term of propTerms) {
          const found = findTerm(sentence, term.regex);
          if (!found) continue;
          if (FALSE_FRIENDS[term.name]?.test(sentence)) continue;
          // Props are shared objects: merge on name alone, keep the first handler.
          add({
            department: "props",
            name: term.name,
            category: term.category,
            character: "",
            sceneNumbers: [scene.sceneNumber],
            evidence,
            description: found.description,
            mentions,
          });
          const merged = byKey.get(`props|${term.name.toLowerCase()}|`);
          if (merged && !merged.character && who) merged.character = who;
        }

        for (const term of wardrobeTerms) {
          const found = findTerm(sentence, term.regex);
          if (!found) continue;
          if (FALSE_FRIENDS[term.name]?.test(sentence)) continue;
          add({
            department: "wardrobe",
            name: who ? `${who} — ${term.name.toLowerCase()}` : term.name,
            category: term.category,
            character: who,
            sceneNumbers: [scene.sceneNumber],
            evidence,
            description: found.description,
            mentions,
          });
        }
      }
    }
  }

  const baseLooks: ScanSuggestion[] = [...characterScenes.entries()].map(
    ([name, sceneNumbers]) => ({
      department: "wardrobe" as const,
      name: `${titleCase(name)} — base look`,
      category: "Full look",
      character: titleCase(name),
      sceneNumbers,
      evidence: `Appears in ${sceneNumbers.length} scene${sceneNumbers.length !== 1 ? "s" : ""}`,
      description: "",
      mentions: [],
    })
  );

  const found = [...byKey.values()];
  return [
    ...baseLooks,
    ...found.filter((s) => s.department === "wardrobe"),
    ...found.filter((s) => s.department === "props"),
  ];
}

// ---------------------------------------------------------------------------
// Money helpers
// ---------------------------------------------------------------------------

export function formatCents(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return "—";
  return (cents / 100).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  });
}

/** Parse a user-typed dollar amount ("$12.50", "12") into cents; null if blank/invalid. */
export function parseDollarsToCents(input: string): number | null {
  const cleaned = input.replace(/[$,\s]/g, "");
  if (!cleaned) return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}
