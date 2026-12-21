import type { PaperSize, ThemeId, ThemeOption } from '../types/print';

export type DayId = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
export type WeekStart = 'monday' | 'sunday';
export type MealSlotKey = 'breakfast' | 'lunch' | 'dinner' | 'snacks';
export type EditorTab = 'meals' | 'groceries' | 'notes';

export interface DayMeta {
  id: DayId;
  shortLabel: string;
  fullLabel: string;
}

export interface DayMeals {
  breakfast: string;
  lunch: string;
  dinner: string;
  snacks: string;
}

export type WeeklyMeals = Record<DayId, DayMeals>;

export interface MealPlanFormState extends Record<string, unknown> {
  title: string;
  subtitle: string;
  weekOf: string;
  weekStart: WeekStart;
  showSnacks: boolean;
  showWaterTracker: boolean;
  showGroceryList: boolean;
  showPrepNotes: boolean;
  meals: WeeklyMeals;
  groceryItemsText: string;
  prepNotes: string;
  paperSize: PaperSize;
  themeId: ThemeId;
}

export const TOOL_TITLE = 'One-Week Meal Plan Maker';
export const TOOL_SUBTITLE = 'Customize week start, meal slots, grocery list & print themes';
export const TOOL_SLUG = 'one-week-meal-plan-maker';

export const TITLE_MAX_LEN = 60;
export const SUBTITLE_MAX_LEN = 80;
export const WEEK_OF_MAX_LEN = 36;
export const MEAL_CELL_MAX_LEN = 68;
export const GROCERY_TEXT_MAX_LEN = 700;
export const MAX_GROCERY_ITEMS = 14;
export const PREP_NOTES_MAX_LEN = 320;

export const DAY_META_BY_ID: Record<DayId, DayMeta> = {
  mon: { id: 'mon', shortLabel: 'Mon', fullLabel: 'Monday' },
  tue: { id: 'tue', shortLabel: 'Tue', fullLabel: 'Tuesday' },
  wed: { id: 'wed', shortLabel: 'Wed', fullLabel: 'Wednesday' },
  thu: { id: 'thu', shortLabel: 'Thu', fullLabel: 'Thursday' },
  fri: { id: 'fri', shortLabel: 'Fri', fullLabel: 'Friday' },
  sat: { id: 'sat', shortLabel: 'Sat', fullLabel: 'Saturday' },
  sun: { id: 'sun', shortLabel: 'Sun', fullLabel: 'Sunday' },
};

export const MONDAY_FIRST_DAYS: DayId[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
export const SUNDAY_FIRST_DAYS: DayId[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export function getOrderedDays(weekStart: WeekStart): DayMeta[] {
  const order = weekStart === 'sunday' ? SUNDAY_FIRST_DAYS : MONDAY_FIRST_DAYS;
  return order.map((id) => DAY_META_BY_ID[id]);
}

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'ink-saver',
    name: 'Ink Saver',
    description: 'Crisp black & white Swiss grid for ultra-low ink usage',
    isPro: false,
    swatchClasses: ['bg-[#FFFFFF]', 'bg-[#111111]', 'bg-[#A1A1AA]'],
  },
  {
    id: 'sage-kitchen',
    name: 'Sage Kitchen',
    description: 'Soft linen paper with botanical sage accents & pine ink',
    isPro: true,
    swatchClasses: ['bg-[#FBFBF8]', 'bg-[#4A6B5D]', 'bg-[#1F3029]'],
  },
  {
    id: 'warm-bistro',
    name: 'Warm Bistro',
    description: 'Warm parchment sheet with terracotta & espresso cafe rules',
    isPro: true,
    swatchClasses: ['bg-[#FAF6F0]', 'bg-[#B85D3B]', 'bg-[#3B2820]'],
  },
  {
    id: 'classic-serif',
    name: 'Classic Serif',
    description: 'Deep navy double-rule header with antique gold & serif type',
    isPro: true,
    swatchClasses: ['bg-[#FFFFFF]', 'bg-[#1B365D]', 'bg-[#A6864B]'],
  },
];

const VALID_THEME_IDS = new Set<ThemeId>(THEME_OPTIONS.map((option) => option.id));

export function createEmptyWeeklyMeals(): WeeklyMeals {
  return {
    mon: { breakfast: '', lunch: '', dinner: '', snacks: '' },
    tue: { breakfast: '', lunch: '', dinner: '', snacks: '' },
    wed: { breakfast: '', lunch: '', dinner: '', snacks: '' },
    thu: { breakfast: '', lunch: '', dinner: '', snacks: '' },
    fri: { breakfast: '', lunch: '', dinner: '', snacks: '' },
    sat: { breakfast: '', lunch: '', dinner: '', snacks: '' },
    sun: { breakfast: '', lunch: '', dinner: '', snacks: '' },
  };
}

export function createSampleWeeklyMeals(): WeeklyMeals {
  return {
    mon: {
      breakfast: 'Greek yogurt, berries & granola',
      lunch: 'Turkey avocado wrap & apple',
      dinner: 'Lemon herb roast chicken & greens',
      snacks: 'Almonds & pear',
    },
    tue: {
      breakfast: 'Oatmeal with banana & walnuts',
      lunch: 'Chicken quinoa salad bowl',
      dinner: 'Sheet-pan salmon & roasted broccoli',
      snacks: 'Hummus & carrots',
    },
    wed: {
      breakfast: 'Spinach & cheddar omelet',
      lunch: 'Tomato basil soup & sourdough',
      dinner: 'Beef & snap pea stir-fry over rice',
      snacks: 'Apple & peanut butter',
    },
    thu: {
      breakfast: 'Whole-grain toast & poached eggs',
      lunch: 'Leftover stir-fry rice bowl',
      dinner: 'Baked pesto pasta & side salad',
      snacks: 'Cottage cheese & berries',
    },
    fri: {
      breakfast: 'Berry spinach protein smoothie',
      lunch: 'Mediterranean chickpea pita',
      dinner: 'Homemade margherita flatbread',
      snacks: 'Mixed nuts & figs',
    },
    sat: {
      breakfast: 'Blueberry pancakes & maple syrup',
      lunch: 'Grilled cheese & mixed greens',
      dinner: 'Slow-simmered chili & cornbread',
      snacks: 'Orange slices',
    },
    sun: {
      breakfast: 'Avocado toast & soft-boiled eggs',
      lunch: 'Leftover chili bowl',
      dinner: 'Garlic butter shrimp & asparagus',
      snacks: 'Dark chocolate & almonds',
    },
  };
}

export const SAMPLE_GROCERY_ITEMS_TEXT = [
  'Chicken breasts (1.5 lb) & salmon fillets',
  'Shrimp (1 lb) & lean ground beef',
  'Eggs (1 dozen) & Greek yogurt',
  'Fresh spinach, broccoli & asparagus',
  'Avocados, tomatoes, carrots & snap peas',
  'Berries, apples, bananas & lemons',
  'Sourdough loaf, wraps & pita bread',
  'Rolled oats, jasmine rice & quinoa',
  'Pasta, basil pesto & marinara',
  'Canned chickpeas & black beans',
  'Cheddar, mozzarella & hummus',
  'Almonds, walnuts & olive oil',
].join('\n');

export const SAMPLE_PREP_NOTES =
  'Sunday prep: wash and chop veggies, cook a batch of quinoa and jasmine rice, marinate chicken in lemon-garlic olive oil, and portion weekday snacks.';

export const DEFAULT_FORM_STATE: MealPlanFormState = {
  title: 'One-Week Meal Plan',
  subtitle: 'Balanced home-cooked meals, grocery list & kitchen prep',
  weekOf: '',
  weekStart: 'monday',
  showSnacks: true,
  showWaterTracker: true,
  showGroceryList: true,
  showPrepNotes: true,
  meals: createSampleWeeklyMeals(),
  groceryItemsText: SAMPLE_GROCERY_ITEMS_TEXT,
  prepNotes: SAMPLE_PREP_NOTES,
  paperSize: 'letter',
  themeId: 'ink-saver',
};

export function parseGroceryItems(rawText: string): string[] {
  return rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .slice(0, MAX_GROCERY_ITEMS);
}

export function dayHasEntries(day: DayMeals, includeSnacks: boolean): boolean {
  if (day.breakfast.trim() || day.lunch.trim() || day.dinner.trim()) {
    return true;
  }
  return includeSnacks && Boolean(day.snacks.trim());
}

export function countFilledMealSlots(meals: WeeklyMeals, includeSnacks: boolean): number {
  let count = 0;
  for (const dayId of MONDAY_FIRST_DAYS) {
    const entry = meals[dayId];
    if (entry.breakfast.trim()) count += 1;
    if (entry.lunch.trim()) count += 1;
    if (entry.dinner.trim()) count += 1;
    if (includeSnacks && entry.snacks.trim()) count += 1;
  }
  return count;
}

function sanitizeDayMeals(rawDay: unknown, fallback: DayMeals): DayMeals {
  if (!rawDay || typeof rawDay !== 'object' || Array.isArray(rawDay)) {
    return { ...fallback };
  }
  const record = rawDay as Record<string, unknown>;
  return {
    breakfast:
      typeof record.breakfast === 'string'
        ? record.breakfast.slice(0, MEAL_CELL_MAX_LEN)
        : fallback.breakfast,
    lunch:
      typeof record.lunch === 'string'
        ? record.lunch.slice(0, MEAL_CELL_MAX_LEN)
        : fallback.lunch,
    dinner:
      typeof record.dinner === 'string'
        ? record.dinner.slice(0, MEAL_CELL_MAX_LEN)
        : fallback.dinner,
    snacks:
      typeof record.snacks === 'string'
        ? record.snacks.slice(0, MEAL_CELL_MAX_LEN)
        : fallback.snacks,
  };
}

export function sanitizeMealPlanFormState(
  raw: Record<string, unknown>,
  defaults: MealPlanFormState
): MealPlanFormState {
  const title =
    typeof raw.title === 'string' ? raw.title.slice(0, TITLE_MAX_LEN) : defaults.title;
  const subtitle =
    typeof raw.subtitle === 'string'
      ? raw.subtitle.slice(0, SUBTITLE_MAX_LEN)
      : defaults.subtitle;
  const weekOf =
    typeof raw.weekOf === 'string' ? raw.weekOf.slice(0, WEEK_OF_MAX_LEN) : defaults.weekOf;
  const weekStart: WeekStart =
    raw.weekStart === 'monday' || raw.weekStart === 'sunday'
      ? raw.weekStart
      : defaults.weekStart;
  const showSnacks =
    typeof raw.showSnacks === 'boolean' ? raw.showSnacks : defaults.showSnacks;
  const showWaterTracker =
    typeof raw.showWaterTracker === 'boolean'
      ? raw.showWaterTracker
      : defaults.showWaterTracker;
  const showGroceryList =
    typeof raw.showGroceryList === 'boolean'
      ? raw.showGroceryList
      : defaults.showGroceryList;
  const showPrepNotes =
    typeof raw.showPrepNotes === 'boolean' ? raw.showPrepNotes : defaults.showPrepNotes;

  const rawMeals =
    raw.meals && typeof raw.meals === 'object' && !Array.isArray(raw.meals)
      ? (raw.meals as Record<string, unknown>)
      : null;

  const meals: WeeklyMeals = {
    mon: sanitizeDayMeals(rawMeals?.mon, defaults.meals.mon),
    tue: sanitizeDayMeals(rawMeals?.tue, defaults.meals.tue),
    wed: sanitizeDayMeals(rawMeals?.wed, defaults.meals.wed),
    thu: sanitizeDayMeals(rawMeals?.thu, defaults.meals.thu),
    fri: sanitizeDayMeals(rawMeals?.fri, defaults.meals.fri),
    sat: sanitizeDayMeals(rawMeals?.sat, defaults.meals.sat),
    sun: sanitizeDayMeals(rawMeals?.sun, defaults.meals.sun),
  };

  const groceryItemsText =
    typeof raw.groceryItemsText === 'string'
      ? raw.groceryItemsText.slice(0, GROCERY_TEXT_MAX_LEN)
      : defaults.groceryItemsText;
  const prepNotes =
    typeof raw.prepNotes === 'string'
      ? raw.prepNotes.slice(0, PREP_NOTES_MAX_LEN)
      : defaults.prepNotes;

  const paperSize: PaperSize =
    raw.paperSize === 'letter' || raw.paperSize === 'a4'
      ? raw.paperSize
      : defaults.paperSize;
  const themeId: ThemeId =
    typeof raw.themeId === 'string' && VALID_THEME_IDS.has(raw.themeId as ThemeId)
      ? (raw.themeId as ThemeId)
      : defaults.themeId;

  return {
    title,
    subtitle,
    weekOf,
    weekStart,
    showSnacks,
    showWaterTracker,
    showGroceryList,
    showPrepNotes,
    meals,
    groceryItemsText,
    prepNotes,
    paperSize,
    themeId,
  };
}

/**
 * Estimate character advance width in points for PDF-safe Helvetica or Times fonts.
 * Slightly conservative so wrapped lines never clip inside cell borders in svg2pdf.js.
 */
function estimateCharWidthPt(char: string, fontSizePt: number, isSerif: boolean): number {
  const scale = isSerif ? 0.94 : 1.0;
  if (char === ' ') return fontSizePt * 0.28 * scale;
  if ('ilIjtf1.,:;\'|!'.includes(char)) return fontSizePt * 0.31 * scale;
  if ('r()-/'.includes(char)) return fontSizePt * 0.38 * scale;
  if ('mwMW@%&'.includes(char)) return fontSizePt * 0.82 * scale;
  if (char >= 'A' && char <= 'Z') return fontSizePt * 0.68 * scale;
  return fontSizePt * 0.55 * scale;
}

export function estimateTextWidthPt(
  text: string,
  fontSizePt: number,
  isSerif = false
): number {
  let width = 0;
  for (let i = 0; i < text.length; i += 1) {
    width += estimateCharWidthPt(text[i], fontSizePt, isSerif);
  }
  return width;
}

export function truncateToWidthPt(
  text: string,
  maxWidthPt: number,
  fontSizePt: number,
  isSerif = false
): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  if (estimateTextWidthPt(trimmed, fontSizePt, isSerif) <= maxWidthPt) {
    return trimmed;
  }
  const ellipsis = '…';
  const ellipsisW = estimateTextWidthPt(ellipsis, fontSizePt, isSerif);
  let out = '';
  let width = 0;
  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    const cw = estimateCharWidthPt(ch, fontSizePt, isSerif);
    if (width + cw + ellipsisW > maxWidthPt) {
      break;
    }
    out += ch;
    width += cw;
  }
  return `${out.trimEnd()}${ellipsis}`;
}

/**
 * Deterministic multi-line SVG word wrapper for PDF-safe fonts.
 * Supports explicit newlines and cleanly truncates the last line with an ellipsis if needed.
 */
export function wrapSvgText(
  rawText: string,
  maxWidthPt: number,
  fontSizePt: number,
  maxLines: number,
  isSerif = false
): string[] {
  const normalized = rawText.replace(/\r/g, '').trim();
  if (!normalized || maxLines <= 0) {
    return [];
  }

  const paragraphs = normalized.split('\n');
  const lines: string[] = [];

  for (let pIdx = 0; pIdx < paragraphs.length; pIdx += 1) {
    const paragraph = paragraphs[pIdx].trim();
    if (!paragraph) {
      continue;
    }
    const words = paragraph.split(/\s+/);
    let currentLine = '';

    for (let wIdx = 0; wIdx < words.length; wIdx += 1) {
      const word = words[wIdx];
      const candidate = currentLine ? `${currentLine} ${word}` : word;

      if (estimateTextWidthPt(candidate, fontSizePt, isSerif) <= maxWidthPt) {
        currentLine = candidate;
      } else {
        if (currentLine) {
          lines.push(currentLine);
          if (lines.length === maxLines) {
            const remainder = words.slice(wIdx).join(' ');
            const combinedLast = `${lines[maxLines - 1]} ${remainder}`;
            lines[maxLines - 1] = truncateToWidthPt(
              combinedLast,
              maxWidthPt,
              fontSizePt,
              isSerif
            );
            return lines;
          }
          currentLine = word;
        } else {
          // Single very long word exceeds line width
          if (lines.length === maxLines - 1) {
            const remainder = words.slice(wIdx).join(' ');
            lines.push(truncateToWidthPt(remainder, maxWidthPt, fontSizePt, isSerif));
            return lines;
          }
          lines.push(truncateToWidthPt(word, maxWidthPt, fontSizePt, isSerif));
          currentLine = '';
        }
      }
    }

    if (currentLine) {
      if (lines.length === maxLines - 1 && pIdx < paragraphs.length - 1) {
        lines.push(truncateToWidthPt(`${currentLine} …`, maxWidthPt, fontSizePt, isSerif));
        return lines;
      }
      lines.push(truncateToWidthPt(currentLine, maxWidthPt, fontSizePt, isSerif));
      if (lines.length === maxLines) {
        return lines;
      }
    }
  }

  return lines;
}
