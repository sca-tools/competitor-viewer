/**
 * WCA events in official order. `short` is what cubers call the event, when it differs from the name.
 * `icon` is the @cubing/icons class when it is not `event-{id}`.
 */
export const EVENTS: { id: string; name: string; short?: string; icon?: string }[] = [
  { id: "333", name: "3x3x3 Cube", short: "3x3" },
  { id: "222", name: "2x2x2 Cube", short: "2x2" },
  { id: "444", name: "4x4x4 Cube", short: "4x4" },
  { id: "555", name: "5x5x5 Cube", short: "5x5" },
  { id: "666", name: "6x6x6 Cube", short: "6x6" },
  { id: "777", name: "7x7x7 Cube", short: "7x7" },
  { id: "333bf", name: "3x3x3 Blindfolded", short: "3BLD" },
  { id: "333fm", name: "3x3x3 Fewest Moves", short: "FMC" },
  { id: "333oh", name: "3x3x3 One-Handed", short: "OH" },
  { id: "clock", name: "Clock" },
  { id: "minx", name: "Megaminx" },
  { id: "pyram", name: "Pyraminx" },
  { id: "skewb", name: "Skewb" },
  { id: "sq1", name: "Square-1" },
  { id: "444bf", name: "4x4x4 Blindfolded", short: "4BLD" },
  { id: "555bf", name: "5x5x5 Blindfolded", short: "5BLD" },
  { id: "333mbf", name: "3x3x3 Multi-Blind", short: "MBLD" },
  { id: "fto", name: "Face-Turning Octahedron", short: "FTO", icon: "unofficial-fto" },
];

const RANK = new Map(EVENTS.map((e, i) => [e.id, i]));
const NAME = new Map(EVENTS.map((e) => [e.id, e.name]));
const SHORT = new Map(EVENTS.map((e) => [e.id, e.short ?? e.name]));
const ICON = new Map(EVENTS.map((e) => [e.id, e.icon ?? `event-${e.id}`]));

export const eventRank = (id: string): number => RANK.get(id) ?? 99;
export const eventName = (id: string): string => NAME.get(id) ?? id;
export const shortEventName = (id: string): string => SHORT.get(id) ?? id;
export const eventIconClass = (id: string): string => ICON.get(id) ?? `event-${id}`;
export const byEventOrder = (a: string, b: string): number => eventRank(a) - eventRank(b);
