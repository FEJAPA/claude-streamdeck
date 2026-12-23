'use strict';
// Memory game over all of its visible keys.
const path = require('node:path');
const { createDeck } = require('./lib/deck');
const { CARDS, memoryKey } = require('./faces');

const deck = createDeck(path.join(__dirname, '..'), 'com.fejapa.memory-game.');
const LOOK_MS = 900; // how long a wrong pair stays up
const newGame = () => ({ cards: new Map(), open: [], matched: new Set(), moves: 0, timer: null });
let game = newGame();

function deal() {
  clearTimeout(game.timer);
  const contexts = [...deck.keys.keys()];
  const pairs = Math.min(CARDS.length, Math.floor(contexts.length / 2));
  const cards = Array.from({ length: pairs * 2 }, (_, i) => i >> 1);
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  game = { ...newGame(), cards: new Map(cards.map((c, i) => [contexts[i], c])) };
  deck.drawAll();
}

const won = () => game.cards.size > 0 && game.matched.size === game.cards.size;

function press(context) {
  // The first press of a game deals and turns its card; one on the final screen only deals.
  if (!game.cards.size) deal();
  else if (won()) return deal();
  if (!game.cards.has(context) || game.timer || game.matched.has(context) || game.open.includes(context)) return;
  game.open.push(context);
  if (game.open.length === 2) {
    game.moves += 1;
    const [a, b] = game.open;
    if (game.cards.get(a) === game.cards.get(b)) {
      game.matched.add(a).add(b);
      game.open = [];
    } else {
      const current = game;
      game.timer = setTimeout(() => {
        Object.assign(current, { open: [], timer: null });
        deck.drawAll();
      }, LOOK_MS);
    }
  }
  deck.drawAll();
}

deck.run({
  face(key, now, context) {
    const state = game.matched.has(context) ? 'matched' : game.open.includes(context) ? 'open' : 'hidden';
    return memoryKey(game.cards.get(context), state, won() ? `${game.moves} jogadas` : '');
  },
  press,
  disappear(context) {
    if (!game.cards.has(context)) return;
    clearTimeout(game.timer);
    game = newGame();
    deck.drawAll();
  },
});
