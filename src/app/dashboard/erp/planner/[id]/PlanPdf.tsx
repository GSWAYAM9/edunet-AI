import { Document, Font, Image, Page, StyleSheet, Text, View, pdf } from "@react-pdf/renderer";
import { planMeta, type PlanDoc } from "./plan-doc";

const NAVY = "#06305e", GREEN = "#0b8fd8", MUTED = "#5d6f86", LINE = "#d8e4f2", PAPER = "#f2f7fd";
let fontsReady = false;

function registerFonts(origin: string) {
  if (fontsReady) return;
  Font.register({ family: "Noto Sans", fonts: [{ src: `${origin}/fonts/NotoSans-Regular.ttf` }, { src: `${origin}/fonts/NotoSans-Bold.ttf`, fontWeight: 700 }] });
  Font.register({ family: "Noto Sans Devanagari", fonts: [{ src: `${origin}/fonts/NotoSansDevanagari-Regular.ttf` }, { src: `${origin}/fonts/NotoSansDevanagari-Bold.ttf`, fontWeight: 700 }] });
  Font.registerHyphenationCallback((w) => [w]);
  fontsReady = true;
}

const st = StyleSheet.create({
  page: { paddingTop: 34, paddingBottom: 44, paddingHorizontal: 34, fontFamily: ["Noto Sans", "Noto Sans Devanagari"] as unknown as string, fontSize: 9, color: NAVY, lineHeight: 1.35 },
  band: { backgroundColor: NAVY, color: "white", borderRadius: 6, padding: 18, marginBottom: 16 },
  kicker: { color: "#9fd8fb", fontSize: 7.5, fontWeight: 700, letterSpacing: 1.2, textTransform: "uppercase" },
  title: { fontSize: 18, fontWeight: 700, marginTop: 5, lineHeight: 1.2 },
  metaRow: { flexDirection: "row", flexWrap: "wrap", marginTop: 10 },
  metaCell: { width: "33.33%", marginTop: 6, paddingRight: 8 },
  metaK: { color: "#a9b4bf", fontSize: 7.5 },
  metaV: { fontSize: 9, fontWeight: 700 },
  h2: { fontSize: 12.5, fontWeight: 700, marginTop: 14, marginBottom: 7, color: NAVY },
  p: { fontSize: 9.5, color: "#334352" },
  bulletRow: { flexDirection: "row", marginTop: 3 },
  dot: { width: 3.5, height: 3.5, borderRadius: 2, backgroundColor: GREEN, marginTop: 4.5, marginRight: 6 },
  table: { borderWidth: 0.7, borderColor: LINE, borderRadius: 4 },
  tr: { flexDirection: "row", borderTopWidth: 0.7, borderColor: LINE },
  th: { backgroundColor: PAPER, flexDirection: "row" },
  thText: { fontSize: 7, fontWeight: 700, color: MUTED, textTransform: "uppercase", letterSpacing: 0.4 },
  cell: { padding: 5, fontSize: 8.2 },
  small: { fontSize: 7.3, color: MUTED },
  unitTag: { fontSize: 7.3, color: GREEN, fontWeight: 700 },
  lesson: { borderWidth: 0.7, borderColor: LINE, borderRadius: 5, marginBottom: 10 },
  lessonHead: { backgroundColor: PAPER, flexDirection: "row", justifyContent: "space-between", paddingVertical: 6, paddingHorizontal: 10, borderBottomWidth: 0.7, borderColor: LINE },
  mini: { fontSize: 7, fontWeight: 700, color: MUTED, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 2 },
  footer: { position: "absolute", bottom: 18, left: 34, right: 34, flexDirection: "row", justifyContent: "space-between", fontSize: 7, color: MUTED },
});

function Bullets({ items }: { items: string[] }) {
  return <View>{items.map((t, i) => <View key={i} style={st.bulletRow} wrap={false}><View style={st.dot} /><Text style={{ flex: 1 }}>{t}</Text></View>)}</View>;
}

type Col = { label: string; w: number };
function Table({ cols, rows }: { cols: Col[]; rows: (string | { main: string; sub?: string; tag?: string; bold?: boolean })[][] }) {
  return (
    <View style={st.table}>
      <View style={st.th} fixed>
        {cols.map((c) => <View key={c.label} style={[st.cell, { width: `${c.w}%` }]}><Text style={st.thText}>{c.label}</Text></View>)}
      </View>
      {rows.map((r, i) => (
        <View key={i} style={st.tr} wrap={false}>
          {r.map((c, j) => (
            <View key={j} style={[st.cell, { width: `${cols[j].w}%` }]}>
              {typeof c === "string" ? <Text>{c}</Text> : (
                <>
                  {c.tag ? <Text style={st.unitTag}>{c.tag}</Text> : null}
                  <Text style={c.bold ? { fontWeight: 700 } : undefined}>{c.main}</Text>
                  {c.sub ? <Text style={st.small}>{c.sub}</Text> : null}
                </>
              )}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

function PlanDocument({ doc, origin }: { doc: PlanDoc; origin: string }) {
  const { plan, params: p } = doc;
  const created = new Date(doc.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  return (
    <Document title={doc.title} author={doc.author} subject={`${p.subject} – ${p.grade}`} creator="EduConnect Academic Planner" producer="EduConnect">
      <Page size="A4" style={st.page} wrap>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            {/* eslint-disable-next-line jsx-a11y/alt-text */}
            <Image src={`${origin}/educonnect-mark.png`} style={{ height: 20, width: 20, marginRight: 5 }} />
            <Text style={{ fontSize: 12, fontWeight: 700, color: NAVY, letterSpacing: 0.4 }}>EDU<Text style={{ color: "#0164d0" }}>CONNECT</Text></Text>
          </View>
          <Text style={st.small}>{doc.school}</Text>
        </View>
        <View style={st.band}>
          <Text style={st.kicker}>{p.kind === "lessons" ? "Lesson plans" : "Scheme of work"}{doc.school ? ` · ${doc.school}` : ""}</Text>
          <Text style={st.title}>{plan.title}</Text>
          <View style={st.metaRow}>
            {planMeta(doc).map(([k, v]) => <View key={k} style={st.metaCell}><Text style={st.metaK}>{k}</Text><Text style={st.metaV}>{v}</Text></View>)}
          </View>
        </View>

        {plan.overview ? <><Text style={st.h2}>Overview</Text><Text style={st.p}>{plan.overview}</Text></> : null}
        {plan.goals.length ? <View style={{ marginTop: 6 }}><Bullets items={plan.goals} /></View> : null}

        {plan.units.length ? (
          <View>
            <Text style={st.h2} minPresenceAhead={60}>Units</Text>
            <Table cols={[{ label: "#", w: 5 }, { label: "Unit", w: 22 }, { label: "Periods", w: 9 }, { label: "Topics", w: 32 }, { label: "Learning outcomes", w: 32 }]}
              rows={plan.units.map((u, i) => [String(i + 1), { main: u.name, bold: true }, String(u.periods || "—"), u.topics.join(", "), u.outcomes.map((o) => `• ${o}`).join("\n")])} />
          </View>
        ) : null}

        {plan.schedule.length ? (
          <View>
            <Text style={st.h2} minPresenceAhead={60}>{plan.schedule[0].label.startsWith("Week") ? "Week-by-week schedule" : "Month-by-month schedule"}</Text>
            <Table cols={[{ label: "When", w: 12 }, { label: "Unit & topics", w: 20 }, { label: "Objectives", w: 19 }, { label: "Activities", w: 19 }, { label: "Assessment", w: 15 }, { label: "Homework", w: 15 }]}
              rows={plan.schedule.map((s) => [{ main: s.label, sub: s.dates, bold: true }, { main: s.topics, tag: s.unit }, s.objectives, s.activities, s.assessment, s.homework])} />
          </View>
        ) : null}

        {plan.assessments.length ? (
          <View>
            <Text style={st.h2} minPresenceAhead={60}>Assessment plan</Text>
            <Table cols={[{ label: "Assessment", w: 24 }, { label: "When", w: 16 }, { label: "Type", w: 16 }, { label: "Weightage", w: 12 }, { label: "Covers", w: 32 }]}
              rows={plan.assessments.map((a) => [{ main: a.name, bold: true }, a.when, a.type, a.weightage, a.covers])} />
          </View>
        ) : null}

        {plan.lessons.length ? (
          <View>
            <Text style={st.h2} minPresenceAhead={80}>{p.kind === "lessons" ? "Lesson plans" : "Sample lesson plans"}</Text>
            {plan.lessons.map((l, i) => (
              <View key={i} style={st.lesson}>
                <View style={st.lessonHead} wrap={false}>
                  <Text style={{ fontWeight: 700, fontSize: 10, flex: 1 }}>Lesson {i + 1}: {l.title}</Text>
                  <Text style={st.small}>{l.duration}</Text>
                </View>
                <View style={{ padding: 9 }}>
                  <View wrap={false} style={{ marginBottom: 6 }}>
                    <Text style={st.mini}>Objectives</Text><Bullets items={l.objectives} />
                  </View>
                  {l.materials.length ? <View wrap={false} style={{ marginBottom: 6 }}><Text style={st.mini}>Materials</Text><Text>{l.materials.join(", ")}</Text></View> : null}
                  <Text style={st.mini}>Lesson flow</Text>
                  {l.steps.map((s, j) => (
                    <View key={j} style={{ flexDirection: "row", borderTopWidth: j ? 0.5 : 0, borderColor: LINE, paddingVertical: 3.5 }} wrap={false}>
                      <View style={{ width: "22%", paddingRight: 6 }}><Text style={{ fontWeight: 700 }}>{s.phase}</Text><Text style={st.small}>{s.minutes} min</Text></View>
                      <Text style={{ width: "78%" }}>{s.activity}</Text>
                    </View>
                  ))}
                  <View style={{ flexDirection: "row", marginTop: 6 }} wrap={false}>
                    {[["Check for understanding", l.assessment], ["Homework", l.homework], ["Differentiation", l.differentiation]].filter(([, v]) => v).map(([k, v]) => (
                      <View key={k} style={{ flex: 1, paddingRight: 8 }}><Text style={st.mini}>{k}</Text><Text>{v}</Text></View>
                    ))}
                  </View>
                </View>
              </View>
            ))}
          </View>
        ) : null}

        {plan.resources.length ? <View wrap={false}><Text style={st.h2}>Resources</Text><Bullets items={plan.resources} /></View> : null}

        <View style={st.footer} fixed>
          <Text>{doc.title} · Prepared by {doc.author}, {created} · EduConnect Academic Planner</Text>
          <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

export async function renderPlanPdf(doc: PlanDoc, origin: string) {
  registerFonts(origin);
  return pdf(<PlanDocument doc={doc} origin={origin} />).toBlob();
}
