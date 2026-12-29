/**
 * `text-overflow: ellipsis` (CSS Overflow 4 §5.1): which letters of a line that overflows its box the browser hides, and where it draws the ellipsis.
 *
 * @remarks
 * Blink draws the ellipsis in no node and says nothing of the letters it hides: a `Range` over one answers the place it would have had. So the cut is worked out from those places by Blink's own rule, measured in Chromium against `test/ellipsis.test.ts`: on a line that passes the content box's end, the letters stay that leave room for the ellipsis, the first one always, and the ellipsis stands after the last.
 *
 * @packageDocumentation
 */

import type { RawSegment } from './textMeasure.ts';

/** One line's ellipsis: the box it belongs to, what is drawn and where, and the letters of each text node it hides. */
export type Ellipsis = { box: Element; text: string; rect: DOMRect; spaceBefore: boolean; hidden: Map<Text, [from: number, to: number]> };
type Letter = { node: Text; start: number; end: number; rect: DOMRect };

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/** The block container whose lines hold an element's text: the first box up that is not inline. */
function lineBoxOf(element: Element): Element {
    let box = element;
    while (box.parentElement && /^(inline|contents|ruby.*)$/.test(getComputedStyle(box).display)) box = box.parentElement;
    return box;
}

function letterRect(range: Range, node: Text, start: number, end: number): DOMRect | undefined {
    range.setStart(node, start);
    range.setEnd(node, end);
    return [...range.getClientRects()].find((r) => r.width > 0 && r.height > 0);
}

/** The lines of a box, each its letters in order. */
function linesOf(box: Element): Letter[][] {
    const lines: Letter[][] = [];
    const range = document.createRange();
    const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    let last: Letter | undefined;
    for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
        if (lineBoxOf(node.parentElement as Element) !== box) continue;
        for (const { segment, index } of graphemes.segment(node.data)) {
            const rect = letterRect(range, node, index, index + segment.length);
            if (!rect) continue; // a collapsed space
            if (!last || rect.left < last.rect.left - 0.5 || rect.top >= last.rect.bottom) lines.push([]);
            last = { node, start: index, end: index + segment.length, rect };
            lines[lines.length - 1]!.push(last);
        }
    }
    return lines;
}

/** Whether an element is one piece of a line: a picture, a control or an `inline-block`. */
function isAtom(element: Element): boolean {
    const { display, float, position } = getComputedStyle(element);
    if (float !== 'none' || position === 'absolute' || position === 'fixed') return false;
    return display.startsWith('inline-') || (display === 'inline' && /^(img|svg|canvas|video|object|iframe|input|select|textarea|button)$/i.test(element.localName));
}

/**
 * The reader of one measurement: it takes the hidden letters out of a block's words and puts the ellipsis in.
 *
 * @param drawn - What the ellipsis of a box is written with, its width in CSS px and its font's ascent, by the caller's shaper.
 * @param ascentOf - The ascent of an element's font, in CSS px.
 * @param note - Told of an ellipsis the browser draws and this printer does not.
 */
export function ellipses(drawn: (box: Element) => { text: string; widthPx: number }, ascentOf: (element: Element) => number, note: (element: Element, feature: string, paintedAs: string) => void): (items: RawSegment[]) => RawSegment[] {
    const known = new Map<Element, Ellipsis[]>();
    const clamps = new Map<Element, boolean>();
    const boxes = new Map<Element, Element>();

    const readBox = (box: Element): Ellipsis[] => {
        const style = getComputedStyle(box);
        if (style.textOverflow !== 'ellipsis' || style.overflowX === 'visible') return [];
        const outer = box.getBoundingClientRect();
        const scale = outer.width / ((box as HTMLElement).offsetWidth || outer.width);
        const start = outer.left + (parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft)) * scale;
        const end = outer.right - (parseFloat(style.borderRightWidth) + parseFloat(style.paddingRight)) * scale;
        const contents = document.createRange();
        contents.selectNodeContents(box);
        if (![...contents.getClientRects()].some((r) => r.width > 0 && (r.right > end + 0.02 || r.left < start - 0.02))) return [];
        const feature = 'text-overflow: ellipsis';
        const refuse = (why: string) => { note(box, feature, `the line cut at the edge of its box, with no ellipsis: ${why}`); return []; };
        if (style.direction === 'rtl' || style.writingMode !== 'horizontal-tb') return refuse('it runs from right to left or down the page');
        const { text, widthPx } = drawn(box);
        const width = widthPx * scale;
        const atoms = [...box.querySelectorAll('*')].filter((e) => isAtom(e) && lineBoxOf(e.parentElement as Element) === box).map((e) => e.getBoundingClientRect());
        const out: Ellipsis[] = [];
        for (const line of linesOf(box)) {
            const top = Math.min(...line.map(({ rect }) => rect.top));
            const bottom = Math.max(...line.map(({ rect }) => rect.bottom));
            const beside = atoms.filter((r) => r.top < bottom && r.bottom > top);
            if (![...beside, ...line.map(({ rect }) => rect)].some((r) => r.right > end + 0.02)) continue;
            if (beside.some((r) => r.right > end - width + 0.02)) { refuse('a picture or an inline-block stands where it would be'); continue; }
            const cut = line.findIndex(({ rect }, i) => (i > 0 || beside.some((r) => r.left < rect.left)) && rect.right > end - width + 0.02);
            if (cut < 0) continue; // one letter alone is clipped and has no ellipsis
            const kept = line[cut - 1] ?? line[cut]!;
            const x = Math.max(cut > 0 ? kept.rect.right : start, ...beside.filter((r) => r.left < line[cut]!.rect.left).map((r) => r.right));
            const hidden = new Map<Text, [number, number]>();
            for (const letter of line.slice(cut)) hidden.set(letter.node, [hidden.get(letter.node)?.[0] ?? letter.start, letter.end]);
            // The ellipsis stands on the line's baseline, which the box's own letters show; a line of inline elements alone is asked through its last one.
            const own = line.find(({ node }) => node.parentElement === box);
            const y = own ? own.rect.top : kept.rect.top + (ascentOf(kept.node.parentElement as Element) - ascentOf(box)) * scale;
            out.push({ box, text, rect: new DOMRect(x, y, width, (own ?? kept).rect.height), spaceBefore: cut > 0 && x === kept.rect.right && /\s/.test(kept.node.data.slice(kept.start, kept.end)), hidden });
        }
        return out;
    };

    /** Blink ends the last line of a clamped box with an ellipsis, in whatever block that line is. */
    const readClamp = (element: Element): boolean => {
        let answer = clamps.get(element);
        if (answer === undefined) {
            const { webkitLineClamp } = getComputedStyle(element);
            const own = webkitLineClamp !== '' && webkitLineClamp !== 'none' && element.scrollHeight > element.clientHeight;
            if (own) note(element, '-webkit-line-clamp', 'the lines it leaves, with no ellipsis after the last');
            clamps.set(element, answer = own || (element.parentElement !== null && readClamp(element.parentElement)));
        }
        return answer;
    };

    return (items) => {
        const drawnHere = new Set<Ellipsis>();
        const out: RawSegment[] = [];
        for (const item of items) {
            const parent = item.node.parentElement as Element;
            let box = boxes.get(parent);
            if (!box) boxes.set(parent, box = lineBoxOf(parent));
            if (!known.has(box)) { readClamp(box); known.set(box, readBox(box)); }
            const cut = known.get(box)!.find(({ hidden }) => { const h = hidden.get(item.node); return h !== undefined && item.start < h[1] && item.end > h[0]; });
            if (!cut) { out.push(item); continue; }
            const [from] = cut.hidden.get(item.node)!;
            if (item.start < from) out.push({ ...item, end: from, spaceAfter: false });
            if (drawnHere.has(cut)) continue;
            drawnHere.add(cut);
            const before = out[out.length - 1];
            if (before) before.spaceAfter = cut.spaceBefore;
            out.push({ node: item.node, start: Math.max(from, item.start), end: Math.max(from, item.start), spaceBefore: cut.spaceBefore, spaceAfter: false, ellipsis: cut });
        }
        out.forEach((item, i) => { if (item.ellipsis) item.spaceAfter = out[i + 1]?.spaceBefore ?? false; });
        return out;
    };
}
