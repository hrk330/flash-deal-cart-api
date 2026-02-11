import { ApiProperty } from '@nestjs/swagger';

export class CancelReservationResponseDto {
  @ApiProperty({ example: true })
  cancelled!: boolean;

  @ApiProperty({ example: 'Reservation cancelled. Stock has been released.' })
  message!: string;
}
