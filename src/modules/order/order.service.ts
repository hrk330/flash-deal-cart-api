import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
  Inject,
  Logger,
} from "@nestjs/common";
import { ErrorMessages } from "../../common/constants/error-messages.const";
import { DataSource } from "typeorm";
import { Product } from "../product/entities/product.entity";
import { Order } from "./entities/order.entity";
import { OrderItem } from "./entities/order-item.entity";
import { OrderStatus } from "./entities/order.entity";
import { RESERVATION_STORE } from "../reservation/constants/redis-tokens.const";
import type { IReservationStore } from "../reservation/interfaces/reservation-store.interface";
import {
  CheckoutResponseDto,
  CheckoutItemDto,
} from "./dto/checkout-response.dto";

/**
 * Phase 6.1 — Checkout: Single DB transaction with SELECT ... FOR UPDATE on product rows
 * so two checkouts never decrement based on stale totalStock. Redis reserved is decremented after commit.
 */
@Injectable()
export class OrderService {
  private readonly logger = new Logger(OrderService.name);

  constructor(
    private readonly dataSource: DataSource,
    @Inject(RESERVATION_STORE)
    private readonly reservationStore: IReservationStore,
  ) {}

  async checkout(userId: string): Promise<CheckoutResponseDto> {
    const reservation = await this.reservationStore.getUserReservation(userId);
    const productIds = Object.keys(reservation);
    if (productIds.length === 0) {
      throw new BadRequestException(ErrorMessages.NO_ACTIVE_RESERVATION);
    }

    const quantities = reservation as Record<string, number>;
    const sortedProductIds = [...productIds].sort();

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const productRepo = queryRunner.manager.getRepository(Product);
      const orderRepo = queryRunner.manager.getRepository(Order);
      const orderItemRepo = queryRunner.manager.getRepository(OrderItem);

      const products = await productRepo
        .createQueryBuilder("p")
        .setLock("pessimistic_write")
        .where("p.id IN (:...ids)", { ids: sortedProductIds })
        .orderBy("p.id")
        .getMany();

      if (products.length !== sortedProductIds.length) {
        throw new NotFoundException(ErrorMessages.PRODUCT_NOT_FOUND);
      }

      const productMap = new Map(products.map((p) => [p.id, p]));

      for (const productId of sortedProductIds) {
        const product = productMap.get(productId);
        if (!product) {
          throw new NotFoundException(ErrorMessages.PRODUCT_NOT_FOUND);
        }
        const reserved =
          await this.reservationStore.getReservedByProduct(productId);
        const available = product.totalStock - reserved;
        const qty = quantities[productId];
        if (available < qty) {
          throw new ConflictException(
            `${ErrorMessages.INSUFFICIENT_STOCK} for product ${productId}. Available: ${available}, requested: ${qty}`,
          );
        }
      }

      for (const product of products) {
        const qty = quantities[product.id];
        product.totalStock -= qty;
      }
      await productRepo.save(products);

      const order = orderRepo.create({
        userId,
        status: OrderStatus.COMPLETED,
      });
      const savedOrder = await orderRepo.save(order);

      const orderItems = sortedProductIds.map((productId) =>
        orderItemRepo.create({
          orderId: savedOrder.id,
          productId,
          quantity: quantities[productId],
        }),
      );
      await orderItemRepo.save(orderItems);

      await queryRunner.commitTransaction();

      try {
        for (const productId of sortedProductIds) {
          await this.reservationStore.decrementReserved(
            productId,
            quantities[productId],
          );
        }
        await this.reservationStore.deleteUserReservation(userId);
      } catch (redisErr) {
        this.logger.error(
          `Checkout succeeded but Redis cleanup failed for user ${userId}. Manual reconciliation may be needed.`,
          redisErr instanceof Error ? redisErr.stack : redisErr,
        );
      }

      const items: CheckoutItemDto[] = sortedProductIds.map((productId) => ({
        productId,
        quantity: quantities[productId],
      }));

      return {
        orderId: savedOrder.id,
        items,
      };
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }
}
