import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class MergeCustomerDto {
  @ApiProperty({
    description: 'Customer to merge INTO the customer in the path',
  })
  @IsUUID()
  sourceId!: string;
}
