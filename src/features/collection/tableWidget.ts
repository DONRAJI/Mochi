import { isNativeApp, nativePlatform, nativePlugins } from "@/features/notify/native";
export const TABLE_WIDGET_URL = "mochi://table";
const WIDGET_POSTERS = new Map([
  ["ramen", "/mochi/table/ramen-cheek.webp"],
  ["hotteok", "/mochi/table/hotteok-honey.webp"],
]);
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

async function widgetSeatImage(url: string | null) {
  if (!url) return null;
  const match = /^\/mochi-cards\/([a-z0-9-]+)\.webp$/.exec(url);
  if (!match) return null;
  const poster = WIDGET_POSTERS.get(match[1]);
  return poster ? decodeImage(poster).catch(() => decodeImage(url)) : decodeImage(url);
}

/** 안드로이드 홈 화면에는 선택한 모찌 그림만 공유한다. */
export async function syncTableWidget(seats: (string | null)[], signal: AbortSignal) {
  const target = widget();
  if (!target) return;
  const version = ++snapshotVersion;
  if (!seats.some(Boolean)) {
    await target.clear();
    return;
  }

  const art = await Promise.all(seats.map(widgetSeatImage));
  if (signal.aborted || version !== snapshotVersion) return;

  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 184;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  art.forEach((image, index) => {
    if (!image) return;
    const size = 92;
    const x = (index % 2) * 160 + 34;
    const y = Math.floor(index / 2) * size;
    ctx.drawImage(image, x, y, size, size);
  });
  const png = canvas.toDataURL("image/png").split(",")[1];
  await target.update({ png });
}
