import { ApiProperty } from "@nestjs/swagger";

/**
 * Response for GET /products/:id/status (per task: total stock, reserved stock, available stock).
 */
export class ProductStatusResponseDto {
  @ApiProperty({ example: 200, description: "Total stock in DB" })
  totalStock!: number;

  @ApiProperty({
    example: 10,
    description: "Quantity currently reserved (Redis)",
  })
  reservedStock!: number;

  @ApiProperty({
    example: 190,
    description: "Sellable quantity (totalStock - reservedStock)",
  })
  availableStock!: number;
}
