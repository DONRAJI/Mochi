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
const context = { drawImage, beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(), ellipse: vi.fn(), fill: vi.fn() };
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
  it("실제 가구 배치와 방 전용 모찌를 깊이 순으로 합성한다", async () => {
    await syncTableWidget(["apple"], layout, new AbortController().signal);

    expect(drawImage.mock.calls.map(([image]) => image.src)).toEqual([
      "/mochi/table/dining-room-expanded.webp", "/mochi/table/furniture-table.webp",
      "/mochi/table/room-apple.webp", "/mochi/table/furniture-chair.webp",
    ]);
    const [, x, y, width] = drawImage.mock.calls[1];
    expect(x + width / 2).toBeCloseTo(160);
    expect(y + width * .94).toBeCloseTo(160.64);
    expect(update.mock.calls).toEqual([[{ png: "320x320" }]]);
  });

  it("선택한 모찌가 없어도 방을 그리며 구형 셸에는 기존 크기로 보낸다", async () => {
    update.mockRejectedValueOnce(new Error("old native image size"));
    await syncTableWidget([], layout, new AbortController().signal);

    expect(clear).not.toHaveBeenCalled();
    expect(update.mock.calls).toEqual([[{ png: "320x320" }], [{ png: "320x184" }]]);
  });
});
