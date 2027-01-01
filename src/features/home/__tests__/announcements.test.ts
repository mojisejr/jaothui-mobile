import React from "react";
import { AppState, type AppStateStatus, Linking } from "react-native";
import { mobileRequest } from "@/api/client";
import { HomeAnnouncements } from "../HomeAnnouncements";

jest.mock("@/api/client", () => ({ mobileRequest: jest.fn() }));
jest.mock("expo-router", () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useFocusEffect: (callback: () => () => void) => require("react").useEffect(callback, [callback]),
}));
jest.mock("react-native-safe-area-context", () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  SafeAreaView: require("react-native").View,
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
const item = { id: "first", title: "งานวันนี้", body: "รายละเอียด", publishedAt: "2027-01-01T08:00:00Z", link: "https://www.jaothui.com/" };
let tree: Tree;
let notify: (status: AppStateStatus) => void;
const mount = () => act(async () => { tree = create(React.createElement(HomeAnnouncements)); });
const press = (testID: string) => act(async () => { tree.root.findByProps({ testID }).props.onPress(); });
const rendered = () => JSON.stringify(tree.toJSON());

beforeEach(() => {
  request.mockReset();
  jest.spyOn(AppState, "addEventListener").mockImplementation((_event, callback) => {
    notify = callback;
    return { remove: jest.fn() };
  });
  jest.spyOn(Linking, "openURL").mockResolvedValue(true);
});
afterEach(async () => {
  await act(() => tree?.unmount());
  jest.restoreAllMocks();
  jest.useRealTimers();
});
it.each([[], [null, {title:"invalid"}]])("renders nothing when no post is usable (%#)", async (...items) => {
  request.mockResolvedValue({ items });
  await mount();
  expect(tree.toJSON()).toBeNull();
});
it("does not block home when unavailable, refreshes on resume and drops withdrawn posts", async () => {
  request.mockRejectedValueOnce(Error("offline")).mockResolvedValueOnce({ items: [item] }).mockResolvedValue({ items: [] });
  await mount();
  expect(tree.toJSON()).toBeNull();
  await act(async () => notify("active"));
  expect(rendered()).toContain(item.title);
  await press("announcements-open");
  await act(async () => notify("active"));
  expect(tree.toJSON()).toBeNull();
});
it("shows the newest first, opens the list, restricts external links and closes", async () => {
  request.mockResolvedValue({ items: [item, { ...item, id: "second", title: "ก่อนหน้า", link: "javascript:alert(1)" }] });
  await mount();
  expect(request).toHaveBeenCalledWith("/api/mobile/v1/announcements", expect.objectContaining({signal: expect.anything()}));
  expect(rendered()).toContain(item.title);
  expect(rendered()).not.toContain("ก่อนหน้า");
  await press("announcements-open");
  expect(rendered()).toContain("ก่อนหน้า");
  expect(rendered()).not.toContain("announcement-link-second");
  await press("announcement-link-first");
  expect(Linking.openURL).toHaveBeenCalledWith(item.link);
  await press("announcements-close");
  expect(rendered()).not.toContain("ก่อนหน้า");
});
it("reports a failed link and leaves the announcement readable", async () => {
  request.mockResolvedValue({items: [item]});
  jest.mocked(Linking.openURL).mockRejectedValueOnce(Error("offline"));
  await mount();
  await press("announcements-open");
  await press("announcement-link-first");
  expect(rendered()).toContain("เปิดลิงก์ไม่ได้");
  expect(rendered()).toContain(item.body);
});
it("bounds a stalled request, ignores late results and avoids concurrent refreshes", async () => {
  jest.useFakeTimers();
  let resolve!: (data: unknown) => void;
  request.mockReturnValueOnce(new Promise(done => { resolve = done; })).mockResolvedValue({items:[]});
  await mount();
  await act(async () => notify("active"));
  expect(request).toHaveBeenCalledTimes(1);
  await act(async () => { jest.advanceTimersByTime(8000); });
  expect(request.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
  await act(async () => notify("active"));
  await act(async () => resolve({ items: [item] }));
  expect(request).toHaveBeenCalledTimes(2);
  expect(tree.toJSON()).toBeNull();
});
