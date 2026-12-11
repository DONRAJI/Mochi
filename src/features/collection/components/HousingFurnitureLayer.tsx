import Image from "next/image";
import { cn } from "@/lib/utils";
import {
  canPlaceFurniture, footprint, FURNITURE_BASELINE, FURNITURE_IDS, furnitureFront, HOUSING_CELLS, HOUSING_CELL_HEIGHT, HOUSING_CELL_WIDTH,
  HOUSING_FURNITURE, HOUSING_GRID_LINE_ANGLE, HOUSING_GRID_LINE_WIDTH, HOUSING_GRID_SIZE,
  housingCoordinates, housingDepth, projectHousingCell, projectHousingPoint,
  type HousingFurniture, type HousingLayout,
} from "../mochiHousingGrid";

export function HousingFurnitureLayer({ layout, selected, occupied, place }: {
  layout: HousingLayout;
  selected: HousingFurniture | null;
  occupied: ReadonlySet<number>;
  place: (cell: number) => void;
}) {
  const selectedCell = selected ? layout[selected] : null;
  const selectedTiles = selected && selectedCell !== null ? footprint(selected, selectedCell) : [];

  return (
    <>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        {Array.from({ length: HOUSING_GRID_SIZE - 1 }, (_, offset) => offset + 1).flatMap((index) => [
          { start: projectHousingPoint([0, index]), angle: HOUSING_GRID_LINE_ANGLE },
          { start: projectHousingPoint([index, 0]), angle: 180 - HOUSING_GRID_LINE_ANGLE },
        ]).map(({ start, angle }) => (
          <span key={`${start.left}-${angle}`} className="absolute h-px origin-left bg-cocoa/15"
            style={{ ...start, width: `${HOUSING_GRID_LINE_WIDTH}%`, transform: `rotate(${angle}deg)` }} />
        ))}
      </div>
      {FURNITURE_IDS.map((id) => {
        const cell = layout[id];
        if (cell === null) return null;
        const item = HOUSING_FURNITURE[id];
        const front = projectHousingPoint(furnitureFront(id, cell));
        return (
          <div key={id} className="pointer-events-none absolute aspect-square"
            style={{ ...front, width: `${item.width}%`, transform: `translate(-50%, ${-FURNITURE_BASELINE * 100}%)`,
              zIndex: housingDepth(cell) + (item.size * 2 - 2) * 4 }}>
            <Image src={item.image} alt="" fill sizes="96px" draggable={false} className="object-contain" />
          </div>
        );
      })}
      {selected && (
        <div className="pointer-events-none absolute inset-0 z-[100]" aria-label="가구를 놓을 바닥 격자">
          {HOUSING_CELLS.map((cell) => {
            const [column, row] = housingCoordinates(cell);
            const available = canPlaceFurniture(layout, selected, cell, occupied);
            return (
              <button key={cell} type="button" disabled={!available} aria-label={`${column + 1}열 ${row + 1}행에 놓기`}
                onClick={() => place(cell)}
                className={cn("absolute -translate-x-1/2 -translate-y-1/2 transition-colors",
                  available && "pointer-events-auto bg-mint/40 hover:bg-mint-deep/75 focus-visible:bg-mint-deep/75",
                  selectedTiles.includes(cell) && "bg-lavender-deep/65")}
                style={{ ...projectHousingCell(cell), width: `${HOUSING_CELL_WIDTH - .35}%`, height: `${HOUSING_CELL_HEIGHT - .28}%`,
                  clipPath: "polygon(50% 0, 100% 50%, 50% 100%, 0 50%)" }} />
            );
          })}
        </div>
      )}
    </>
  );
}
