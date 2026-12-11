import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { housingCell } from "./mochiHousingGrid";
import { syncTableWidget } from "./tableWidget";

const { update, clear } = vi.hoisted(() => ({ update: vi.fn(), clear: vi.fn() }));
vi.mock("@/features/notify/native", () => ({
  isNativeApp: () => true,
  nativePlatform: () => "android",
  nativePlugins: () => ({ tableWidget: { update, clear } }),
}));

const drawImage = vi.fn();
const pixels = new Uint8ClampedArray(768 * 768 * 4);
pixels[3] = 4;
for (let y = 98; y < 706; y++) {
  for (let x = 33; x < 731; x++) pixels[(y * 768 + x) * 4 + 3] = 255;
}
const context = { drawImage, beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(), ellipse: vi.fn(), fill: vi.fn(),
  getImageData: () => ({ data: pixels, width: 768, height: 768 }) };
const layout = { table: housingCell(0, 0), chairA: null, chairB: housingCell(7, 7) };

beforeEach(() => {
  vi.clearAllMocks();
  update.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal("Image", class {
    src = "";
    async decode() {}
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockImplementation(function (this: HTMLCanvasElement) {
    return `data:image/png;base64,${this.width}x${this.height}`;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("모찌 방 위젯", () => {
  it("가구와 모찌를 깊이 순으로 합성하고 투명 여백을 걷어 낸 고해상도 이미지를 보낸다", async () => {
    await syncTableWidget(["apple"], layout, new AbortController().signal);

    expect(drawImage.mock.calls.slice(0, 4).map(([image]) => image.src)).toEqual([
      "/mochi/table/dining-room-expanded.webp", "/mochi/table/furniture-table.webp",
      "/mochi/table/room-apple.webp", "/mochi/table/furniture-chair.webp",
    ]);
    const [, x, y, width] = drawImage.mock.calls[1];
    expect(x + width / 2).toBeCloseTo(384);
    expect(y + width * .94).toBeCloseTo(385.536);
    expect(drawImage.mock.calls[4].slice(1, 5)).toEqual([24, 89, 716, 626]);
    expect(update.mock.calls).toEqual([[{ png: "640x560" }]]);
  });

  it("선택한 모찌가 없어도 방을 그리며 구형 셸에는 기존 크기로 보낸다", async () => {
    update.mockRejectedValueOnce(new Error("old native image size")).mockRejectedValueOnce(new Error("legacy rectangle only"));
    await syncTableWidget([], layout, new AbortController().signal);

    expect(clear).not.toHaveBeenCalled();
    expect(update.mock.calls).toEqual([[{ png: "640x560" }], [{ png: "320x320" }], [{ png: "320x184" }]]);
    const [, , , , , , , oldWidth, oldHeight] = drawImage.mock.calls.at(-1)!;
    expect(oldWidth / oldHeight).toBeCloseTo(716 / 626);
    expect(oldHeight).toBeCloseTo(184);
  });
});
