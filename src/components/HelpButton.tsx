import Text from "@/components/AppText";
import { colors } from "@/constants/colors";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useState } from "react";
import { Modal, Pressable, View } from "react-native";

// Replaces inline guidance text: a "?" icon that opens a popup with the explanation.
export default function HelpButton({ title = "Hướng dẫn", lines, size = 24 }: { title?: string; lines: string[]; size?: number }) {
  const [open, setOpen] = useState(false);
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={() => setOpen(true)} hitSlop={8}
      style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.secondary }}>
      <MaterialCommunityIcons name="help" size={size} color={colors.primaryDark} />
    </Pressable>
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <Pressable accessibilityRole="button" accessibilityLabel="Đóng" onPress={() => setOpen(false)}
        style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.4)", alignItems: "center", justifyContent: "center", padding: 24 }}>
        <Pressable onPress={() => undefined} accessibilityViewIsModal
          style={{ width: "100%", maxWidth: 420, backgroundColor: colors.surface, borderRadius: 20, padding: 20, gap: 14 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <MaterialCommunityIcons name="help-circle" size={24} color={colors.primary} />
            <Text style={{ flex: 1, color: colors.text, fontWeight: "700", fontSize: 18 }}>{title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Đóng" onPress={() => setOpen(false)}
              style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.secondary }}>
              <MaterialCommunityIcons name="close" size={20} color={colors.primaryDark} />
            </Pressable>
          </View>
          {lines.map((line, index) => <Text key={index} style={{ color: colors.text, lineHeight: 21 }}>{line}</Text>)}
        </Pressable>
      </Pressable>
    </Modal>
  </>;
}
