import { PartialType } from '@nestjs/swagger';
import { CustomerFactCreateRequestDto } from './customer-fact.create.request.dto';

export class CustomerFactUpdateRequestDto extends PartialType(
    CustomerFactCreateRequestDto
) {}
