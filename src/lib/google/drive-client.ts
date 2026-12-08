import crypto from "node:crypto";
import { Readable } from "node:stream";
import { google } from "googleapis";
import type { AllowedMimeType } from "@/lib/domain/types";
import {
  GOOGLE_FILE_TRANSFER_TIMEOUT_MS,
  GOOGLE_WRITE_TIMEOUT_MS,
  withExponentialBackoff,
  type BackoffOptions,
} from "./backoff";
import { GOOGLE_API_SCOPES, type GoogleIntegrationConfig } from "./config";

/**
 * Ukuran kelipatan wajib protokol Resumable Upload Google Drive v3: 256 KiB (262.144 byte).
 * Setiap potongan (chunk) selain potongan terakhir wajib kelipatan 262.144 byte.
 */
export const DRIVE_RESUMABLE_QUANTUM_BYTES = 256 * 1024; // 262.144 byte
export const DEFAULT_RESUMABLE_CHUNK_BYTES = DRIVE_RESUMABLE_QUANTUM_BYTES * 4; // 1 MiB

export interface ResumableChunkDescriptor {
  chunkIndex: number;
  startByte: number;
  endByteInclusive: number;
  totalBytes: number;
  contentRangeHeader: string;
  data: Uint8Array;
}

export interface DriveFileDownloaded {
  fileId: string;
  name: string;
  mimeType: string;
  content: Uint8Array;
}

export interface DriveTransport {
  findFolder(parentId: string, folderName: string): Promise<string | null>;
  createFolder(parentId: string, folderName: string): Promise<string>;
  initiateResumableUpload(params: {
    parentId: string;
    fileName: string;
    mimeType: AllowedMimeType;
    totalBytes: number;
    description: string;
  }): Promise<{ sessionUri: string }>;
  uploadResumableChunk(
    sessionUri: string,
    chunk: ResumableChunkDescriptor,
  ): Promise<{ completed: boolean; driveFileId?: string }>;
  downloadFile(driveFileId: string): Promise<DriveFileDownloaded>;
}

/**
 * Membentuk nama berkas standar unggahan: `{doc_id}_v{n}_{slug}.{ext}`
 */
export function buildStandardDriveFileName(
  docId: string,
  nomorVersi: number,
  namaDokumenOrBerkas: string,
  mimeType: AllowedMimeType,
): string {
  const ext =
    mimeType === "application/pdf"
      ? "pdf"
      : mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        ? "docx"
        : "xlsx";

  const withoutExt = namaDokumenOrBerkas.replace(/\.(pdf|docx|xlsx)$/i, "");
  const withoutPrefix = withoutExt.replace(new RegExp(`^${docId}[_-]v\\d+[_-]?`, "i"), "");

  const slug =
    withoutPrefix
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "dokumen";

  return `${docId}_v${nomorVersi}_${slug}.${ext}`;
}

export function computeSha256Hex(content: Uint8Array | string): string {
  return crypto.createHash("sha256").update(content).digest("hex");
}

/**
 * Memecah konten biner menjadi potongan (chunks) yang mematuhi aturan kelipatan 256 KiB
 * pada protokol Resumable Upload Google Drive v3.
 */
export function splitIntoResumableChunks(
  content: Uint8Array,
  chunkSizeBytes = DEFAULT_RESUMABLE_CHUNK_BYTES,
): ResumableChunkDescriptor[] {
  if (chunkSizeBytes <= 0 || chunkSizeBytes % DRIVE_RESUMABLE_QUANTUM_BYTES !== 0) {
    throw new Error(
      `Ukuran chunk resumable (${chunkSizeBytes}) wajib kelipatan 256 KiB (${DRIVE_RESUMABLE_QUANTUM_BYTES} byte).`,
    );
  }

  const totalBytes = content.byteLength;
  if (totalBytes === 0) {
    return [
      {
        chunkIndex: 0,
        startByte: 0,
        endByteInclusive: 0,
        totalBytes: 0,
        contentRangeHeader: "bytes */0",
        data: new Uint8Array(0),
      },
    ];
  }

  const chunks: ResumableChunkDescriptor[] = [];
  let offset = 0;
  let chunkIndex = 0;

  while (offset < totalBytes) {
    const endExclusive = Math.min(offset + chunkSizeBytes, totalBytes);
    const slice = content.subarray(offset, endExclusive);
    const startByte = offset;
    const endByteInclusive = endExclusive - 1;

    chunks.push({
      chunkIndex,
      startByte,
      endByteInclusive,
      totalBytes,
      contentRangeHeader: `bytes ${startByte}-${endByteInclusive}/${totalBytes}`,
      data: slice,
    });

    offset = endExclusive;
    chunkIndex += 1;
  }

  return chunks;
}

export function createGoogleAuthClient(config: GoogleIntegrationConfig) {
  if (config.driveAuthMode === "oauth") {
    const oauth2 = new google.auth.OAuth2(config.oauthClientId, config.oauthClientSecret);
    oauth2.setCredentials({
      refresh_token: config.oauthRefreshToken,
    });
    return oauth2;
  }

  return new google.auth.JWT({
    email: config.serviceAccountEmail,
    key: config.serviceAccountPrivateKey,
    scopes: [...GOOGLE_API_SCOPES.serviceAccount],
  });
}

export class GoogleApisDriveTransport implements DriveTransport {
  private readonly config: GoogleIntegrationConfig;
  private authClient: ReturnType<typeof createGoogleAuthClient> | null = null;
  private driveClient: ReturnType<typeof google.drive> | null = null;

  constructor(config: GoogleIntegrationConfig) {
    this.config = config;
  }

  private getAuthClient() {
    if (!this.authClient) {
      this.authClient = createGoogleAuthClient(this.config);
    }
    return this.authClient;
  }

  private getDriveClient() {
    if (!this.driveClient) {
      this.driveClient = google.drive({ version: "v3", auth: this.getAuthClient() });
    }
    return this.driveClient;
  }

  async findFolder(parentId: string, folderName: string): Promise<string | null> {
    const drive = this.getDriveClient();
    const escapedName = folderName.replace(/'/g, "\\'");
    const q = `'${parentId}' in parents and mimeType = 'application/vnd.google-apps.folder' and name = '${escapedName}' and trashed = false`;

    const res = await drive.files.list({
      q,
      fields: "files(id, name)",
      pageSize: 1,
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
    });

    return res.data.files?.[0]?.id ?? null;
  }

  async createFolder(parentId: string, folderName: string): Promise<string> {
    const drive = this.getDriveClient();
    const res = await drive.files.create({
      supportsAllDrives: true,
      fields: "id",
      requestBody: {
        name: folderName,
        mimeType: "application/vnd.google-apps.folder",
        parents: [parentId],
      },
    });

    if (!res.data.id) {
      throw new Error(`Gagal membuat folder Drive "${folderName}".`);
    }
    return res.data.id;
  }

  async initiateResumableUpload(params: {
    parentId: string;
    fileName: string;
    mimeType: AllowedMimeType;
    totalBytes: number;
    description: string;
  }): Promise<{ sessionUri: string }> {
    const auth = this.getAuthClient();
    const tokenResponse = await auth.getAccessToken();
    const accessToken = typeof tokenResponse === "string" ? tokenResponse : tokenResponse?.token;

    if (!accessToken) {
      throw new Error("Gagal memperoleh token akses Google Drive untuk sesi resumable upload.");
    }

    const initUrl =
      "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true";
    const response = await fetch(initUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Type": params.mimeType,
        "X-Upload-Content-Length": String(params.totalBytes),
      },
      body: JSON.stringify({
        name: params.fileName,
        mimeType: params.mimeType,
        parents: [params.parentId],
        description: params.description,
      }),
    });

    if (!response.ok) {
      throw new Error(`Gagal memulai sesi resumable upload Drive (HTTP ${response.status}).`);
    }

    const sessionUri = response.headers.get("location");
    if (!sessionUri) {
      throw new Error("Header Location tidak ditemukan pada respons inisiasi resumable upload.");
    }

    return { sessionUri };
  }

  async uploadResumableChunk(
    sessionUri: string,
    chunk: ResumableChunkDescriptor,
  ): Promise<{ completed: boolean; driveFileId?: string }> {
    if (sessionUri.startsWith("direct://")) {
      const drive = this.getDriveClient();
      const parsed = new URL(sessionUri);
      const parentId = parsed.searchParams.get("parentId") ?? this.config.driveRootFolderId;
      const fileName = parsed.searchParams.get("fileName") ?? "dokumen.pdf";
      const mimeType = parsed.searchParams.get("mimeType") ?? "application/pdf";

      const res = await drive.files.create({
        supportsAllDrives: true,
        fields: "id",
        requestBody: {
          name: fileName,
          parents: [parentId],
        },
        media: {
          mimeType,
          body: Readable.from(Buffer.from(chunk.data)),
        },
      });
      return { completed: true, driveFileId: res.data.id ?? undefined };
    }

    const response = await fetch(sessionUri, {
      method: "PUT",
      headers: {
        "Content-Length": String(chunk.data.byteLength),
        "Content-Range": chunk.contentRangeHeader,
      },
      body: Buffer.from(chunk.data),
    });

    if (response.status === 308) {
      return { completed: false };
    }

    if (response.ok) {
      const payload = (await response.json()) as { id?: string };
      return { completed: true, driveFileId: payload.id };
    }

    const errorStatus = new Error(
      `Gagal mengunggah potongan berkas ke Google Drive (HTTP ${response.status}).`,
    ) as Error & { status?: number };
    errorStatus.status = response.status;
    throw errorStatus;
  }

  async downloadFile(driveFileId: string): Promise<DriveFileDownloaded> {
    const drive = this.getDriveClient();
    const meta = await drive.files.get({
      fileId: driveFileId,
      supportsAllDrives: true,
      fields: "id, name, mimeType",
    });

    const media = await drive.files.get(
      {
        fileId: driveFileId,
        supportsAllDrives: true,
        alt: "media",
      },
      { responseType: "arraybuffer" },
    );

    const buffer =
      media.data instanceof ArrayBuffer
        ? new Uint8Array(media.data)
        : Buffer.isBuffer(media.data)
          ? new Uint8Array(media.data)
          : new Uint8Array(0);

    return {
      fileId: driveFileId,
      name: meta.data.name ?? `${driveFileId}.pdf`,
      mimeType: meta.data.mimeType ?? "application/pdf",
      content: buffer,
    };
  }
}

export interface DriveServiceOptions {
  rootFolderId: string;
  transport: DriveTransport;
  chunkSizeBytes?: number;
  backoffOptions?: BackoffOptions;
}

/**
 * Layanan Google Drive yang menangani pembuatan hierarki folder idempoten,
 * pencatatan cache ID folder, pengunggahan berkas resumable (256 KiB aligned),
 * dan pengunduhan berkas pratinjau lewat server.
 */
export class DriveService {
  private readonly rootFolderId: string;
  private readonly transport: DriveTransport;
  private readonly chunkSizeBytes: number;
  private readonly backoffOptions: BackoffOptions;
  private readonly folderCache = new Map<string, string>();

  constructor(options: DriveServiceOptions) {
    this.rootFolderId = options.rootFolderId;
    this.transport = options.transport;
    this.chunkSizeBytes = options.chunkSizeBytes ?? DEFAULT_RESUMABLE_CHUNK_BYTES;
    this.backoffOptions = options.backoffOptions ?? {};
  }

  private async ensureChildFolder(parentId: string, folderName: string): Promise<string> {
    const cacheKey = `${parentId}::${folderName}`;
    const cached = this.folderCache.get(cacheKey);
    if (cached) {
      return cached;
    }

    const existingId = await withExponentialBackoff(
      () => this.transport.findFolder(parentId, folderName),
      this.backoffOptions,
    );
    if (existingId) {
      this.folderCache.set(cacheKey, existingId);
      return existingId;
    }

    const createdId = await withExponentialBackoff(
      () => this.transport.createFolder(parentId, folderName),
      {
        ...this.backoffOptions,
        timeoutMs: this.backoffOptions.timeoutMs ?? GOOGLE_WRITE_TIMEOUT_MS,
        idempotent: false,
      },
    );
    this.folderCache.set(cacheKey, createdId);
    return createdId;
  }

  /**
   * Memastikan struktur folder `FDDBW - SIMDAK / Prodi <ID> / <Kriteria> / <Subkriteria>` tersedia
   * secara idempoten (cari dulu, baru buat) dan mengembalikan ID folder subkriteria.
   */
  async ensureSubcriterionFolder(params: {
    prodiFolderLabel: string;
    kriteriaFolderLabel: string;
    subkriteriaFolderLabel: string;
  }): Promise<string> {
    const prodiFolderId = await this.ensureChildFolder(this.rootFolderId, params.prodiFolderLabel);
    const kriteriaFolderId = await this.ensureChildFolder(
      prodiFolderId,
      params.kriteriaFolderLabel,
    );
    return this.ensureChildFolder(kriteriaFolderId, params.subkriteriaFolderLabel);
  }

  /**
   * Mengunggah berkas versi baru ke folder subkriteria menggunakan protokol Resumable Upload.
   * Berkas versi baru disimpan sebagai berkas baru tanpa menimpa versi sebelumnya.
   */
  async uploadVersionResumable(params: {
    prodiFolderLabel: string;
    kriteriaFolderLabel: string;
    subkriteriaFolderLabel: string;
    docId: string;
    nomorVersi: number;
    namaDokumenOrBerkas: string;
    mimeType: AllowedMimeType;
    content: Uint8Array;
    description: string;
  }): Promise<{
    driveFileId: string;
    standardizedFileName: string;
    sha256: string;
    chunksUploaded: number;
    parentFolderId: string;
  }> {
    const parentFolderId = await this.ensureSubcriterionFolder({
      prodiFolderLabel: params.prodiFolderLabel,
      kriteriaFolderLabel: params.kriteriaFolderLabel,
      subkriteriaFolderLabel: params.subkriteriaFolderLabel,
    });

    const standardizedFileName = buildStandardDriveFileName(
      params.docId,
      params.nomorVersi,
      params.namaDokumenOrBerkas,
      params.mimeType,
    );
    const sha256 = computeSha256Hex(params.content);
    const chunks = splitIntoResumableChunks(params.content, this.chunkSizeBytes);

    const { sessionUri } = await withExponentialBackoff(
      () =>
        this.transport.initiateResumableUpload({
          parentId: parentFolderId,
          fileName: standardizedFileName,
          mimeType: params.mimeType,
          totalBytes: params.content.byteLength,
          description: params.description,
        }),
      {
        ...this.backoffOptions,
        timeoutMs: this.backoffOptions.timeoutMs ?? GOOGLE_WRITE_TIMEOUT_MS,
        idempotent: false,
      },
    );

    let finalDriveFileId: string | undefined;

    for (const chunk of chunks) {
      const res = await withExponentialBackoff(
        () => this.transport.uploadResumableChunk(sessionUri, chunk),
        {
          ...this.backoffOptions,
          timeoutMs: this.backoffOptions.timeoutMs ?? GOOGLE_FILE_TRANSFER_TIMEOUT_MS,
          idempotent: !sessionUri.startsWith("direct://"),
        },
      );
      if (res.completed && res.driveFileId) {
        finalDriveFileId = res.driveFileId;
      }
    }

    if (!finalDriveFileId) {
      throw new Error(
        `Sesi resumable upload selesai tetapi Google Drive tidak mengembalikan ID berkas untuk ${standardizedFileName}.`,
      );
    }

    return {
      driveFileId: finalDriveFileId,
      standardizedFileName,
      sha256,
      chunksUploaded: chunks.length,
      parentFolderId,
    };
  }

  async downloadFile(driveFileId: string): Promise<DriveFileDownloaded> {
    return withExponentialBackoff(() => this.transport.downloadFile(driveFileId), {
      ...this.backoffOptions,
      timeoutMs: this.backoffOptions.timeoutMs ?? GOOGLE_FILE_TRANSFER_TIMEOUT_MS,
    });
  }
}
