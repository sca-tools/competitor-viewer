/** WCA events in official order. `icon` is the @cubing/icons class when it is not `event-{id}`. */
export const EVENTS: { id: string; name: string; icon?: string }[] = [
  { id: "333", name: "3x3x3 Cube" },
  { id: "222", name: "2x2x2 Cube" },
  { id: "444", name: "4x4x4 Cube" },
  { id: "555", name: "5x5x5 Cube" },
  { id: "666", name: "6x6x6 Cube" },
  { id: "777", name: "7x7x7 Cube" },
  { id: "333bf", name: "3x3x3 Blindfolded" },
  { id: "333fm", name: "3x3x3 Fewest Moves" },
  { id: "333oh", name: "3x3x3 One-Handed" },
  { id: "clock", name: "Clock" },
  { id: "minx", name: "Megaminx" },
  { id: "pyram", name: "Pyraminx" },
  { id: "skewb", name: "Skewb" },
  { id: "sq1", name: "Square-1" },
  { id: "444bf", name: "4x4x4 Blindfolded" },
  { id: "555bf", name: "5x5x5 Blindfolded" },
  { id: "333mbf", name: "3x3x3 Multi-Blind" },
  { id: "fto", name: "Face-Turning Octahedron", icon: "unofficial-fto" },
];

const RANK = new Map(EVENTS.map((e, i) => [e.id, i]));
const NAME = new Map(EVENTS.map((e) => [e.id, e.name]));
const ICON = new Map(EVENTS.map((e) => [e.id, e.icon ?? `event-${e.id}`]));

export const eventRank = (id: string): number => RANK.get(id) ?? 99;
export const eventName = (id: string): string => NAME.get(id) ?? id;
export const eventIconClass = (id: string): string => ICON.get(id) ?? `event-${id}`;
export const byEventOrder = (a: string, b: string): number => eventRank(a) - eventRank(b);
