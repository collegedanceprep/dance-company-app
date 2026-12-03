import { useState } from "react"
import { View, Text, Image, StyleSheet, TouchableOpacity, Alert, ActionSheetIOS, ActivityIndicator, Platform } from "react-native"
import * as ImagePicker from "expo-image-picker"
import { ImageManipulator, SaveFormat } from "expo-image-manipulator"
import { Camera } from "lucide-react-native"
import { authClient } from "@/lib/auth-client"
import { API_BASE } from "@/lib/config"
import { initials } from "@/constants/theme"
import { useTheme } from "@/lib/theme-context"

/** PrepMaster avatar: tap to take, choose or remove a photo. Dancers see it when booking. */
export function PrepMasterPhoto({ name, photoUrl, canEdit, onChange }: {
  name: string
  photoUrl: string | null
  canEdit: boolean
  onChange: (next: string | null) => void
}) {
  const { colors: COLORS } = useTheme()
  const styles = makeStyles(COLORS)
  const [busy, setBusy] = useState(false)
  // Only an upload can be removed; the website headshot stays as the fallback.
  const uploaded = !!photoUrl?.startsWith("/api/pm-photo/")

  async function upload(source: "library" | "camera") {
    const perm = source === "camera"
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!perm.granted) {
      Alert.alert("Permission needed", source === "camera" ? "Allow camera access in Settings to take a photo." : "Allow photo access in Settings to choose a photo.")
      return
    }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 1 }
    const picked = source === "camera" ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts)
    if (picked.canceled || !picked.assets?.[0]) return
    setBusy(true)
    try {
      // Shrink to 512px wide JPEG before upload so photos stay small.
      const ref = await ImageManipulator.manipulate(picked.assets[0].uri).resize({ width: 512 }).renderAsync()
      const out = await ref.saveAsync({ compress: 0.8, format: SaveFormat.JPEG, base64: true })
      const { data, error } = await authClient.$fetch(`${API_BASE}/api/portal/photo`, {
        method: "POST",
        body: { mime: "image/jpeg", base64: out.base64 },
      })
      if (error) throw new Error((error as any)?.message ?? (error as any)?.statusText ?? "Upload failed")
      onChange((data as any)?.photoUrl ?? null)
    } catch (e) {
      Alert.alert("Couldn't update photo", e instanceof Error ? e.message : "Please try again.")
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    setBusy(true)
    try {
      const { data, error } = await authClient.$fetch(`${API_BASE}/api/portal/photo`, { method: "DELETE" })
      if (error) throw new Error("Remove failed")
      onChange((data as any)?.photoUrl ?? null)
    } catch {
      Alert.alert("Couldn't remove photo", "Please try again.")
    } finally {
      setBusy(false)
    }
  }

  function press() {
    const options = ["Take Photo", "Choose from Library", ...(uploaded ? ["Remove Photo"] : []), "Cancel"]
    const run = (i: number) => {
      if (options[i] === "Take Photo") upload("camera")
      else if (options[i] === "Choose from Library") upload("library")
      else if (options[i] === "Remove Photo") remove()
    }
    const message = "Dancers see this photo when they book."
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        { message, options, cancelButtonIndex: options.length - 1, destructiveButtonIndex: uploaded ? options.indexOf("Remove Photo") : undefined },
        run,
      )
    } else {
      Alert.alert("Profile photo", message, options.map((o, i) => ({ text: o, style: o === "Cancel" ? "cancel" : o === "Remove Photo" ? "destructive" : "default", onPress: () => run(i) })))
    }
  }

  const avatar = (
    <View>
      {photoUrl ? (
        <Image source={{ uri: `${API_BASE}${photoUrl}` }} style={styles.avatar} />
      ) : (
        <View style={styles.avatar}><Text style={styles.avatarText}>{initials(name)}</Text></View>
      )}
      {canEdit && (
        <View style={styles.badge}>
          {busy ? <ActivityIndicator size="small" color="#ffffff" /> : <Camera size={14} color="#ffffff" />}
        </View>
      )}
    </View>
  )
  return canEdit ? (
    <TouchableOpacity onPress={press} disabled={busy} activeOpacity={0.8} accessibilityLabel="Change profile photo">{avatar}</TouchableOpacity>
  ) : avatar
}

function makeStyles(COLORS: ReturnType<typeof useTheme>["colors"]) {
  return StyleSheet.create({
    avatar: { width: 80, height: 80, borderRadius: 40, backgroundColor: COLORS.pinkLight, justifyContent: "center", alignItems: "center" },
    avatarText: { fontSize: 28, fontWeight: "700", color: COLORS.primary },
    badge: { position: "absolute", right: -2, bottom: -2, width: 28, height: 28, borderRadius: 14, backgroundColor: COLORS.primary, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: COLORS.background },
  })
}
