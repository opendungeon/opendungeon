import { Point } from "#lib/point.ts";
import { aStar } from "#lib/search.ts";

type Pattern = {
  name: string;
  uri: string;
};

type Obstacle = {
  // some effect bullshit
  name: string;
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

export type Cell = {
  pattern: number;
  traversable: "yes" | "no" | "difficult";
  obstacles: Obstacle[]; // how do obstacles get combined?
  portal?: Portal;
};

export class Level {
  readonly id: string;
  readonly name: string;
  private _patterns: Pattern[];
  private _decorations: Decoration[];
  private _decorationInstances: DecorationInstance[];
  private _cells: Cell[][];

  constructor(
    id: string,
    name: string,
    patterns: Pattern[],
    decorations: Decoration[],
    decorationInstances: DecorationInstance[],
    cells: Cell[][],
  ) {
    this.id = id;
    this.name = name;
    this._patterns = patterns;
    this._decorations = decorations;
    this._decorationInstances = decorationInstances;
    this._cells = cells;
  }

  getCell(x: number, y: number): Cell | undefined {
    return this._cells[y]?.[x];
  }

  checkPathInvalid(path: { x: number; y: number }[]): boolean {
    return path.some(({ x, y }) => !this.getCell(x, y));
  }

  shortestPath(
    from: { x: number; y: number },
    to: { x: number; y: number },
  ): { distance: number; path: { x: number; y: number }[] } {
    const { cost, path } = aStar(Point.fromCoord(from), Point.fromCoord(to), (point) => {
      const cell = this._cells[point.y]?.[point.x];
      if (!cell) {
        return false;
      }

      if (cell.traversable === "no") {
        return false;
      }

      return true;
    });

    return {
      distance: cost,
      path,
    };
  }
}

export interface LevelRepository {
  byId(levelId: string): Promise<Level>;
}
