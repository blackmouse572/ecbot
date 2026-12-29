import { ApiProperty } from '@nestjs/swagger';
import { IsDefined } from 'class-validator';
import { SystemSettingValue } from '../../interfaces/system-setting.interface';

export class SystemSettingUpdateRequestDto {
    @ApiProperty({
        description:
            'A model id for MODEL settings, a number of seconds for SECONDS settings, an https address for URL settings. Checked against the setting by the service.',
        oneOf: [{ type: 'string' }, { type: 'number' }],
        example: 'z-ai/glm-5.3-flash',
    })
    @IsDefined()
    value: SystemSettingValue;
}
