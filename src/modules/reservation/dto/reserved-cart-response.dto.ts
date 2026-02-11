import { ApiProperty } from '@nestjs/swagger';

export class ReservedItemResponseDto {
  @ApiProperty()
  productId!: string;

  @ApiProperty()
  quantity!: number;
}

export class ReservedCartResponseDto {
  @ApiProperty({ type: [ReservedItemResponseDto] })
  items!: ReservedItemResponseDto[];

  @ApiProperty({ example: '2026-02-12T01:00:00.000Z', description: 'Reservation expires at (ISO 8601)' })
  expiresAt!: string;
}
