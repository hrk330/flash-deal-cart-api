import { ApiProperty } from '@nestjs/swagger';

export class CheckoutItemDto {
  @ApiProperty()
  productId!: string;

  @ApiProperty()
  quantity!: number;
}

export class CheckoutResponseDto {
  @ApiProperty({ description: 'Created order ID' })
  orderId!: string;

  @ApiProperty({ type: [CheckoutItemDto], description: 'Order items (productId, quantity)' })
  items!: CheckoutItemDto[];
}
