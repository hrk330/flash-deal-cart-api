import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsNotEmpty,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
  ArrayMinSize,
} from 'class-validator';

export class ReserveCartItemDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000', description: 'Product UUID' })
  @IsUUID()
  productId!: string;

  @ApiProperty({ example: 2, minimum: 1, description: 'Quantity to reserve' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity!: number;
}

export class ReserveCartDto {
  @ApiProperty({ example: 'user-123', description: 'User identifier' })
  @IsString()
  @IsNotEmpty()
  userId!: string;

  @ApiProperty({ type: [ReserveCartItemDto], minItems: 1 })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ReserveCartItemDto)
  items!: ReserveCartItemDto[];
}
