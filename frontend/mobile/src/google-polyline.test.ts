import { decodeGooglePolyline } from "./google-polyline";

describe("Google route polyline decoding", () => {
  test("decodes a multi-segment route into map coordinates", () => {
    expect(decodeGooglePolyline("_p~iF~ps|U_ulLnnqC_mqNvxq`@")).toEqual([
      { latitude: 38.5, longitude: -120.2 },
      { latitude: 40.7, longitude: -120.95 },
      { latitude: 43.252, longitude: -126.453 },
    ]);
  });

  test("rejects malformed or incomplete geometry instead of drawing a fallback line", () => {
    expect(() => decodeGooglePolyline("_p")).toThrow("Invalid route geometry");
    expect(() => decodeGooglePolyline("")).toThrow("Invalid route geometry");
  });
});
