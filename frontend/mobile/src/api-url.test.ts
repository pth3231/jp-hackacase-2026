import { resolveApiUrl } from "./api-url";

describe("API base URL resolution", () => {
  test("uses an explicitly configured URL first", () => {
    expect(resolveApiUrl("https://api.example.test", "192.168.1.4", true)).toBe(
      "https://api.example.test",
    );
  });

  test("uses Metro's host for devices on the same network", () => {
    expect(resolveApiUrl(undefined, "192.168.1.4", false)).toBe("http://192.168.1.4:8000");
  });

  test("uses localhost in a browser rather than the Android emulator alias", () => {
    expect(resolveApiUrl(undefined, undefined, true)).toBe("http://localhost:8000");
  });

  test("uses the Android emulator host alias when no network host is available", () => {
    expect(resolveApiUrl(undefined, undefined, false)).toBe("http://10.0.2.2:8000");
  });
});
