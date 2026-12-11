import { isNativeApp, nativePlatform, nativePlugins } from "@/features/notify/native";
import { ROOM_CHARACTERS, type RoomCharacterId } from "./mochiHousingCharacters";
import { housingNavigationBlocked, type HousingLayout } from "./mochiHousingGrid";
import { spawnHousingResidents } from "./mochiHousingMovement";
import { ROOM_BACKGROUND, ROOM_GRID_LINES, roomFurnitureSprites, roomResidentSprite } from "./mochiHousingScene";

export const TABLE_WIDGET_URL = "mochi://table";
export const ROOM_WIDGET_QUERY = "room";
const SCENE_SIZE = 768;
const WIDGET_SIZE = 640;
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
  return (typeof percent === "string" ? Number.parseFloat(percent) : percent) * SCENE_SIZE / 100;
}

function artworkBounds({ data, width, height }: ImageData) {
  let left = width, top = height, right = -1, bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // Very faint pixels around the room should not keep the transparent borders.
      if (data[(y * width + x) * 4 + 3] < 16) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < left || bottom < top) return null;

  const padding = Math.ceil(Math.max(right - left, bottom - top) * .012);
  left = Math.max(0, left - padding);
  top = Math.max(0, top - padding);
  right = Math.min(width, right + 1 + padding);
  bottom = Math.min(height, bottom + 1 + padding);
  return { left, top, width: right - left, height: bottom - top };
}

function picture(source: HTMLCanvasElement, bounds: NonNullable<ReturnType<typeof artworkBounds>>, width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const scale = Math.min(width / bounds.width, height / bounds.height);
  const artworkWidth = bounds.width * scale;
  const artworkHeight = bounds.height * scale;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, bounds.left, bounds.top, bounds.width, bounds.height,
    (width - artworkWidth) / 2, (height - artworkHeight) / 2, artworkWidth, artworkHeight);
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
  canvas.width = canvas.height = SCENE_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(images.get(ROOM_BACKGROUND)!, 0, 0, SCENE_SIZE, SCENE_SIZE);
  ctx.strokeStyle = "rgba(107,91,83,.15)";
  ctx.lineWidth = SCENE_SIZE / 320;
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

  const bounds = artworkBounds(ctx.getImageData(0, 0, SCENE_SIZE, SCENE_SIZE));
  if (!bounds) return;
  const scale = WIDGET_SIZE / Math.max(bounds.width, bounds.height);
  const sizes = [
    [Math.round(bounds.width * scale), Math.round(bounds.height * scale)],
    [320, 320],
    [320, 184],
  ];
  // Shipped Android versions may accept only one of the legacy canvas sizes.
  for (const [width, height] of sizes) {
    if (!current()) return;
    const png = picture(canvas, bounds, width, height);
    if (!png) return;
    try {
      await target.update({ png });
      return;
    } catch (error) {
      if (height === 184) throw error;
    }
  }
}
