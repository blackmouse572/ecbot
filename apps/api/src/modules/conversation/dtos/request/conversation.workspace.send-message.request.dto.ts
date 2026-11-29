import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
    ArrayMaxSize,
    IsArray,
    IsDefined,
    IsOptional,
    IsString,
    IsUUID,
    MaxLength,
    ValidateNested,
} from 'class-validator';
import { CHAT_UPLOAD_MAX_FILES } from '../../constants/message-media.constant';
import { ChatAttachmentRequestDto } from './chat-attachment.request.dto';

export class ConversationWorkspaceSendMessageRequestDto {
    @IsDefined()
    @IsString()
    @MaxLength(4096)
    @ApiProperty({
        description:
            'Message text to send to the customer. May be empty when the message has attachments.',
        example: 'Hi! How can I help you today?',
        maxLength: 4096,
    })
    text: string;

    @ApiProperty({
        required: false,
        type: [ChatAttachmentRequestDto],
        description:
            'Photos or a file stored with the attachments endpoint: either one file or up to 10 photos. Each goes out as its own message before the text.',
    })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(CHAT_UPLOAD_MAX_FILES)
    @ValidateNested({ each: true })
    @Type(() => ChatAttachmentRequestDto)
    attachments?: ChatAttachmentRequestDto[];

    @ApiProperty({
        required: false,
        description:
            "The conversation message this reply quotes. Only on channels where the conversation's `canReplyTo` is true; elsewhere the reply goes without the quote.",
        example: '0b5f2c1e-8a7d-4f3b-9c2e-1d4a6b8e9f01',
    })
    @IsOptional()
    @IsUUID()
    replyToMessageId?: string;
}
