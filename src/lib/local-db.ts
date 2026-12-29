import type {
  Bug,
  CreateBugInput,
  DevAllowedPatch,
  MediaItem,
  Project,
  ProjectCollaborationEvent,
} from '@/types/bugflow';
import { extractBugNotes, generateShareToken, getNextBugCode } from '@/lib/utils';

const DB_NAME = 'bugflow_qa_db';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const STORE_BUGS = 'bugs';
const STORE_MEDIA = 'media_blobs';
const REALTIME_CHANNEL = 'bugflow_realtime_v1';
const DEMO_SEEDED_KEY = 'bugflow_demo_seeded_v1';

interface MediaBlobRecord {
  key: string;
  blob: Blob;
  mimeType: string;
  name: string;
  createdAt: string;
}

const blobUrlCache = new Map<string, string>();

function makeMockScreenshotSvg(title: string, badge: string, accent: string, detail: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="580" viewBox="0 0 960 580">
    <rect width="960" height="580" fill="#f8fafc"/>
    <rect x="0" y="0" width="960" height="56" fill="#0f172a"/>
    <circle cx="28" cy="28" r="7" fill="#ef4444"/>
    <circle cx="50" cy="28" r="7" fill="#f59e0b"/>
    <circle cx="72" cy="28" r="7" fill="#10b981"/>
    <text x="108" y="34" font-family="system-ui, sans-serif" font-size="16" font-weight="600" fill="#e2e8f0">${title}</text>
    <rect x="730" y="14" width="200" height="28" rx="14" fill="${accent}"/>
    <text x="830" y="33" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="700" fill="#ffffff">${badge}</text>
    <rect x="64" y="92" width="832" height="420" rx="16" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
    <rect x="96" y="128" width="420" height="24" rx="6" fill="#e2e8f0"/>
    <rect x="96" y="172" width="768" height="120" rx="12" fill="#f1f5f9" stroke="#e2e8f0"/>
    <rect x="120" y="198" width="240" height="18" rx="4" fill="#cbd5e1"/>
    <rect x="120" y="230" width="480" height="14" rx="4" fill="#94a3b8"/>
    <rect x="96" y="328" width="768" height="142" rx="12" fill="#fff1f2" stroke="${accent}" stroke-width="2" stroke-dasharray="8 6"/>
    <text x="480" y="388" text-anchor="middle" font-family="system-ui, sans-serif" font-size="22" font-weight="700" fill="${accent}">${detail}</text>
    <text x="480" y="424" text-anchor="middle" font-family="system-ui, sans-serif" font-size="14" fill="#475569">Sample Visual Evidence • BugFlow QA Demo Mode</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB tidak tersedia di browser ini.'));
      return;
    }

    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        const store = db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
        store.createIndex('by_token', 'share_token', { unique: true });
      }
      if (!db.objectStoreNames.contains(STORE_BUGS)) {
        const store = db.createObjectStore(STORE_BUGS, {
          keyPath: 'id',
          autoIncrement: true,
        });
        store.createIndex('by_project', 'project_id', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_MEDIA)) {
        db.createObjectStore(STORE_MEDIA, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Gagal membuka IndexedDB.'));
  });
}

function requestToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function notifyTabs(projectId: string): void {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;
  try {
    const channel = new BroadcastChannel(REALTIME_CHANNEL);
    channel.postMessage({ type: 'BUG_CHANGED', projectId });
    channel.close();
  } catch {
    // Ignore broadcast failures in restricted contexts
  }
}

export function notifyLocalCollabEvent(
  projectId: string,
  collabEvent: ProjectCollaborationEvent
): void {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;
  try {
    const channel = new BroadcastChannel(REALTIME_CHANNEL);
    channel.postMessage({ type: 'COLLAB_EVENT', projectId, event: collabEvent });
    channel.close();
  } catch {
    // Ignore broadcast failures in restricted contexts
  }
}

export function subscribeLocalRealtime(
  projectId: string,
  onChange: () => void,
  onCollabEvent?: (event: ProjectCollaborationEvent) => void
): () => void {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return () => {};
  }
  const channel = new BroadcastChannel(REALTIME_CHANNEL);
  channel.onmessage = (event) => {
    if (event.data?.projectId !== projectId) return;
    if (event.data?.type === 'BUG_CHANGED') {
      onChange();
    } else if (event.data?.type === 'COLLAB_EVENT' && event.data?.event && onCollabEvent) {
      onCollabEvent(event.data.event as ProjectCollaborationEvent);
    }
  };
  return () => channel.close();
}

async function hydrateBugMedia(db: IDBDatabase, bug: Bug): Promise<Bug> {
  const { dev_note, qa_note } = extractBugNotes(bug);
  if (!bug.documentation || bug.documentation.length === 0) {
    return { ...bug, dev_note, qa_note };
  }

  const hydratedDocs: MediaItem[] = await Promise.all(
    bug.documentation.map(async (item) => {
      if (!item.localBlobKey) return item;
      const cached = blobUrlCache.get(item.localBlobKey);
      if (cached) {
        return { ...item, url: cached };
      }
      try {
        const tx = db.transaction(STORE_MEDIA, 'readonly');
        const store = tx.objectStore(STORE_MEDIA);
        const rec = await requestToPromise<MediaBlobRecord | undefined>(
          store.get(item.localBlobKey)
        );
        if (rec?.blob) {
          const objectUrl = URL.createObjectURL(rec.blob);
          blobUrlCache.set(item.localBlobKey, objectUrl);
          return { ...item, url: objectUrl };
        }
      } catch {
        // Keep existing URL fallback if blob lookup fails
      }
      return item;
    })
  );

  return { ...bug, documentation: hydratedDocs, dev_note, qa_note };
}

let seedPromise: Promise<void> | null = null;

export async function ensureDemoSeed(): Promise<void> {
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    const db = await openDatabase();
    const alreadySeeded =
      typeof window !== 'undefined' && window.localStorage.getItem(DEMO_SEEDED_KEY) === 'true';
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const existing = await requestToPromise<Project[]>(tx.objectStore(STORE_PROJECTS).getAll());
    if (existing.length > 0 || alreadySeeded) {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(DEMO_SEEDED_KEY, 'true');
      }
      return;
    }

    const now = Date.now();
    const project1Id = 'demo-proj-sprint-12';
    const project2Id = 'demo-proj-admin-cms';

    const projects: Project[] = [
      {
        id: project1Id,
        name: 'Sprint 12 - Web & Apps Checkout',
        share_token: 'sprint-12-checkout-demo',
        access_pin: null,
        has_pin: false,
        created_at: new Date(now - 1000 * 60 * 60 * 5).toISOString(),
      },
      {
        id: project2Id,
        name: 'Admin Panel V2 - Voucher Engine (PIN: 1234)',
        share_token: 'admin-voucher-pin-demo',
        access_pin: '1234',
        has_pin: true,
        created_at: new Date(now - 1000 * 60 * 60 * 24).toISOString(),
      },
    ];

    const seedBugs: Array<Omit<Bug, 'id'>> = [
      {
        project_id: project1Id,
        bug_code: 'SWAC-001',
        platform: 'Website',
        actual_result:
          'Ukuran font judul ringkasan pembayaran hanya 14px dan tombol "Kembali" tidak memiliki action saat diklik.',
        expected_result:
          'Ukuran font judul seharusnya 18px semibold sesuai Figma, dan tombol "Kembali" mengarahkan ke halaman keranjang.',
        documentation: [
          {
            id: 'seed-media-1',
            type: 'image',
            name: 'checkout-font-back-button.svg',
            url: makeMockScreenshotSvg(
              'Checkout Page • Desktop 1440px',
              'P1 - HIGH',
              '#e11d48',
              'Tombol Back Tidak Responsif & Font 14px'
            ),
          },
          {
            id: 'seed-media-2',
            type: 'image',
            name: 'figma-spec-comparison.svg',
            url: makeMockScreenshotSvg(
              'Figma Comparison • Expected Layout',
              'SPEC 18px',
              '#4f46e5',
              'Expected: Heading 18px + Active Back Action'
            ),
          },
        ],
        reference_url: 'https://www.figma.com/design/example-checkout-flow',
        dev_status: 'Need to Fix',
        priority: 'P1 - High',
        qa_status: 'Submitted',
        note: 'Reproducible di Chrome 131 & Edge saat masuk dari halaman promo.',
        created_at: new Date(now - 1000 * 60 * 180).toISOString(),
        updated_at: new Date(now - 1000 * 60 * 180).toISOString(),
      },
      {
        project_id: project1Id,
        bug_code: 'SWAC-002',
        platform: 'Mobile Web',
        actual_result:
          'CTA "Bayar Sekarang" terpotong di bawah viewport iPhone SE (375px) dan tidak ikut sticky di bagian bawah.',
        expected_result:
          'CTA "Bayar Sekarang" selalu sticky di bottom safe-area dengan padding 16px agar langsung terlihat.',
        documentation: [
          {
            id: 'seed-media-3',
            type: 'image',
            name: 'mobile-sticky-cta-clipped.svg',
            url: makeMockScreenshotSvg(
              'Mobile Web • 375x667 Viewport',
              'READY RETEST',
              '#059669',
              'Fix Deployed: Sticky Bottom CTA Padding 16px'
            ),
          },
        ],
        reference_url: 'https://www.figma.com/design/example-mobile-checkout',
        dev_status: 'Done Fixing',
        priority: 'P1 - High',
        qa_status: 'Retesting',
        note: '@dev: Sudah diperbaiki di PR #241, mohon QA retest di Safari iOS.',
        created_at: new Date(now - 1000 * 60 * 140).toISOString(),
        updated_at: new Date(now - 1000 * 60 * 25).toISOString(),
      },
      {
        project_id: project1Id,
        bug_code: 'SWAC-003',
        platform: 'Apps',
        actual_result:
          'Total ongkos kirim tidak otomatis ter-update ketika user mengganti alamat pengiriman utama.',
        expected_result:
          'Ongkos kirim dan grand total wajib kalkulasi ulang otomatis segera setelah alamat berubah.',
        documentation: [
          {
            id: 'seed-media-4',
            type: 'image',
            name: 'apps-shipping-recalc.svg',
            url: makeMockScreenshotSvg(
              'Mobile Apps • Shipping Selector',
              'DONE FIXING',
              '#059669',
              'Trigger Recalculate Shipping on Address Change'
            ),
          },
        ],
        reference_url: null,
        dev_status: 'Done Fixing',
        priority: 'P2 - Medium',
        qa_status: 'Submitted',
        note: 'Fixed di build v2.14.0-rc3.',
        created_at: new Date(now - 1000 * 60 * 95).toISOString(),
        updated_at: new Date(now - 1000 * 60 * 15).toISOString(),
      },
      {
        project_id: project1Id,
        bug_code: 'SWAC-004',
        platform: 'Admin Panel/CMS',
        actual_result:
          'Export laporan transaksi harian mengembalikan tanggal UTC, selisih 7 jam dari WIB.',
        expected_result:
          'Format timestamp pada CSV export Admin Panel menggunakan zona waktu WIB (UTC+7).',
        documentation: [],
        reference_url: 'https://docs.google.com/document/d/example-prd-cms',
        dev_status: 'Progress Fixing',
        priority: 'P2 - Medium',
        qa_status: 'On Testing',
        note: 'Sedang disesuaikan di service export formatter.',
        created_at: new Date(now - 1000 * 60 * 60).toISOString(),
        updated_at: new Date(now - 1000 * 60 * 10).toISOString(),
      },
      {
        project_id: project1Id,
        bug_code: 'SWAC-005',
        platform: 'Website',
        actual_result:
          'Tooltip info kode promo tetap terbuka setelah user menekan tombol Escape.',
        expected_result:
          'Tooltip tertutup saat tombol Escape ditekan atau klik di luar area popover.',
        documentation: [
          {
            id: 'seed-media-5',
            type: 'image',
            name: 'promo-tooltip-closed.svg',
            url: makeMockScreenshotSvg(
              'Website • Promo Tooltip Verified',
              'QA DONE',
              '#059669',
              'Verified: Escape Key Closes Tooltip Cleanly'
            ),
          },
        ],
        reference_url: null,
        dev_status: 'Done Fixing',
        priority: 'P3 - Low',
        qa_status: 'Done',
        note: 'Terverifikasi oke di Chrome & Firefox.',
        created_at: new Date(now - 1000 * 60 * 300).toISOString(),
        updated_at: new Date(now - 1000 * 60 * 45).toISOString(),
      },
      {
        project_id: project2Id,
        bug_code: 'APVV-001',
        platform: 'Admin Panel/CMS',
        actual_result:
          'Input kuota voucher menerima angka negatif (-10) tanpa pesan validasi.',
        expected_result:
          'Input kuota minimal 1 dan menampilkan error inline jika kurang dari 1.',
        documentation: [],
        reference_url: null,
        dev_status: 'Need to Fix',
        priority: 'P1 - High',
        qa_status: 'Submitted',
        note: 'Contoh proyek dengan proteksi PIN 1234.',
        created_at: new Date(now - 1000 * 60 * 500).toISOString(),
        updated_at: new Date(now - 1000 * 60 * 500).toISOString(),
      },
    ];

    const writeTx = db.transaction([STORE_PROJECTS, STORE_BUGS], 'readwrite');
    const pStore = writeTx.objectStore(STORE_PROJECTS);
    const bStore = writeTx.objectStore(STORE_BUGS);
    for (const p of projects) pStore.add(p);
    for (const b of seedBugs) bStore.add(b);
    await txDone(writeTx);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(DEMO_SEEDED_KEY, 'true');
    }
  })();

  try {
    await seedPromise;
  } finally {
    seedPromise = null;
  }
}

export async function localListProjects(): Promise<Project[]> {
  await ensureDemoSeed();
  const db = await openDatabase();
  const tx = db.transaction(STORE_PROJECTS, 'readonly');
  const projects = await requestToPromise<Project[]>(tx.objectStore(STORE_PROJECTS).getAll());
  return projects
    .map((p) => ({
      ...p,
      dev_token: p.dev_token || `localdev_${p.id}`,
    }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function localCreateProject(input: {
  name: string;
  access_pin?: string | null;
  ticket_url?: string | null;
  figma_url?: string | null;
}): Promise<Project> {
  await ensureDemoSeed();
  const db = await openDatabase();
  const trimmedPin = input.access_pin?.trim() || null;
  const ticketUrl = input.ticket_url?.trim() || null;
  const figmaUrl = input.figma_url?.trim() || null;
  const id = crypto.randomUUID();
  const project: Project = {
    id,
    name: input.name.trim(),
    share_token: generateShareToken(input.name),
    dev_token: `localdev_${id}`,
    access_pin: trimmedPin,
    has_pin: Boolean(trimmedPin),
    ticket_url: ticketUrl,
    figma_url: figmaUrl,
    created_at: new Date().toISOString(),
  };

  const tx = db.transaction(STORE_PROJECTS, 'readwrite');
  tx.objectStore(STORE_PROJECTS).add(project);
  await txDone(tx);
  return project;
}

export async function localUpdateProjectLinks(
  shareToken: string,
  input: { ticket_url?: string | null; figma_url?: string | null }
): Promise<Project> {
  await ensureDemoSeed();
  const db = await openDatabase();
  const tx = db.transaction(STORE_PROJECTS, 'readwrite');
  const store = tx.objectStore(STORE_PROJECTS);
  const index = store.index('by_token');
  const existing = await requestToPromise<Project | undefined>(index.get(shareToken));
  if (!existing) {
    throw new Error('Proyek tidak ditemukan.');
  }

  const updated: Project = {
    ...existing,
    ticket_url: input.ticket_url?.trim() || null,
    figma_url: input.figma_url?.trim() || null,
  };
  store.put(updated);
  await txDone(tx);
  return {
    ...updated,
    dev_token: updated.dev_token || `localdev_${updated.id}`,
  };
}

export async function localGetProjectByToken(token: string): Promise<Project | null> {
  await ensureDemoSeed();
  const db = await openDatabase();
  const tx = db.transaction(STORE_PROJECTS, 'readonly');
  const index = tx.objectStore(STORE_PROJECTS).index('by_token');
  const project = await requestToPromise<Project | undefined>(index.get(token));
  if (!project) return null;
  return {
    ...project,
    dev_token: project.dev_token || `localdev_${project.id}`,
  };
}

export async function localGetProjectByDevToken(devToken: string): Promise<Project | null> {
  if (!devToken.startsWith('localdev_')) return null;
  await ensureDemoSeed();
  const projectId = devToken.slice('localdev_'.length);
  const db = await openDatabase();
  const tx = db.transaction(STORE_PROJECTS, 'readonly');
  const project = await requestToPromise<Project | undefined>(
    tx.objectStore(STORE_PROJECTS).get(projectId)
  );
  if (!project) return null;
  return {
    ...project,
    share_token: '',
    dev_token: devToken,
  };
}

export async function localDeleteProject(token: string): Promise<void> {
  await ensureDemoSeed();
  const db = await openDatabase();

  const findTx = db.transaction(STORE_PROJECTS, 'readonly');
  const project = await requestToPromise<Project | undefined>(
    findTx.objectStore(STORE_PROJECTS).index('by_token').get(token)
  );
  if (!project) {
    throw new Error('Proyek tidak ditemukan.');
  }

  const bugReadTx = db.transaction(STORE_BUGS, 'readonly');
  const bugs = await requestToPromise<Bug[]>(
    bugReadTx.objectStore(STORE_BUGS).index('by_project').getAll(project.id)
  );

  const blobKeys: string[] = [];
  for (const bug of bugs) {
    if (Array.isArray(bug.documentation)) {
      for (const item of bug.documentation) {
        if (item.localBlobKey) {
          blobKeys.push(item.localBlobKey);
        }
      }
    }
  }

  const writeTx = db.transaction([STORE_PROJECTS, STORE_BUGS, STORE_MEDIA], 'readwrite');
  const mStore = writeTx.objectStore(STORE_MEDIA);
  const bStore = writeTx.objectStore(STORE_BUGS);
  const pStore = writeTx.objectStore(STORE_PROJECTS);

  for (const key of blobKeys) {
    mStore.delete(key);
    const cachedUrl = blobUrlCache.get(key);
    if (cachedUrl) {
      URL.revokeObjectURL(cachedUrl);
      blobUrlCache.delete(key);
    }
  }

  for (const bug of bugs) {
    bStore.delete(bug.id);
  }

  pStore.delete(project.id);
  await txDone(writeTx);

  notifyTabs(project.id);
}

export async function localListBugs(projectId: string): Promise<Bug[]> {
  await ensureDemoSeed();
  const db = await openDatabase();
  const tx = db.transaction(STORE_BUGS, 'readonly');
  const index = tx.objectStore(STORE_BUGS).index('by_project');
  const rawBugs = await requestToPromise<Bug[]>(index.getAll(projectId));
  const hydrated = await Promise.all(rawBugs.map((bug) => hydrateBugMedia(db, bug)));
  return hydrated.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function localCreateBug(
  projectId: string,
  input: CreateBugInput
): Promise<Bug> {
  const db = await openDatabase();
  const [existing, project] = await Promise.all([
    localListBugs(projectId),
    requestToPromise<Project | undefined>(
      db.transaction(STORE_PROJECTS, 'readonly').objectStore(STORE_PROJECTS).get(projectId)
    ),
  ]);
  const now = new Date().toISOString();

  const sanitizedDocs: MediaItem[] = input.documentation.map((item) => ({
    ...item,
    url: item.localBlobKey ? '' : item.url,
  }));

  const newBug: Omit<Bug, 'id'> = {
    project_id: projectId,
    bug_code: getNextBugCode(existing, project?.name),
    platform: input.platform,
    actual_result: input.actual_result.trim(),
    expected_result: input.expected_result.trim(),
    documentation: sanitizedDocs,
    reference_url: input.reference_url?.trim() || null,
    dev_status: input.dev_status,
    priority: input.priority,
    qa_status: input.qa_status,
    note: input.qa_note?.trim() || input.dev_note?.trim() || null,
    dev_note: input.dev_note?.trim() || null,
    qa_note: input.qa_note?.trim() || null,
    created_at: now,
    updated_at: now,
  };

  const tx = db.transaction(STORE_BUGS, 'readwrite');
  const id = await requestToPromise<IDBValidKey>(tx.objectStore(STORE_BUGS).add(newBug));
  await txDone(tx);

  notifyTabs(projectId);
  return hydrateBugMedia(db, { ...newBug, id: id as number });
}

export async function localUpdateBug(
  bugId: number | string,
  patch: Partial<Bug>
): Promise<Bug> {
  const db = await openDatabase();
  const readTx = db.transaction(STORE_BUGS, 'readonly');
  const existing = await requestToPromise<Bug | undefined>(
    readTx.objectStore(STORE_BUGS).get(bugId)
  );
  if (!existing) {
    throw new Error('Bug tidak ditemukan.');
  }

  const sanitizedDocs = patch.documentation
    ? patch.documentation.map((item) => ({
        ...item,
        url: item.localBlobKey ? '' : item.url,
      }))
    : existing.documentation;

  const updated: Bug = {
    ...existing,
    ...patch,
    documentation: sanitizedDocs,
    updated_at: new Date().toISOString(),
  };

  const writeTx = db.transaction(STORE_BUGS, 'readwrite');
  writeTx.objectStore(STORE_BUGS).put(updated);
  await txDone(writeTx);

  notifyTabs(updated.project_id);
  return hydrateBugMedia(db, updated);
}

export async function localDevUpdateBug(
  projectId: string,
  bugId: number | string,
  patch: DevAllowedPatch
): Promise<Bug> {
  const db = await openDatabase();
  const readTx = db.transaction(STORE_BUGS, 'readonly');
  const existing = await requestToPromise<Bug | undefined>(
    readTx.objectStore(STORE_BUGS).get(bugId)
  );
  if (!existing || existing.project_id !== projectId) {
    throw new Error('Bug tidak ditemukan.');
  }

  const allowedPatch: DevAllowedPatch = {};
  if (patch.dev_status !== undefined) {
    allowedPatch.dev_status = patch.dev_status;
  }
  if (patch.dev_note !== undefined) {
    allowedPatch.dev_note = patch.dev_note;
  }
  if (patch.note !== undefined) {
    allowedPatch.note = patch.note;
  }

  const updated = await localUpdateBug(bugId, allowedPatch);
  if (patch.dev_status !== undefined && patch.dev_status !== existing.dev_status) {
    notifyLocalCollabEvent(projectId, {
      type: 'dev_status_changed',
      bugId: updated.id,
      bugCode: updated.bug_code,
      devStatus: updated.dev_status,
      ts: Date.now(),
    });
  }
  return updated;
}

export async function localDeleteBug(bugId: number | string): Promise<void> {
  const db = await openDatabase();
  const readTx = db.transaction(STORE_BUGS, 'readonly');
  const existing = await requestToPromise<Bug | undefined>(
    readTx.objectStore(STORE_BUGS).get(bugId)
  );

  const blobKeys = (existing?.documentation ?? [])
    .map((m) => m.localBlobKey)
    .filter((k): k is string => typeof k === 'string' && k.length > 0);

  const writeTx = db.transaction([STORE_BUGS, STORE_MEDIA], 'readwrite');
  writeTx.objectStore(STORE_BUGS).delete(bugId);
  const mediaStore = writeTx.objectStore(STORE_MEDIA);
  for (const key of blobKeys) {
    mediaStore.delete(key);
    const cachedUrl = blobUrlCache.get(key);
    if (cachedUrl) {
      URL.revokeObjectURL(cachedUrl);
      blobUrlCache.delete(key);
    }
  }
  await txDone(writeTx);

  if (existing) {
    notifyTabs(existing.project_id);
  }
}

export async function localStoreMedia(
  file: File,
  type: 'image' | 'video'
): Promise<MediaItem> {
  const db = await openDatabase();
  const key = `media-${crypto.randomUUID()}`;
  const record: MediaBlobRecord = {
    key,
    blob: file,
    mimeType: file.type || (type === 'video' ? 'video/mp4' : 'image/png'),
    name: file.name,
    createdAt: new Date().toISOString(),
  };

  const tx = db.transaction(STORE_MEDIA, 'readwrite');
  tx.objectStore(STORE_MEDIA).add(record);
  await txDone(tx);

  const objectUrl = URL.createObjectURL(file);
  blobUrlCache.set(key, objectUrl);

  return {
    id: key,
    url: objectUrl,
    type,
    name: file.name,
    size: file.size,
    localBlobKey: key,
  };
}
