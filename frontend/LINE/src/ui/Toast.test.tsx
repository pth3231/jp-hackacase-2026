import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useToast } from "./Toast";

describe("useToast", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  it("shows a message then auto-dismisses", () => {
    const { result } = renderHook(() => useToast(3000));
    expect(result.current.toast).toBeNull();
    act(() => {
      result.current.show("Marked as picked up", "success");
    });
    expect(result.current.toast?.message).toBe("Marked as picked up");
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(result.current.toast).toBeNull();
  });
  it("a newer toast replaces the older one and restarts the timer", () => {
    const { result } = renderHook(() => useToast(3000));
    act(() => {
      result.current.show("one", "info");
    });
    act(() => {
      vi.advanceTimersByTime(2000);
      result.current.show("two", "info");
    });
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(result.current.toast?.message).toBe("two");
  });
});
