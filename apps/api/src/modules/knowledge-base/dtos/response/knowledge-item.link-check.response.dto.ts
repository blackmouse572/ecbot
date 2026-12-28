import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { ENUM_KNOWLEDGE_LINK_CHECK_ERROR } from '../../enums/knowledge-link-check-error.enum';

export class KnowledgeItemLinkPartResponseDto {
    @ApiProperty({ description: 'Tab name', example: 'Bánh kem' })
    @Expose()
    name: string;

    @ApiProperty({ description: 'Rows read from the tab', example: 120 })
    @Expose()
    rows: number;
}

export class KnowledgeItemLinkCheckResponseDto {
    @ApiProperty({
        description:
            'False for an ordinary web page: it is read by the website reader instead.',
    })
    @Expose()
    found: boolean;

    @ApiPropertyOptional({
        description:
            'google_sheets, google_docs, google_slides, notion, airtable, onedrive_word or onedrive_excel',
        example: 'google_sheets',
    })
    @Expose()
    provider?: string;

    @ApiPropertyOptional({
        type: String,
        nullable: true,
        description: 'File name',
        example: 'Bảng giá',
    })
    @Expose()
    title?: string | null;

    @ApiPropertyOptional({ type: [KnowledgeItemLinkPartResponseDto] })
    @Expose()
    @Type(() => KnowledgeItemLinkPartResponseDto)
    parts?: KnowledgeItemLinkPartResponseDto[];

    @ApiPropertyOptional({
        description: 'Rows across all tabs, also set when there are too many',
        example: 214,
    })
    @Expose()
    rows?: number;

    @ApiPropertyOptional({ description: 'Words in the text', example: 2300 })
    @Expose()
    words?: number;

    @ApiPropertyOptional({
        enum: ENUM_KNOWLEDGE_LINK_CHECK_ERROR,
        description: 'Left out when the file can be read',
    })
    @Expose()
    error?: ENUM_KNOWLEDGE_LINK_CHECK_ERROR;
}
