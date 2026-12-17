import { Sparkles } from "lucide-react";
import { ChatPanel } from "@/components/ChatPanel";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "AI Assistant – Principals Connect AI" };

const SUGGESTIONS = [
  "Find an experienced mathematics teacher for my CBSE school.",
  "Find principal vacancies in Dubai with accommodation.",
  "Compare five school ERP providers.",
  "Find an international school interested in a student exchange programme.",
  "Organise a NASA educational tour for 30 students.",
  "Find competitive examinations for Grade 8 students.",
  "Prepare a teacher performance evaluation report.",
  "Recommend AI tools to improve school administration.",
];

export default async function AssistantPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  return (
    <>
      <PageHeader icon={Sparkles} accent="bg-gold-500" title="AI Assistant"
        subtitle="Powered by Google Gemini. It searches members, jobs, vendors, schools and programmes on the platform to match your requirement." />
      <ChatPanel channel="assistant" suggestions={SUGGESTIONS} initialQuery={q?.slice(0, 1000)}
        placeholder="Type or speak a requirement…" emptyTitle="How can I help your school today?" />
    </>
  );
}
