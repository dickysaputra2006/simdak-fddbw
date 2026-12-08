import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DocumentDetailView } from "@/features/documents/components/DocumentDetailView";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { ForbiddenState } from "@/components/ui/StateViews";
import { authorize } from "@/lib/authz/authorize";
import { getServerCurrentUser } from "@/features/auth/session";
import { getDocumentRepository } from "@/lib/repository";
import { STRINGS_ID } from "@/lib/strings.id";

export const dynamic = "force-dynamic";

export interface DocDetailPageProps {
  params: Promise<{ docId: string }>;
}

export async function generateMetadata({ params }: DocDetailPageProps): Promise<Metadata> {
  const { docId } = await params;
  return {
    title: `${docId} — ${STRINGS_ID.documentDetail.headerTitle} | ${STRINGS_ID.app.shortName}`,
  };
}

export default async function DokumenDetailPage({ params }: DocDetailPageProps) {
  const { docId } = await params;
  const repo = getDocumentRepository();
  const detail = await repo.getDocument(docId);

  if (!detail) {
    notFound();
  }

  const user = await getServerCurrentUser();
  const decision = authorize(user, "VIEW_DOCUMENTS", {
    prodiId: detail.doc.prodiId,
    docStatus: detail.doc.status,
  });

  if (!decision.allowed) {
    return <ForbiddenState />;
  }

  const maskedDetail =
    user.role === "SUPER_ADMIN" || !detail.verifications
      ? detail
      : {
          ...detail,
          verifications: detail.verifications.map((vote) => ({
            ...vote,
            userId: "",
            userNama: "",
          })),
        };

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4">
      <Breadcrumb
        items={[
          { label: STRINGS_ID.sidebarMenu.dokumenSaya, href: "/dokumen" },
          { label: detail.doc.docId },
        ]}
      />
      <DocumentDetailView initialDetail={maskedDetail} />
    </div>
  );
}
