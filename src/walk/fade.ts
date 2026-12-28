/**
 * `walk/fade.ts` — the faded elements a thing on the page stands under (spec 003, requirements 1 to 7).
 *
 * @remarks
 * `opacity` below 1 makes a group: everything in the element is put together and faded once (CSS Color 4 §3.3). So what is kept with each measured thing is not a number but the chain of the groups it stands in, and the display list opens and closes a `fade` pair as that chain changes (`displayList/build.ts`).
 *
 * @packageDocumentation
 */

/** One faded element and the fades around it. One object per element, so two things in one group compare equal. */
export type Fade = { element: Element; opacity: number; path: string; parent: Fade|null };

/**
 * The innermost fade an element stands under, itself included, up to the container: SVG ancestors count as HTML ones do. Answers are kept, so one of these lasts one print.
 *
 * @remarks
 * A `display: contents` element has no box for its `opacity` to apply to. An element with a `mix-blend-mode` of its own is left out: its box is faded and blended as one by the vector group it already is (`vectors/cssBoxes.ts`), which a pair around it would cut off from what it blends with.
 * ponytail: that element's words and pictures are therefore not faded; a pair that carries a blend mode is the way there.
 */
export function fadesOf(container: Element, pathOf: (element: Element) => string): (element: Element|null) => Fade|null {
  const known = new Map<Element, Fade|null>();
  const of = (element: Element|null): Fade|null => {
    if (!element || element === container) return null;
    let answer = known.get(element);
    if (answer === undefined) {
      const parent = of(element.parentElement);
      const style = getComputedStyle(element);
      const opacity = Number.parseFloat(style.opacity);
      answer = opacity < 1 && style.display !== 'contents' && style.mixBlendMode === 'normal' ? { element, opacity, path: pathOf(element), parent } : parent;
      known.set(element, answer);
    }
    return answer;
  };
  return of;
}
