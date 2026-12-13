import { normalSearch } from "./search-intent";
import { type Game, type GamePlatform } from "./gaming-state";

const gameMoods = {
  cosy: {
    label: "Cosy games",
    note: "Gentle exploration, creative play and small goals.",
    ids: [
      "stardew-valley",
      "animal-crossing",
      "kirby-forgotten-land",
      "astro-bot",
      "pikmin-4",
      "flight-simulator-2024",
    ],
  },
  coop: {
    label: "Co-op games",
    note: "Adventures built for playing together.",
    ids: [
      "it-takes-two",
      "split-fiction",
      "super-mario-wonder",
      "baldurs-gate-3",
      "stardew-valley",
      "monster-hunter-wilds",
    ],
  },
  scary: {
    label: "Scary games",
    note: "Survival horror and tense exploration.",
    ids: [
      "resident-evil-2",
      "resident-evil-village",
      "resident-evil-7",
      "the-last-of-us-part-i",
      "returnal",
      "resident-evil-requiem",
    ],
  },
};
export type DiscoveryQuery =
  | { type: "screen"; seed: string; kind: "movie" | "tv" | "any"; year: number | null }
  | { type: "manga"; seed: string }
  | { type: "game"; mood: keyof typeof gameMoods; platform?: GamePlatform };
const platforms: Record<string, GamePlatform> = {
  ps5: "ps5",
  "playstation 5": "ps5",
  pc: "pc",
  xbox: "xbox",
  switch: "switch",
  "nintendo switch": "switch",
  "switch 2": "switch2",
  "nintendo switch 2": "switch2",
};
export function discoveryQuery(input: string): DiscoveryQuery | null {
  const value = input
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\?$/, "")
    .replace(/^(?:show me|find me|find|recommend) /i, "");
  const compare =
    /^(?:(something|films?|movies?|shows?|series|tv series|tv shows?|mangas?) )?(?:more like|similar to|like) (.+)$/i.exec(
      value,
    );
  if (compare && (compare[1] || !/^like /i.test(value))) {
    const word = compare[1]?.toLowerCase() || "";
    const target = compare[2].trim().replace(/^["“]|["”]$/g, "");
    if (!target) return null;
    if (word.startsWith("manga")) return { type: "manga", seed: target };
    const date = / \(((?:19|20)\d{2})\)$/.exec(target);
    return {
      type: "screen",
      seed: date ? target.slice(0, date.index) : target,
      year: date ? +date[1] : null,
      kind: /^(movie|film)/.test(word) ? "movie" : /^(show|tv|series)/.test(word) ? "tv" : "any",
    };
  }
  const match =
    /^(?:(?:a|some) )?(cosy|cozy|relaxing|chill|co-?op|two-player|scary|horror) (?:video )?games?(?: (?:for (?:a )?(?:sunday |weekend )?(?:afternoon|evening|morning|weekend)|tonight|to play together))?(?: on (ps5|playstation 5|pc|xbox|(?:nintendo )?switch(?: 2)?))?$/i.exec(
      value,
    );
  if (!match) return null;
  return {
    type: "game",
    mood: /^(scary|horror)$/i.test(match[1])
      ? "scary"
      : /^(co-?op|two-player)$/i.test(match[1])
        ? "coop"
        : "cosy",
    platform: platforms[match[2]?.toLowerCase()],
  };
}
export function gameSuggestions(
  query: Extract<DiscoveryQuery, { type: "game" }>,
  games: Game[],
  selected: GamePlatform[],
) {
  const { label, note, ids } = gameMoods[query.mood];
  const platforms = query.platform ? [query.platform] : selected;
  const items = ids.flatMap((id) => {
    const game = games.find((g) => g.id === id);
    return game?.released && (!platforms.length || game.platforms.some((p) => platforms.includes(p)))
      ? [game]
      : [];
  });
  return { label, note, items };
}

// Short editorial reading paths. Each choice runs a normal manga lookup
// so catalogue details, age filtering and progress remain in the existing flow.
const readings: [string[], string, string[]][] = [
  [
    ["Death Note", "Monster", "Pluto", "20th Century Boys", "Liar Game"],
    "Mind games, moral dilemmas and high-stakes mysteries.",
    ["Monster", "Liar Game", "20th Century Boys", "Death Note"],
  ],
  [
    ["One Piece", "Naruto", "Dragon Ball", "Hunter x Hunter", "My Hero Academia"],
    "Long adventures, close friendships and growing stronger.",
    ["Hunter x Hunter", "Naruto", "One Piece", "Dragon Ball"],
  ],
  [
    ["Chainsaw Man", "Jujutsu Kaisen", "Demon Slayer", "Tokyo Ghoul", "Bleach"],
    "Supernatural threats and unlikely allies.",
    ["Jujutsu Kaisen", "Chainsaw Man", "Tokyo Ghoul", "Demon Slayer"],
  ],
  [
    ["Berserk", "Attack on Titan", "Vinland Saga", "Claymore", "Vagabond"],
    "Dark fantasy, survival and the cost of revenge.",
    ["Vinland Saga", "Claymore", "Berserk", "Attack on Titan"],
  ],
  [
    ["Frieren", "Delicious in Dungeon", "Witch Hat Atelier", "The Ancient Magus' Bride"],
    "Magic, quiet discoveries and unusual travelling companions.",
    ["Witch Hat Atelier", "Frieren", "Delicious in Dungeon", "The Ancient Magus' Bride"],
  ],
];
export function mangaSuggestions(seed: string) {
  const key = normalSearch(seed);
  const group = readings.find(([seeds]) => seeds.some((title) => normalSearch(title) === key));
  return group
    ? { note: group[1], items: group[2].filter((name) => normalSearch(name) !== key).slice(0, 3) }
    : null;
}
