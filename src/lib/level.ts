import textureAssets from "#lib/assets/manifests/celltextures.json";
import decorationAssets from "#lib/assets/manifests/decorations.json";
import { Point, degToRad } from "#lib/point.ts";
import { aStar } from "#lib/search.ts";
import Tile from "#lib/tile.ts";
import type { LevelData } from "./server/database/levels";
import { PlaneInstance, PlaneMesh, Renderer, Scene, StaticModel, StaticModelInstance, StaticModelMesh, Texture, type Camera } from "@opendungeon/renderer";
import { error, expect, unwrap } from "@opendungeon/result";
import * as GLM from "gl-matrix";

export class Level {
  private textures: string[];
  private decorations: string[];
  private grid: LevelData["grid"];
  private decorationElementLookup: Record<string, number>;
  private decorationDataLookup: Record<
    string,
    { x: number; y: number; rotation: number; scale: number }[]
  >;
  private _tileId: number;

  private constructor(textures: string[], decorations: string[], grid: LevelData["grid"]) {
    this.textures = textures;
    this.decorations = decorations;
    this.grid = grid;
    this.decorationElementLookup = {};
    this.decorationDataLookup = {};
    this._tileId = -1;
  }

  get tileId(): number {
    return this._tileId;
  }

  get center(): Point {
    let minY = Infinity;
    let maxY = -Infinity;
    let minX = Infinity;
    let maxX = -Infinity;
    for (let row = 0; row < this.grid.length; row++) {
      for (let col = 0; col < this.grid[row].length; col++) {
        if (!col) {
          continue;
        }

        if (row < minY) {
          minY = row;
        }
        if (row > maxY) {
          maxY = row;
        }

        if (col < minX) {
          minX = col;
        }
        if (col > maxX) {
          maxX = col;
        }
      }
    }

    if (!isFinite(minY) || !isFinite(maxY) || !isFinite(minX) || !isFinite(maxX)) {
      return new Point(0, 0);
    }

    const x = 0.5 * (maxX - minX) + minX;
    const y = 0.5 * (maxY - minY) + minY;
    return new Point(x, y);
  }

  static load(data: LevelData): Level {
    return new Level(data.textures, data.decorations, data.grid);
  }

  at(x: number, y: number) {
    return this.grid[y]?.[x];
  }

  shortestPath(from: Point, to: Point): { path: Point[]; cost: number } {
    return aStar(from, to, ({ x, y }: Point) => {
      return this.at(x, y)?.texture !== undefined;
    });
  }

  /**
   * __CLIENT ONLY__: Delete loaded assets in `renderer`.
   */
  unloadAssets(renderer: Renderer) {
    renderer.deleteElement(this._tileId);

    for (const elementId of Object.values(this.decorationElementLookup)) {
      renderer.deleteElement(elementId);
    }
  }

  /**
   * __CLIENT ONLY__: Load level assets into `renderer`.
   */
  async loadAssets(renderer: Renderer) {
    this._tileId = renderer.createElement(Tile);

    const textureUriLookup = this.textures.reduce<Record<string, string>>((prev, key) => {
      const texture = Object.entries(textureAssets).find(
        ([cellTextureKey]) => cellTextureKey === key,
      );
      if (!texture) {
        throw new Error(`Failed to find cell texture with key "${key}".`);
      }
      const [, { uri }] = texture;
      return { ...prev, [key]: uri };
    }, {});

    // load decorations data lookup
    for (let row = 0; row < this.grid.length; row++) {
      for (let col = 0; col < this.grid.length; col++) {
        const cell = this.grid[row][col];
        if (!cell || !cell.decoration) {
          continue;
        }

        const key = this.decorations[cell.decoration.index];
        if (!this.decorationDataLookup[key]) {
          this.decorationDataLookup[key] = [
            { x: col, y: row, rotation: cell.decoration.rotation, scale: cell.decoration.scale },
          ];
        } else {
          this.decorationDataLookup[key].push({
            x: col,
            y: row,
            rotation: cell.decoration.rotation,
            scale: cell.decoration.scale,
          });
        }
      }
    }

    await Promise.all([
      ...this.textures.map(async (texture) => {
        const uri = textureUriLookup[texture];
        return renderer
          .loadTexture(texture, uri, {
            mode: "nearest",
            repeat: true,
          })
          .catch((e) => {
            if (e instanceof Error && e.message.includes("already in use")) {
              return;
            }
            throw e;
          });
      }),
      ...this.decorations.map(async (key) => {
        const decoration = (
          decorationAssets as Record<
            string,
            (typeof decorationAssets)[keyof typeof decorationAssets]
          >
        )[key];
        if (!decoration) {
          unwrap(error(`Unknown decoration: "${key}".`));
        }

        const elementId = expect(
          await renderer.createStaticGLBElement(decoration.uri),
          "Failed to get static model element ID.",
        );
        this.decorationElementLookup[key] = elementId;
      }),
    ]);
  }

  /**
   * __CLIENT ONLY__: Draw the level using `renderer` and `camera`.
   */
  async loadScene(scene: Scene): Promise<{meshIds: number[]}> {
    const decorationMeshes = await Promise.all(
      this.decorations.map(async (uri) =>
        unwrap(scene!.registerMesh(unwrap(await StaticModelMesh.fromGLTF(uri)))),
      ),
    );

    const textures = await Promise.all(this.textures.map(Texture.fromUri));
    const tileMesh = unwrap(scene!.registerMesh(PlaneMesh.withTextures(textures)));
    for (let y = 0; y < this.grid.length; y++) {
      const row = this.grid[y];
      for (let x = 0; x < row.length; x++) {
        const cell = row[x];
        if (cell) {
          const instanceId = unwrap(scene!.createMeshInstance(tileMesh));
          const instance = unwrap(scene!.getMeshInstance<PlaneInstance>(tileMesh, instanceId));
          const transform = GLM.mat4.create();
          GLM.mat4.translate(transform, transform, GLM.vec3.fromValues(x, y, 0));
          instance.transform = transform;
          instance.texture = cell.texture;
          instance.uv = GLM.vec4.fromValues(0, 0, 1, 1);

          if (cell.decoration) {
            const mesh = decorationMeshes[cell.decoration.index];
            const decorationId = unwrap(scene!.createMeshInstance(mesh));
            const decoration = unwrap(scene!.getMeshInstance<StaticModelInstance>(mesh, decorationId));
            const decorationTransform = GLM.mat4.create();
            GLM.mat4.translate(decorationTransform, decorationTransform, GLM.vec3.fromValues(x, y, 0));
            GLM.mat4.rotateZ(decorationTransform, decorationTransform, cell.decoration.rotation);
            GLM.mat4.rotateX(decorationTransform, decorationTransform, degToRad(90));
            GLM.mat4.scale(decorationTransform, decorationTransform, GLM.vec3.fromValues(cell.decoration.scale, cell.decoration.scale, cell.decoration.scale))
            decoration.transform = decorationTransform
          }
        }
      }
    }

    return {meshIds: [tileMesh, ...decorationMeshes]};
  }
}
