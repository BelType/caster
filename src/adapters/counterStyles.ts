/**
 * `adapters/counterStyles.js` — a counter's value in the numerals its style names (CSS Counter Styles 3, sections 6 and 7).
 *
 * @remarks
 * No page can ask the browser what a counter paints, so the printer spells it itself. The table holds every predefined style of Chromium that is a plain list of symbols, as its own sheet defines them; `test/generatedText.test.ts` holds each against what Chromium paints. A style that needs an algorithm of its own, or one the document declares, is not spelled.
 *
 * @packageDocumentation
 */

type CounterStyle = { system: string, symbols?: string, weights?: [number, string][], range?: [number, number], negative?: string, fallback?: string };

const STYLES: Record<string, CounterStyle> = {
  'decimal': { system: 'numeric', symbols: '0123456789' },
  'arabic-indic': { system: 'numeric', symbols: '٠١٢٣٤٥٦٧٨٩' },
  'bengali': { system: 'numeric', symbols: '০১২৩৪৫৬৭৮৯' },
  'cambodian': { system: 'numeric', symbols: '០១២៣៤៥៦៧៨៩' },
  'cjk-decimal': { system: 'numeric', symbols: '〇一二三四五六七八九', range: [0, Infinity] },
  'devanagari': { system: 'numeric', symbols: '०१२३४५६७८९' },
  'georgian': { system: 'additive', weights: [[10000, 'ჵ'], [9000, 'ჰ'], [8000, 'ჯ'], [7000, 'ჴ'], [6000, 'ხ'], [5000, 'ჭ'], [4000, 'წ'], [3000, 'ძ'], [2000, 'ც'], [1000, 'ჩ'], [900, 'შ'], [800, 'ყ'], [700, 'ღ'], [600, 'ქ'], [500, 'ფ'], [400, 'ჳ'], [300, 'ტ'], [200, 'ს'], [100, 'რ'], [90, 'ჟ'], [80, 'პ'], [70, 'ო'], [60, 'ჲ'], [50, 'ნ'], [40, 'მ'], [30, 'ლ'], [20, 'კ'], [10, 'ი'], [9, 'თ'], [8, 'ჱ'], [7, 'ზ'], [6, 'ვ'], [5, 'ე'], [4, 'დ'], [3, 'გ'], [2, 'ბ'], [1, 'ა']], range: [1, 19999] },
  'gujarati': { system: 'numeric', symbols: '૦૧૨૩૪૫૬૭૮૯' },
  'gurmukhi': { system: 'numeric', symbols: '੦੧੨੩੪੫੬੭੮੯' },
  'kannada': { system: 'numeric', symbols: '೦೧೨೩೪೫೬೭೮೯' },
  'lao': { system: 'numeric', symbols: '໐໑໒໓໔໕໖໗໘໙' },
  'malayalam': { system: 'numeric', symbols: '൦൧൨൩൪൫൬൭൮൯' },
  'mongolian': { system: 'numeric', symbols: '᠐᠑᠒᠓᠔᠕᠖᠗᠘᠙' },
  'myanmar': { system: 'numeric', symbols: '၀၁၂၃၄၅၆၇၈၉' },
  'oriya': { system: 'numeric', symbols: '୦୧୨୩୪୫୬୭୮୯' },
  'persian': { system: 'numeric', symbols: '۰۱۲۳۴۵۶۷۸۹' },
  'lower-roman': { system: 'additive', weights: [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']], range: [1, 3999] },
  'upper-roman': { system: 'additive', weights: [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']], range: [1, 3999] },
  'tamil': { system: 'numeric', symbols: '௦௧௨௩௪௫௬௭௮௯' },
  'telugu': { system: 'numeric', symbols: '౦౧౨౩౪౫౬౭౮౯' },
  'thai': { system: 'numeric', symbols: '๐๑๒๓๔๕๖๗๘๙' },
  'tibetan': { system: 'numeric', symbols: '༠༡༢༣༤༥༦༧༨༩' },
  'lower-alpha': { system: 'alphabetic', symbols: 'abcdefghijklmnopqrstuvwxyz' },
  'upper-alpha': { system: 'alphabetic', symbols: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' },
  'lower-greek': { system: 'alphabetic', symbols: 'αβγδεζηθικλμνξοπρστυφχψω' },
  'hiragana': { system: 'alphabetic', symbols: 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわゐゑをん' },
  'hiragana-iroha': { system: 'alphabetic', symbols: 'いろはにほへとちりぬるをわかよたれそつねならむうゐのおくやまけふこえてあさきゆめみしゑひもせす' },
  'katakana': { system: 'alphabetic', symbols: 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヰヱヲン' },
  'katakana-iroha': { system: 'alphabetic', symbols: 'イロハニホヘトチリヌルヲワカヨタレソツネナラムウヰノオクヤマケフコエテアサキユメミシヱヒモセス' },
  'disc': { system: 'cyclic', symbols: '•' },
  'circle': { system: 'cyclic', symbols: '◦' },
  'square': { system: 'cyclic', symbols: '■' },
  'disclosure-open': { system: 'cyclic', symbols: '▾' },
  'disclosure-closed': { system: 'cyclic', symbols: '▸' },
  'cjk-earthly-branch': { system: 'fixed', symbols: '子丑寅卯辰巳午未申酉戌亥', fallback: 'cjk-decimal' },
  'cjk-heavenly-stem': { system: 'fixed', symbols: '甲乙丙丁戊己庚辛壬癸', fallback: 'cjk-decimal' },
  'japanese-informal': { system: 'additive', weights: [[9000, '九千'], [8000, '八千'], [7000, '七千'], [6000, '六千'], [5000, '五千'], [4000, '四千'], [3000, '三千'], [2000, '二千'], [1000, '千'], [900, '九百'], [800, '八百'], [700, '七百'], [600, '六百'], [500, '五百'], [400, '四百'], [300, '三百'], [200, '二百'], [100, '百'], [90, '九十'], [80, '八十'], [70, '七十'], [60, '六十'], [50, '五十'], [40, '四十'], [30, '三十'], [20, '二十'], [10, '十'], [9, '九'], [8, '八'], [7, '七'], [6, '六'], [5, '五'], [4, '四'], [3, '三'], [2, '二'], [1, '一'], [0, '〇']], range: [-9999, 9999], negative: 'マイナス', fallback: 'cjk-decimal' },
  'japanese-formal': { system: 'additive', weights: [[9000, '九阡'], [8000, '八阡'], [7000, '七阡'], [6000, '六阡'], [5000, '伍阡'], [4000, '四阡'], [3000, '参阡'], [2000, '弐阡'], [1000, '壱阡'], [900, '九百'], [800, '八百'], [700, '七百'], [600, '六百'], [500, '伍百'], [400, '四百'], [300, '参百'], [200, '弐百'], [100, '壱百'], [90, '九拾'], [80, '八拾'], [70, '七拾'], [60, '六拾'], [50, '伍拾'], [40, '四拾'], [30, '参拾'], [20, '弐拾'], [10, '壱拾'], [9, '九'], [8, '八'], [7, '七'], [6, '六'], [5, '伍'], [4, '四'], [3, '参'], [2, '弐'], [1, '壱'], [0, '零']], range: [-9999, 9999], negative: 'マイナス', fallback: 'cjk-decimal' },
  'ethiopic-halehame': { system: 'alphabetic', symbols: 'ሀለሐመሠረሰቀበተኀነአከወዐዘየደገጠጰጸፀፈፐ' },
  'ethiopic-halehame-am': { system: 'alphabetic', symbols: 'ሀለሐመሠረሰሸቀበተቸኀነኘአከኸወዐዘዠየደጀገጠጨጰጸፀፈፐ' },
  'ethiopic-halehame-ti-er': { system: 'alphabetic', symbols: 'ሀለሐመረሰሸቀቐበተቸነኘአከኸወዐዘዠየደጀገጠጨጰጸፈፐ' },
  'ethiopic-halehame-ti-et': { system: 'alphabetic', symbols: 'ሀለሐመሠረሰሸቀቐበተቸኀነኘአከኸወዐዘዠየደጀገጠጨጰጸፀፈፐ' },
  'hangul': { system: 'alphabetic', symbols: '가나다라마바사아자차카타파하' },
  'hangul-consonant': { system: 'alphabetic', symbols: 'ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎ' },
};

const ALIASES: Record<string, string> = { 'khmer': 'cambodian', 'lower-latin': 'lower-alpha', 'upper-latin': 'upper-alpha', 'urdu': 'persian' };

/** The predefined styles that need an algorithm of their own. */
export const ALGORITHMIC: ReadonlySet<string> = new Set(['hebrew', 'armenian', 'upper-armenian', 'lower-armenian', 'ethiopic-numeric', 'simp-chinese-informal', 'simp-chinese-formal', 'trad-chinese-informal', 'trad-chinese-formal', 'cjk-ideographic', 'korean-hangul-formal', 'korean-hanja-informal', 'korean-hanja-formal']);

/** The names of the styles this module spells, aliases included. */
export const SPELLED: readonly string[] = [...Object.keys(STYLES), ...Object.keys(ALIASES), 'decimal-leading-zero'];

/**
 * A counter's value as `counter()` paints it, without prefix or suffix, or null for a style that is not in the table.
 *
 * @remarks
 * A value outside the style's range, or one its system cannot write, takes the style's fallback.
 */
export function spellCounter(value: number, style: string): string|null {
  if (style === 'decimal-leading-zero') return value >= 0 && value < 10 ? `0${value}` : String(value);
  const name = Object.hasOwn(ALIASES, style) ? ALIASES[style]! : style;
  if (!Object.hasOwn(STYLES, name)) return null;
  const { system, symbols = '', weights = [], range, negative = '-', fallback = 'decimal' } = STYLES[name]!;
  const [low, high] = range ?? [system === 'alphabetic' ? 1 : system === 'additive' ? 0 : -Infinity, Infinity];
  const list = [...symbols];
  const signed = system === 'numeric' || system === 'alphabetic' || system === 'additive';
  let n = signed ? Math.abs(value) : value;
  let out: string|undefined;
  if (value >= low && value <= high) {
    switch (system) {
      case 'numeric': out = [...n.toString(list.length)].map((digit) => list[parseInt(digit, list.length)]).join(''); break;
      case 'alphabetic': for (out = ''; n > 0; n = Math.floor((n - 1) / list.length)) out = list[(n - 1) % list.length] + out; break;
      case 'cyclic': out = list[(((value - 1) % list.length) + list.length) % list.length]; break;
      case 'fixed': out = list[value - 1]; break;
      case 'additive': {
        if (n === 0) { out = weights.find(([weight]) => weight === 0)?.[1]; break; }
        let text = '';
        for (const [weight, symbol] of weights) while (weight && n >= weight) { text += symbol; n -= weight; }
        if (n === 0) out = text;
      }
    }
  }
  if (out === undefined) return spellCounter(value, fallback);
  return signed && value < 0 ? negative + out : out;
}

/** The names the document's `@counter-style` rules declare, and whether a sheet could not be read, so there may be more. */
export type DeclaredStyles = () => { names: ReadonlySet<string>, unreadable: boolean };

/** What the document declares, read once, when it is first asked. */
export function declaredStyles(doc: Document): DeclaredStyles {
  let found: ReturnType<DeclaredStyles>|undefined;
  return () => found ??= readDeclared(doc);
}

function readDeclared(doc: Document): ReturnType<DeclaredStyles> {
  const names = new Set<string>();
  let unreadable = false;
  const read = (sheet: CSSStyleSheet) => {
    try { walk(sheet.cssRules); } catch { unreadable = true; }
  };
  const walk = (rules: CSSRuleList) => {
    for (const rule of rules) {
      const { name, cssRules, styleSheet } = rule as CSSRule & { name?: string, cssRules?: CSSRuleList, styleSheet?: CSSStyleSheet|null };
      if (rule.constructor.name === 'CSSCounterStyleRule') names.add(name!);
      else if (styleSheet) read(styleSheet);
      else if (cssRules) walk(cssRules);
    }
  };
  for (const sheet of [...doc.styleSheets, ...doc.adoptedStyleSheets]) read(sheet);
  return { names, unreadable };
}
