import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TABLE_PERFORMANCES } from "../tablePerformances";
import { TableClipPlayer } from "./TableClipPlayer";

vi.mock("next/image", () => ({
  default: ({ src, onLoad }: { src: string; onLoad?: () => void }) =>
    createElement("img", { src, alt: "", onLoad, "data-testid": "table-clip" }),
}));

const scene = TABLE_PERFORMANCES.ramen;
const imageUrl = "/mochi-cards/ramen.webp";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("TableClipPlayer", () => {
  it("starts the timer when the animation loads and creates a fresh URL on replay", async () => {
    const createObjectURL = vi.fn().mockReturnValueOnce("blob:first").mockReturnValueOnce("blob:second");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", Object.assign(class extends URL {}, { createObjectURL, revokeObjectURL }));
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, blob: async () => new Blob() }));
    const stop = vi.fn();

    const first = render(<TableClipPlayer scene={scene} imageUrl={imageUrl} still={false} stop={stop} />);
    await waitFor(() => expect(screen.getByTestId("table-clip")).toHaveAttribute("src", "blob:first"));
    expect(stop).not.toHaveBeenCalled();
    vi.useFakeTimers();
    fireEvent.load(screen.getByTestId("table-clip"));
    act(() => { vi.advanceTimersByTime(scene.clipMs - 1); });
    expect(stop).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1); });
    expect(stop).toHaveBeenCalledOnce();
    first.unmount();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:first");

    vi.useRealTimers();
    render(<TableClipPlayer scene={scene} imageUrl={imageUrl} still={false} stop={stop} />);
    await waitFor(() => expect(screen.getByTestId("table-clip")).toHaveAttribute("src", "blob:second"));
  });

  it("uses the poster for reduced motion without fetching the clip", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    render(<TableClipPlayer scene={scene} imageUrl={imageUrl} still stop={vi.fn()} />);
    expect(screen.getByTestId("table-clip")).toHaveAttribute("src", scene.poster);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("shows the poster when the clip is unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
    render(<TableClipPlayer scene={scene} imageUrl={imageUrl} still={false} stop={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("table-clip")).toHaveAttribute("src", scene.poster));
  });
});
