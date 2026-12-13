import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ScanScreen } from "./ScanScreen";

// expo-camera is a native boundary: replace it with a button that simulates a QR scan.
let mockDenied = false;
const mockRequest = jest.fn();

jest.mock("expo-camera", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Pressable, Text } = require("react-native") as typeof import("react-native");
  return {
    CameraView: ({ onBarcodeScanned }: { onBarcodeScanned: (r: { data: string }) => void }) => (
      <Pressable testID="camera" onPress={() => onBarcodeScanned({ data: "tok.sig" })}>
        <Text>camera</Text>
      </Pressable>
    ),
    useCameraPermissions: () => [{ granted: !mockDenied }, mockRequest],
  };
});

test("renders the scanner", async () => {
  await render(<ScanScreen verifyScan={jest.fn()} />);
  expect(screen.getByTestId("camera")).toBeTruthy();
});

test("shows the server's reason when a scan is rejected", async () => {
  const verifyScan = jest.fn().mockResolvedValue({ ok: false, reason: "wrong_driver" });
  await render(<ScanScreen verifyScan={verifyScan} />);
  await fireEvent.press(screen.getByTestId("camera"));
  expect(await screen.findByRole("alert")).toHaveTextContent(/wrong_driver/);
  expect(verifyScan).toHaveBeenCalledWith("tok.sig");
});

test("shows success when a scan is accepted", async () => {
  await render(<ScanScreen verifyScan={jest.fn().mockResolvedValue({ ok: true })} />);
  await fireEvent.press(screen.getByTestId("camera"));
  await waitFor(() => {
    expect(screen.getByText(/scan accepted/i)).toBeTruthy();
  });
});

test("asks for camera permission and shows a notice when denied", async () => {
  mockDenied = true;
  await render(<ScanScreen verifyScan={jest.fn()} />);
  expect(screen.getByText(/camera permission required/i)).toBeTruthy();
  expect(mockRequest).toHaveBeenCalled();
  mockDenied = false;
});

test("after a result it ignores the camera until asked to scan again", async () => {
  const verifyScan = jest.fn().mockResolvedValue({ ok: false, reason: "replay" });
  await render(<ScanScreen verifyScan={verifyScan} />);
  await fireEvent.press(screen.getByTestId("camera"));
  await screen.findByRole("alert");
  await fireEvent.press(screen.getByTestId("camera"));
  expect(verifyScan).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByRole("button", { name: "Scan again" }));
  await fireEvent.press(screen.getByTestId("camera"));
  expect(verifyScan).toHaveBeenCalledTimes(2);
});
