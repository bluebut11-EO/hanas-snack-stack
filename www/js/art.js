/*
 * Hana's Snack Stack - painted art (art/). Every picture has an emoji fallback:
 * if an image file is missing or fails to load, the game shows the emoji instead.
 * art/snack/<tier>.webp  snack tiles 2..2048
 * art/cust/<id>.webp     full-body customers, painted facing LEFT (toward the truck)
 * art/head/<id>.webp     the same customers' faces for the question and story cards
 * art/hana.webp          Hana in the truck window
 * art/truck/<paint>.webp the food truck in each shop colour (sun, mint, sky, berry, grape)
 */
(function () {
'use strict';
const SNACK_EMOJI = { '🍞': 2, '🧀': 4, '🥬': 8, '🍅': 16, '🥓': 32, '🥚': 64, '🥪': 128, '🍔': 256, '🌮': 512, '🍕': 1024, '🏆': 2048 };
const PEOPLE = { 'Mia': 'mia', 'Leo': 'leo', 'Ava': 'ava', 'Noah': 'noah', 'Zoe': 'zoe', 'Eli': 'eli', 'Ruby': 'ruby', 'Sam': 'sam', 'Ivy': 'ivy',
  'Biscuit': 'biscuit', 'Hajun': 'hajun', 'Mrs. Rosa': 'rosa', 'Farmer Ben': 'ben', 'Ms. Lee': 'lee', 'Coach Dee': 'dee', 'Big Bob': 'bob', 'Abuela Lupe': 'lupe' };
const cache = {};
function img(path) {
  let c = cache[path];
  if (!c) { c = cache[path] = { im: new Image(), ok: false }; c.im.onload = () => { c.ok = true; }; c.im.src = path; }
  return c.ok ? c.im : null;
}
const snackPath = v => `art/snack/${v}.webp`;
const custPath = n => PEOPLE[n] ? `art/cust/${PEOPLE[n]}.webp` : null;
const headPath = n => PEOPLE[n] ? `art/head/${PEOPLE[n]}.webp` : null;
const attr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
// <img> that turns back into its emoji if the file cannot be loaded
function tag(path, emoji, cls) {
  if (!path) return attr(emoji);
  return `<img class="art ${cls || ''}" src="${path}" alt="${attr(emoji)}" draggable="false" onerror="this.replaceWith(document.createTextNode(this.alt))">`;
}
const snackHTML = (v, emoji) => SNACK_EMOJI[emoji] === v || !emoji ? tag(snackPath(v), emoji) : attr(emoji);
const headHTML = (name, emoji) => tag(headPath(name), emoji, 'head');
// escape plain text and swap any snack emoji inside it for its painted icon
const textHTML = s => attr(s).replace(/🍞|🧀|🥬|🍅|🥓|🥚|🥪|🍔|🌮|🍕|🏆/gu, e => tag(snackPath(SNACK_EMOJI[e]), e, 'inline'));
// warm up the cache so the canvas scene can draw pictures on its first frames
Object.values(SNACK_EMOJI).forEach(v => img(snackPath(v)));
Object.keys(PEOPLE).forEach(n => img(custPath(n)));
img('art/hana.webp');
['sun', 'mint', 'sky', 'berry', 'grape'].forEach(k => img(`art/truck/${k}.webp`));
window.HSSArt = { img, snackPath, custPath, headPath, snackOf: e => SNACK_EMOJI[e], snackHTML, headHTML, textHTML };
})();
