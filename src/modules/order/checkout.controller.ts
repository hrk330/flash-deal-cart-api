import { Controller, Post, Body, HttpCode, HttpStatus, UseGuards } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBody,
} from '@nestjs/swagger';
import { RateLimitScope } from '../../common/decorators/rate-limit-scope.decorator';
import { RateLimitGuard } from '../../common/guards/rate-limit.guard';
import { OrderService } from './order.service';
import { CheckoutDto } from './dto/checkout.dto';
import { CheckoutResponseDto } from './dto/checkout-response.dto';

@ApiTags('checkout')
@Controller()
export class CheckoutController {
  constructor(private readonly orderService: OrderService) {}

  @Post('checkout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(RateLimitGuard)
  @RateLimitScope('checkout')
  @ApiOperation({
    summary: 'Checkout',
    description:
      'Convert reserved cart into a permanent order. Reduces product stock in DB and clears the user reservation in Redis.',
  })
  @ApiBody({ type: CheckoutDto })
  @ApiResponse({ status: 200, description: 'Order created', type: CheckoutResponseDto })
  @ApiResponse({ status: 400, description: 'No active reservation or cart expired' })
  @ApiResponse({ status: 404, description: 'Product not found' })
  @ApiResponse({ status: 409, description: 'Insufficient stock' })
  @ApiResponse({ status: 429, description: 'Too many requests' })
  async checkout(@Body() dto: CheckoutDto): Promise<CheckoutResponseDto> {
    return this.orderService.checkout(dto.userId);
  }
}
