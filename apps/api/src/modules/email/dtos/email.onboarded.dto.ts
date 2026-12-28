import { ApiProperty } from '@nestjs/swagger';

export class EmailOnboardedDto {
    @ApiProperty({ required: true, example: 'Spa Hoa Xinh' })
    workspaceName: string;

    @ApiProperty({
        required: true,
        example: '/spa-hoa-xinh/dashboard',
        description: 'App path of the workspace dashboard, without the host',
    })
    dashboardUrl: string;

    @ApiProperty({
        required: false,
        example: 'vi',
        description: 'Language to write the email in; English otherwise',
    })
    language?: string;
}
