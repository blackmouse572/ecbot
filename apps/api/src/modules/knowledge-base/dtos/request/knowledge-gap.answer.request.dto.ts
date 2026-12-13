import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class KnowledgeGapAnswerRequestDto {
    @ApiProperty({
        description: "The answer, added to the agent's FAQ item",
        example: 'Có ạ. Shop giao ra Phú Quốc qua GHTK, 3 đến 5 ngày.',
    })
    @IsString()
    @IsNotEmpty()
    @MaxLength(2000)
    answer: string;
}
