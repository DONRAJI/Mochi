import { isNativeApp, nativePlatform, nativePlugins } from "@/features/notify/native";
import { ROOM_CHARACTERS, type RoomCharacterId } from "./mochiHousingCharacters";
import { housingNavigationBlocked, type HousingLayout } from "./mochiHousingGrid";
import { spawnHousingResidents } from "./mochiHousingMovement";
import { ROOM_BACKGROUND, ROOM_GRID_LINES, roomFurnitureSprites, roomResidentSprite } from "./mochiHousingScene";

export const TABLE_WIDGET_URL = "mochi://table";
export const ROOM_WIDGET_QUERY = "room";
const SHEET_SIZE = 320;
let snapshotVersion = 0;

function widget() {
  return isNativeApp() && nativePlatform() === "android" ? nativePlugins().tableWidget : undefined;
}

export async function clearTableWidget() {
  snapshotVersion += 1;
  await widget()?.clear();
}

async function decodeImage(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

function pixel(percent: string | number) {
  return (typeof percent === "string" ? Number.parseFloat(percent) : percent) * SHEET_SIZE / 100;
}

function png(canvas: HTMLCanvasElement) {
  return canvas.toDataURL("image/png").split(",")[1];
}

/** 앱 방의 가구와 모찌 시작 위치를 같은 투영과 겹침 순서로 그린다. */
export async function syncTableWidget(ids: RoomCharacterId[], layout: HousingLayout, signal: AbortSignal) {
  const target = widget();
  if (!target) return;
  const version = ++snapshotVersion;
  const current = () => !signal.aborted && version === snapshotVersion;
  const residents = spawnHousingResidents(ids.length, housingNavigationBlocked(layout));
  const sprites = [
    ...roomFurnitureSprites(layout),
    ...residents.map(({ cell }, i) => ({ ...roomResidentSprite(cell), image: ROOM_CHARACTERS[ids[i]].images.front, resident: true })),
  ].sort((a, b) => a.depth - b.depth);
  const files = [...new Set([ROOM_BACKGROUND, ...sprites.map(({ image }) => image)])];
  const images = new Map(await Promise.all(files.map(async (file) => [file, await decodeImage(file)] as const)));
  if (!current()) return;

  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SHEET_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.drawImage(images.get(ROOM_BACKGROUND)!, 0, 0, SHEET_SIZE, SHEET_SIZE);
  ctx.strokeStyle = "rgba(107,91,83,.15)";
  ctx.beginPath();
  for (const { start, end } of ROOM_GRID_LINES) {
    ctx.moveTo(pixel(start.left), pixel(start.top));
    ctx.lineTo(pixel(end.left), pixel(end.top));
  }
  ctx.stroke();

  for (const sprite of sprites) {
    const x = pixel(sprite.left);
    const y = pixel(sprite.top);
    const width = pixel(sprite.width);
    if ("resident" in sprite) {
      ctx.beginPath();
      ctx.fillStyle = "rgba(107,91,83,.12)";
      ctx.ellipse(x, y, width * .29, width * .045, 0, 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.drawImage(images.get(sprite.image)!, x - width / 2, y - width * sprite.baseline, width, width);
  }

  try {
    await target.update({ png: png(canvas) });
  } catch {
    if (!current()) return;
    // 이전 앱 셸은 기존 위젯 크기만 받는다.
    const previous = document.createElement("canvas");
    previous.width = SHEET_SIZE;
    previous.height = 184;
    const previousCtx = previous.getContext("2d");
    if (!previousCtx) return;
    previousCtx.drawImage(canvas, (SHEET_SIZE - previous.height) / 2, 0, previous.height, previous.height);
    await target.update({ png: png(previous) });
  }
}
