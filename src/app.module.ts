import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { TypeOrmModule } from "@nestjs/typeorm";
import databaseConfig from "./config/database.config";
import redisConfig from "./config/redis.config";
import appConfig from "./config/app.config";
import { Product } from "./modules/product/entities/product.entity";
import { Order } from "./modules/order/entities/order.entity";
import { OrderItem } from "./modules/order/entities/order-item.entity";
import { ProductModule } from "./modules/product/product.module";
import { OrderModule } from "./modules/order/order.module";
import { ReservationStoreModule } from "./modules/reservation/reservation-store.module";
import { ReservationModule } from "./modules/reservation/reservation.module";
import { HealthModule } from "./health/health.module";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [databaseConfig, redisConfig, appConfig],
      envFilePath: [".env"],
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (config: ConfigService) => {
        const db = config.get("database");
        const url = db?.url;
        return {
          type: "postgres",
          ...(url
            ? { url }
            : {
                host: db?.host,
                port: db?.port,
                username: db?.username,
                password: db?.password,
                database: db?.database,
              }),
          autoLoadEntities: true,
          synchronize: db?.synchronize ?? false,
          logging: process.env.NODE_ENV === "development",
          entities: [Product, Order, OrderItem],
        };
      },
      inject: [ConfigService],
    }),
    ReservationStoreModule,
    ProductModule,
    OrderModule,
    ReservationModule,
    HealthModule,
  ],
})
export class AppModule {}
