import { View, Image } from "react-native"
import { GraduationCap } from "lucide-react-native"
import { useColors } from "@/lib/theme-context"
import { getUniversityColor } from "@/lib/university-colors"
import { getUniversityLogo } from "@/lib/university-logos"

export function SchoolLogo({ name, size }: { name: string; size: number }) {
  const COLORS = useColors()
  const logo = getUniversityLogo(name)
  const color = name ? getUniversityColor(name).bg : COLORS.plum
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: "#ffffff", borderWidth: 1.5, borderColor: color, alignItems: "center", justifyContent: "center" }}>
      {logo
        ? <Image source={logo} style={{ width: size * 0.7, height: size * 0.7 }} resizeMode="contain" />
        : <GraduationCap size={size * 0.6} color={color} />}
    </View>
  )
}
