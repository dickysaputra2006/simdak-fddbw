import { NextResponse } from "next/server";
import { searchDocumentsQuerySchema } from "@/features/documents/schemas";
import { authorize } from "@/lib/authz/authorize";
import { getServerCurrentUser, isAuthenticatedUser } from "@/features/auth/session";
import { getDocumentRepository } from "@/lib/repository";
import { enforceRateLimitResponse } from "@/lib/security/rate-limit";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const parsedQuery = searchDocumentsQuerySchema.safeParse({
    q: url.searchParams.get("q") ?? "",
    prodiId: url.searchParams.get("prodiId")?.trim() || undefined,
  });
  const query = parsedQuery.success ? parsedQuery.data.q : "";
  const prodiParam = parsedQuery.success ? parsedQuery.data.prodiId : undefined;

  const user = await getServerCurrentUser();
  const explicitProdi =
    prodiParam || (user.role === "OPERATOR_PRODI" ? user.prodiId || "TI" : undefined);

  const decision = authorize(
    user,
    "VIEW_DOCUMENTS",
    explicitProdi ? { prodiId: explicitProdi } : undefined,
  );
  if (!decision.allowed) {
    return NextResponse.json(
      { error: decision.reason ?? "Anda tidak memiliki izin mencari dokumen." },
      { status: 403 },
    );
  }

  const rateErr = enforceRateLimitResponse(
    request,
    "search",
    isAuthenticatedUser(user) ? user.userId : undefined,
  );
  if (rateErr) {
    return rateErr;
  }

  if (query.length < 2) {
    return NextResponse.json({ documents: [], criteria: [] });
  }

  const repo = getDocumentRepository();
  let allDocs: Array<{
    docId: string;
    namaDokumen: string;
    kriteriaId: string;
    subkriteriaId: string;
    status: string;
  }> = [];
  let criteriaList: Array<{ kriteriaId: string; nama: string }> = [];

  if (explicitProdi) {
    const [docsPage, prodiCriteria] = await Promise.all([
      repo.listDocuments({
        prodiId: explicitProdi,
        search: query,
        page: 1,
        pageSize: 10,
      }),
      repo.listCriteria(explicitProdi),
    ]);
    allDocs = docsPage.items;
    criteriaList = prodiCriteria;
  } else {
    const activeProdis = (await repo.listProdi()).filter((p) => p.aktif);
    const firstProdiId = activeProdis[0]?.prodiId ?? "TI";
    const [docPages, sharedCriteria] = await Promise.all([
      Promise.all(
        activeProdis.map((prodi) =>
          repo.listDocuments({
            prodiId: prodi.prodiId,
            search: query,
            page: 1,
            pageSize: 10,
          }),
        ),
      ),
      repo.listCriteria(firstProdiId),
    ]);
    allDocs = docPages.flatMap((p) => p.items).slice(0, 10);
    criteriaList = sharedCriteria;
  }

  const lowerQuery = query.toLowerCase();
  const matchingCriteria = criteriaList
    .filter(
      (k) =>
        k.kriteriaId.toLowerCase().includes(lowerQuery) ||
        k.nama.toLowerCase().includes(lowerQuery),
    )
    .slice(0, 5)
    .map((k) => ({
      kriteriaId: k.kriteriaId,
      nama: k.nama,
    }));

  const documents = allDocs.map((doc) => ({
    docId: doc.docId,
    namaDokumen: doc.namaDokumen,
    kriteriaId: doc.kriteriaId,
    subkriteriaId: doc.subkriteriaId,
    status: doc.status,
  }));

  return NextResponse.json({
    documents,
    criteria: matchingCriteria,
  });
}
