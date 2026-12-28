import { UnprocessableEntityException } from '@nestjs/common';
import { ENUM_FILE_MIME_DOCUMENT } from '@app/common/file/enums/file.enum';
import { ENUM_REQUEST_STATUS_CODE_ERROR } from '@app/common/request/enums/request.status-code.enum';
import {
    KNOWLEDGE_FILE_MAX_BYTES,
    KNOWLEDGE_FILE_MIMES,
    KNOWLEDGE_MEDIA_IMAGE_MAX_BYTES,
    KNOWLEDGE_MEDIA_IMAGE_MIMES,
} from '../constants/knowledge-upload.constant';
import { ENUM_KNOWLEDGE_BASE_ITEM_TYPE } from '../enums/knowledge-base-item-type.enum';

const refuse = (message: string) =>
    new UnprocessableEntityException({
        statusCode: ENUM_REQUEST_STATUS_CODE_ERROR.VALIDATION,
        message: `knowledgeItem.error.${message}`,
    });

/**
 * The file a knowledge item is created with fits its type: FILE takes
 * documents read for their text (PDFs included), MEDIA takes images the agent
 * sends.
 * Checked before anything is saved, rather than failing later at ingest.
 */
export function assertKnowledgeUpload(
    type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE,
    file?: { mimetype: string; size: number }
): void {
    const isFile = type === ENUM_KNOWLEDGE_BASE_ITEM_TYPE.FILE;
    const isMedia = type === ENUM_KNOWLEDGE_BASE_ITEM_TYPE.MEDIA;
    if (!isFile && !isMedia) return;
    if (!file) throw refuse('fileRequired');

    const mime = file.mimetype.toLowerCase();
    const mimes = isFile ? KNOWLEDGE_FILE_MIMES : KNOWLEDGE_MEDIA_IMAGE_MIMES;
    if (!mimes.some(m => m === mime))
        throw refuse(isFile ? 'fileTypeInvalid' : 'mediaTypeInvalid');
    const maxBytes = isFile
        ? KNOWLEDGE_FILE_MAX_BYTES
        : KNOWLEDGE_MEDIA_IMAGE_MAX_BYTES;
    if (file.size > maxBytes) throw refuse('fileTooLarge');
}

/**
 * A File the agent may also send to customers: a PDF (a menu, a price list)
 * whose owner turned sending on. Other documents are only read.
 */
export function isSendableFile(item: {
    type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE;
    metadata?: Record<string, any> | null;
    attachment?: { mime?: string } | null;
}): boolean {
    return (
        item.type === ENUM_KNOWLEDGE_BASE_ITEM_TYPE.FILE &&
        item.metadata?.sendable === true &&
        canSendFile(item.type, item.attachment?.mime)
    );
}

/** Only a PDF File can be sent: the channels take PDFs, not DOCX or text. */
export function canSendFile(
    type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE,
    mime?: string
): boolean {
    return (
        type === ENUM_KNOWLEDGE_BASE_ITEM_TYPE.FILE &&
        mime?.toLowerCase() === ENUM_FILE_MIME_DOCUMENT.PDF
    );
}

/** Refuses the send switch on anything but a PDF File. */
export function assertCanSend(
    type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE,
    mime?: string
): void {
    if (!canSendFile(type, mime)) throw refuse('sendPdfOnly');
}

/** Metadata keys owned by the send switch and its public copy. */
const SEND_METADATA_KEYS = ['sendable', 'sendKey', 'sendUrl'] as const;

/** The send switch fields an item's metadata holds now. */
export function sendFields(
    metadata?: Record<string, any> | null
): Record<string, any> {
    const fields: Record<string, any> = {};
    for (const k of SEND_METADATA_KEYS) {
        if (metadata?.[k] !== undefined) fields[k] = metadata[k];
    }
    return fields;
}

/** `metadata` without the send switch fields. */
export function withoutSendFields(
    metadata: Record<string, any>
): Record<string, any> {
    const rest = { ...metadata };
    for (const k of SEND_METADATA_KEYS) delete rest[k];
    return rest;
}
