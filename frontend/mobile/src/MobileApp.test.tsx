import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { MobileApp } from "./MobileApp";

jest.mock(
  "react-native-safe-area-context",
  () =>
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("react-native-maps");

const fetchMock = jest.fn();
beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

const reply = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));
const routeGeometry = {
  encoded_polyline: "_p~iF~ps|U_ulLnnqC_mqNvxq`@",
  distance_meters: 21_300,
  duration: "1200s",
};
const account = (role: string, carrier: string | null = null) => ({
  access_token: "tok",
  expires_in: 1800,
  user: { display_name: "Aiko Sato", email: "aiko@example.com", role, carrier },
});
const authCalls = () =>
  fetchMock.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === "POST");
const lastBody = () => JSON.parse((authCalls().at(-1)?.[1] as RequestInit).body as string);
const lastUrl = () => authCalls().at(-1)?.[0] as string;

async function fill(label: string, value: string) {
  await fireEvent.changeText(screen.getByLabelText(label), value);
}
async function fillCredentials() {
  await fill("Email", "aiko@example.com");
  await fill("Password", "correct horse battery");
}
const press = (role: Parameters<typeof screen.getByRole>[0], name: string) =>
  fireEvent.press(screen.getByRole(role, { name }));

describe("sign up first (same screen as the web app)", () => {
  test("opens on Create your account, with a role choice and nothing of the app behind it", async () => {
    await render(<MobileApp apiUrl="http://api.test" />);
    expect(screen.getByRole("header", { name: "Create your account" })).toBeTruthy();
    expect(screen.getByText("Sign up to book space on a truck.")).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Shipper" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Driver" })).toBeTruthy();
    expect(screen.queryByRole("tab", { name: "Orders" })).toBeNull();
  });

  test("a shipper signs up and lands on Orders", async () => {
    fetchMock.mockImplementation(() => reply(201, account("shipper")));
    await render(<MobileApp apiUrl="http://api.test" />);
    await fill("Name", "Aiko Sato");
    await fillCredentials();
    await press("button", "Create account");
    expect(await screen.findByText("KB-2041 · Tachikawa Hub")).toBeTruthy();
    expect(lastUrl()).toBe("http://api.test/api/auth/signup");
    expect(lastBody()).toEqual({
      role: "shipper",
      display_name: "Aiko Sato",
      email: "aiko@example.com",
      password: "correct horse battery",
    });
  });

  test("a driver picks a carrier and signs up without any approval", async () => {
    fetchMock.mockImplementation(() => reply(201, account("delivery", "Hakusan Delivery")));
    await render(<MobileApp apiUrl="http://api.test" />);
    expect(screen.queryByRole("radio", { name: "Hakusan Delivery" })).toBeNull();
    await press("radio", "Driver");
    await press("radio", "Hakusan Delivery");
    await fill("Name", "Aiko Sato");
    await fillCredentials();
    await press("button", "Create account");
    await screen.findByText("KB-2041 · Tachikawa Hub");
    expect(lastBody()).toMatchObject({ role: "delivery", carrier: "Hakusan Delivery" });
  });

  test("a driver must choose a carrier before anything is sent", async () => {
    await render(<MobileApp apiUrl="http://api.test" />);
    await press("radio", "Driver");
    await fill("Name", "Aiko Sato");
    await fillCredentials();
    await press("button", "Create account");
    expect(await screen.findByRole("alert")).toHaveTextContent("Choose your carrier.");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("switching back to shipper drops the carrier from the request", async () => {
    fetchMock.mockImplementation(() => reply(201, account("shipper")));
    await render(<MobileApp apiUrl="http://api.test" />);
    await press("radio", "Driver");
    await press("radio", "Owner-driver");
    await press("radio", "Shipper");
    await fill("Name", "Aiko Sato");
    await fillCredentials();
    await press("button", "Create account");
    await screen.findByText("KB-2041 · Tachikawa Hub");
    expect(lastBody()).not.toHaveProperty("carrier");
  });

  test("the name is required", async () => {
    await render(<MobileApp apiUrl="http://api.test" />);
    await fillCredentials();
    await press("button", "Create account");
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter your name.");
  });
});

describe("sign in", () => {
  async function toSignIn() {
    await press("button", "I already have an account");
  }

  test("a returning user switches to Sign in and uses email and password only", async () => {
    fetchMock.mockImplementation(() => reply(200, account("delivery", "Asagiri Transport")));
    await render(<MobileApp apiUrl="http://api.test" />);
    await toSignIn();
    expect(screen.getByRole("header", { name: "Sign in" })).toBeTruthy();
    expect(screen.getByText("Welcome back.")).toBeTruthy();
    expect(screen.queryByLabelText("Name")).toBeNull();
    expect(screen.queryByRole("radio", { name: "Driver" })).toBeNull();
    await fillCredentials();
    await press("button", "Sign in");
    await screen.findByText("KB-2041 · Tachikawa Hub");
    expect(lastUrl()).toBe("http://api.test/api/auth/signin");
    expect(lastBody()).toEqual({ email: "aiko@example.com", password: "correct horse battery" });
  });

  test("the link flips back to sign-up", async () => {
    await render(<MobileApp apiUrl="http://api.test" />);
    await toSignIn();
    await press("button", "Create a new account");
    expect(screen.getByRole("header", { name: "Create your account" })).toBeTruthy();
  });

  test("shows the server's reason, then a network message", async () => {
    fetchMock.mockImplementationOnce(() => reply(401, { detail: "Incorrect email or password" }));
    await render(<MobileApp apiUrl="http://api.test" />);
    await toSignIn();
    await fillCredentials();
    await press("button", "Sign in");
    expect(await screen.findByRole("alert")).toHaveTextContent("Incorrect email or password");
    fetchMock.mockImplementationOnce(() => Promise.reject(new TypeError("offline")));
    await press("button", "Sign in");
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Could not reach the server. Tried http://api.test",
      ),
    );
  });
});

describe("an unreachable server", () => {
  test("gives up after the timeout, names the address, and frees the button", async () => {
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        }),
    );
    await render(<MobileApp apiUrl="http://10.0.2.2:8000" timeoutMs={50} />);
    await fill("Name", "Aiko Sato");
    await fillCredentials();
    await press("button", "Create account");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not reach the server. Tried http://10.0.2.2:8000",
    );
    expect(screen.getByRole("button", { name: "Create account" })).toBeTruthy();
  });

  test("the button is busy and disabled while the request is in flight", async () => {
    let finish: (r: Response) => void = () => undefined;
    fetchMock.mockImplementation((url: string) =>
      url.endsWith("/api/maps/routes/okutama-demo")
        ? reply(200, routeGeometry)
        : new Promise<Response>((resolve) => (finish = resolve)),
    );
    await render(<MobileApp apiUrl="http://api.test" />);
    await fill("Name", "Aiko Sato");
    await fillCredentials();
    await press("button", "Create account");
    const busy = await screen.findByRole("button", { name: "Create account" });
    expect(busy.props.accessibilityState).toMatchObject({ busy: true, disabled: true });
    await act(async () => {
      finish(new Response(JSON.stringify(account("shipper")), { status: 201 }));
    });
    expect(await screen.findByText("KB-2041 · Tachikawa Hub")).toBeTruthy();
  });
});

describe("signed in (same shell as the web app)", () => {
  async function signedIn(role = "shipper", carrier: string | null = null) {
    fetchMock.mockImplementation((url: string) =>
      url.endsWith("/api/maps/routes/okutama-demo")
        ? reply(200, routeGeometry)
        : reply(200, account(role, carrier)),
    );
    await render(<MobileApp apiUrl="http://api.test" />);
    await press("button", "I already have an account");
    await fillCredentials();
    await press("button", "Sign in");
    await screen.findByText("KB-2041 · Tachikawa Hub");
  }

  test("Orders lists the demo orders and the tab bar has the four web tabs", async () => {
    await signedIn();
    expect(screen.getByText(/4 shown/)).toBeTruthy();
    for (const t of ["Orders", "Route", "Earnings", "Profile"])
      expect(screen.getByRole("tab", { name: t })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Orders" }).props.accessibilityState).toMatchObject({
      selected: true,
    });
  });

  test("search narrows the list and an empty result says so", async () => {
    await signedIn();
    await fireEvent.changeText(screen.getByLabelText("Search orders"), "okutama");
    expect(screen.getByText(/1 shown/)).toBeTruthy();
    expect(screen.queryByText("KB-2041 · Tachikawa Hub")).toBeNull();
    await fireEvent.changeText(screen.getByLabelText("Search orders"), "zzz");
    expect(screen.getByText("No orders match")).toBeTruthy();
  });

  test("the Active filter hides delivered orders", async () => {
    await signedIn();
    await fireEvent.press(screen.getByRole("button", { name: "Active" }));
    expect(screen.getByText(/3 shown/)).toBeTruthy();
    expect(screen.queryByText(/KB-2043/)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "All" }));
    expect(screen.getByText(/4 shown/)).toBeTruthy();
  });

  test("an order opens, the driver action advances it, and a delivered order cannot go back", async () => {
    await signedIn("delivery", "Hakusan Delivery");
    await fireEvent.press(screen.getByRole("button", { name: /KB-2041/ }));
    expect(screen.getByRole("header", { name: "KB-2041" })).toBeTruthy();
    expect(screen.getByText("From Shin-Kiba Cross-dock")).toBeTruthy();
    expect(screen.getByText("49.5 km")).toBeTruthy();
    expect(screen.getByText("¥8,500")).toBeTruthy();
    await press("button", "Picked up");
    expect(await screen.findByRole("status")).toHaveTextContent("Marked as picked up");
    await press("button", "Delivered");
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Marked as delivered"),
    );
    expect(
      screen.getByRole("button", { name: "Delivered" }).props.accessibilityState,
    ).toMatchObject({
      disabled: true,
    });
    expect(screen.queryByRole("button", { name: "Picked up" })).toBeNull();
  });

  test("a bumped order offers no driver action and Back returns to the list", async () => {
    await signedIn();
    await fireEvent.press(screen.getByRole("button", { name: /KB-2044/ }));
    expect(screen.getByText("Bumped")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Delivered" }).props.accessibilityState,
    ).toMatchObject({
      disabled: true,
    });
    await press("button", "Back to orders");
    expect(screen.getByText(/4 shown/)).toBeTruthy();
  });

  test("opening an order lays it over the map, which stays put", async () => {
    await signedIn();
    const padding = () => screen.getByTestId("route-map").props["mapPadding"] as unknown;
    const before = padding();

    await fireEvent.press(screen.getByRole("button", { name: /KB-2041/ }));

    expect(screen.getByRole("header", { name: "KB-2041" })).toBeTruthy();
    expect(padding()).toEqual(before);
    expect(screen.queryByTestId("route-orders-sheet")).toBeNull();
    await press("button", "Back to orders");
    expect(screen.getByTestId("route-orders-sheet")).toBeTruthy();
    const routeCalls = fetchMock.mock.calls.filter(([url]) => String(url).includes("/maps/"));
    expect(routeCalls).toHaveLength(1);
  });

  test("Orders owns the Google road map and uses only a draggable order panel", async () => {
    await signedIn();
    expect(screen.getByText("Orders map")).toBeTruthy();
    expect(screen.getByTestId("route-map")).toBeTruthy();
    expect(screen.getByText("21.3 km · 20 min")).toBeTruthy();
    expect(screen.getByText("KB-2041 · Tachikawa Hub")).toBeTruthy();
    expect(screen.getByRole("adjustable", { name: "Drag order panel to resize" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Hide orders|Expand order panel/ })).toBeNull();
    expect(screen.queryByText(/OpenStreetMap/)).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith(
      "http://api.test/api/maps/routes/okutama-demo",
      expect.objectContaining({ headers: { Authorization: "Bearer tok" } }),
    );

    await press("tab", "Route");
    expect(screen.getByText("Route history")).toBeTruthy();
    expect(screen.queryByTestId("route-map")).toBeNull();
    expect(screen.getByRole("radio", { name: "Open" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Finished" })).toBeTruthy();
    await press("radio", "Finished");
    expect(screen.getByText(/finished routes/)).toBeTruthy();
    expect(screen.getByText("Ome · Return run")).toBeTruthy();
  });

  test("dragging the handle opens the order panel fully or lowers it to a peek", async () => {
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
    await signedIn();
    await fireEvent(screen.getByTestId("route-orders-sheet"), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 800 } },
    });
    const touch = (pageY: number, time: number) => ({
      nativeEvent: { touches: [{}] },
      persist: () => undefined,
      touchHistory: {
        indexOfSingleActiveTouch: 0,
        mostRecentTimeStamp: time,
        numberActiveTouches: 1,
        touchBank: [
          {
            touchActive: true,
            startPageX: 0,
            startPageY: 600,
            startTimeStamp: 0,
            currentPageX: 0,
            currentPageY: pageY,
            currentTimeStamp: time,
            previousPageX: 0,
            previousPageY: 600,
            previousTimeStamp: 0,
          },
        ],
      },
    });
    const handle = () => screen.getByTestId("route-sheet-handle");
    // Collapsed, the panel is pushed 520 down, so the list needs that much room to scroll.
    expect(screen.getByTestId("route-orders-list").props.contentContainerStyle).toEqual({
      paddingBottom: 520,
    });
    // fireEvent skips views that claim a gesture only on move, so call the handlers
    // React Native would: those of the nearest view up from the handle that has them.
    const dragTo = async (pageY: number) => {
      let view = handle();
      while (!view.props["onResponderRelease"] && view.parent) view = view.parent;
      const responder = view.props as Record<string, (event: unknown) => void>;
      await act(() => {
        responder["onMoveShouldSetResponder"]?.(touch(600, 1));
        responder["onResponderGrant"]?.(touch(600, 2));
        responder["onResponderMove"]?.(touch(pageY, 500));
        responder["onResponderRelease"]?.(touch(pageY, 501));
      });
    };

    await dragTo(100);
    expect(handle().props.accessibilityValue).toMatchObject({ now: 3 });

    await dragTo(1600);
    expect(handle().props.accessibilityValue).toMatchObject({ now: 0 });
    expect(screen.getByTestId("route-orders-list").props.contentContainerStyle).toEqual({
      paddingBottom: 700,
    });
  });

  test("shows Google Routes configuration errors instead of drawing a fallback line", async () => {
    fetchMock.mockImplementation((url: string) =>
      url.endsWith("/api/maps/routes/okutama-demo")
        ? reply(503, { detail: "Google Routes is not configured" })
        : reply(200, account("shipper")),
    );
    await render(<MobileApp apiUrl="http://api.test" />);
    await press("button", "I already have an account");
    await fillCredentials();
    await press("button", "Sign in");

    expect(
      await screen.findByText("Road route unavailable: Google Routes is not configured"),
    ).toBeTruthy();
  });

  test("Earnings remains an honest placeholder", async () => {
    await signedIn();
    await press("tab", "Earnings");
    expect(screen.getByText("Nothing here yet")).toBeTruthy();
  });

  test("Profile shows who is signed in, and Sign out returns to Create your account", async () => {
    await signedIn("delivery", "Asagiri Transport");
    await press("tab", "Profile");
    expect(screen.getByText("Aiko Sato")).toBeTruthy();
    expect(screen.getByText("aiko@example.com")).toBeTruthy();
    expect(screen.getByText("Driver · Asagiri Transport")).toBeTruthy();
    await press("button", "Sign out");
    expect(screen.getByRole("header", { name: "Create your account" })).toBeTruthy();
  });
});

test("still works when Reduce Motion is on", async () => {
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
  fetchMock.mockImplementation(() => reply(201, account("shipper")));
  await render(<MobileApp apiUrl="http://api.test" />);
  await fill("Name", "Aiko Sato");
  await fillCredentials();
  await press("button", "Create account");
  expect(await screen.findByText("KB-2041 · Tachikawa Hub")).toBeTruthy();
});
