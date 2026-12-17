import { type ReactNode } from "react"
import { Modal, Pressable, useWindowDimensions } from "react-native"

/** Full-screen dimmed overlay with a photo centered in it. Tap anywhere to close. */
export function PhotoViewer({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: (size: number) => ReactNode }) {
  const { width, height } = useWindowDimensions()
  const size = Math.min(width - 48, height * 0.7, 520)
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable
        onPress={onClose}
        accessibilityRole="button" accessibilityLabel="Close photo"
        style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.85)", alignItems: "center", justifyContent: "center" }}>
        {children(size)}
      </Pressable>
    </Modal>
  )
}
