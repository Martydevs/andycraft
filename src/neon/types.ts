export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export type AllowedImageType = (typeof ALLOWED_IMAGE_TYPES)[number];

/** Maximum encoded blob size enforced by both client and database (1 MiB). */
export const MAX_UPLOAD_BYTES = 1_048_576;

/** Maximum raw input file size accepted before client-side optimization (15 MiB). */
export const MAX_RAW_BYTES = 15 * 1024 * 1024;

/** Maximum width or height after proportional client-side resizing. */
export const MAX_DIMENSION = 1280;

/** Maximum number of persisted photos allowed on the wall. */
export const MAX_PHOTOS = 24;

/** Maximum photo title length enforced by the database. */
export const TITLE_MAX = 120;

export const isAllowedImageType = (value: string): value is AllowedImageType =>
    (ALLOWED_IMAGE_TYPES as readonly string[]).includes(value);

export type PhotoRow = {
    id: string;
    title: string;
    caption: string;
    note: string;
    taken_on: string | null;
    frame_x: number | null;
    frame_y: number | null;
    frame_z: number | null;
    frame_ry: number | null;
    sort_order: number;
    created_at: string;
};

export type PhotoMetadata = Pick<PhotoRow, 'id' | 'title' | 'caption' | 'taken_on' | 'sort_order' | 'created_at'>;

export type PhotoBlobRow = {
    photo_id: string;
    content_type: string;
    byte_size: number;
    sha256: string;
    data: string;
};

export type UploadPhotoArgs = {
    p_title: string;
    p_caption: string;
    p_taken_on: string | null;
    p_content_type: AllowedImageType;
    p_sha256: string;
    p_data_hex: string;
};

export type Database = {
    public: {
        Tables: {
            photos: {
                Row: PhotoRow;
                Insert: {
                    id?: string;
                    title: string;
                    caption?: string;
                    note?: string;
                    taken_on?: string | null;
                    frame_x?: number | null;
                    frame_y?: number | null;
                    frame_z?: number | null;
                    frame_ry?: number | null;
                    sort_order?: number;
                    created_at?: string;
                };
                Update: {
                    title?: string;
                    caption?: string;
                    note?: string;
                    taken_on?: string | null;
                    sort_order?: number;
                };
                Relationships: [];
            };
            photo_blobs: {
                Row: PhotoBlobRow;
                Insert: {
                    photo_id: string;
                    content_type: string;
                    byte_size: number;
                    sha256: string;
                    data: string;
                };
                Update: {
                    content_type?: string;
                    byte_size?: number;
                    sha256?: string;
                    data?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: 'photo_blobs_photo_id_fkey';
                        columns: ['photo_id'];
                        isOneToOne: true;
                        referencedRelation: 'photos';
                        referencedColumns: ['id'];
                    }
                ];
            };
        };
        Views: Record<string, never>;
        Functions: {
            upload_photo: {
                Args: UploadPhotoArgs;
                Returns: PhotoRow;
            };
        };
    };
};
