/*
  textFill.js — fills {key} placeholders in story and question text with the real
  numbers from state.params, so every personalized scenario always matches the math.
  Shared by views/scenario.js (the story card, re-exported there as fillPlaceholders)
  and flows/flowHelpers.js (re-exported there as fill, for text a flow itself fills in,
  e.g. a reverseQuestion with a target the flow picked) — one placeholder syntax works
  everywhere a scenario's text does.

  {key}                    -> String(values[key])
  {key:singular|plural}    -> whichever word fits values[key], e.g. {absM:ball|balls}
                              for "{absM} {absM:ball|balls}" -> "1 ball" or "3 balls"
  An unknown key, in either form, is left as-is, so a typo in a template still shows.
*/

// A count is singular when its size is 1. Treating -1 as singular too (e.g. a slope of
// -1) costs nothing, even though the templates here only ever hand it a non-negative count.
export function isSingular(count) {
  return Math.abs(count) === 1;
}

export function fillPlaceholders(text, values) {
  return text.replace(/\{(\w+)(?::([^{}|]*)\|([^{}]*))?\}/g, (match, key, singular, plural) => {
    if (!(key in values)) return match;
    if (singular !== undefined) return isSingular(values[key]) ? singular : plural;
    return String(values[key]);
  });
}
