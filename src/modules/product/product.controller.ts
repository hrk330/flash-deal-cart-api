import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
} from "@nestjs/common";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBody,
  ApiParam,
} from "@nestjs/swagger";
import { ProductService } from "./product.service";
import { CreateProductDto } from "./dto/create-product.dto";
import { Product } from "./entities/product.entity";
import { ProductStatusResponseDto } from "./dto/product-status-response.dto";

@ApiTags("products")
@Controller("products")
export class ProductController {
  constructor(private readonly productService: ProductService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Create product",
    description: "Create a product with initial stock limit",
  })
  @ApiBody({ type: CreateProductDto })
  @ApiResponse({ status: 201, description: "Product created" })
  @ApiResponse({ status: 400, description: "Validation error" })
  async create(@Body() dto: CreateProductDto): Promise<Product> {
    return this.productService.create(dto);
  }

  @Get(":id/status")
  @ApiOperation({
    summary: "Get product status",
    description: "Returns total stock, reserved stock, and available stock",
  })
  @ApiParam({ name: "id", description: "Product UUID" })
  @ApiResponse({
    status: 200,
    description: "Product status",
    type: ProductStatusResponseDto,
  })
  @ApiResponse({ status: 404, description: "Product not found" })
  async getStatus(
    @Param("id", ParseUUIDPipe) id: string,
  ): Promise<ProductStatusResponseDto> {
    return this.productService.getStatus(id);
  }
}
