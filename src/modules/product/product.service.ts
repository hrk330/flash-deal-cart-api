import { Injectable, NotFoundException } from "@nestjs/common";
import { ErrorMessages } from "../../common/constants/error-messages.const";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { Inject } from "@nestjs/common";
import { Product } from "./entities/product.entity";
import { CreateProductDto } from "./dto/create-product.dto";
import { ProductStatusResponseDto } from "./dto/product-status-response.dto";
import { RESERVATION_STORE } from "../reservation/constants/redis-tokens.const";
import type { IReservationStore } from "../reservation/interfaces/reservation-store.interface";

/**
 * Phase 6.1 — Product status: Read totalStock from DB and reserved from Redis; available = totalStock - reserved.
 * No lock needed for read; reserve/checkout/cancel/expiry keep reserved correct.
 */
@Injectable()
export class ProductService {
  constructor(
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    @Inject(RESERVATION_STORE)
    private readonly reservationStore: IReservationStore,
  ) {}

  async create(dto: CreateProductDto): Promise<Product> {
    const product = this.productRepository.create({
      name: dto.name,
      totalStock: dto.totalStock,
      sku: dto.sku ?? null,
    });
    return this.productRepository.save(product);
  }

  async getStatus(productId: string): Promise<ProductStatusResponseDto> {
    const product = await this.productRepository.findOne({
      where: { id: productId },
    });
    if (!product) {
      throw new NotFoundException(ErrorMessages.PRODUCT_NOT_FOUND);
    }
    const reservedStock =
      await this.reservationStore.getReservedByProduct(productId);
    const availableStock = Math.max(0, product.totalStock - reservedStock);
    return {
      totalStock: product.totalStock,
      reservedStock,
      availableStock,
    };
  }
}
