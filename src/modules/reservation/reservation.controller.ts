import {
  Controller,
  Post,
  Delete,
  Body,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBody,
} from '@nestjs/swagger';
import { RateLimitScope } from '../../common/decorators/rate-limit-scope.decorator';
import { RateLimitGuard } from '../../common/guards/rate-limit.guard';
import { ReservationService } from './reservation.service';
import { ReserveCartDto } from './dto/reserve-cart.dto';
import { ReservedCartResponseDto } from './dto/reserved-cart-response.dto';
import { CancelReservationDto } from './dto/cancel-reservation.dto';
import { CancelReservationResponseDto } from './dto/cancel-reservation-response.dto';

@ApiTags('reservations')
@Controller('reservations')
export class ReservationController {
  constructor(private readonly reservationService: ReservationService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(RateLimitGuard)
  @RateLimitScope('reserve')
  @ApiOperation({
    summary: 'Reserve to cart',
    description:
      'Reserve product(s) for a user. Stock is locked for 10 minutes (TTL). Replaces any existing reservation for this user.',
  })
  @ApiBody({ type: ReserveCartDto })
  @ApiResponse({ status: 201, description: 'Reservation created', type: ReservedCartResponseDto })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 404, description: 'Product not found' })
  @ApiResponse({ status: 409, description: 'Insufficient stock or lock conflict' })
  @ApiResponse({ status: 429, description: 'Too many requests' })
  async reserve(@Body() dto: ReserveCartDto): Promise<ReservedCartResponseDto> {
    return this.reservationService.reserve(dto);
  }

  @Delete()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Cancel reservation',
    description:
      'Cancel user\'s reservation and release reserved stock. Idempotent if already expired or no reservation.',
  })
  @ApiBody({ type: CancelReservationDto })
  @ApiResponse({ status: 200, description: 'Reservation cancelled', type: CancelReservationResponseDto })
  @ApiResponse({ status: 400, description: 'Validation error' })
  async cancel(@Body() dto: CancelReservationDto): Promise<CancelReservationResponseDto> {
    return this.reservationService.cancel(dto.userId);
  }
}
