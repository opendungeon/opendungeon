type Pattern = {
  name: string;
  uri: string;
};

type Obstacle = {
  // some effect bullshit
};

type Decoration = {
  name: string;
  uri: string;
};

type DecorationInstance = {
  decoration: number;
  x: number;
  y: number;
  rotation: number;
  scale: number;
};

type Portal = {
  toLevelId: string;
  toCoordinate: {
    x: number;
    y: number;
  };
};

type Cell = {
  pattern: number;
  traversable: "yes" | "no" | "difficult";
  obstacles: Obstacle[]; // how do obstacles get combined?
  portal?: Portal;
};

export class Level {
  id: string;
  name: string;
  patterns: Pattern[];
  decorations: Decoration[];
  decorationInstances: DecorationInstance[];
  cells: Cell[][];

  shortestPath(
    from: { x: number; y: number },
    to: { x: number; y: number },
  ): { distance: number; path: { x: number; y: number }[] } {
    return { distance: -1, path: [] };
  }
}

export interface LevelRepository {
  byId(levelId: string): Promise<Level>;
}
