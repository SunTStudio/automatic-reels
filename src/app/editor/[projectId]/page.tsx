import { ReelEditor } from "@/components/ReelEditor";

export default async function EditorPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  return <ReelEditor initialProjectId={decodeURIComponent(projectId)} />;
}

