import { useCallback, useRef, useState } from "react";
import { AppState, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { runtimeVersion } from "expo-updates";
import { mobileRequest } from "@/api/client";
import { colors, radius, spacing, typography } from "@/design/tokens";

export const storeUrl = {
  ios: "https://apps.apple.com/app/id6792759847",
  android: "https://play.google.com/store/apps/details?id=com.jaothui.mobile",
};
const lastPrompt = "jaothui.update.lastShown.v1";
const day = 86_400_000;
const version = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;

// This app's EAS runtime policy is appVersion. Never compare to the OTA update ID.
export function newer(candidate: unknown, installed: string | null): candidate is string {
  if (typeof candidate !== "string" || !version.test(candidate) || !installed || !version.test(installed)) return false;
  const local = installed.split(".").map(Number);
  for (const [index, value] of candidate.split(".").map(Number).entries()) {
    if (value !== local[index]) return value > local[index];
  }
  return false;
}

export function StoreUpdate() {
  const [available, setAvailable] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const os = Platform.OS;
  const nextCheck = useRef(0);
  useFocusEffect(useCallback(() => {
    if ((os !== "ios" && os !== "android") || !runtimeVersion) return;
    let active: AbortController | undefined;
    function cancel() {
      active?.abort();
      active = undefined;
    }
    const check = async () => {
      if (active || Date.now() < nextCheck.current) return;
      const request = new AbortController();
      active = request;
      const timer = setTimeout(() => request.abort(), 5500);
      try {
        const last = Number(await SecureStore.getItemAsync(lastPrompt));
        const elapsed = Date.now() - last;
        if (request.signal.aborted) return;
        if (last > 0 && elapsed >= 0 && elapsed < day) {
          nextCheck.current = last + day;
          return;
        }
        const data = await mobileRequest<{ ios: unknown; android: unknown }>("/api/mobile/v1/store-versions", {
          signal: request.signal,
        });
        if (request.signal.aborted) return;
        const latest = data[os];
        if (!newer(latest, runtimeVersion)) {
          nextCheck.current = Date.now() + 900_000;
          return;
        }
        await SecureStore.setItemAsync(lastPrompt, String(Date.now()));
        if (request.signal.aborted) return;
        nextCheck.current = Date.now() + day;
        setFailed(false);
        setAvailable(latest);
      } catch {
        // Optional prompt. Network and storage failures must never block the home screen.
      } finally {
        clearTimeout(timer);
        if (active === request) active = undefined;
      }
    };
    if (AppState.currentState !== "background") void check();
    const listener = AppState.addEventListener("change", state => {
      if (state === "active") void check();
      else if (state === "background") cancel();
    });
    return () => { listener.remove(); cancel(); setAvailable(null); };
  }, [os]));
  if (!available || (os !== "ios" && os !== "android")) return null;
  const close = () => setAvailable(null);
  const openStore = async () => {
    try {
      await Linking.openURL(storeUrl[os]);
      close();
    } catch {
      setFailed(true);
    }
  };
  return (
    <Modal transparent animationType="fade" onRequestClose={close} visible>
      <View style={styles.backdrop}>
        <View style={styles.panel} accessibilityViewIsModal>
          <ScrollView contentContainerStyle={styles.content}>
            <Text style={styles.brand}>JAOTHUI</Text>
            <Text accessibilityRole="header" style={styles.heading}>มีเวอร์ชันใหม่ให้ดาวน์โหลด</Text>
            <Text style={styles.copy}>อัปเดตเป็นเวอร์ชัน {available} ได้ที่ {os === "ios" ? "App Store" : "Google Play"} หรือใช้เวอร์ชันปัจจุบันต่อได้</Text>
            {failed && <Text accessibilityRole="alert" style={styles.copy}>เปิดสโตร์ไม่ได้ ลองอีกครั้งหรือค้นหา JAOTHUI ในสโตร์</Text>}
            <Pressable accessibilityRole="button" testID="update-now" onPress={openStore} style={[styles.button, styles.primary]}>
              <Text style={styles.primaryText}>อัปเดตเลย</Text>
            </Pressable>
            <Pressable accessibilityRole="button" testID="update-later" onPress={close} style={styles.button}>
              <Text style={styles.brand}>ไว้ก่อน</Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: "center", alignItems: "center", padding: spacing.lg },
  panel: { width: "100%", maxWidth: 420, maxHeight: "85%", backgroundColor: colors.surface, borderRadius: radius.card, borderWidth: 1, borderColor: colors.borderStrong },
  content: { padding: spacing.lg, gap: spacing.md },
  brand: { ...typography.body, color: colors.gold, fontWeight: "700" },
  heading: { ...typography.cardTitle, color: colors.foreground },
  copy: { ...typography.body, color: colors.foreground },
  button: { minHeight: spacing.touchTarget, borderRadius: spacing.pillRadius, alignItems: "center", justifyContent: "center", padding: spacing.sm },
  primary: { backgroundColor: colors.gold },
  primaryText: { ...typography.body, color: colors.background, fontWeight: "700" },
});
