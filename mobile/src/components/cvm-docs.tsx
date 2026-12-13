import { useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { T } from "@/components/text";
import { Pill } from "@/components/ui";
import { CVM_SOURCE, cvmCategory, fmtIsoDay, type CvmDocument } from "@/lib/shared";
import { radius, usePalette } from "@/theme";

/** Um documento à CVM: categoria, assunto e data; toque abre o resumo e o link do PDF. */
export function CvmDocItem({ d, showCode = false }: { d: CvmDocument; showCode?: boolean }) {
  const p = usePalette();
  const [open, setOpen] = useState(false);
  const cat = cvmCategory(d.categoria);
  return (
    <View style={{ gap: 6 }}>
      <Pressable onPress={() => setOpen((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={{ gap: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <T mono size={11} color="muted">{fmtIsoDay(d.data_entrega)}</T>
          {showCode ? <T mono size={12} w={600}>{d.codigos.join("/")}</T> : null}
          <Pill tone={cat.tone} size="sm">{cat.label}</Pill>
        </View>
        <T size={13} lh={1.4}>{d.assunto ?? d.empresa ?? ""}</T>
        <T size={11} color="muted">{open ? "Fechar resumo" : "Ver resumo"}</T>
      </Pressable>
      {open ? (
        <View style={{ backgroundColor: p.surface2, borderRadius: radius.nav, padding: 10, gap: 8 }}>
          <T size={13} lh={1.5}>{d.resumo ?? "Sem resumo: o PDF não pôde ser lido automaticamente (ex.: documento escaneado)."}</T>
          <Pressable onPress={() => void Linking.openURL(d.link)} accessibilityRole="link" hitSlop={8}>
            <T size={12} w={600} style={{ textDecorationLine: "underline" }}>Ver documento na CVM</T>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

/** Lista de documentos com a nota de fonte. */
export function CvmDocList({ docs, showCode = false, empty = "Nenhum fato relevante ou comunicado no período." }: { docs: CvmDocument[]; showCode?: boolean; empty?: string }) {
  const p = usePalette();
  if (docs.length === 0) return <T size={13} color="muted">{empty}</T>;
  return (
    <View style={{ gap: 10 }}>
      {docs.map((d, i) => (
        <View key={`${d.protocolo}-${d.versao}`} style={i > 0 ? { borderTopWidth: 1, borderTopColor: p.line, paddingTop: 10 } : undefined}>
          <CvmDocItem d={d} showCode={showCode} />
        </View>
      ))}
      <T size={11} color="muted">{CVM_SOURCE}</T>
    </View>
  );
}
