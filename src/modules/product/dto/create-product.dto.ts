import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from "class-validator";
import { Type } from "class-transformer";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CreateProductDto {
  @ApiProperty({ example: "Flash Deal Widget", description: "Product name" })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ example: 200, minimum: 0, description: "Initial stock limit" })
  @Type(() => Number)
  @IsInt()
  @Min(0, { message: "totalStock must be 0 or greater" })
  totalStock!: number;

  @ApiPropertyOptional({
    example: "FD-WIDGET-001",
    description: "Optional SKU",
  })
  @IsOptional()
  @IsString()
  sku?: string;
}
