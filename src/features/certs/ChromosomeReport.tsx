import { useEffect, useState } from "react";
import { ActivityIndicator, Image, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { StateBlock } from "@/components/StateBlock";
import { colors, radius, spacing, typography } from "@/design/tokens";
import { fit, movePage } from "./reportZoom";

type Props = { uri: string; name: string | null; onClose: () => void };

export function ChromosomeReport({ uri, name, onClose }: Props) {
  const [attempt, setAttempt] = useState(0);
  return <Modal visible presentationStyle="fullScreen" animationType="fade" onRequestClose={onClose}>
    <GestureHandlerRootView style={styles.fill}>
      <SafeAreaView style={styles.page}>
        <View style={styles.header}>
          <View style={styles.fill}>
            <Text style={styles.title} accessibilityRole="header">ใบตรวจโครโมโซม</Text>
            {name ? <Text style={styles.caption} numberOfLines={1}>{name}</Text> : null}
          </View>
          <Control label="ปิดใบตรวจโครโมโซม" text="ปิด" onPress={onClose} />
        </View>
        <Page key={attempt} uri={uri} retry={() => setAttempt(n => n + 1)} />
      </SafeAreaView>
    </GestureHandlerRootView>
  </Modal>;
}

function Page({ uri, retry }: { uri: string; retry: () => void }) {
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const [aspect, setAspect] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const zoom = useSharedValue(fit);
  const start = useSharedValue(fit);
  const anchor = useSharedValue({ x: 0, y: 0 });
  const view = { ...frame, aspect: aspect ?? 1 };
  const ready = !!aspect && frame.width > 0 && frame.height > 0;

  useEffect(() => {
    if (aspect || failed) return;
    const timeout = setTimeout(() => setFailed(true), 30000);
    return () => clearTimeout(timeout);
  }, [aspect, failed]);

  const pinch = Gesture.Pinch().enabled(ready)
    .onStart(e => {
      start.value = zoom.value;
      anchor.value = { x: e.focalX - view.width / 2, y: e.focalY - view.height / 2 };
    })
    .onUpdate(e => {
      zoom.value = movePage(view, start.value, e.scale, anchor.value, {
        x: e.focalX - view.width / 2, y: e.focalY - view.height / 2,
      });
    });
  const pan = Gesture.Pan().enabled(ready).averageTouches(true).onChange(e => {
    if (e.numberOfPointers === 1) {
      zoom.value = movePage(view, zoom.value, 1, fit, { x: e.changeX, y: e.changeY });
    }
  });
  const pageStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: zoom.value.x }, { translateY: zoom.value.y }, { scale: zoom.value.scale }],
  }));
  function resize(factor: number) {
    zoom.value = movePage(view, zoom.value, factor, fit, fit);
  }

  if (failed) return <View style={styles.failure}>
    <StateBlock title="เปิดใบตรวจโครโมโซมไม่ได้" message="ตรวจการเชื่อมต่อแล้วลองอีกครั้ง" actionLabel="ลองอีกครั้ง" onAction={retry} />
  </View>;

  return <>
    <GestureDetector gesture={Gesture.Simultaneous(pinch, pan)}>
      <View style={styles.viewport} collapsable={false} onLayout={({ nativeEvent: { layout } }) => {
        setFrame({ width: layout.width, height: layout.height });
        zoom.value = fit;
      }}>
        <Animated.View style={[styles.fill, pageStyle]} pointerEvents="none">
          <Image accessibilityLabel="รูปใบตรวจโครโมโซม" style={styles.fill} resizeMode="contain" resizeMethod="scale"
            source={{ uri }} onError={() => setFailed(true)} onLoad={({ nativeEvent }) => {
              // React Native Web forwards the DOM load event instead of the native source.
              const { target } = nativeEvent as { target?: { naturalWidth?: number; naturalHeight?: number } };
              const width = nativeEvent.source?.width ?? target?.naturalWidth;
              const height = nativeEvent.source?.height ?? target?.naturalHeight;
              if (width > 0 && height > 0) setAspect(width / height);
              else setFailed(true);
            }} />
        </Animated.View>
        {!ready && <View style={styles.loading} accessibilityLiveRegion="polite">
          <ActivityIndicator color={colors.gold} />
          <Text style={styles.caption}>กำลังโหลดใบตรวจ…</Text>
        </View>}
      </View>
    </GestureDetector>
    {ready && <View style={styles.footer}>
      <Text style={styles.caption}>ใช้สองนิ้วเพื่อซูม แล้วลากเพื่อเลื่อนดู</Text>
      <View style={styles.controls}>
        <Control label="ย่อใบตรวจ" text="−" onPress={() => resize(0.5)} />
        <Control label="ดูเต็มหน้า" text="ดูเต็มหน้า" onPress={() => { zoom.value = fit; }} />
        <Control label="ขยายใบตรวจ" text="+" onPress={() => resize(2)} />
      </View>
    </View>}
  </>;
}

function Control({ label, text, onPress }: { label: string; text: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={({ pressed }) => [styles.control, pressed && styles.pressed]}>
    <Text style={styles.controlText}>{text}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: "row", alignItems: "center", padding: spacing.md, gap: spacing.sm },
  title: { ...typography.cardTitle, color: colors.foreground },
  caption: { ...typography.body, color: colors.muted },
  viewport: { flex: 1, overflow: "hidden" },
  loading: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center", gap: spacing.xs },
  failure: { flex: 1, justifyContent: "center", padding: spacing.md },
  footer: { alignItems: "center", padding: spacing.sm, gap: spacing.xs },
  controls: { flexDirection: "row", justifyContent: "center", gap: spacing.sm, flexWrap: "wrap" },
  control: {
    minWidth: spacing.touchTarget, minHeight: spacing.touchTarget, alignItems: "center", justifyContent: "center",
    paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderColor: colors.borderStrong,
    borderWidth: 1, borderRadius: radius.pill, backgroundColor: colors.surface,
  },
  pressed: { backgroundColor: colors.surfaceRaised },
  controlText: { ...typography.cardTitle, color: colors.gold },
});
