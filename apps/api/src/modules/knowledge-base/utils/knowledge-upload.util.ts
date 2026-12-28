import { UnprocessableEntityException } from '@nestjs/common';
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
 * Whether the agent may send the item to customers. An image (MEDIA) is sent
 * unless its owner turned that off; a File (a menu PDF, a price list) only
 * once they turned it on. A channel that can't take the file gets its link.
 */
export function isSendable(item: {
    type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE;
    metadata?: Record<string, any> | null;
}): boolean {
    if (item.type === ENUM_KNOWLEDGE_BASE_ITEM_TYPE.MEDIA)
        return item.metadata?.sendable !== false;
    return (
        item.type === ENUM_KNOWLEDGE_BASE_ITEM_TYPE.FILE &&
        item.metadata?.sendable === true
    );
}

/** Refuses the send switch on anything but an uploaded file or image. */
export function assertCanSend(type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE): void {
    if (
        type !== ENUM_KNOWLEDGE_BASE_ITEM_TYPE.FILE &&
        type !== ENUM_KNOWLEDGE_BASE_ITEM_TYPE.MEDIA
    )
        throw refuse('sendFileOnly');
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
