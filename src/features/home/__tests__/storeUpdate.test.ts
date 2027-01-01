import React from "react";
import { AppState, type AppStateStatus, Linking, Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { mobileRequest } from "@/api/client";
import { StoreUpdate, newer, storeUrl } from "../StoreUpdate";

jest.mock("expo-updates", () => ({ runtimeVersion: "1.0.10" }));
jest.mock("expo-secure-store", () => ({getItemAsync: jest.fn(), setItemAsync: jest.fn()}));
jest.mock("@/api/client", () => ({ mobileRequest: jest.fn() }));
jest.mock("expo-router", () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useFocusEffect: (callback: () => () => void) => require("react").useEffect(callback, [callback]),
}));
type Tree = {
  unmount(): void;
  toJSON(): unknown;
  root: { findByProps(query: { testID: string }): { props: { onPress(): void } } };
};
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { create, act } = require("react-test-renderer") as {
  act(callback: () => void | Promise<void>): Promise<void>;
  create(element: React.ReactElement): Tree;
};
const request = jest.mocked(mobileRequest);
const read = jest.mocked(SecureStore.getItemAsync);
const write = jest.mocked(SecureStore.setItemAsync);
let tree: Tree;
let notify: (status: AppStateStatus) => void;
const mount = () => act(async () => { tree = create(React.createElement(StoreUpdate)); });
const press = (testID: string) => act(async () => { await tree.root.findByProps({ testID }).props.onPress(); });
const rendered = () => JSON.stringify(tree.toJSON());

beforeEach(() => {
  jest.spyOn(AppState, "addEventListener").mockImplementation((_event, callback) => {
    notify = callback;
    return { remove: jest.fn() };
  });
  read.mockReset().mockResolvedValue(null);
  write.mockReset().mockResolvedValue(undefined);
  request.mockReset().mockResolvedValue({ios:"1.0.11",android:"1.0.11"});
  jest.spyOn(Linking, "openURL").mockResolvedValue(true);
});
afterEach(async () => {
  await act(() => tree?.unmount());
  jest.restoreAllMocks();
});
it("compares all three version components numerically and uses fixed store links", () => {
  expect(newer("1.0.10", "1.0.9")).toBe(true);
  expect(newer("1.0.9", "1.0.10")).toBe(false);
  expect(newer("1.1.0", "1.0.99")).toBe(true);
  expect(newer("1.0.9", null)).toBe(false);
  expect(storeUrl.ios).toBe("https://apps.apple.com/app/id6792759847");
  expect(storeUrl.android).toBe("https://play.google.com/store/apps/details?id=com.jaothui.mobile");
});
it.each([null, "1.0.9", "1.0.10", "1.0.11-beta", 100, undefined])("ignores non-upgrade %j on this platform", async v => {
  request.mockResolvedValue({ios:"2.0.0",android:"2.0.0",[Platform.OS]:v});
  await mount();
  expect(tree.toJSON()).toBeNull();
  expect(write).not.toHaveBeenCalled();
});
it("is dismissible and will not interrupt again during the cooldown", async () => {
  await mount();
  expect(rendered()).toContain("1.0.11");
  expect(write).toHaveBeenCalledTimes(1);
  await press("update-later");
  expect(tree.toJSON()).toBeNull();
  read.mockResolvedValue(String(Date.now()));
  await act(async () => notify("active"));
  expect(write).toHaveBeenCalledTimes(1);
  expect(Linking.openURL).not.toHaveBeenCalled();
});
it("respects a previous reminder even after restarting the app", async () => {
  read.mockResolvedValue(String(Date.now() - 1000));
  await mount();
  expect(tree.toJSON()).toBeNull();
  expect(request).not.toHaveBeenCalled();
});
it("checks after 24 hours and launches only the selected platform store on tap", async () => {
  read.mockResolvedValue(String(Date.now() - 86_401_000));
  await mount();
  expect(Linking.openURL).not.toHaveBeenCalled();
  await press("update-now");
  expect(Linking.openURL).toHaveBeenCalledWith(Platform.OS === "ios" ? storeUrl.ios : storeUrl.android);
  expect(tree.toJSON()).toBeNull();
});
it("allows normal use after failing to open the store", async () => {
  jest.mocked(Linking.openURL).mockRejectedValueOnce(Error("unavailable"));
  await mount();
  await press("update-now");
  expect(rendered()).toContain("เปิดสโตร์ไม่ได้");
  await press("update-later");
  expect(tree.toJSON()).toBeNull();
});
it("skips unavailable network and unavailable storage", async () => {
  request.mockRejectedValueOnce(Error("offline"));
  await mount();
  expect(tree.toJSON()).toBeNull();
  read.mockRejectedValueOnce(Error("locked"));
  await act(async () => notify("active"));
  expect(tree.toJSON()).toBeNull();
});
it("ignores late responses after backgrounding", async () => {
  let finish!: (data: unknown) => void;
  request.mockReturnValueOnce(new Promise(resolve => {finish=resolve;}));
  await mount();
  await act(async () => {notify("background"); finish({ios:"1.1.0",android:"1.1.0"});});
  expect(tree.toJSON()).toBeNull();
  expect(write).not.toHaveBeenCalled();
});
