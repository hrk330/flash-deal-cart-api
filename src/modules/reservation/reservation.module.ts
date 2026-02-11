import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Product } from '../product/entities/product.entity';
import { ReservationController } from './reservation.controller';
import { ReservationService } from './reservation.service';
import { ReservationExpiryService } from './reservation-expiry.service';

@Module({
  imports: [TypeOrmModule.forFeature([Product])],
  controllers: [ReservationController],
  providers: [ReservationService, ReservationExpiryService],
  exports: [ReservationService],
})
export class ReservationModule {}
