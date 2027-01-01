import React from "react";
import { Linking } from "react-native";
import type { MobileNewsEventCard } from "@/types/mobile-api";
import { NewsEventRail } from "../NewsEventRail";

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
const article: MobileNewsEventCard = {
  id: "one", title: "งานวันนี้", slug: "today", type: "news", typeLabel: "ข่าว", featured: false,
  priority: 1, publishedAt: null, eventStartAt: null, eventEndAt: null, displayDate: "วันนี้",
  location: null, excerpt: "ย่อ", coverImageUrl: null, ctaLabel: "เว็บไซต์", ctaUrl: null,
  body: "ย่อหน้า 1\nย่อหน้า 2",
};
let tree: Tree;
const mount = (patch: Partial<MobileNewsEventCard> = {}) => act(async () => {
  tree = create(React.createElement(NewsEventRail, {
    state: { status: "success", error: null, data: { items: [{ ...article, ...patch }] } },
    onRetry: jest.fn(),
  }));
});
const press = (testID: string) => act(async () => { await tree.root.findByProps({ testID }).props.onPress(); });
const rendered = () => JSON.stringify(tree.toJSON());
beforeEach(() => { jest.spyOn(Linking, "openURL").mockResolvedValue(true); });
afterEach(async () => {
  await act(() => tree?.unmount());
  jest.restoreAllMocks();
});
it("reads the full body with no external link and returns to the same rail", async () => {
  await mount();
  expect(rendered()).not.toContain("ย่อหน้า 2");
  await press("news-open-one");
  expect(rendered()).toContain("ย่อหน้า 2");
  expect(rendered()).not.toContain("news-link");
  await press("news-close");
  expect(rendered()).not.toContain("ย่อหน้า 2");
  expect(Linking.openURL).not.toHaveBeenCalled();
});
it.each(["javascript:alert(1)", "//example.com", "https://user:pass@example.com", "/\\evil.com"])("keeps older news readable and hides unsafe links (%#)", async ctaUrl => {
  await mount({ body: undefined, ctaUrl });
  await press("news-open-one");
  expect(rendered()).toContain("news-close");
  expect(rendered()).toContain("ย่อ");
  expect(rendered()).not.toContain("news-link");
});
it("opens the relative CTA only on request, keeps the article on failure", async () => {
  jest.mocked(Linking.openURL).mockRejectedValueOnce(new Error("offline"));
  await mount({ ctaUrl: "/events" });
  await press("news-open-one");
  expect(Linking.openURL).not.toHaveBeenCalled();
  await press("news-link");
  expect(Linking.openURL).toHaveBeenCalledWith("https://www.jaothui.com/events");
  expect(rendered()).toContain("เปิดลิงก์ไม่ได้");
  expect(rendered()).toContain("ย่อหน้า 2");
});
