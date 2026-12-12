import { render } from "@testing-library/react-native";

import { RouteMapCanvas } from "./RouteMapCanvas.native";

type Region = {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
};

const mockMapProps = jest.fn<undefined, [{ initialRegion: Region }]>();

jest.mock("react-native-maps", () => ({
  __esModule: true,
  default: (props: { initialRegion: Region }) => {
    mockMapProps(props);
    return null;
  },
  Marker: () => null,
  Polyline: () => null,
  PROVIDER_GOOGLE: "google",
}));

test("the map opens on a view that contains every stop", async () => {
  const stops = [
    { name: "Shin-Kiba Cross-dock", coordinate: { latitude: 35.645, longitude: 139.826 } },
    { name: "Okutama Depot", coordinate: { latitude: 35.809, longitude: 139.097 } },
  ];

  await render(<RouteMapCanvas activeRoute={[]} onSelectStop={jest.fn()} stops={stops} />);

  const region = mockMapProps.mock.calls[0]?.[0].initialRegion;
  if (!region) throw new Error("the map was not rendered");
  for (const { coordinate } of stops) {
    expect(Math.abs(coordinate.latitude - region.latitude)).toBeLessThan(region.latitudeDelta / 2);
    expect(Math.abs(coordinate.longitude - region.longitude)).toBeLessThan(
      region.longitudeDelta / 2,
    );
  }
});
