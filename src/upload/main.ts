import { CAPTION_MAX } from '../memories/manifest';
import type { NeonDatabaseClient } from '../neon/client';
import { createNeonClient, getNeonConfig } from '../neon/client';
import { ImageValidationError, prepareImageForUpload } from '../neon/image';
import { deletePhoto, fetchPhotoBlobUrl, listPhotoMetadata, updatePhotoMetadata, uploadPhoto } from '../neon/photos';
import type { PhotoMetadata } from '../neon/types';
import { isAllowedImageType, MAX_PHOTOS, MAX_RAW_BYTES, TITLE_MAX } from '../neon/types';
import { atlasTile, drawTitleLogo } from '../ui/title-logo';
import { TILE } from '../world/atlas-paint';
import './upload.css';

const FALLBACK_IMG =
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 4 4'%3E%3Crect width='4' height='4' fill='%23f9c5d5'/%3E%3C/svg%3E";

const isoDate = (ms: number): string => {
    const d = new Date(ms);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const deriveTitle = (filename: string): string => {
    const base = filename
        .replace(/\.[^.]+$/, '')
        .replace(/[_-]+/g, ' ')
        .trim();
    return (base || 'Recuerdo').slice(0, TITLE_MAX);
};

const formatSpanishUploadError = (error: unknown): string => {
    if (error instanceof ImageValidationError) {
        return error.message;
    }
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (msg.includes('limit') || msg.includes('maximum 24')) {
        return `La pared ya tiene el máximo de ${MAX_PHOTOS} fotos.`;
    }
    return 'No se pudo subir la foto. Intenta de nuevo.';
};

const root = document.getElementById('upload-root')!;

// Apply the exact stone tile from the block atlas (zero PlayCanvas runtime)
document.documentElement.style.setProperty('--btn-stone', `url(${atlasTile(TILE.stone).toDataURL()})`);

// Build static structural shell (no user content injected via HTML)
root.innerHTML = `
<header class="upload-header">
    <div class="logo" data-logo>
        <div class="edition">Álbum de recuerdos</div>
    </div>
    <nav class="upload-nav">
        <a class="mc-btn" href="./index.html">Volver al juego</a>
    </nav>
</header>

<main class="upload-main">
    <section class="mc-panel portal-card" data-view="loading">
        <h1 class="screen-title">Conectando…</h1>
        <p class="portal-subtitle">Preparando el álbum de recuerdos.</p>
    </section>

    <section class="mc-panel portal-card hidden" data-view="config-error" role="alert">
        <h1 class="screen-title">Almacenamiento no configurado</h1>
        <p class="portal-subtitle">
            Esta página necesita las variables de Neon para guardar y mostrar las fotos.
        </p>
        <p class="portal-error" data-config-reason></p>
    </section>

    <section class="manager-shell hidden" data-view="manager">
        <div class="mc-panel dropzone" data-dropzone>
            <div class="dropzone-head">
                <h1 class="screen-title">Subir fotos</h1>
                <span class="capacity-badge" data-capacity>0 / 24</span>
            </div>
            <p class="photos-note" data-dropzone-note>
                Arrastra fotos aquí o elige archivos JPG, PNG o WebP (se optimizan automáticamente).
            </p>
            <div class="dropzone-actions">
                <button type="button" class="mc-btn" data-add-btn>Añadir fotos…</button>
            </div>
            <p class="upload-status hidden" data-upload-status aria-live="polite"></p>
            <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                hidden
                data-file-input
            />
        </div>

        <div class="mc-panel gallery-panel">
            <div class="thumbs" data-thumbs></div>
            <p class="photos-empty" data-empty>Aún no hay fotos guardadas. Añade tus primeros recuerdos arriba.</p>
        </div>
    </section>
</main>

<div class="toast upload-toast" data-toast role="status" aria-live="polite"></div>

<div class="confirm-backdrop hidden" data-confirm-backdrop role="dialog" aria-modal="true" aria-labelledby="confirm-title">
    <div class="mc-panel confirm-dialog">
        <h2 id="confirm-title" class="screen-title">¿Eliminar esta foto?</h2>
        <p class="confirm-caption" data-confirm-caption></p>
        <p class="photos-note">Esta acción la quitará de la pared de recuerdos de forma permanente.</p>
        <div class="confirm-actions">
            <button type="button" class="mc-btn" data-confirm-cancel>Cancelar</button>
            <button type="button" class="mc-btn danger" data-confirm-ok>Eliminar</button>
        </div>
    </div>
</div>
`;

const q = <T extends HTMLElement>(selector: string): T => root.querySelector<T>(selector)!;

const logoCanvas = drawTitleLogo('ANDYCRAFT');
logoCanvas.className = 'logo-art';
logoCanvas.setAttribute('role', 'img');
logoCanvas.setAttribute('aria-label', 'Andycraft');
q('[data-logo]').prepend(logoCanvas);

type ViewName = 'loading' | 'config-error' | 'manager';
const views = new Map<ViewName, HTMLElement>();
root.querySelectorAll<HTMLElement>('[data-view]').forEach((el) => {
    views.set(el.dataset.view as ViewName, el);
});

const configReasonEl = q('[data-config-reason]');
const dropzoneEl = q('[data-dropzone]');
const capacityEl = q('[data-capacity]');
const dropzoneNoteEl = q('[data-dropzone-note]');
const addBtn = q<HTMLButtonElement>('[data-add-btn]');
const fileInput = q<HTMLInputElement>('[data-file-input]');
const uploadStatusEl = q('[data-upload-status]');
const thumbsEl = q('[data-thumbs]');
const emptyEl = q('[data-empty]');
const toastEl = q('[data-toast]');
const confirmBackdrop = q('[data-confirm-backdrop]');
const confirmCaptionEl = q('[data-confirm-caption]');
const confirmCancelBtn = q<HTMLButtonElement>('[data-confirm-cancel]');
const confirmOkBtn = q<HTMLButtonElement>('[data-confirm-ok]');

let toastTimer = 0;
const showToast = (message: string, ms = 3600) => {
    toastEl.textContent = message;
    toastEl.classList.add('visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove('visible'), ms);
};

const showView = (view: ViewName) => {
    views.forEach((el, name) => el.classList.toggle('hidden', name !== view));
};

// Gallery state
let client: NeonDatabaseClient | null = null;
let photos: PhotoMetadata[] = [];
const blobUrls = new Map<string, string>();
let uploading = false;
let pendingDeleteId: string | null = null;
let loadGeneration = 0;

const revokePhotoUrl = (photoId: string) => {
    const existing = blobUrls.get(photoId);
    if (existing) {
        URL.revokeObjectURL(existing);
        blobUrls.delete(photoId);
    }
};

const revokeAllUrls = () => {
    for (const url of blobUrls.values()) {
        URL.revokeObjectURL(url);
    }
    blobUrls.clear();
};

window.addEventListener('pagehide', revokeAllUrls);

const updateCapacityUi = () => {
    const count = photos.length;
    const remaining = Math.max(0, MAX_PHOTOS - count);
    capacityEl.textContent = `${count} / ${MAX_PHOTOS}`;
    addBtn.disabled = uploading || remaining === 0;
    dropzoneNoteEl.textContent =
        remaining > 0
            ? `Quedan ${remaining} espacios en la pared · arrastra fotos o elige archivos JPG, PNG o WebP.`
            : `La pared está completa (${MAX_PHOTOS} / ${MAX_PHOTOS}). Elimina alguna foto para subir nuevas.`;
    emptyEl.classList.toggle('hidden', count > 0);
};

const openDeleteModal = (photo: PhotoMetadata) => {
    pendingDeleteId = photo.id;
    confirmCaptionEl.textContent = photo.caption || photo.title || 'Sin texto';
    confirmCancelBtn.disabled = false;
    confirmOkBtn.disabled = false;
    confirmOkBtn.textContent = 'Eliminar';
    confirmBackdrop.classList.remove('hidden');
    confirmCancelBtn.focus();
};

const closeDeleteModal = () => {
    pendingDeleteId = null;
    confirmBackdrop.classList.add('hidden');
};

const createThumbCard = (photo: PhotoMetadata): HTMLElement => {
    const card = document.createElement('figure');
    card.className = 'thumb';
    card.dataset.photoId = photo.id;

    const photoWrap = document.createElement('div');
    photoWrap.className = 'thumb-photo-wrap';

    const img = document.createElement('img');
    img.alt = photo.caption || photo.title || 'Recuerdo';
    const cachedUrl = blobUrls.get(photo.id);
    if (cachedUrl) {
        img.src = cachedUrl;
    }

    const loadingBadge = document.createElement('span');
    loadingBadge.className = cachedUrl ? 'thumb-loading hidden' : 'thumb-loading';
    loadingBadge.textContent = 'Cargando…';

    photoWrap.append(img, loadingBadge);

    const captionInput = document.createElement('input');
    captionInput.type = 'text';
    captionInput.className = 'thumb-caption';
    captionInput.maxLength = CAPTION_MAX;
    captionInput.placeholder = 'Escribe un texto…';
    captionInput.value = photo.caption;
    captionInput.setAttribute('aria-label', 'Texto de la polaroid');

    const dateRow = document.createElement('div');
    dateRow.className = 'thumb-date-row';
    const dateInput = document.createElement('input');
    dateInput.type = 'date';
    dateInput.className = 'thumb-date';
    dateInput.value = photo.taken_on ?? '';
    dateInput.setAttribute('aria-label', 'Fecha del recuerdo');
    dateRow.append(dateInput);

    const metaStatus = document.createElement('div');
    metaStatus.className = 'thumb-meta';

    let savedCaption = photo.caption;
    let savedDate = photo.taken_on ?? '';
    let saving = false;

    const setCardStatus = (text: string, state: '' | 'saved' | 'error' = '') => {
        metaStatus.textContent = text;
        metaStatus.className = state ? `thumb-meta ${state}` : 'thumb-meta';
    };

    const commitMetadata = async () => {
        if (!client || saving) {
            return;
        }
        const nextCaption = captionInput.value.trim().slice(0, CAPTION_MAX);
        const nextDate = dateInput.value.trim();
        if (nextCaption === savedCaption && nextDate === savedDate) {
            captionInput.value = savedCaption;
            return;
        }

        saving = true;
        setCardStatus('Guardando…');
        try {
            const updated = await updatePhotoMetadata(client, photo.id, {
                caption: nextCaption,
                takenOn: nextDate || null
            });
            savedCaption = updated.caption;
            savedDate = updated.taken_on ?? '';
            photo.caption = updated.caption;
            photo.taken_on = updated.taken_on;
            captionInput.value = savedCaption;
            dateInput.value = savedDate;
            img.alt = savedCaption || photo.title || 'Recuerdo';
            setCardStatus('Guardado ✓', 'saved');
            window.setTimeout(() => {
                if (metaStatus.textContent === 'Guardado ✓') {
                    setCardStatus('');
                }
            }, 2200);
        } catch {
            captionInput.value = savedCaption;
            dateInput.value = savedDate;
            setCardStatus('Error al guardar', 'error');
            showToast('No se pudieron guardar los cambios. Se restauró el valor anterior.');
        } finally {
            saving = false;
        }
    };

    captionInput.addEventListener('blur', () => {
        void commitMetadata();
    });
    captionInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
            event.preventDefault();
            captionInput.blur();
        }
    });
    dateInput.addEventListener('change', () => {
        void commitMetadata();
    });

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'thumb-remove';
    removeBtn.textContent = '×';
    removeBtn.setAttribute('aria-label', 'Eliminar foto');
    removeBtn.addEventListener('click', () => openDeleteModal(photo));

    card.append(photoWrap, captionInput, dateRow, metaStatus, removeBtn);
    return card;
};

const hydrateCardImages = async (generation: number) => {
    if (!client) {
        return;
    }
    const pending = photos.filter((p) => !blobUrls.has(p.id));
    const worker = async () => {
        for (;;) {
            const item = pending.shift();
            if (!item || !client || generation !== loadGeneration) {
                return;
            }
            const card = thumbsEl.querySelector<HTMLElement>(`[data-photo-id="${CSS.escape(item.id)}"]`);
            const img = card?.querySelector<HTMLImageElement>('img');
            const badge = card?.querySelector<HTMLElement>('.thumb-loading');
            try {
                const objectUrl = await fetchPhotoBlobUrl(client, item.id);
                if (generation !== loadGeneration) {
                    URL.revokeObjectURL(objectUrl);
                    return;
                }
                revokePhotoUrl(item.id);
                blobUrls.set(item.id, objectUrl);
                if (img) {
                    img.src = objectUrl;
                }
                badge?.classList.add('hidden');
            } catch {
                if (generation !== loadGeneration) {
                    return;
                }
                if (img) {
                    img.src = FALLBACK_IMG;
                }
                if (badge) {
                    badge.textContent = 'Sin vista previa';
                }
            }
        }
    };
    await Promise.all([worker(), worker()]);
};

const renderGallery = () => {
    thumbsEl.replaceChildren(...photos.map(createThumbCard));
    updateCapacityUi();
};

const loadGallery = async () => {
    if (!client) {
        return;
    }
    const generation = ++loadGeneration;
    showView('manager');
    uploadStatusEl.textContent = 'Cargando recuerdos…';
    uploadStatusEl.classList.remove('hidden');
    try {
        photos = await listPhotoMetadata(client);
        if (generation !== loadGeneration) {
            return;
        }
        renderGallery();
        uploadStatusEl.classList.add('hidden');
        void hydrateCardImages(generation);
    } catch {
        if (generation !== loadGeneration) {
            return;
        }
        uploadStatusEl.classList.add('hidden');
        showToast('No se pudieron cargar las fotos desde Neon. Intenta recargar la página.', 5000);
    }
};

const handleFiles = async (fileList: Iterable<File>) => {
    if (!client || uploading) {
        return;
    }
    const allFiles = Array.from(fileList);
    if (allFiles.length === 0) {
        return;
    }

    const remaining = Math.max(0, MAX_PHOTOS - photos.length);
    const accepted: File[] = [];
    let rejectedType = 0;
    let rejectedSize = 0;
    let rejectedCapacity = 0;

    for (const file of allFiles) {
        if (!isAllowedImageType(file.type)) {
            rejectedType++;
            continue;
        }
        if (file.size <= 0 || file.size > MAX_RAW_BYTES) {
            rejectedSize++;
            continue;
        }
        if (accepted.length >= remaining) {
            rejectedCapacity++;
            continue;
        }
        accepted.push(file);
    }

    const skippedNotes: string[] = [];
    if (rejectedType > 0) {
        skippedNotes.push(`${rejectedType} archivo(s) omitido(s) por formato no permitido (usa JPG, PNG o WebP)`);
    }
    if (rejectedSize > 0) {
        skippedNotes.push(`${rejectedSize} archivo(s) omitido(s) por superar 15 MB`);
    }
    if (rejectedCapacity > 0) {
        skippedNotes.push(`${rejectedCapacity} archivo(s) omitido(s) por alcanzar el límite de ${MAX_PHOTOS} fotos`);
    }

    if (accepted.length === 0) {
        if (skippedNotes.length > 0) {
            showToast(skippedNotes.join(' · '), 5000);
        }
        return;
    }

    uploading = true;
    updateCapacityUi();
    uploadStatusEl.classList.remove('hidden');

    let uploadedCount = 0;
    let failedCount = 0;
    let lastError = '';

    for (let i = 0; i < accepted.length; i++) {
        const file = accepted[i];
        uploadStatusEl.textContent = `Subiendo foto ${i + 1} de ${accepted.length}…`;
        try {
            const prepared = await prepareImageForUpload(file);
            const created = await uploadPhoto(client, {
                title: deriveTitle(file.name),
                caption: '',
                takenOn: isoDate(file.lastModified || Date.now()),
                image: prepared
            });
            const previewUrl = URL.createObjectURL(prepared.previewBlob);
            blobUrls.set(created.id, previewUrl);
            photos.push(created);
            thumbsEl.append(createThumbCard(created));
            updateCapacityUi();
            uploadedCount++;
        } catch (error) {
            failedCount++;
            lastError = formatSpanishUploadError(error);
        }
    }

    uploading = false;
    uploadStatusEl.classList.add('hidden');
    updateCapacityUi();

    const summary: string[] = [];
    if (uploadedCount > 0) {
        summary.push(uploadedCount === 1 ? '1 foto subida' : `${uploadedCount} fotos subidas`);
    }
    if (failedCount > 0) {
        summary.push(failedCount === 1 ? lastError : `${failedCount} fotos fallaron (${lastError})`);
    }
    summary.push(...skippedNotes);
    if (summary.length > 0) {
        showToast(summary.join(' · '), 5000);
    }
};

// Event bindings
addBtn.addEventListener('click', () => {
    if (!addBtn.disabled) {
        fileInput.click();
    }
});

fileInput.addEventListener('change', () => {
    if (fileInput.files && fileInput.files.length > 0) {
        void handleFiles(fileInput.files);
    }
    fileInput.value = '';
});

dropzoneEl.addEventListener('dragover', (event) => {
    event.preventDefault();
    dropzoneEl.classList.add('dragging');
});

dropzoneEl.addEventListener('dragleave', (event) => {
    if (event.target === dropzoneEl) {
        dropzoneEl.classList.remove('dragging');
    }
});

dropzoneEl.addEventListener('drop', (event) => {
    event.preventDefault();
    dropzoneEl.classList.remove('dragging');
    if (event.dataTransfer?.files && event.dataTransfer.files.length > 0) {
        void handleFiles(event.dataTransfer.files);
    }
});

confirmCancelBtn.addEventListener('click', closeDeleteModal);
confirmBackdrop.addEventListener('click', (event) => {
    if (event.target === confirmBackdrop && !confirmOkBtn.disabled) {
        closeDeleteModal();
    }
});
window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !confirmBackdrop.classList.contains('hidden') && !confirmOkBtn.disabled) {
        closeDeleteModal();
    }
});

confirmOkBtn.addEventListener('click', async () => {
    if (!client || !pendingDeleteId) {
        return;
    }
    const targetId = pendingDeleteId;
    confirmCancelBtn.disabled = true;
    confirmOkBtn.disabled = true;
    confirmOkBtn.textContent = 'Eliminando…';
    try {
        await deletePhoto(client, targetId);
        revokePhotoUrl(targetId);
        photos = photos.filter((p) => p.id !== targetId);
        thumbsEl.querySelector(`[data-photo-id="${CSS.escape(targetId)}"]`)?.remove();
        updateCapacityUi();
        closeDeleteModal();
        showToast('Foto eliminada');
    } catch {
        confirmCancelBtn.disabled = false;
        confirmOkBtn.disabled = false;
        confirmOkBtn.textContent = 'Eliminar';
        showToast('No se pudo eliminar la foto. Intenta de nuevo.');
    }
});

// Bootstrap
const boot = async () => {
    const configResult = getNeonConfig();
    if (!configResult.ok) {
        configReasonEl.textContent = configResult.reason;
        showView('config-error');
        return;
    }

    client = createNeonClient({ allowAnonymous: true });
    if (!client) {
        configReasonEl.textContent = 'No se pudo inicializar el cliente de Neon.';
        showView('config-error');
        return;
    }

    await loadGallery();
};

void boot();
