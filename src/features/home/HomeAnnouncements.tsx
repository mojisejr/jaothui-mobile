import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { AppState, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { mobileRequest } from "@/api/client";
import { colors, radius, spacing, typography } from "@/design/tokens";

type Post = { id: string; title: string; body: string; publishedAt: string; link?: string | null };

function usable(value: unknown): value is Post {
  const item = value as Partial<Post> | null;
  return typeof item?.id === "string" && !!item.id &&
    typeof item.title === "string" && !!item.title.trim() &&
    typeof item.body === "string" && !!item.body.trim() &&
    typeof item.publishedAt === "string" && Number.isFinite(Date.parse(item.publishedAt));
}

function website(link: Post["link"]) {
  if (typeof link !== "string" || !/^https:\/\/[^/]/i.test(link) || /[\s\\]/.test(link)) return null;
  try {
    const url = new URL(link);
    return url.protocol === "https:" && url.hostname && !url.username && !url.password ? url : null;
  } catch { return null; }
}

function Announcement({ item }: { item: Post }) {
  const [failed, setFailed] = useState(false);
  const url = website(item.link);
  const date = new Date(item.publishedAt).toLocaleDateString("th-TH", {
    day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok",
  });
  return (
    <View style={styles.post}>
      <Text style={styles.date}>{date}</Text>
      <Text accessibilityRole="header" style={styles.title}>{item.title}</Text>
      <Text selectable style={styles.body}>{item.body}</Text>
      {url ? (
        <Pressable testID={"announcement-link-" + item.id} accessibilityRole="link" style={styles.link}
          onPress={async () => {
            setFailed(false);
            try { await Linking.openURL(url.href); } catch { setFailed(true); }
          }}>
          <Text style={styles.gold}>เปิดเว็บไซต์ {url.host} ↗</Text>
        </Pressable>
      ) : null}
      {failed ? <Text accessibilityRole="alert" style={styles.body}>เปิดลิงก์ไม่ได้ กรุณาลองอีกครั้ง</Text> : null}
    </View>
  );
}

export function HomeAnnouncements() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [open, setOpen] = useState(false);
  useFocusEffect(useCallback(() => {
    let running: AbortController | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    function clear() {
      setPosts([]);
      setOpen(false);
    }
    function cancel() {
      clearTimeout(timer);
      running?.abort();
      running = undefined;
    }
    async function load() {
      if (running) return;
      const request = new AbortController();
      running = request;
      timer = setTimeout(() => { cancel(); clear(); }, 8000);
      try {
        const data = await mobileRequest<{ items: unknown[] }>("/api/mobile/v1/announcements", { signal: request.signal });
        if (request.signal.aborted) return;
        const items = data.items.filter(usable).slice(0, 20);
        if (items.length) setPosts(items);
        else clear();
      } catch {
        if (!request.signal.aborted) clear();
      } finally {
        if (running === request) {
          clearTimeout(timer);
          running = undefined;
        }
      }
    }
    void load();
    const listener = AppState.addEventListener("change", state => {
      if (state === "active") void load();
      else if (state === "background") cancel();
    });
    return () => { listener.remove(); cancel(); };
  }, []));

  const latest = posts[0];
  if (!latest) return null;
  const close = () => setOpen(false);
  return (
    <>
      <Pressable testID="announcements-open" accessibilityRole="button" onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
        <View style={styles.row}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
            <Path d="M3 9h5l12-5v16L8 15H3z M8 9v6 M5 15l2 6h4l-2-5" stroke={colors.gold} strokeWidth={1.8} strokeLinejoin="round" />
          </Svg>
          <Text style={[styles.gold, styles.flex]}>ประกาศจาก JAOTHUI</Text>
          <Text style={styles.gold}>{posts.length > 1 ? "ดูทั้งหมด (" + posts.length + ")" : "อ่านต่อ"} ›</Text>
        </View>
        <Text numberOfLines={2} style={styles.title}>{latest.title}</Text>
        <Text numberOfLines={2} style={styles.body}>{latest.body}</Text>
      </Pressable>
      {open ? (
        <Modal visible animationType="slide" onRequestClose={close}>
          <SafeAreaView style={styles.page}>
            <View style={[styles.row, styles.header]}>
              <Text accessibilityRole="header" style={[styles.heading, styles.flex]}>ประกาศจาก JAOTHUI</Text>
              <Pressable testID="announcements-close" accessibilityRole="button" style={styles.close} onPress={close}>
                <Text style={styles.gold}>ปิด</Text>
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.list}>
              {posts.map(item => <Announcement key={item.id + item.publishedAt} item={item} />)}
            </ScrollView>
          </SafeAreaView>
        </Modal>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  header: { paddingHorizontal: spacing.screenX, paddingVertical: spacing.sm },
  heading: { ...typography.sectionTitle, color: colors.foreground },
  card: { marginTop: spacing.sectionGap, backgroundColor: colors.surface, borderRadius: radius.card, borderWidth: 1, borderColor: colors.borderStrong, padding: spacing.cardPadding, gap: spacing.xs },
  pressed: { backgroundColor: colors.surfaceRaised },
  title: { ...typography.cardTitle, color: colors.foreground },
  body: { ...typography.body, color: colors.foreground },
  date: { ...typography.label, color: colors.muted },
  gold: { ...typography.body, fontWeight: "700", color: colors.gold },
  list: { paddingHorizontal: spacing.screenX, paddingBottom: spacing.screenY },
  post: { borderTopWidth: 1, borderColor: colors.borderSoft, paddingVertical: spacing.lg, gap: spacing.xs },
  close: { minWidth: spacing.touchTarget, minHeight: spacing.touchTarget, justifyContent: "center", alignItems: "center" },
  link: { minHeight: spacing.touchTarget, justifyContent: "center", alignSelf: "flex-start" },
});
